-- =====================================================================
-- 0051 — Fábrica de Reels conectada al calendario de contenido
-- =====================================================================
-- 1. La fábrica entra con una clave propia (solo se guarda su huella) que
--    únicamente sirve para dar de alta reels.
-- 2. Cada reel aprobado genera una publicación por red social. El CRM las
--    reparte en 30 días; una fecha movida a mano ya no se recalcula.
-- 3. Una publicación puede avisarse a varias personas: la primera que la
--    toma se queda como responsable.
-- Se puede correr más de una vez. No borra datos.
-- =====================================================================

create table if not exists fabrica_conexiones (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(trim(nombre)) between 1 and 80),
  clave_hash text not null unique,
  clave_final text not null,
  creada_por uuid not null references perfiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  ultimo_uso_at timestamptz
);
-- Sin políticas a propósito: solo la toca el servidor.
alter table fabrica_conexiones enable row level security;

create table if not exists reels (
  id uuid primary key default gen_random_uuid(),
  origen_id text not null unique,
  marca_id uuid not null references marcas(id) on delete restrict,
  titulo text not null check (char_length(trim(titulo)) between 1 and 200),
  descripcion text not null default '',
  hashtags text[] not null default '{}',
  plataformas text[] not null check (cardinality(plataformas) > 0),
  personas uuid[] not null check (cardinality(personas) > 0),
  tamano_bytes bigint not null check (tamano_bytes > 0),
  estado text not null default 'subiendo' check (estado in ('subiendo', 'listo')),
  drive_archivo_id text,
  creado_por uuid references perfiles(id) on delete set null,
  created_at timestamptz not null default now(),
  listo_at timestamptz
);
create index if not exists idx_reels_marca on reels(marca_id, listo_at);
alter table reels enable row level security;

drop policy if exists reels_select on reels;
create policy reels_select on reels for select
  using (fn_mi_rol() in ('root', 'ceo', 'analista', 'marketing'));

alter table marcas add column if not exists drive_carpeta_id text;
alter table publicaciones
  add column if not exists reel_id uuid references reels(id) on delete set null,
  add column if not exists fecha_fija boolean not null default false,
  add column if not exists recordado_el date;
create unique index if not exists idx_publicaciones_reel on publicaciones(reel_id, plataforma) where reel_id is not null;

create table if not exists publicacion_personas (
  publicacion_id uuid not null references publicaciones(id) on delete cascade,
  perfil_id uuid not null references perfiles(id) on delete cascade,
  primary key (publicacion_id, perfil_id)
);
create index if not exists idx_publicacion_personas_perfil on publicacion_personas(perfil_id);
alter table publicacion_personas enable row level security;

drop policy if exists publicacion_personas_select on publicacion_personas;
create policy publicacion_personas_select on publicacion_personas for select
  using (perfil_id = auth.uid() or fn_mi_rol() in ('root', 'ceo', 'analista', 'marketing'));

-- Una cuenta sin aprobar no ve nada (mismo candado que puso la 0050).
do $$
declare t text;
begin
  foreach t in array array['reels', 'publicacion_personas'] loop
    execute format('drop policy if exists solo_personal_activo on %I', t);
    execute format('create policy solo_personal_activo on %I as restrictive for all to authenticated using (fn_usuario_activo()) with check (fn_usuario_activo())', t);
  end loop;
end $$;

-- Quien fue avisado la ve mientras nadie la haya tomado.
drop policy if exists publicaciones_select on publicaciones;
create policy publicaciones_select on publicaciones for select using (
  fn_mi_rol() in ('root', 'ceo', 'analista', 'marketing')
  or responsable_id = auth.uid()
  or (responsable_id is null and exists (
    select 1 from publicacion_personas pp where pp.publicacion_id = publicaciones.id and pp.perfil_id = auth.uid()
  ))
);

