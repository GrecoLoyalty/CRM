-- =====================================================================
-- 0050 — Flujo de trabajo coherente, visibilidad por rol y prospección
-- =====================================================================
-- Qué corrige:
--   1. Una cuenta sin aprobar (o dada de baja) podía leer toda la base.
--   2. La 0027 dejaba ver TODAS las fichas y tareas a cualquiera, y con eso
--      anulaba los límites por rol. Ahora todo el equipo ve el AVANCE de
--      cada cliente (nombre, etapa, entrega) y solo quien lo atiende abre
--      su ficha con teléfono, notas y brief.
--   3. Vendedores y analistas no podían guardar porque un trigger escribía
--      en cliente_equipo sin permiso.
--   4. Cerrar ventas, mandar a producción y leer la bóveda no validaban rol.
--   5. Las tareas tenían dos estados que no se hablaban entre sí.
--   6. Un cliente pasaba a supervisión aunque faltara la parte de software,
--      y los proyectos de solo software nunca pasaban.
--   7. Nadie se enteraba si una tarea se quedaba sin responsable ni cuando
--      un cliente cambiaba de etapa.
-- Qué agrega: prospección con semáforo, historial de contactos e importación.
-- No borra datos. Se puede correr más de una vez.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Solo el personal activo entra a los datos
-- ---------------------------------------------------------------------
create or replace function fn_usuario_activo() returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from perfiles where id = auth.uid() and activo); $$;

do $$
declare
  t record;
begin
  for t in
    select tablename from pg_tables
    where schemaname = 'public' and rowsecurity and tablename not in ('perfiles', 'push_suscripciones')
  loop
    execute format('drop policy if exists solo_personal_activo on public.%I', t.tablename);
    execute format(
      'create policy solo_personal_activo on public.%I as restrictive for all to authenticated
         using ((select fn_usuario_activo())) with check ((select fn_usuario_activo()))', t.tablename);
  end loop;
end $$;

-- Quien espera aprobación solo ve su propio perfil.
drop policy if exists solo_personal_activo on perfiles;
create policy solo_personal_activo on perfiles as restrictive for select to authenticated
  using (id = auth.uid() or (select fn_usuario_activo()));

-- ---------------------------------------------------------------------
-- 2. Prospección: datos de seguimiento en la misma ficha del cliente
-- ---------------------------------------------------------------------
alter table clientes
  add column if not exists seguimiento text not null default 'pendiente',
  add column if not exists prioridad text not null default 'media',
  add column if not exists zona text,
  add column if not exists direccion text,
  add column if not exists origen_base text,
  add column if not exists proximo_contacto date,
  add column if not exists ultimo_contacto_at timestamptz,
  add column if not exists intentos int not null default 0;

alter table clientes drop constraint if exists clientes_seguimiento_valido;
alter table clientes add constraint clientes_seguimiento_valido check (seguimiento in
  ('pendiente', 'no_contesto', 'contesto', 'en_proceso', 'ganado', 'no_interesado', 'ya_no_contesto'));
alter table clientes drop constraint if exists clientes_prioridad_valida;
alter table clientes add constraint clientes_prioridad_valida check (prioridad in ('alta', 'media', 'baja'));

comment on column clientes.seguimiento is
  'Semáforo de prospección. Solo aplica mientras estado = PROSPECTO; al cerrar la venta queda en "ganado".';

update clientes set seguimiento = 'ganado' where estado <> 'PROSPECTO' and seguimiento <> 'ganado';

create index if not exists idx_clientes_prospeccion on clientes (seguimiento, proximo_contacto) where estado = 'PROSPECTO';

create table if not exists prospeccion_contactos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references clientes(id) on delete cascade,
  autor_id uuid references perfiles(id) on delete set null,
  resultado text not null,
  canal text not null default 'llamada' check (canal in ('llamada', 'whatsapp', 'visita', 'correo', 'otro')),
  nota text,
  proximo_contacto date,
  created_at timestamptz not null default now()
);
create index if not exists idx_prospeccion_contactos on prospeccion_contactos (cliente_id, created_at desc);
alter table prospeccion_contactos enable row level security;

