-- =====================================================================
-- 0049 — Mensajería de equipo (estilo WhatsApp) y avisos al dispositivo
-- =====================================================================
-- Amplía el chat interno de 0003 sin borrar conversaciones ni mensajes:
--   * archivos, respuestas y "mensaje eliminado"
--   * lista de chats con último mensaje y contador de no leídos
--   * un solo chat 1 a 1 por pareja de personas
--   * suscripciones Web Push (avisos con el CRM cerrado)
-- Se puede correr más de una vez.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Mensajes: archivos, respuestas y borrado
-- ---------------------------------------------------------------------
alter table mensajes_generales
  add column if not exists archivo_path text,
  add column if not exists archivo_nombre text,
  add column if not exists archivo_tipo text,
  add column if not exists archivo_tamano bigint,
  add column if not exists responde_a uuid references mensajes_generales(id) on delete set null,
  add column if not exists eliminado_at timestamptz;

-- El archivo siempre debe vivir en la carpeta de su propia conversación.
alter table mensajes_generales drop constraint if exists mensajes_archivo_en_su_conversacion;
alter table mensajes_generales add constraint mensajes_archivo_en_su_conversacion
  check (archivo_path is null or archivo_path like conversacion_id::text || '/%');

-- ---------------------------------------------------------------------
-- 2. Participantes: cada quien solo cambia su propia marca de lectura,
--    y nadie puede meterse solo a una conversación ajena.
-- ---------------------------------------------------------------------
revoke update on conversacion_participantes from anon, authenticated;
grant update (last_read_at) on conversacion_participantes to authenticated;

drop policy if exists participantes_insert on conversacion_participantes;
create policy participantes_insert on conversacion_participantes for insert
  with check (
    fn_es_participante(conversacion_id)
    or (
      usuario_id = auth.uid()
      and exists (select 1 from conversaciones c where c.id = conversacion_id and c.created_by = auth.uid())
    )
  );

-- Salir de un grupo (de un chat 1 a 1 no se sale).
drop policy if exists participantes_salir on conversacion_participantes;
create policy participantes_salir on conversacion_participantes for delete
  using (
    usuario_id = auth.uid()
    and exists (select 1 from conversaciones c where c.id = conversacion_id and c.tipo = 'grupo')
  );

-- ---------------------------------------------------------------------
-- 3. Funciones
-- ---------------------------------------------------------------------

-- Lista de chats de quien pregunta, lista para pintar en una sola llamada.
create or replace function fn_mis_conversaciones()
returns table (
  id uuid,
  tipo text,
  nombre text,
  creada_at timestamptz,
  participantes jsonb,
  ultimo jsonb,
  no_leidos bigint
)
language sql stable security definer set search_path = public
as $$
  select
    c.id, c.tipo, c.nombre, c.created_at,
    (
      select jsonb_agg(jsonb_build_object(
        'usuario_id', p.usuario_id,
        'nombre_completo', pf.nombre_completo,
        'avatar_url', pf.avatar_url,
        'last_read_at', p.last_read_at
      ) order by pf.nombre_completo)
      from conversacion_participantes p
      join perfiles pf on pf.id = p.usuario_id
      where p.conversacion_id = c.id
    ),
    (
      select jsonb_build_object(
        'id', m.id,
        'contenido', case when m.eliminado_at is null then m.contenido else '' end,
        'autor_id', m.autor_id,
        'archivo_nombre', m.archivo_nombre,
        'archivo_tipo', m.archivo_tipo,
        'eliminado_at', m.eliminado_at,
        'created_at', m.created_at
      )
      from mensajes_generales m
      where m.conversacion_id = c.id
      order by m.created_at desc
      limit 1
    ),
    (
      select count(*)
      from mensajes_generales m
      where m.conversacion_id = c.id
        and m.autor_id is distinct from auth.uid()
        and m.eliminado_at is null
        and m.created_at > coalesce(yo.last_read_at, yo.joined_at)
    )
  from conversacion_participantes yo
  join conversaciones c on c.id = yo.conversacion_id
  where yo.usuario_id = auth.uid();
$$;

-- Abre el chat 1 a 1 con alguien; si ya existe, devuelve ese mismo.
create or replace function fn_abrir_chat_directo(p_otro uuid)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_yo uuid := auth.uid();
  v_id uuid;