-- ---------------------------------------------------------------------
-- Tomar, soltar y publicar
-- ---------------------------------------------------------------------
create or replace function fn_tomar_publicacion(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_quien text;
begin
  if not fn_usuario_activo() then
    raise exception 'Inicia sesión para tomar la publicación.';
  end if;
  update publicaciones set responsable_id = auth.uid()
  where id = p_id and estado = 'pendiente' and responsable_id is null
    and exists (select 1 from publicacion_personas pp where pp.publicacion_id = p_id and pp.perfil_id = auth.uid());
  if found then return; end if;

  select p.nombre_completo into v_quien
  from publicaciones pub join perfiles p on p.id = pub.responsable_id
  where pub.id = p_id and pub.responsable_id <> auth.uid();
  if v_quien is not null then
    raise exception 'Ya la tomó %.', v_quien;
  end if;
  if not exists (select 1 from publicaciones where id = p_id and responsable_id = auth.uid()) then
    raise exception 'Esta publicación ya no está disponible.';
  end if;
end;
$$;

create or replace function fn_soltar_publicacion(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update publicaciones set responsable_id = null
  where id = p_id and estado = 'pendiente' and responsable_id = auth.uid()
    and exists (select 1 from publicacion_personas pp where pp.publicacion_id = p_id);
  if not found then
    raise exception 'No se pudo liberar: la publicación no es tuya o ya se completó.';
  end if;
end;
$$;

create or replace function fn_marcar_publicacion(p_id uuid, p_publicacion_url text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not fn_usuario_activo() then
    raise exception 'Inicia sesión para marcar la publicación.';
  end if;
  if nullif(trim(p_publicacion_url), '') is not null and trim(p_publicacion_url) !~* '^https?://' then
    raise exception 'El enlace de publicación debe usar http o https.';
  end if;

  update publicaciones
  set estado = 'publicado',
      publicado_at = now(),
      responsable_id = auth.uid(),
      publicacion_url = coalesce(nullif(trim(p_publicacion_url), ''), publicacion_url)
  where id = p_id and estado = 'pendiente'
    and (responsable_id = auth.uid()
      or (responsable_id is null and exists (
        select 1 from publicacion_personas pp where pp.publicacion_id = p_id and pp.perfil_id = auth.uid())));
  if not found then
    raise exception 'La publicación no existe, no está asignada a tu usuario o ya fue completada.';
  end if;
end;
$$;

-- ---------------------------------------------------------------------
-- Reparto de fechas
-- ---------------------------------------------------------------------
-- Si una persona mueve la fecha, esa fecha manda sobre el cálculo.
create or replace function fn_fijar_fecha_publicacion()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.reel_id is not null and new.fecha_hora is distinct from old.fecha_hora
     and coalesce(current_setting('gresanova.repartiendo', true), '') <> 'si' then
    new.fecha_fija := true;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_fijar_fecha_publicacion on publicaciones;
create trigger trg_fijar_fecha_publicacion before update on publicaciones
  for each row execute function fn_fijar_fecha_publicacion();

create or replace function fn_repartir_publicaciones(p_plan jsonb)
returns void language plpgsql security definer set search_path = public as $$
begin
  perform set_config('gresanova.repartiendo', 'si', true);
  update publicaciones p set fecha_hora = (x->>'fecha')::timestamptz
  from jsonb_array_elements(p_plan) x
  where p.id = (x->>'id')::uuid and p.estado = 'pendiente' and not p.fecha_fija and p.responsable_id is null;
  perform set_config('gresanova.repartiendo', '', true);
end;
$$;

-- El video ya está en Drive: se crean sus publicaciones, una por red.
create or replace function fn_reel_listo(p_origen_id text, p_archivo_id text, p_video_url text, p_descarga_url text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  r reels;
  v_red text;
  v_pub uuid;
begin
  select * into r from reels where origen_id = p_origen_id for update;
  if not found then
    raise exception 'Ese reel no está registrado.';
  end if;
  if r.estado = 'listo' then
    return null;
  end if;

  update marcas set plataformas_activas = (
    select array_agg(distinct x) from unnest(plataformas_activas || r.plataformas) x
  ) where id = r.marca_id and not (plataformas_activas @> r.plataformas);

  foreach v_red in array r.plataformas loop
    insert into publicaciones (marca_id, plataforma, fecha_hora, caption, hashtags, video_url, descarga_url, creado_por, reel_id)
    values (r.marca_id, v_red, now() + interval '30 days', r.descripcion, r.hashtags, p_video_url, p_descarga_url, r.creado_por, r.id)
    returning id into v_pub;
    insert into publicacion_personas (publicacion_id, perfil_id)
    select v_pub, p.id from perfiles p where p.id = any(r.personas) and p.activo;
  end loop;

  update reels set estado = 'listo', listo_at = now(), drive_archivo_id = p_archivo_id where id = r.id;
  return r.id;
end;
$$;

-- Lo que toca hoy o quedó atrasado, una fila por persona avisada. Cada
-- publicación sale una sola vez al día, aunque se pregunte de nuevo.
create or replace function fn_recordar_publicaciones()
returns table (perfil_id uuid, marca text, plataforma text, atrasada boolean)
language plpgsql security definer set search_path = public as $$
declare
  v_hoy date := (now() at time zone 'America/Mexico_City')::date;
begin
  return query
  with tocan as (
    update publicaciones p set recordado_el = v_hoy
    where p.estado = 'pendiente' and p.recordado_el is distinct from v_hoy
      and (p.fecha_hora at time zone 'America/Mexico_City')::date between v_hoy - 3 and v_hoy
    returning p.id, p.marca_id, p.plataforma, p.responsable_id, p.fecha_hora
  )
  select x.persona, m.nombre, t.plataforma, (t.fecha_hora at time zone 'America/Mexico_City')::date < v_hoy
  from tocan t
  join marcas m on m.id = t.marca_id
  cross join lateral (
    select t.responsable_id as persona where t.responsable_id is not null
    union
    select pp.perfil_id from publicacion_personas pp where pp.publicacion_id = t.id and t.responsable_id is null
  ) x
  join perfiles pe on pe.id = x.persona and pe.activo
  order by t.fecha_hora;
end;
$$;

revoke all on function fn_tomar_publicacion(uuid), fn_soltar_publicacion(uuid), fn_marcar_publicacion(uuid, text),
  fn_repartir_publicaciones(jsonb), fn_reel_listo(text, text, text, text), fn_recordar_publicaciones() from public, anon, authenticated;
grant execute on function fn_tomar_publicacion(uuid), fn_soltar_publicacion(uuid), fn_marcar_publicacion(uuid, text) to authenticated;
grant execute on function fn_repartir_publicaciones(jsonb), fn_reel_listo(text, text, text, text), fn_recordar_publicaciones() to service_role;