-- ---------------------------------------------------------------------
-- 3. Quién ve qué
-- ---------------------------------------------------------------------
create or replace function fn_puede_ver_cliente(p_cliente_id uuid) returns boolean
language sql stable security definer set search_path = public
as $$
  select fn_usuario_activo() and exists (
    select 1 from clientes c
    where c.id = p_cliente_id
      and (
        fn_mi_rol() in ('root', 'ceo', 'analista')
        or (fn_mi_rol() = 'marketing' and c.estado <> 'PROSPECTO')
        or c.vendedor_id = auth.uid()
        -- Prospectos sin dueño: los puede tomar cualquiera de Ventas.
        or (fn_mi_rol() = 'vendedor' and c.estado = 'PROSPECTO' and c.vendedor_id is null)
        or exists (select 1 from tareas t where t.cliente_id = c.id and t.asignado_a = auth.uid())
        or exists (select 1 from cliente_equipo ce where ce.cliente_id = c.id and ce.perfil_id = auth.uid())
      )
  );
$$;

drop policy if exists clientes_authenticated_global_select on clientes;
drop policy if exists clientes_marketing on clientes;
create policy clientes_marketing on clientes for select
  using (fn_mi_rol() = 'marketing' and estado <> 'PROSPECTO');
drop policy if exists clientes_prospecto_libre on clientes;
create policy clientes_prospecto_libre on clientes for select
  using (fn_mi_rol() = 'vendedor' and estado = 'PROSPECTO' and vendedor_id is null);

drop policy if exists tareas_authenticated_global_select on tareas;
drop policy if exists tareas_de_mis_clientes on tareas;
create policy tareas_de_mis_clientes on tareas for select
  using (creado_por = auth.uid() or (cliente_id is not null and fn_puede_ver_cliente(cliente_id)));

-- El chat de un cliente es de todo su equipo, no solo de quien tiene tareas.
drop policy if exists chat_select on chat_mensajes;
create policy chat_select on chat_mensajes for select using (fn_puede_ver_cliente(cliente_id));
drop policy if exists chat_insert on chat_mensajes;
create policy chat_insert on chat_mensajes for insert
  with check (autor_id = auth.uid() and fn_puede_ver_cliente(cliente_id));

-- El dinero de la empresa es asunto de Dirección.
drop policy if exists movimientos_caja_select on movimientos_caja;
create policy movimientos_caja_select on movimientos_caja for select using (fn_mi_rol() in ('root', 'ceo'));

drop policy if exists dup_alertas_insert on clientes_duplicados_alertas;
create policy dup_alertas_insert on clientes_duplicados_alertas for insert
  with check (fn_mi_rol() in ('root', 'ceo', 'vendedor'));

drop policy if exists contactos_select on prospeccion_contactos;
create policy contactos_select on prospeccion_contactos for select using (fn_puede_ver_cliente(cliente_id));
drop policy if exists solo_personal_activo on prospeccion_contactos;
create policy solo_personal_activo on prospeccion_contactos as restrictive for all to authenticated
  using ((select fn_usuario_activo())) with check ((select fn_usuario_activo()));

-- El avance de todos los clientes, para todo el equipo, sin datos sensibles.
drop function if exists fn_resumen_clientes();
create function fn_resumen_clientes()
returns table (
  id uuid, nombre_empresa text, estado estado_cliente, ruta_visual boolean, ruta_software boolean,
  fecha_entrega_estimada date, tiene_briefing boolean, vendedor text, analista text,
  fecha_cierre timestamptz, updated_at timestamptz, puede_abrir boolean
)
language sql stable security definer set search_path = public
as $$
  select c.id, c.nombre_empresa, c.estado, c.ruta_visual, c.ruta_software, c.fecha_entrega_estimada,
         (c.briefing_texto is not null or c.briefing_archivo_url is not null),
         v.nombre_completo, a.nombre_completo, c.fecha_cierre, c.updated_at, fn_puede_ver_cliente(c.id)
  from clientes c
  left join perfiles v on v.id = c.vendedor_id
  left join perfiles a on a.id = c.analista_id
  where fn_usuario_activo() and c.estado <> 'PROSPECTO'
  order by c.updated_at desc;