begin
  if v_yo is null or not exists (select 1 from perfiles where id = v_yo and activo) then
    raise exception 'No autenticado';
  end if;
  if p_otro = v_yo or not exists (select 1 from perfiles where id = p_otro and activo) then
    raise exception 'Esa persona no está disponible.';
  end if;

  -- Evita dos chats duplicados si ambos lo abren al mismo tiempo.
  perform pg_advisory_xact_lock(hashtext(least(v_yo, p_otro)::text || greatest(v_yo, p_otro)::text));

  select c.id into v_id
  from conversaciones c
  join conversacion_participantes a on a.conversacion_id = c.id and a.usuario_id = v_yo
  join conversacion_participantes b on b.conversacion_id = c.id and b.usuario_id = p_otro
  where c.tipo = 'directo'
  order by (select max(m.created_at) from mensajes_generales m where m.conversacion_id = c.id) desc nulls last,
           c.created_at
  limit 1;

  if v_id is null then
    insert into conversaciones (tipo, created_by) values ('directo', v_yo) returning id into v_id;
    insert into conversacion_participantes (conversacion_id, usuario_id) values (v_id, v_yo), (v_id, p_otro);
  end if;
  return v_id;
end;
$$;

create or replace function fn_crear_grupo(p_nombre text, p_miembros uuid[])
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  v_yo uuid := auth.uid();
  v_id uuid;
begin
  if v_yo is null or not exists (select 1 from perfiles where id = v_yo and activo) then
    raise exception 'No autenticado';
  end if;
  if coalesce(trim(p_nombre), '') = '' then
    raise exception 'Ponle un nombre al grupo.';
  end if;

  insert into conversaciones (tipo, nombre, created_by)
  values ('grupo', left(trim(p_nombre), 80), v_yo) returning id into v_id;

  insert into conversacion_participantes (conversacion_id, usuario_id)
  select v_id, pf.id from perfiles pf
  where pf.id = v_yo or (pf.id = any(p_miembros) and pf.activo);
  return v_id;
end;
$$;

-- Marca como leído con el reloj del servidor (no el de cada computadora).
create or replace function fn_marcar_chat_leido(p_conversacion uuid)
returns void
language sql security definer set search_path = public
as $$
  update conversacion_participantes set last_read_at = now()
  where conversacion_id = p_conversacion and usuario_id = auth.uid();
$$;

-- Cada quien elimina solo sus propios mensajes; queda el aviso "eliminado".
create or replace function fn_eliminar_mensaje(p_mensaje uuid)
returns void
language sql security definer set search_path = public
as $$
  update mensajes_generales
  set contenido = '', archivo_path = null, archivo_nombre = null,
      archivo_tipo = null, archivo_tamano = null, eliminado_at = now()
  where id = p_mensaje and autor_id = auth.uid() and eliminado_at is null;
$$;

revoke execute on function fn_mis_conversaciones() from public, anon;
revoke execute on function fn_abrir_chat_directo(uuid) from public, anon;
revoke execute on function fn_crear_grupo(text, uuid[]) from public, anon;
revoke execute on function fn_marcar_chat_leido(uuid) from public, anon;
revoke execute on function fn_eliminar_mensaje(uuid) from public, anon;
grant execute on function fn_mis_conversaciones() to authenticated;
grant execute on function fn_abrir_chat_directo(uuid) to authenticated;
grant execute on function fn_crear_grupo(text, uuid[]) to authenticated;
grant execute on function fn_marcar_chat_leido(uuid) to authenticated;
grant execute on function fn_eliminar_mensaje(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Archivos del chat: bucket privado, máximo 20 MB,
--    carpeta "{conversacion_id}/{archivo}"
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('chat-equipo', 'chat-equipo', false, 20971520)
on conflict (id) do nothing;

create or replace function fn_puede_archivo_chat(p_ruta text)
returns boolean
language plpgsql stable security definer set search_path = public
as $$
begin
  if split_part(p_ruta, '/', 1) !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    return false;
  end if;
  return fn_es_participante(split_part(p_ruta, '/', 1)::uuid);
end;
$$;

drop policy if exists "chat_equipo_storage_select" on storage.objects;
create policy "chat_equipo_storage_select" on storage.objects for select
  using (bucket_id = 'chat-equipo' and fn_puede_archivo_chat(name));

drop policy if exists "chat_equipo_storage_insert" on storage.objects;
create policy "chat_equipo_storage_insert" on storage.objects for insert
  with check (bucket_id = 'chat-equipo' and fn_puede_archivo_chat(name));

drop policy if exists "chat_equipo_storage_delete" on storage.objects;
create policy "chat_equipo_storage_delete" on storage.objects for delete
  using (bucket_id = 'chat-equipo' and owner = auth.uid());

-- ---------------------------------------------------------------------
-- 5. Dispositivos suscritos a avisos (Web Push).
--    Solo el servidor la lee y escribe: sin políticas para usuarios.
-- ---------------------------------------------------------------------
create table if not exists push_suscripciones (
  endpoint text primary key,
  perfil_id uuid not null references perfiles(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_push_perfil on push_suscripciones(perfil_id);
alter table push_suscripciones enable row level security;
revoke all on push_suscripciones from anon, authenticated;