$$;

create or replace function fn_resumen_prospeccion()
returns table (seguimiento text, total bigint)
language sql stable security definer set search_path = public
as $$
  select c.seguimiento, count(*) from clientes c
  where fn_usuario_activo() and c.estado = 'PROSPECTO'
  group by c.seguimiento;
$$;

-- ---------------------------------------------------------------------
-- 4. Triggers que fallaban por permisos
-- ---------------------------------------------------------------------
alter function fn_sincronizar_equipo_desde_cliente() security definer set search_path = public;
alter function fn_sincronizar_equipo_desde_tarea() security definer set search_path = public;
alter function fn_sincronizar_depto_principal() security definer set search_path = public;

-- ---------------------------------------------------------------------
-- 5. Avisos del flujo
-- ---------------------------------------------------------------------
create or replace function fn_avisar_direccion(p_tipo text, p_titulo text, p_mensaje text, p_cliente_id uuid)
returns void language sql security definer set search_path = public
as $$
  insert into notificaciones (destinatario_id, tipo, titulo, mensaje, cliente_id)
  select id, p_tipo, p_titulo, p_mensaje, p_cliente_id
  from perfiles where role in ('root', 'ceo') and activo;
$$;
revoke execute on function fn_avisar_direccion(text, text, text, uuid) from public, anon, authenticated;

create or replace function fn_avisar_cambio_etapa() returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_etapa text;
begin
  if new.estado is not distinct from old.estado then return new; end if;
  v_etapa := case new.estado
    when 'PROSPECTO' then 'Prospección' when 'TRANSFERIDO' then 'Análisis (nuevo)' when 'EN_ANALISIS' then 'Análisis'
    when 'EN_PRODUCCION' then 'Producción' when 'EN_SUPERVISION' then 'Supervisión'
    when 'ENTREGADO' then 'Entregado' else 'Histórico' end;

  insert into notificaciones (destinatario_id, tipo, titulo, mensaje, cliente_id)
  select p.id, 'cliente_etapa', new.nombre_empresa || ' pasó a ' || v_etapa,
         case new.estado
           when 'EN_SUPERVISION' then 'Producción terminó. Falta revisarlo y entregarlo.'
           when 'ENTREGADO' then 'Proyecto entregado. Toca darle seguimiento al cliente.'
           else 'El cliente avanzó en el flujo.' end,
         new.id
  from perfiles p
  where p.activo and p.id is distinct from auth.uid()
    and (
      p.id in (new.vendedor_id, new.analista_id)
      or exists (select 1 from cliente_equipo e where e.cliente_id = new.id and e.perfil_id = p.id)
      or (p.role in ('root', 'ceo') and new.estado in ('EN_SUPERVISION', 'ENTREGADO'))
    );
  return new;
end;
$$;
drop trigger if exists trg_avisar_cambio_etapa on clientes;
create trigger trg_avisar_cambio_etapa after update of estado on clientes
  for each row execute function fn_avisar_cambio_etapa();

-- ---------------------------------------------------------------------
-- 6. Una tarea tiene un solo avance
-- ---------------------------------------------------------------------
-- Primero se ponen de acuerdo las que ya existen.
update tareas set estado = 'COMPLETADA', completada_at = coalesce(completada_at, now())
where origen = 'manual' and respuesta_estado = 'finalizado' and estado in ('PENDIENTE', 'EN_PROGRESO', 'BLOQUEADA');
update tareas set respuesta_estado = 'finalizado'
where estado in ('GRABADO', 'EDICION_LISTA', 'PUBLICADO', 'COMPLETADA') and respuesta_estado <> 'finalizado';

create or replace function fn_unificar_estado_tarea() returns trigger
language plpgsql set search_path = public
as $$
begin
  if new.respuesta_estado is distinct from old.respuesta_estado and new.origen = 'manual' then
    if new.respuesta_estado = 'finalizado' then
      new.estado := 'COMPLETADA';
    elsif new.respuesta_estado = 'en_proceso' and new.estado = 'PENDIENTE' then
      new.estado := 'EN_PROGRESO';
    end if;
  end if;
  if new.estado is distinct from old.estado and new.estado in ('GRABADO', 'EDICION_LISTA', 'PUBLICADO', 'COMPLETADA') then
    new.respuesta_estado := 'finalizado';
    new.progreso_pct := 100;
    new.completada_at := coalesce(new.completada_at, now());
  end if;
  return new;
end;
$$;
drop trigger if exists trg_unificar_estado_tarea on tareas;
create trigger trg_unificar_estado_tarea before update on tareas
  for each row execute function fn_unificar_estado_tarea();

-- ---------------------------------------------------------------------
-- 7. Flujo: venta → análisis → producción → supervisión
-- ---------------------------------------------------------------------
-- También cuentan quienes tienen el departamento como adicional.
create or replace function fn_auto_asignar(p_depto depto, p_subrol produccion_subrol default null)
returns uuid language sql volatile security definer set search_path = public
as $$
  select p.id
  from perfiles p
  left join tareas t on t.asignado_a = p.id and t.estado in ('PENDIENTE', 'EN_PROGRESO', 'BLOQUEADA')
  where p.role = 'produccion' and p.activo
    and (p.depto = p_depto or exists (
      select 1 from perfiles_departamentos d where d.perfil_id = p.id and d.depto = p_depto))
    and (p_subrol is null or p.subrol = p_subrol)
  group by p.id
  order by count(t.id), random()
  limit 1;
$$;
revoke execute on function fn_auto_asignar(depto, produccion_subrol) from public, anon, authenticated;

create or replace function fn_crear_tarea_flujo(
  p_cliente clientes, p_depto depto, p_subrol produccion_subrol, p_titulo text,
  p_descripcion text, p_precede uuid default null, p_link text default null
) returns void language plpgsql security definer set search_path = public
as $$
declare
  v_asignado uuid := fn_auto_asignar(p_depto, p_subrol);
  v_titulo text := p_titulo || ' — ' || p_cliente.nombre_empresa;
begin
  insert into tareas (cliente_id, depto, subrol_requerido, titulo, descripcion, asignado_a, precede_a, fecha_pactada_entrega, link_entregable)
  values (p_cliente.id, p_depto, p_subrol, v_titulo, p_descripcion, v_asignado, p_precede, p_cliente.fecha_entrega_estimada, p_link);

  if v_asignado is null then
    perform fn_avisar_direccion('tarea_sin_responsable', 'Tarea sin responsable: ' || v_titulo,
      'Nadie activo tiene el puesto que pide esta tarea. Asígnala a alguien para que no se detenga.', p_cliente.id);
  else
    insert into notificaciones (destinatario_id, tipo, titulo, mensaje, cliente_id)
    values (v_asignado, 'tarea_asignada', 'Nueva tarea: ' || v_titulo, 'Te toca el siguiente paso de este cliente.', p_cliente.id);
  end if;
end;
$$;
revoke execute on function fn_crear_tarea_flujo(clientes, depto, produccion_subrol, text, text, uuid, text) from public, anon, authenticated;

create or replace function fn_convertir_prospecto(p_cliente_id uuid) returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not fn_usuario_activo() or not (
    fn_mi_rol() in ('root', 'ceo')
    or (fn_mi_rol() = 'vendedor' and fn_puede_ver_cliente(p_cliente_id))
  ) then
    raise exception 'SIN_PERMISO: Solo Ventas o Dirección cierran una venta.';
  end if;

  update clientes
  set estado = 'TRANSFERIDO', seguimiento = 'ganado', proximo_contacto = null, fecha_cierre = now(), updated_at = now(),
      vendedor_id = coalesce(vendedor_id, case when fn_mi_rol() = 'vendedor' then auth.uid() end)
  where id = p_cliente_id and estado = 'PROSPECTO';
  if not found then
    raise exception 'YA_CONVERTIDO: Este prospecto ya es cliente.';
  end if;

  insert into clientes_etapas_historial (cliente_id, estado, comentario_publico, set_by)
  values (p_cliente_id, 'TRANSFERIDO', 'Contrato firmado. Tu proyecto pasó al equipo de análisis y estrategia.', auth.uid());

  insert into notificaciones (destinatario_id, tipo, titulo, mensaje, cliente_id)
  select p.id, 'cliente_transferido', 'Nuevo cliente en Análisis: ' || c.nombre_empresa,
         'Ventas cerró el contrato. Falta su brief estratégico.', c.id
  from perfiles p, clientes c
  where c.id = p_cliente_id and p.role = 'analista' and p.activo and p.id is distinct from auth.uid();
end;
$$;

create or replace function fn_enviar_a_produccion(p_cliente_id uuid) returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_cliente clientes%rowtype;
begin
  if not fn_usuario_activo() or fn_mi_rol() not in ('root', 'ceo', 'analista') then
    raise exception 'SIN_PERMISO: Solo Análisis o Dirección mandan a producción.';
  end if;

  select * into v_cliente from clientes where id = p_cliente_id for update;
  if v_cliente.estado not in ('TRANSFERIDO', 'EN_ANALISIS') then
    raise exception 'YA_ENVIADO: Este cliente ya no está en Análisis.';
  end if;
  if v_cliente.briefing_texto is null and v_cliente.briefing_archivo_url is null then
    raise exception 'BRIEFING_REQUERIDO: No se puede enviar a producción sin un Briefing adjunto.';
  end if;
  if not v_cliente.ruta_visual and not v_cliente.ruta_software then
    raise exception 'RUTA_REQUERIDA: Debe activarse al menos una ruta (Visual y/o Software).';
  end if;

  update clientes set estado = 'EN_PRODUCCION', updated_at = now() where id = p_cliente_id;
  insert into clientes_etapas_historial (cliente_id, estado, comentario_publico, set_by)
  values (p_cliente_id, 'EN_PRODUCCION', 'Tu proyecto está en producción.', auth.uid());

  if v_cliente.ruta_visual then
    perform fn_crear_tarea_flujo(v_cliente, 'estetica', 'camarografo', 'Grabación de material', v_cliente.briefing_texto);
  end if;
  if v_cliente.ruta_software then
    perform fn_crear_tarea_flujo(v_cliente, 'desarrollo', 'fullstack', 'Desarrollo de software', v_cliente.briefing_texto);
  end if;
end;
$$;

create or replace function fn_avanzar_cadena_estetica() returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_cliente clientes%rowtype;
begin
  if new.depto <> 'estetica' or new.cliente_id is null or new.estado is not distinct from old.estado then
    return new;
  end if;
  select * into v_cliente from clientes where id = new.cliente_id;
  if new.estado = 'GRABADO' then
    perform fn_crear_tarea_flujo(v_cliente, 'estetica', 'editor', 'Edición de material', new.descripcion, new.id, new.link_entregable);
  elsif new.estado = 'EDICION_LISTA' then
    perform fn_crear_tarea_flujo(v_cliente, 'estetica', 'community_manager', 'Programar publicación', new.descripcion, new.id, new.link_entregable);
  end if;
  return new;
end;
$$;

-- Pasa a supervisión cuando TODA la producción terminó (visual y software).
-- El nombre va después de trg_cadena_estetica a propósito: Postgres los corre
-- en orden alfabético y aquí ya debe existir la siguiente tarea de la cadena.
create or replace function fn_cerrar_produccion() returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if new.cliente_id is null or new.origen <> 'automatico' or new.estado is not distinct from old.estado
     or new.estado not in ('PUBLICADO', 'COMPLETADA') then
    return new;
  end if;
  if exists (
    select 1 from tareas t where t.cliente_id = new.cliente_id and t.origen = 'automatico'
      and t.estado not in ('GRABADO', 'EDICION_LISTA', 'PUBLICADO', 'COMPLETADA')
  ) then
    return new;
  end if;
  update clientes set estado = 'EN_SUPERVISION', updated_at = now()
  where id = new.cliente_id and estado = 'EN_PRODUCCION';
  if found then
    insert into clientes_etapas_historial (cliente_id, estado, comentario_publico)
    values (new.cliente_id, 'EN_SUPERVISION', 'Terminamos la producción. Estamos en la revisión final.');
  end if;
  return new;
end;
$$;
drop trigger if exists trg_cerrar_produccion on tareas;
create trigger trg_cerrar_produccion after update on tareas
  for each row execute function fn_cerrar_produccion();

-- Entrar o salir de Prospección siempre deja el semáforo y la fecha de cierre
-- en orden, sin importar desde qué pantalla se movió al cliente.
create or replace function fn_ordenar_seguimiento() returns trigger
language plpgsql set search_path = public
as $$
begin
  if old.estado = 'PROSPECTO' and new.estado <> 'PROSPECTO' then
    new.seguimiento := 'ganado';
    new.proximo_contacto := null;
    new.fecha_cierre := coalesce(new.fecha_cierre, now());
  elsif old.estado <> 'PROSPECTO' and new.estado = 'PROSPECTO' then
    new.seguimiento := 'en_proceso';
    new.fecha_cierre := null;
  end if;
  return new;
end;
$$;
drop trigger if exists trg_ordenar_seguimiento on clientes;
create trigger trg_ordenar_seguimiento before update of estado on clientes
  for each row execute function fn_ordenar_seguimiento();

-- "Avanzar" desde la ficha hace lo mismo que el botón de cada departamento:
-- ya no se puede cerrar una venta sin avisar ni producir sin brief.
create or replace function fn_cambiar_estado_cliente(
  p_cliente_id uuid, p_nuevo_estado estado_cliente, p_comentario text default null
) returns void language plpgsql security definer set search_path = public
as $$
declare
  v_direccion boolean := fn_mi_rol() in ('root', 'ceo');
  v_cliente clientes%rowtype;
begin
  select * into v_cliente from clientes where id = p_cliente_id;
  if not found then
    raise exception 'CLIENTE_NO_ENCONTRADO: Ese cliente ya no existe.';
  end if;
  if not fn_usuario_activo() or not (v_direccion or fn_es_encargado_cliente(p_cliente_id)) then
    raise exception 'SIN_PERMISO: No eres encargado de este cliente.';
  end if;
  if not v_direccion and abs(fn_orden_estado(p_nuevo_estado) - fn_orden_estado(v_cliente.estado)) > 1 then
    raise exception 'SALTO_NO_PERMITIDO: Solo puedes mover al cliente una etapa a la vez.';
  end if;
  if p_nuevo_estado = v_cliente.estado then
    return;
  end if;

  if v_cliente.estado = 'PROSPECTO' and p_nuevo_estado = 'TRANSFERIDO' then
    perform fn_convertir_prospecto(p_cliente_id);
    return;
  end if;
  -- Dirección conserva su veto: puede mover sin brief, y entonces no se crean tareas.
  if v_cliente.estado in ('TRANSFERIDO', 'EN_ANALISIS') and p_nuevo_estado = 'EN_PRODUCCION'
     and (not v_direccion or (
       (v_cliente.briefing_texto is not null or v_cliente.briefing_archivo_url is not null)
       and (v_cliente.ruta_visual or v_cliente.ruta_software)
     )) then
    perform fn_enviar_a_produccion(p_cliente_id);
    return;
  end if;

  update clientes set estado = p_nuevo_estado, updated_at = now() where id = p_cliente_id;
  insert into clientes_etapas_historial (cliente_id, estado, comentario_publico, set_by)
  values (p_cliente_id, p_nuevo_estado, coalesce(nullif(trim(p_comentario), ''), 'Tu proyecto avanzó de etapa.'), auth.uid());
end;
$$;

-- ---------------------------------------------------------------------
-- 8. Bóveda: la función también valida el rol, no solo la tabla
-- ---------------------------------------------------------------------
create or replace function fn_vault_set(
  p_cliente_id uuid, p_servicio text, p_usuario text, p_password text, p_secret text, p_notas text default null
) returns uuid as $$
declare
  v_id uuid;
begin
  if not fn_usuario_activo() or fn_mi_rol() not in ('root', 'ceo') then
    raise exception 'SIN_PERMISO: La bóveda es solo para Dirección.';
  end if;
  insert into boveda_credenciales (cliente_id, servicio, usuario, password_cifrado, notas, modificado_por)
  values (p_cliente_id, p_servicio, p_usuario, pgp_sym_encrypt(p_password, p_secret), p_notas, auth.uid())
  returning id into v_id;
  return v_id;
end;
$$ language plpgsql security definer;

create or replace function fn_vault_get(p_id uuid, p_secret text) returns text as $$
declare
  v_pass bytea;
  v_result text;
begin
  if not fn_usuario_activo() or fn_mi_rol() not in ('root', 'ceo') then
    raise exception 'SIN_PERMISO: La bóveda es solo para Dirección.';
  end if;
  select password_cifrado into v_pass from boveda_credenciales where id = p_id;
  v_result := pgp_sym_decrypt(v_pass, p_secret);
  insert into audit_trail (usuario_id, accion, objeto, objeto_id)
  values (auth.uid(), 'VIEW_VAULT', 'boveda_credenciales', p_id::text);
  return v_result;
end;
$$ language plpgsql security definer;

-- ---------------------------------------------------------------------
-- 9. Prospección: registrar contacto e importar bases
-- ---------------------------------------------------------------------
create or replace function fn_registrar_contacto(
  p_cliente_id uuid, p_resultado text, p_canal text default 'llamada', p_nota text default null, p_proximo date default null
) returns void language plpgsql security definer set search_path = public
as $$
declare
  v_rol user_role := fn_mi_rol();
  v_final boolean := p_resultado in ('ganado', 'no_interesado', 'ya_no_contesto');
begin
  if v_rol not in ('root', 'ceo', 'vendedor') or not fn_puede_ver_cliente(p_cliente_id) then
    raise exception 'SIN_PERMISO: Este prospecto lo lleva otra persona.';
  end if;

  update clientes
  set seguimiento = case when p_resultado = 'ganado' then seguimiento else p_resultado end,
      -- El primer vendedor que lo contacta se queda con él.
      vendedor_id = coalesce(vendedor_id, case when v_rol = 'vendedor' then auth.uid() end),
      intentos = intentos + case when p_resultado = 'pendiente' then 0 else 1 end,
      ultimo_contacto_at = case when p_resultado = 'pendiente' then ultimo_contacto_at else now() end,
      proximo_contacto = case when v_final then null else p_proximo end,
      updated_at = now()
  where id = p_cliente_id and estado = 'PROSPECTO';
  if not found then
    raise exception 'YA_CONVERTIDO: Este prospecto ya es cliente.';
  end if;

  insert into prospeccion_contactos (cliente_id, autor_id, resultado, canal, nota, proximo_contacto)
  values (p_cliente_id, auth.uid(), p_resultado, p_canal, nullif(trim(p_nota), ''), case when v_final then null else p_proximo end);

  if p_resultado = 'ganado' then
    perform fn_convertir_prospecto(p_cliente_id);
  end if;
end;
$$;

-- Recibe una lista de negocios; omite los que ya existen con el mismo nombre
-- y avisa (sin bloquear) cuando otro negocio tiene el mismo teléfono.
create or replace function fn_importar_prospectos(p_filas jsonb)
returns table (nuevos int, repetidos int) language plpgsql security definer set search_path = public
as $$
declare
  f jsonb;
  v_nombre text;
  v_tel text;
  v_giro uuid;
  v_id uuid;
  v_nuevos int := 0;
  v_repetidos int := 0;
begin
  if not fn_usuario_activo() or fn_mi_rol() not in ('root', 'ceo', 'vendedor') then
    raise exception 'SIN_PERMISO: Solo Ventas o Dirección importan prospectos.';
  end if;
  if jsonb_typeof(p_filas) is distinct from 'array' or jsonb_array_length(p_filas) > 2000 then
    raise exception 'Importa hasta 2,000 negocios a la vez.';
  end if;

  for f in select * from jsonb_array_elements(p_filas) loop
    v_nombre := left(trim(coalesce(f->>'empresa', '')), 200);
    continue when v_nombre = '';
    if exists (select 1 from clientes where lower(trim(nombre_empresa)) = lower(v_nombre)) then
      v_repetidos := v_repetidos + 1;
      continue;
    end if;

    v_giro := null;
    if coalesce(trim(f->>'giro'), '') <> '' then
      select id into v_giro from giros_industria where lower(nombre) = lower(trim(f->>'giro'));
      if v_giro is null then
        insert into giros_industria (nombre) values (left(trim(f->>'giro'), 80)) returning id into v_giro;
      end if;
    end if;

    v_tel := left(trim(coalesce(f->>'telefono', '')), 40);
    insert into clientes (
      nombre_empresa, nombre_contacto, telefono, email, giro_id, necesidad_detectada, notas_internas, zona, direccion,
      prioridad, seguimiento, origen_base, fuente_lead
    ) values (
      v_nombre,
      coalesce(nullif(trim(f->>'contacto'), ''), 'Por identificar'),
      v_tel,
      nullif(trim(f->>'email'), ''),
      v_giro,
      coalesce(nullif(trim(f->>'necesidad'), ''), 'Por identificar'),
      nullif(trim(f->>'notas'), ''),
      nullif(trim(f->>'zona'), ''),
      nullif(trim(f->>'direccion'), ''),
      case when f->>'prioridad' in ('alta', 'media', 'baja') then f->>'prioridad' else 'media' end,
      case when f->>'seguimiento' in ('pendiente', 'no_contesto', 'contesto', 'en_proceso', 'no_interesado', 'ya_no_contesto')
        then f->>'seguimiento' else 'pendiente' end,
      nullif(trim(f->>'origen'), ''),
      'otro'
    ) returning id into v_id;
    v_nuevos := v_nuevos + 1;

    if length(regexp_replace(v_tel, '\D', '', 'g')) >= 10 then
      insert into clientes_duplicados_alertas (cliente_nuevo_id, cliente_existente_id, motivo)
      select v_id, c.id, 'Teléfono coincide' from clientes c
      where c.id <> v_id
        and right(regexp_replace(c.telefono, '\D', '', 'g'), 10) = right(regexp_replace(v_tel, '\D', '', 'g'), 10);
    end if;
  end loop;
  return query select v_nuevos, v_repetidos;
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array[
    'fn_resumen_clientes()', 'fn_resumen_prospeccion()', 'fn_convertir_prospecto(uuid)', 'fn_enviar_a_produccion(uuid)',
    'fn_cambiar_estado_cliente(uuid, estado_cliente, text)',
    'fn_vault_set(uuid, text, text, text, text, text)', 'fn_vault_get(uuid, text)',
    'fn_registrar_contacto(uuid, text, text, text, date)', 'fn_importar_prospectos(jsonb)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
