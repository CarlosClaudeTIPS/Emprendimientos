-- =====================================================================
--  MI CURSO dentro de la app Saber 11: esquema "curso" en el MISMO proyecto Supabase del ICFES.
--  Ejecutar una vez en el SQL Editor y luego exponer el esquema "curso" en
--  Project Settings → API → Exposed schemas (la app lo consulta con supabase.schema('curso')).
--  Un solo login: la RPC sesion_desde_auth() crea la sesión de Mi curso a partir de auth.uid():
--  el grupo del ICFES es el curso (mismo id) y cada estudiante del grupo es un estudiante del curso (mismo id).
--  REGLA DE ORO: aquí NO se guarda ninguna nota de estudiantes.
-- =====================================================================
create extension if not exists pgcrypto with schema extensions;
create schema if not exists curso;
set search_path = curso, public, extensions;

-- =====================================================================
--  MI CURSO - Esquema de base de datos (Supabase / Postgres)
--  Multi-colegio: colegio -> curso -> materia -> estudiante
--  REGLA DE ORO: aqui NO se guarda ninguna nota de estudiantes.
--  Las notas viven solo en el localStorage del celular de cada uno.
-- =====================================================================


-- ---------- Estructura institucional ----------
create table colegios (
  id          uuid primary key default gen_random_uuid(),
  nombre      text not null,
  ciudad      text default 'Bogotá',
  creado_en   timestamptz default now()
);

create table docentes (
  id            uuid primary key default gen_random_uuid(),
  colegio_id    uuid not null references colegios(id) on delete cascade,
  nombre        text not null,
  usuario       text not null unique,           -- para el login del docente
  clave_hash    text not null,                  -- hash de la contraseña (nunca texto plano)
  creado_en     timestamptz default now()
);

create table cursos (
  id            uuid primary key default gen_random_uuid(),
  colegio_id    uuid not null references colegios(id) on delete cascade,
  docente_id    uuid references docentes(id) on delete set null,  -- director de grupo
  nombre        text not null,                  -- "1001", "Décimo A"
  grado         smallint not null check (grado between 6 and 11),
  anio          smallint not null,              -- 2027
  -- Configuracion que administra el docente (una fila por curso)
  tope_semanal        smallint not null default 4 check (tope_semanal between 1 and 5),
  tope_icfes_semanal  smallint not null default 4,
  top_n_tabla         smallint not null default 3,
  meta_colectiva      integer  not null default 0,
  tema_doble_id       uuid,                     -- tema ICFES con puntos dobles (se enlaza abajo)
  equivalencia_puntos jsonb    not null default '{}'::jsonb, -- {"1":1,"5":3} puntos->nota, solo docente
  creado_en     timestamptz default now()
);

-- Plantillas de materias por grado, reutilizables por otros docentes
create table plantillas_materias (
  id        uuid primary key default gen_random_uuid(),
  colegio_id uuid references colegios(id) on delete cascade,  -- null = plantilla general
  grado     smallint not null check (grado between 6 and 11),
  nombre    text not null,
  orden     smallint default 0
);

create table materias (
  id        uuid primary key default gen_random_uuid(),
  curso_id  uuid not null references cursos(id) on delete cascade,
  nombre    text not null,
  color     text default '#1d4ed8',
  orden     smallint default 0,
  unique (curso_id, nombre)
);

-- ---------- Personas ----------
create table estudiantes (
  id          uuid primary key default gen_random_uuid(),
  curso_id    uuid not null references cursos(id) on delete cascade,
  nombre      text not null,                    -- unico dato personal
  pin_hash    text,                             -- null = aun no ha creado su PIN
  pin_salt    text,
  activo      boolean not null default true,
  creado_en   timestamptz default now()
);

create table acudientes (
  id             uuid primary key default gen_random_uuid(),
  estudiante_id  uuid not null references estudiantes(id) on delete cascade,
  alias          text not null default 'Acudiente',   -- "Mamá de ...", sin datos personales
  pin_hash       text,
  pin_salt       text,
  creado_en      timestamptz default now()
);

-- Monitores de la semana (3 por semana, rota)
create table monitores (
  id             uuid primary key default gen_random_uuid(),
  curso_id       uuid not null references cursos(id) on delete cascade,
  estudiante_id  uuid not null references estudiantes(id) on delete cascade,
  semana         date not null,                 -- lunes de esa semana
  unique (curso_id, estudiante_id, semana)
);

-- ---------- Tareas y evaluaciones ----------
create table tareas (
  id              uuid primary key default gen_random_uuid(),
  curso_id        uuid not null references cursos(id) on delete cascade,
  materia_id      uuid not null references materias(id) on delete cascade,
  descripcion     text not null,
  fecha_entrega   date not null,
  publicada_por   uuid references estudiantes(id) on delete set null, -- null si la publico el docente
  publicada_en    timestamptz not null default now(),
  validada        boolean not null default false,  -- true con 3 confirmaciones
  eliminada       boolean not null default false,  -- el docente la puede quitar
  -- anti-duplicado: una sola tarea por materia y fecha
  unique (materia_id, fecha_entrega)
);

create table confirmaciones_tarea (
  id             uuid primary key default gen_random_uuid(),
  tarea_id       uuid not null references tareas(id) on delete cascade,
  estudiante_id  uuid not null references estudiantes(id) on delete cascade,
  valor          text not null check (valor in ('confirmo','no_es_cierto')),
  creado_en      timestamptz default now(),
  unique (tarea_id, estudiante_id)              -- un voto por estudiante
);

create table evaluaciones (                     -- calendario: quices, evaluaciones, entregas
  id            uuid primary key default gen_random_uuid(),
  curso_id      uuid not null references cursos(id) on delete cascade,
  materia_id    uuid references materias(id) on delete cascade,
  tipo          text not null check (tipo in ('quiz','evaluacion','entrega','otro')),
  titulo        text not null,
  fecha         date not null,
  publicada_por uuid references estudiantes(id) on delete set null,
  validada      boolean not null default false,
  creado_en     timestamptz default now()
);

-- ---------- Puntos ----------
-- Catalogo administrable: que acciones dan punto, cuanto valen, si se ven
create table acciones_punto (
  id         uuid primary key default gen_random_uuid(),
  curso_id   uuid not null references cursos(id) on delete cascade,
  clave      text not null,                     -- 'tarea','icfes','quiz_calc','participacion','mision','pomodoro','insignia'
  nombre     text not null,
  valor      smallint not null default 1 check (valor > 0),   -- no hay negativos
  visible    boolean not null default true,     -- participacion destacada: oculta por defecto
  activa     boolean not null default true,
  unique (curso_id, clave)
);

create table puntos (
  id             uuid primary key default gen_random_uuid(),
  estudiante_id  uuid not null references estudiantes(id) on delete cascade,
  accion_id      uuid not null references acciones_punto(id),
  valor          smallint not null check (valor > 0),          -- siempre positivo
  motivo         text not null,                                -- "avisaste la tarea de Español"
  referencia_id  uuid,                                         -- tarea, bloque, etc.
  fecha          timestamptz not null default now()
);
create index on puntos (estudiante_id, fecha);

create table insignias (
  id             uuid primary key default gen_random_uuid(),
  estudiante_id  uuid not null references estudiantes(id) on delete cascade,
  clave          text not null,                 -- 'sin_tarde_mes','bloques_semana','subio_puesto'
  nombre         text not null,
  otorgada_en    timestamptz default now(),
  unique (estudiante_id, clave, otorgada_en)
);

-- ---------- ICFES (capa desacoplada: la fuente puede cambiar) ----------
create table banco_preguntas (
  id                uuid primary key default gen_random_uuid(),
  colegio_id        uuid references colegios(id) on delete cascade,  -- null = banco compartido
  area              text not null,              -- 'Matemáticas','Lectura crítica',...
  tema              text not null,
  subtema           text,
  enunciado         text not null,
  opciones          jsonb not null,             -- ["...","...","...","..."]  (sin letras: se barajan al mostrar)
  respuesta_correcta smallint not null,         -- indice 0-3 en `opciones`
  explicacion       text,
  dificultad        smallint not null default 2 check (dificultad between 1 and 3),
  fuente            text default 'docente',     -- para la futura plataforma Saber 11
  activa            boolean not null default true
);
create index on banco_preguntas (area, tema);

create table bloques_icfes (
  id             uuid primary key default gen_random_uuid(),
  estudiante_id  uuid not null references estudiantes(id) on delete cascade,
  area           text not null,
  tema           text,
  preguntas      jsonb not null,                -- [{pregunta_id, orden_opciones:[2,0,3,1], respuesta:int|null}]
  aciertos       smallint,
  terminado_en   timestamptz,
  es_repaso      boolean not null default false,
  creado_en      timestamptz default now()
);

create table misiones (
  id          uuid primary key default gen_random_uuid(),
  curso_id    uuid not null references cursos(id) on delete cascade,
  semana      date not null,
  descripcion text not null,
  area        text,
  meta        smallint not null default 3,
  puntos      smallint not null default 1
);

alter table cursos add constraint cursos_tema_doble_fk
  foreign key (tema_doble_id) references misiones(id) on delete set null;

-- ---------- Comunicacion y herramientas de clase ----------
create table avisos (
  id         uuid primary key default gen_random_uuid(),
  curso_id   uuid not null references cursos(id) on delete cascade,
  titulo     text not null,
  cuerpo     text,
  fijado     boolean not null default false,
  creado_en  timestamptz default now()
);

create table dudas (                            -- anonimas: NO guarda estudiante_id
  id           uuid primary key default gen_random_uuid(),
  curso_id     uuid not null references cursos(id) on delete cascade,
  materia_id   uuid references materias(id) on delete set null,
  texto        text not null,
  respuesta    text,
  creado_en    timestamptz default now()
);

create table encuestas_clase (                  -- termometro: solo conteo agregado
  id          uuid primary key default gen_random_uuid(),
  curso_id    uuid not null references cursos(id) on delete cascade,
  materia_id  uuid references materias(id) on delete set null,
  tema        text not null,
  claro       integer not null default 0,
  mas_o_menos integer not null default 0,
  no_claro    integer not null default 0,
  abierta     boolean not null default true,
  creado_en   timestamptz default now()
);

create table apuntes (
  id             uuid primary key default gen_random_uuid(),
  curso_id       uuid not null references cursos(id) on delete cascade,
  materia_id     uuid references materias(id) on delete set null,
  estudiante_id  uuid references estudiantes(id) on delete set null,
  fecha          date not null,
  imagen_url     text not null,                 -- en Supabase Storage (bucket "apuntes")
  nota           text,
  creado_en      timestamptz default now()
);

create table pomodoros (
  id             uuid primary key default gen_random_uuid(),
  estudiante_id  uuid not null references estudiantes(id) on delete cascade,
  plan           text not null,                     -- que iba a hacer (lo escribe ANTES de arrancar)
  resultado      text not null,                     -- que hizo (lo escribe al terminar; sin esto no hay punto)
  imagen_url     text,                              -- foto opcional del cuaderno
  salidas        int  not null default 0,           -- veces que salio de la app durante el bloque
  completado_en  timestamptz not null default now()
);

-- Sesiones propias (no usamos Supabase Auth por correo: login es nombre + PIN)
create table sesiones (
  token          uuid primary key default gen_random_uuid(),
  rol            text not null check (rol in ('estudiante','docente','acudiente')),
  persona_id     uuid not null,
  curso_id       uuid references cursos(id) on delete cascade,
  expira_en      timestamptz not null default now() + interval '30 days'
);

-- ---------- Vistas utiles ----------
create view puntos_por_estudiante as
  select e.id as estudiante_id, e.curso_id, e.nombre, coalesce(sum(p.valor),0)::int as total
  from estudiantes e left join puntos p on p.estudiante_id = e.id
  where e.activo group by e.id;

-- Puntos de la semana actual (para el tope)
create view puntos_semana as
  select estudiante_id, sum(valor)::int as total
  from puntos
  where fecha >= date_trunc('week', now())
  group by estudiante_id;

-- =====================================================================
--  RLS: la app usa la anon key; toda escritura sensible pasa por RPC
--  (funciones SECURITY DEFINER) que validan el token de `sesiones`.
--  Por eso aqui se activa RLS en todo y se exponen solo lecturas seguras.
-- =====================================================================
do $$ declare t text;
begin
  for t in select tablename from pg_tables where schemaname='curso' loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- Lectura publica minima para el login: solo nombres de estudiantes por curso.
create policy "nombres_para_login" on estudiantes for select using (activo);
create policy "cursos_lectura" on cursos for select using (true);
create policy "materias_lectura" on materias for select using (true);
create policy "avisos_lectura" on avisos for select using (true);
create policy "tareas_lectura" on tareas for select using (not eliminada);

-- Lo demas (crear PIN, iniciar sesion, publicar tarea, otorgar puntos)
-- va en supabase/funciones.sql como RPC.

-- ---------- Fase 2: lecturas publicas del muro ----------
create policy "confirmaciones_lectura" on confirmaciones_tarea for select using (true);
create policy "monitores_lectura" on monitores for select using (true);
create policy "puntos_lectura" on puntos for select using (true);
create policy "acciones_lectura" on acciones_punto for select using (activa);

-- ---------- Fase 3: plantillas de materias por grado ----------
create policy "plantillas_lectura" on plantillas_materias for select using (true);
insert into plantillas_materias(grado, nombre, orden)
select g, n, o from (values
  (6,'Matemáticas',1),(6,'Español',2),(6,'Inglés',3),(6,'Ciencias Naturales',4),(6,'Ciencias Sociales',5),(6,'Tecnología e Informática',6),(6,'Educación Física',7),(6,'Artes',8),(6,'Ética y Valores',9),(6,'Religión',10),
  (7,'Matemáticas',1),(7,'Español',2),(7,'Inglés',3),(7,'Ciencias Naturales',4),(7,'Ciencias Sociales',5),(7,'Tecnología e Informática',6),(7,'Educación Física',7),(7,'Artes',8),(7,'Ética y Valores',9),(7,'Religión',10),
  (8,'Matemáticas',1),(8,'Español',2),(8,'Inglés',3),(8,'Ciencias Naturales',4),(8,'Ciencias Sociales',5),(8,'Tecnología e Informática',6),(8,'Educación Física',7),(8,'Artes',8),(8,'Ética y Valores',9),(8,'Religión',10),
  (9,'Matemáticas',1),(9,'Español',2),(9,'Inglés',3),(9,'Ciencias Naturales',4),(9,'Ciencias Sociales',5),(9,'Tecnología e Informática',6),(9,'Educación Física',7),(9,'Artes',8),(9,'Ética y Valores',9),(9,'Religión',10),(9,'Economía y Política',11),
  (10,'Matemáticas',1),(10,'Español',2),(10,'Inglés',3),(10,'Física',4),(10,'Química',5),(10,'Ciencias Sociales',6),(10,'Filosofía',7),(10,'Tecnología e Informática',8),(10,'Educación Física',9),(10,'Artes',10),(10,'Ética y Valores',11),(10,'Religión',12),(10,'Economía y Política',13),
  (11,'Matemáticas',1),(11,'Español',2),(11,'Inglés',3),(11,'Física',4),(11,'Química',5),(11,'Ciencias Sociales',6),(11,'Filosofía',7),(11,'Tecnología e Informática',8),(11,'Educación Física',9),(11,'Artes',10),(11,'Ética y Valores',11),(11,'Religión',12),(11,'Economía y Política',13)
) v(g,n,o);

-- ---------- Fase 4: tabla, insignias, push ----------
alter table estudiantes add column if not exists ultimo_puesto smallint;   -- para la insignia "subio de puesto"
create table if not exists suscripciones_push (
  id            uuid primary key default gen_random_uuid(),
  curso_id      uuid not null references cursos(id) on delete cascade,
  rol           text not null,
  persona_id    uuid not null,
  endpoint      text not null unique,
  claves        jsonb not null,                 -- {p256dh, auth}
  creado_en     timestamptz default now()
);
alter table suscripciones_push enable row level security;
create policy "insignias_lectura" on insignias for select using (true);

-- ---------- Fase 5: ICFES ----------
-- El tema con puntos dobles es un texto (area, tema o subtema), no una mision.
alter table cursos drop constraint if exists cursos_tema_doble_fk;
alter table cursos drop column if exists tema_doble_id;
alter table cursos add column if not exists tema_doble text;
alter table misiones add column if not exists otorgada_a uuid[] not null default '{}';  -- estudiantes que ya recibieron el punto
create policy "preguntas_lectura" on banco_preguntas for select using (activa);
create policy "misiones_lectura" on misiones for select using (true);
create policy "bloques_lectura" on bloques_icfes for select using (true);

-- ---------- Fase 6: calendario, acudientes, dudas, termometro, apuntes, temporizador ----------
create table if not exists confirmaciones_evaluacion (
  id             uuid primary key default gen_random_uuid(),
  evaluacion_id  uuid not null references evaluaciones(id) on delete cascade,
  estudiante_id  uuid not null references estudiantes(id) on delete cascade,
  valor          text not null check (valor in ('confirmo','no_es_cierto')),
  creado_en      timestamptz default now(),
  unique (evaluacion_id, estudiante_id)
);
alter table confirmaciones_evaluacion enable row level security;
alter table evaluaciones add column if not exists eliminada boolean not null default false;
create policy "evaluaciones_lectura" on evaluaciones for select using (not eliminada);
create policy "conf_eval_lectura" on confirmaciones_evaluacion for select using (true);
create policy "dudas_lectura" on dudas for select using (true);             -- no tienen estudiante_id: son anonimas
create policy "encuestas_lectura" on encuestas_clase for select using (true);
create policy "apuntes_lectura" on apuntes for select using (true);
create policy "acudientes_lectura" on acudientes for select using (true);  -- solo alias y estudiante_id
-- Storage: crea un bucket PUBLICO llamado "apuntes" en Supabase > Storage y agrega la politica
--   insert para anon:  create policy "apuntes_subir" on storage.objects for insert to anon with check (bucket_id = 'apuntes');


-- ---------- Storage: fotos de apuntes y de bloques de estudio ----------
insert into storage.buckets (id, name, public) values ('apuntes', 'apuntes', true) on conflict (id) do nothing;
drop policy if exists "apuntes_subir" on storage.objects;
drop policy if exists "apuntes_ver" on storage.objects;
create policy "apuntes_subir" on storage.objects for insert to anon, authenticated with check (bucket_id = 'apuntes');
create policy "apuntes_ver" on storage.objects for select to anon, authenticated using (bucket_id = 'apuntes');

-- =====================================================================
--  FUNCIONES (RPC)
-- =====================================================================
-- Funciones RPC (SECURITY DEFINER). El hash del PIN se hace EN EL SERVIDOR
-- con pgcrypto (bcrypt), asi el PIN nunca viaja ni se guarda en texto plano
-- mas alla de la llamada cifrada por HTTPS.

-- Crear PIN en el primer ingreso. Devuelve token de sesion.
create or replace function crear_pin(p_estudiante uuid, p_pin text)
returns uuid language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_token uuid; v_curso uuid;
begin
  if p_pin !~ '^\d{4}$' then raise exception 'El PIN debe tener 4 dígitos'; end if;
  if p_pin in ('0000','1111','2222','3333','4444','5555','6666','7777','8888','9999',
               '1234','4321','2345','3456','4567','5678','6789','9876','8765','7654','6543','5432') then
    raise exception 'Ese PIN es muy fácil de adivinar';
  end if;
  update estudiantes set pin_hash = crypt(p_pin, gen_salt('bf'))
   where id = p_estudiante and pin_hash is null and activo
   returning curso_id into v_curso;
  if v_curso is null then raise exception 'Este estudiante ya tiene PIN o no existe'; end if;
  insert into sesiones(rol, persona_id, curso_id) values ('estudiante', p_estudiante, v_curso)
    returning token into v_token;
  return v_token;
end $$;

-- Iniciar sesion con nombre (id) + PIN.
create or replace function iniciar_sesion(p_estudiante uuid, p_pin text)
returns uuid language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_token uuid; v_curso uuid;
begin
  select curso_id into v_curso from estudiantes
   where id = p_estudiante and activo and pin_hash is not null and pin_hash = crypt(p_pin, pin_hash);
  if v_curso is null then raise exception 'Nombre o PIN incorrecto'; end if;
  insert into sesiones(rol, persona_id, curso_id) values ('estudiante', p_estudiante, v_curso)
    returning token into v_token;
  return v_token;
end $$;

-- El docente resetea un PIN (queda en null: el estudiante lo crea de nuevo).
create or replace function resetear_pin(p_token uuid, p_estudiante uuid)
returns void language plpgsql security definer set search_path = curso, public, extensions as $$
begin
  if not exists (select 1 from sesiones where token = p_token and rol = 'docente' and expira_en > now()) then
    raise exception 'Solo el docente puede resetear un PIN';
  end if;
  update estudiantes set pin_hash = null where id = p_estudiante;
  delete from sesiones where persona_id = p_estudiante;
end $$;

-- Login del docente.
create or replace function iniciar_sesion_docente(p_usuario text, p_clave text)
returns uuid language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_token uuid; v_id uuid;
begin
  select id into v_id from docentes where usuario = p_usuario and clave_hash <> '' and clave_hash = crypt(p_clave, clave_hash);
  if v_id is null then raise exception 'Usuario o contraseña incorrectos'; end if;
  insert into sesiones(rol, persona_id) values ('docente', v_id) returning token into v_token;
  return v_token;
end $$;

-- Quien soy (la app lo llama al abrir para restaurar la sesion guardada).
create or replace function quien_soy(p_token uuid)
returns table (rol text, persona_id uuid, curso_id uuid, nombre text)
language sql security definer set search_path = curso, public, extensions as $$
  select s.rol, s.persona_id, s.curso_id,
         coalesce(e.nombre, d.nombre, a.alias)
  from sesiones s
  left join estudiantes e on s.rol='estudiante' and e.id = s.persona_id
  left join docentes d    on s.rol='docente'    and d.id = s.persona_id
  left join acudientes a  on s.rol='acudiente'  and a.id = s.persona_id
  where s.token = p_token and s.expira_en > now();
$$;

-- Punto del mini-quiz de la calculadora (1 por dia, respeta tope semanal).
create or replace function punto_quiz_calculadora(p_token uuid)
returns boolean language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_est uuid; v_curso uuid; v_accion uuid; v_valor smallint; v_tope smallint; v_semana int;
begin
  select persona_id, curso_id into v_est, v_curso from sesiones
   where token = p_token and rol = 'estudiante' and expira_en > now();
  if v_est is null then raise exception 'Sesión inválida'; end if;
  select id, valor into v_accion, v_valor from acciones_punto where curso_id = v_curso and clave = 'quiz_calc' and activa;
  if v_accion is null then return false; end if;
  if exists (select 1 from puntos where estudiante_id = v_est and accion_id = v_accion and fecha::date = current_date) then
    return false;  -- ya gano hoy
  end if;
  select tope_semanal into v_tope from cursos where id = v_curso;
  select coalesce(total,0) into v_semana from puntos_semana where estudiante_id = v_est;
  if coalesce(v_semana,0) + v_valor > v_tope then return false; end if;
  insert into puntos(estudiante_id, accion_id, valor, motivo)
    values (v_est, v_accion, v_valor, 'acertaste el mini-quiz de porcentajes');
  return true;
end $$;


-- =====================================================================
--  FASE 2: muro de tareas
-- =====================================================================

-- Otorga un punto respetando el tope semanal del curso. Devuelve true si lo dio.
create or replace function _dar_punto(p_est uuid, p_curso uuid, p_clave text, p_motivo text, p_ref uuid)
returns boolean language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_accion uuid; v_valor smallint; v_tope smallint; v_semana int;
begin
  select id, valor into v_accion, v_valor from acciones_punto where curso_id = p_curso and clave = p_clave and activa;
  if v_accion is null then return false; end if;
  select tope_semanal into v_tope from cursos where id = p_curso;
  select coalesce(total,0) into v_semana from puntos_semana where estudiante_id = p_est;
  if coalesce(v_semana,0) + v_valor > v_tope then return false; end if;
  insert into puntos(estudiante_id, accion_id, valor, motivo, referencia_id) values (p_est, v_accion, v_valor, p_motivo, p_ref);
  return true;
end $$;

-- Publicar tarea. p_dejada_hoy: el punto solo va si avisa el mismo dia en que la dejaron.
create or replace function publicar_tarea(p_token uuid, p_materia uuid, p_descripcion text, p_fecha date, p_dejada_hoy boolean default true)
returns jsonb language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_est uuid; v_curso uuid; v_rol text; v_id uuid; v_punto boolean := false; v_mat text;
begin
  select persona_id, curso_id, rol into v_est, v_curso, v_rol from sesiones where token = p_token and expira_en > now();
  if v_curso is null then raise exception 'Sesión inválida'; end if;
  if p_fecha < current_date then raise exception 'La fecha de entrega ya pasó'; end if;
  if exists (select 1 from tareas where materia_id = p_materia and fecha_entrega = p_fecha and not eliminada) then
    raise exception 'Ya hay una tarea de esa materia para ese día. Confírmala en vez de publicar otra.';
  end if;
  insert into tareas(curso_id, materia_id, descripcion, fecha_entrega, publicada_por)
    values (v_curso, p_materia, trim(p_descripcion), p_fecha, case when v_rol='estudiante' then v_est end)
    returning id into v_id;
  if v_rol = 'estudiante' and p_dejada_hoy then
    select nombre into v_mat from materias where id = p_materia;
    v_punto := _dar_punto(v_est, v_curso, 'tarea', 'avisaste la tarea de ' || v_mat, v_id);
  end if;
  return jsonb_build_object('id', v_id, 'punto', v_punto);
end $$;

-- Votar: 'confirmo' o 'no_es_cierto'. Un voto por estudiante; se puede cambiar.
-- Un monitor de la semana vale por 2. Con 3 se valida automaticamente.
create or replace function votar_tarea(p_token uuid, p_tarea uuid, p_valor text)
returns void language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_est uuid; v_autor uuid; v_conf int;
begin
  select persona_id into v_est from sesiones where token = p_token and rol='estudiante' and expira_en > now();
  if v_est is null then raise exception 'Sesión inválida'; end if;
  select publicada_por into v_autor from tareas where id = p_tarea;
  if v_autor = v_est then raise exception 'No puedes confirmar tu propia tarea'; end if;
  insert into confirmaciones_tarea(tarea_id, estudiante_id, valor) values (p_tarea, v_est, p_valor)
    on conflict (tarea_id, estudiante_id) do update set valor = excluded.valor, creado_en = now();
  select coalesce(sum(case when exists (select 1 from monitores m where m.estudiante_id = c.estudiante_id and m.semana = date_trunc('week', now())::date) then 2 else 1 end),0)
    into v_conf from confirmaciones_tarea c where c.tarea_id = p_tarea and c.valor = 'confirmo';
  update tareas set validada = (v_conf >= 3) where id = p_tarea;
end $$;

-- El docente designa los 3 monitores de la semana actual.
create or replace function designar_monitores(p_token uuid, p_curso uuid, p_estudiantes uuid[])
returns void language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_semana date := date_trunc('week', now())::date;
begin
  if not exists (select 1 from sesiones where token = p_token and rol = 'docente' and expira_en > now()) then
    raise exception 'Solo el docente designa monitores';
  end if;
  if array_length(p_estudiantes,1) > 3 then raise exception 'Máximo 3 monitores'; end if;
  delete from monitores where curso_id = p_curso and semana = v_semana;
  insert into monitores(curso_id, estudiante_id, semana) select p_curso, unnest(p_estudiantes), v_semana;
end $$;

-- El docente corrige o elimina una tarea (vista previa del panel de la fase 3).
create or replace function eliminar_tarea(p_token uuid, p_tarea uuid)
returns void language plpgsql security definer set search_path = curso, public, extensions as $$
begin
  if not exists (select 1 from sesiones where token = p_token and rol = 'docente' and expira_en > now()) then
    raise exception 'Solo el docente elimina tareas';
  end if;
  update tareas set eliminada = true where id = p_tarea;
end $$;


-- =====================================================================
--  FASE 3: panel del docente. Todas exigen token de docente.
-- =====================================================================
create or replace function _exigir_docente(p_token uuid) returns uuid language plpgsql set search_path = curso, public, extensions as $$
declare v uuid;
begin
  select persona_id into v from sesiones where token = p_token and rol = 'docente' and expira_en > now();
  if v is null then raise exception 'Solo el docente puede hacer esto'; end if;
  return v;
end $$;

create or replace function dar_participacion(p_token uuid, p_estudiante uuid, p_motivo text)
returns void language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_curso uuid; v_accion uuid; v_valor smallint;
begin
  perform _exigir_docente(p_token);
  select curso_id into v_curso from estudiantes where id = p_estudiante;
  select id, valor into v_accion, v_valor from acciones_punto where curso_id = v_curso and clave = 'participacion';
  if v_accion is null then raise exception 'No existe la acción participación en el catálogo'; end if;
  -- La participacion destacada la decide el docente: no aplica el tope semanal.
  insert into puntos(estudiante_id, accion_id, valor, motivo) values (p_estudiante, v_accion, v_valor, coalesce(nullif(trim(p_motivo),''), 'participación destacada'));
end $$;

create or replace function guardar_accion(p_token uuid, p_curso uuid, p_id uuid, p_clave text, p_nombre text, p_valor smallint, p_visible boolean, p_activa boolean)
returns uuid language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_id uuid;
begin
  perform _exigir_docente(p_token);
  if p_id is null then
    insert into acciones_punto(curso_id, clave, nombre, valor, visible, activa) values (p_curso, p_clave, p_nombre, p_valor, p_visible, p_activa) returning id into v_id;
  else
    update acciones_punto set nombre = p_nombre, valor = p_valor, visible = p_visible, activa = p_activa where id = p_id and curso_id = p_curso returning id into v_id;
  end if;
  return v_id;
end $$;

create or replace function agregar_estudiante(p_token uuid, p_curso uuid, p_nombre text)
returns uuid language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_id uuid;
begin
  perform _exigir_docente(p_token);
  select id into v_id from estudiantes where curso_id = p_curso and nombre = trim(p_nombre) limit 1;
  if v_id is not null then update estudiantes set activo = true where id = v_id;
  else insert into estudiantes(curso_id, nombre) values (p_curso, trim(p_nombre)) returning id into v_id; end if;
  return v_id;
end $$;

create or replace function desactivar_estudiante(p_token uuid, p_estudiante uuid)
returns void language plpgsql security definer set search_path = curso, public, extensions as $$
begin
  perform _exigir_docente(p_token);
  update estudiantes set activo = false where id = p_estudiante;
  delete from sesiones where persona_id = p_estudiante;
end $$;

create or replace function editar_tarea(p_token uuid, p_tarea uuid, p_descripcion text, p_fecha date)
returns void language plpgsql security definer set search_path = curso, public, extensions as $$
begin
  perform _exigir_docente(p_token);
  update tareas set descripcion = trim(p_descripcion), fecha_entrega = p_fecha where id = p_tarea;
end $$;

create or replace function publicar_aviso(p_token uuid, p_curso uuid, p_titulo text, p_cuerpo text, p_fijado boolean)
returns uuid language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_id uuid;
begin
  perform _exigir_docente(p_token);
  insert into avisos(curso_id, titulo, cuerpo, fijado) values (p_curso, trim(p_titulo), p_cuerpo, p_fijado) returning id into v_id;
  return v_id;
end $$;

create or replace function fijar_aviso(p_token uuid, p_aviso uuid, p_fijado boolean)
returns void language plpgsql security definer set search_path = curso, public, extensions as $$
begin perform _exigir_docente(p_token); update avisos set fijado = p_fijado where id = p_aviso; end $$;

create or replace function eliminar_aviso(p_token uuid, p_aviso uuid)
returns void language plpgsql security definer set search_path = curso, public, extensions as $$
begin perform _exigir_docente(p_token); delete from avisos where id = p_aviso; end $$;

create or replace function guardar_config(p_token uuid, p_curso uuid, p_cfg jsonb)
returns void language plpgsql security definer set search_path = curso, public, extensions as $$
begin
  perform _exigir_docente(p_token);
  update cursos set
    tope_semanal = coalesce((p_cfg->>'tope_semanal')::smallint, tope_semanal),
    tope_icfes_semanal = coalesce((p_cfg->>'tope_icfes_semanal')::smallint, tope_icfes_semanal),
    top_n_tabla = coalesce((p_cfg->>'top_n_tabla')::smallint, top_n_tabla),
    meta_colectiva = coalesce((p_cfg->>'meta_colectiva')::int, meta_colectiva),
    equivalencia_puntos = coalesce(p_cfg->'equivalencia_puntos', equivalencia_puntos)
  where id = p_curso;
end $$;

create or replace function agregar_materia(p_token uuid, p_curso uuid, p_nombre text)
returns uuid language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_id uuid;
begin
  perform _exigir_docente(p_token);
  insert into materias(curso_id, nombre, orden) values (p_curso, trim(p_nombre), (select coalesce(max(orden),0)+1 from materias where curso_id = p_curso))
    on conflict (curso_id, nombre) do update set nombre = excluded.nombre returning id into v_id;
  return v_id;
end $$;

create or replace function eliminar_materia(p_token uuid, p_materia uuid)
returns void language plpgsql security definer set search_path = curso, public, extensions as $$
begin perform _exigir_docente(p_token); delete from materias where id = p_materia; end $$;

create or replace function aplicar_plantilla(p_token uuid, p_curso uuid, p_grado smallint)
returns int language plpgsql security definer set search_path = curso, public, extensions as $$
declare n int;
begin
  perform _exigir_docente(p_token);
  insert into materias(curso_id, nombre, orden)
    select p_curso, nombre, orden from plantillas_materias where grado = p_grado and colegio_id is null
    on conflict (curso_id, nombre) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Lectura agregada para el panel: puntos por estudiante (incluye inactivos = false)
create or replace function puntos_por_estudiante_rpc(p_curso uuid)
returns table (estudiante_id uuid, nombre text, total int)
language sql security definer set search_path = curso, public, extensions as $$
  select e.id, e.nombre, coalesce(sum(p.valor),0)::int from estudiantes e
  left join puntos p on p.estudiante_id = e.id
  where e.curso_id = p_curso and e.activo group by e.id order by e.nombre;
$$;


-- =====================================================================
--  FASE 4: tabla de posiciones, insignias, meta colectiva, push
-- =====================================================================

-- Devuelve SOLO el Top N del curso y el puesto propio (nunca la lista completa).
create or replace function tabla_posiciones(p_curso uuid, p_token uuid default null)
returns jsonb language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_n smallint; v_meta int; v_yo uuid; v_top jsonb; v_mio jsonb; v_total int;
begin
  select top_n_tabla, meta_colectiva into v_n, v_meta from cursos where id = p_curso;
  if p_token is not null then
    select persona_id into v_yo from sesiones where token = p_token and rol = 'estudiante' and expira_en > now();
  end if;
  with r as (
    select e.id, e.nombre, coalesce(sum(p.valor),0)::int as total
    from estudiantes e left join puntos p on p.estudiante_id = e.id
    where e.curso_id = p_curso and e.activo group by e.id
  ), rk as (
    select id, nombre, total, rank() over (order by total desc)::int as puesto from r
  )
  select jsonb_agg(jsonb_build_object('estudiante_id', id, 'nombre', nombre, 'total', total, 'puesto', puesto) order by puesto, nombre)
    into v_top from (select * from rk where total > 0 order by puesto, nombre limit v_n) t;  -- nadie con 0: no se ve quien va de ultimo
  select coalesce(sum(p.valor),0) into v_total from puntos p join estudiantes e on e.id = p.estudiante_id where e.curso_id = p_curso and e.activo;  -- la CTE r no sobrevive a la sentencia anterior
  if v_yo is not null then
    with r as (
      select e.id, coalesce(sum(p.valor),0)::int as total
      from estudiantes e left join puntos p on p.estudiante_id = e.id
      where e.curso_id = p_curso and e.activo group by e.id
    ), rk as (select id, total, rank() over (order by total desc)::int as puesto from r)
    select jsonb_build_object('puesto', puesto, 'total', total) into v_mio from rk where id = v_yo;
  end if;
  return jsonb_build_object('top', coalesce(v_top, '[]'::jsonb), 'mio', v_mio, 'totalCurso', v_total, 'meta', v_meta);
end $$;

-- Revisa y otorga insignias al estudiante de la sesion. Devuelve las nuevas.
create or replace function revisar_insignias(p_token uuid)
returns text[] language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_est uuid; v_curso uuid; v_total int; v_val int; v_conf int; v_ant smallint; v_act int; v_nuevas text[] := '{}'; c text;
  v_claves text[]; v_nombres text[];
begin
  select persona_id, curso_id into v_est, v_curso from sesiones where token = p_token and rol = 'estudiante' and expira_en > now();
  if v_est is null then return v_nuevas; end if;
  select coalesce(sum(valor),0) into v_total from puntos where estudiante_id = v_est;
  select count(*) into v_val from tareas where publicada_por = v_est and validada and not eliminada;
  select count(*) into v_conf from confirmaciones_tarea where estudiante_id = v_est and valor = 'confirmo';
  select ultimo_puesto into v_ant from estudiantes where id = v_est;
  with r as (select e.id, coalesce(sum(p.valor),0) as total from estudiantes e left join puntos p on p.estudiante_id = e.id where e.curso_id = v_curso and e.activo group by e.id)
  select puesto into v_act from (select id, rank() over (order by total desc) as puesto from r) q where id = v_est;
  update estudiantes set ultimo_puesto = v_act where id = v_est;

  v_claves := '{}'; v_nombres := '{}';
  if v_total >= 1 then v_claves := v_claves || 'primer_punto'; v_nombres := v_nombres || 'Primer punto'; end if;
  if v_total >= 5 then v_claves := v_claves || 'cinco_puntos'; v_nombres := v_nombres || 'Cinco en la bolsa'; end if;
  if v_total >= 10 then v_claves := v_claves || 'diez_puntos'; v_nombres := v_nombres || 'Doble dígito'; end if;
  if v_val >= 3 then v_claves := v_claves || 'avisador'; v_nombres := v_nombres || 'Avisador'; end if;
  if v_conf >= 10 then v_claves := v_claves || 'confirmador'; v_nombres := v_nombres || 'Ojo de halcón'; end if;
  if v_ant is not null and v_act < v_ant then v_claves := v_claves || 'subio_puesto'; v_nombres := v_nombres || 'En ascenso'; end if;

  for i in 1..coalesce(array_length(v_claves,1),0) loop
    c := v_claves[i];
    if not exists (select 1 from insignias where estudiante_id = v_est and clave = c) then
      insert into insignias(estudiante_id, clave, nombre) values (v_est, c, v_nombres[i]);
      v_nuevas := v_nuevas || c;
    end if;
  end loop;
  return v_nuevas;
end $$;

create or replace function guardar_suscripcion(p_token uuid, p_endpoint text, p_claves jsonb)
returns void language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_rol text; v_id uuid; v_curso uuid;
begin
  select rol, persona_id, curso_id into v_rol, v_id, v_curso from sesiones where token = p_token and expira_en > now();
  if v_id is null then raise exception 'Sesión inválida'; end if;
  insert into suscripciones_push(curso_id, rol, persona_id, endpoint, claves) values (v_curso, v_rol, v_id, p_endpoint, p_claves)
    on conflict (endpoint) do update set claves = excluded.claves, persona_id = excluded.persona_id, curso_id = excluded.curso_id;
end $$;

create or replace function borrar_suscripcion(p_endpoint text)
returns void language sql security definer set search_path = curso, public, extensions as $$ delete from suscripciones_push where endpoint = p_endpoint; $$;


-- =====================================================================
--  FASE 5: bloques ICFES
-- =====================================================================
-- Punto ICFES con su propio tope semanal (tope_icfes_semanal) y valor (1 o 2 si tema doble).
create or replace function terminar_bloque(p_token uuid, p_area text, p_tema text, p_preguntas jsonb, p_aciertos smallint, p_es_repaso boolean, p_valor smallint)
returns jsonb language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_est uuid; v_curso uuid; v_id uuid; v_accion uuid; v_tope smallint; v_semana int; v_punto boolean := false; v_total smallint;
begin
  select persona_id, curso_id into v_est, v_curso from sesiones where token = p_token and rol = 'estudiante' and expira_en > now();
  if v_est is null then raise exception 'Sesión inválida'; end if;
  v_total := jsonb_array_length(p_preguntas);
  insert into bloques_icfes(estudiante_id, area, tema, preguntas, aciertos, terminado_en, es_repaso)
    values (v_est, p_area, p_tema, p_preguntas, p_aciertos, now(), p_es_repaso) returning id into v_id;
  if v_total >= 5 and p_aciertos::numeric / v_total >= 0.7 then
    select id into v_accion from acciones_punto where curso_id = v_curso and clave = 'icfes' and activa;
    select tope_icfes_semanal into v_tope from cursos where id = v_curso;
    select coalesce(sum(valor),0) into v_semana from puntos where estudiante_id = v_est and accion_id = v_accion and fecha >= date_trunc('week', now());
    if v_accion is not null and v_semana + p_valor <= v_tope then
      insert into puntos(estudiante_id, accion_id, valor, motivo, referencia_id)
        values (v_est, v_accion, greatest(1, least(2, p_valor)), 'bloque ICFES de ' || p_area || ' con ' || p_aciertos || '/' || v_total || case when p_valor = 2 then ' (tema doble)' else '' end, v_id);
      v_punto := true;
    end if;
  end if;
  return jsonb_build_object('id', v_id, 'punto', v_punto);
end $$;

-- Revisa las misiones de la semana y otorga el punto extra a quien las cumplio.
create or replace function revisar_misiones(p_token uuid)
returns text[] language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_est uuid; v_curso uuid; m record; v_hechos int; v_accion uuid; v_nuevas text[] := '{}';
begin
  select persona_id, curso_id into v_est, v_curso from sesiones where token = p_token and rol = 'estudiante' and expira_en > now();
  if v_est is null then return v_nuevas; end if;
  select id into v_accion from acciones_punto where curso_id = v_curso and clave = 'mision' and activa;
  for m in select * from misiones where curso_id = v_curso and semana = date_trunc('week', now())::date and not (v_est = any(otorgada_a)) loop
    select count(*) into v_hechos from bloques_icfes where estudiante_id = v_est and terminado_en >= m.semana and terminado_en < m.semana + 7 and not es_repaso and (m.area is null or area = m.area);
    if v_hechos >= m.meta then
      update misiones set otorgada_a = otorgada_a || v_est where id = m.id;
      if v_accion is not null then
        insert into puntos(estudiante_id, accion_id, valor, motivo, referencia_id) values (v_est, v_accion, m.puntos, 'cumpliste la misión: ' || m.descripcion, m.id);
      end if;
      v_nuevas := v_nuevas || m.descripcion;
    end if;
  end loop;
  return v_nuevas;
end $$;

create or replace function guardar_mision(p_token uuid, p_curso uuid, p_descripcion text, p_area text, p_meta smallint, p_puntos smallint)
returns uuid language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_id uuid;
begin
  perform _exigir_docente(p_token);
  insert into misiones(curso_id, semana, descripcion, area, meta, puntos) values (p_curso, date_trunc('week', now())::date, trim(p_descripcion), nullif(p_area,''), p_meta, p_puntos) returning id into v_id;
  return v_id;
end $$;

create or replace function eliminar_mision(p_token uuid, p_mision uuid)
returns void language plpgsql security definer set search_path = curso, public, extensions as $$ begin perform _exigir_docente(p_token); delete from misiones where id = p_mision; end $$;

create or replace function guardar_tema_doble(p_token uuid, p_curso uuid, p_tema text)
returns void language plpgsql security definer set search_path = curso, public, extensions as $$ begin perform _exigir_docente(p_token); update cursos set tema_doble = nullif(trim(p_tema),'') where id = p_curso; end $$;

-- Importa preguntas (jsonb array con la estructura de banco_preguntas). Devuelve cuantas insertó.
create or replace function importar_preguntas(p_token uuid, p_colegio uuid, p_preguntas jsonb)
returns int language plpgsql security definer set search_path = curso, public, extensions as $$
declare n int;
begin
  perform _exigir_docente(p_token);
  insert into banco_preguntas(colegio_id, area, tema, subtema, enunciado, opciones, respuesta_correcta, explicacion, dificultad, fuente)
  select p_colegio, x.area, x.tema, x.subtema, x.enunciado, x.opciones, x.correcta, x.explicacion, coalesce(x.dificultad, 2), 'docente'
  from jsonb_to_recordset(p_preguntas) as x(area text, tema text, subtema text, enunciado text, opciones jsonb, correcta smallint, explicacion text, dificultad smallint);
  get diagnostics n = row_count;
  return n;
end $$;


-- =====================================================================
--  FASE 6
-- =====================================================================
-- Calendario: estudiantes y docente publican evaluaciones; mismo mecanismo de confirmacion.
create or replace function publicar_evaluacion(p_token uuid, p_materia uuid, p_tipo text, p_titulo text, p_fecha date)
returns uuid language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_id uuid; v_curso uuid; v_rol text; v_per uuid;
begin
  select rol, persona_id, curso_id into v_rol, v_per, v_curso from sesiones where token = p_token and expira_en > now();
  if v_curso is null or v_rol = 'acudiente' then raise exception 'Sesión inválida'; end if;
  insert into evaluaciones(curso_id, materia_id, tipo, titulo, fecha, publicada_por, validada)
    values (v_curso, p_materia, p_tipo, trim(p_titulo), p_fecha, case when v_rol='estudiante' then v_per end, v_rol = 'docente') returning id into v_id;
  return v_id;
end $$;

create or replace function votar_evaluacion(p_token uuid, p_eval uuid, p_valor text)
returns void language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_est uuid; v_conf int;
begin
  select persona_id into v_est from sesiones where token = p_token and rol='estudiante' and expira_en > now();
  if v_est is null then raise exception 'Sesión inválida'; end if;
  insert into confirmaciones_evaluacion(evaluacion_id, estudiante_id, valor) values (p_eval, v_est, p_valor)
    on conflict (evaluacion_id, estudiante_id) do update set valor = excluded.valor;
  select count(*) into v_conf from confirmaciones_evaluacion where evaluacion_id = p_eval and valor = 'confirmo';
  update evaluaciones set validada = validada or v_conf >= 3 where id = p_eval;
end $$;

create or replace function eliminar_evaluacion(p_token uuid, p_eval uuid)
returns void language plpgsql security definer set search_path = curso, public, extensions as $$ begin perform _exigir_docente(p_token); update evaluaciones set eliminada = true where id = p_eval; end $$;

-- Acudiente: el docente lo crea con un PIN inicial que le entrega en persona.
create or replace function crear_acudiente(p_token uuid, p_estudiante uuid, p_alias text, p_pin text)
returns uuid language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_id uuid;
begin
  perform _exigir_docente(p_token);
  if p_pin !~ '^\d{4}$' then raise exception 'El PIN debe tener 4 dígitos'; end if;
  insert into acudientes(estudiante_id, alias, pin_hash) values (p_estudiante, coalesce(nullif(trim(p_alias),''), 'Acudiente'), crypt(p_pin, gen_salt('bf'))) returning id into v_id;
  return v_id;
end $$;

create or replace function iniciar_sesion_acudiente(p_estudiante uuid, p_pin text)
returns uuid language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_token uuid; v_id uuid; v_curso uuid;
begin
  select a.id, e.curso_id into v_id, v_curso from acudientes a join estudiantes e on e.id = a.estudiante_id
   where a.estudiante_id = p_estudiante and a.pin_hash = crypt(p_pin, a.pin_hash) limit 1;
  if v_id is null then raise exception 'PIN incorrecto o el acudiente no está registrado'; end if;
  insert into sesiones(rol, persona_id, curso_id) values ('acudiente', v_id, v_curso) returning token into v_token;
  return v_token;
end $$;

-- A quien acompaña el acudiente de la sesion
create or replace function mi_acudido(p_token uuid)
returns table (estudiante_id uuid, nombre text) language sql security definer set search_path = curso, public, extensions as $$
  select e.id, e.nombre from sesiones s join acudientes a on a.id = s.persona_id join estudiantes e on e.id = a.estudiante_id
  where s.token = p_token and s.rol = 'acudiente' and s.expira_en > now();
$$;

-- Dudas anonimas: se exige sesion de estudiante del curso, pero NO se guarda quien pregunto.
create or replace function publicar_duda(p_token uuid, p_materia uuid, p_texto text)
returns void language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_curso uuid;
begin
  select curso_id into v_curso from sesiones where token = p_token and rol = 'estudiante' and expira_en > now();
  if v_curso is null then raise exception 'Entra con tu PIN para preguntar'; end if;
  insert into dudas(curso_id, materia_id, texto) values (v_curso, p_materia, trim(p_texto));
end $$;

create or replace function responder_duda(p_token uuid, p_duda uuid, p_respuesta text)
returns void language plpgsql security definer set search_path = curso, public, extensions as $$ begin perform _exigir_docente(p_token); update dudas set respuesta = nullif(trim(p_respuesta),'') where id = p_duda; end $$;

create or replace function eliminar_duda(p_token uuid, p_duda uuid)
returns void language plpgsql security definer set search_path = curso, public, extensions as $$ begin perform _exigir_docente(p_token); delete from dudas where id = p_duda; end $$;

-- Termometro: el docente abre; cada estudiante responde (solo se incrementa el contador).
create or replace function abrir_termometro(p_token uuid, p_curso uuid, p_materia uuid, p_tema text)
returns uuid language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_id uuid;
begin
  perform _exigir_docente(p_token);
  insert into encuestas_clase(curso_id, materia_id, tema) values (p_curso, p_materia, trim(p_tema)) returning id into v_id; return v_id;
end $$;

create or replace function responder_termometro(p_token uuid, p_encuesta uuid, p_opcion text)
returns void language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_curso uuid;
begin
  select curso_id into v_curso from sesiones where token = p_token and rol = 'estudiante' and expira_en > now();
  if v_curso is null then raise exception 'Sesión inválida'; end if;
  if not exists (select 1 from encuestas_clase where id = p_encuesta and curso_id = v_curso and abierta) then raise exception 'Esta encuesta ya cerró'; end if;
  update encuestas_clase set
    claro = claro + (p_opcion = 'claro')::int, mas_o_menos = mas_o_menos + (p_opcion = 'mas_o_menos')::int, no_claro = no_claro + (p_opcion = 'no_claro')::int
  where id = p_encuesta;
end $$;

create or replace function cerrar_termometro(p_token uuid, p_encuesta uuid)
returns void language plpgsql security definer set search_path = curso, public, extensions as $$ begin perform _exigir_docente(p_token); update encuestas_clase set abierta = false where id = p_encuesta; end $$;

-- Apuntes: la foto ya esta en Storage (bucket "apuntes"); aqui solo se registra.
create or replace function registrar_apunte(p_token uuid, p_materia uuid, p_fecha date, p_url text, p_nota text)
returns void language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_curso uuid; v_est uuid;
begin
  select curso_id, persona_id into v_curso, v_est from sesiones where token = p_token and rol = 'estudiante' and expira_en > now();
  if v_curso is null then raise exception 'Sesión inválida'; end if;
  insert into apuntes(curso_id, materia_id, estudiante_id, fecha, imagen_url, nota) values (v_curso, p_materia, v_est, p_fecha, p_url, nullif(trim(p_nota),''));
end $$;

-- Temporizador: un punto por bloque de 25 min, maximo 1 al dia, respetando el tope semanal.
-- Exige plan (antes) y resultado (despues): sin evidencia escrita no se registra ni da punto.
create or replace function pomodoro_completado(p_token uuid, p_plan text, p_resultado text, p_url text default null, p_salidas int default 0)
returns boolean language plpgsql security definer set search_path = curso, public, extensions as $$
declare v_est uuid; v_curso uuid;
begin
  select persona_id, curso_id into v_est, v_curso from sesiones where token = p_token and rol = 'estudiante' and expira_en > now();
  if v_est is null then raise exception 'Sesión inválida'; end if;
  if length(trim(p_plan)) < 10 or length(trim(p_resultado)) < 20 then raise exception 'Cuenta qué ibas a hacer y qué hiciste'; end if;
  insert into pomodoros(estudiante_id, plan, resultado, imagen_url, salidas) values (v_est, trim(p_plan), trim(p_resultado), p_url, coalesce(p_salidas, 0));
  if exists (select 1 from puntos p join acciones_punto a on a.id = p.accion_id where p.estudiante_id = v_est and a.clave = 'pomodoro' and p.fecha::date = current_date) then return false; end if;
  return _dar_punto(v_est, v_curso, 'pomodoro', 'completaste un bloque de estudio de 25 minutos', null);
end $$;

-- El docente ve los bloques de estudio con su plan, resultado, foto y salidas de la app.
create or replace function listar_bloques_estudio(p_token uuid, p_curso uuid)
returns setof json language sql security definer set search_path = curso, public, extensions as $$
  select json_build_object('id', p.id, 'estudiante_id', p.estudiante_id, 'nombre', e.nombre, 'plan', p.plan, 'resultado', p.resultado,
                           'imagen_url', p.imagen_url, 'salidas', p.salidas, 'completado_en', p.completado_en)
  from pomodoros p join estudiantes e on e.id = p.estudiante_id
  where e.curso_id = p_curso and _exigir_docente(p_token) is not null
  order by p.completado_en desc limit 100;
$$;



-- ---------- Puente con la cuenta del ICFES: un solo login ----------
-- Estudiante: su grupo del ICFES es su curso. Docente/admin: indica el grupo que abre.
-- Crea (o actualiza) colegio, curso, docente, materias, catálogo de puntos y la lista de estudiantes del grupo.
create or replace function sesion_desde_auth(p_grupo uuid default null)
returns uuid language plpgsql security definer set search_path = curso, public, extensions as $$
declare p public.perfiles%rowtype; g public.grupos%rowtype; v_colegio uuid; v_grado smallint; v_token uuid; v_nombre_colegio text;
begin
  select * into p from public.perfiles where id = auth.uid();
  if p.id is null then raise exception 'Inicia sesión en la plataforma'; end if;
  if p.rol = 'estudiante' then
    if p.grupo_id is null then raise exception 'Tu cuenta aún no está en un grupo'; end if;
    select * into g from public.grupos where id = p.grupo_id;
  else
    if p_grupo is null then raise exception 'Indica el grupo que abres'; end if;
    select * into g from public.grupos where id = p_grupo and (docente_id = p.id or p.rol in ('admin', 'revisor'));
    if g.id is null then raise exception 'Ese grupo no es tuyo'; end if;
  end if;
  v_nombre_colegio := coalesce(nullif(trim(g.colegio), ''), 'Colegio');
  select id into v_colegio from colegios where nombre = v_nombre_colegio limit 1;
  if v_colegio is null then insert into colegios(nombre) values (v_nombre_colegio) returning id into v_colegio; end if;
  v_grado := greatest(6, least(11, coalesce(nullif(substring(coalesce(nullif(g.curso, ''), g.nombre) from '\d{1,2}'), '')::int, 10)));
  insert into cursos(id, colegio_id, nombre, grado, anio) values (g.id, v_colegio, coalesce(nullif(trim(g.curso), ''), g.nombre), v_grado, extract(year from now())::smallint)
    on conflict (id) do update set nombre = excluded.nombre;
  if p.rol <> 'estudiante' then
    insert into docentes(id, colegio_id, nombre, usuario, clave_hash) values (p.id, v_colegio, p.nombre, p.usuario, '')
      on conflict (id) do update set nombre = excluded.nombre;
    update cursos set docente_id = p.id where id = g.id and docente_id is null and p.rol = 'docente';
  end if;
  if not exists (select 1 from materias where curso_id = g.id) then
    insert into materias(curso_id, nombre, orden) select g.id, nombre, orden from plantillas_materias where grado = v_grado and colegio_id is null;
  end if;
  if not exists (select 1 from acciones_punto where curso_id = g.id) then
    insert into acciones_punto(curso_id, clave, nombre, valor, visible) values
      (g.id, 'tarea', 'Avisar una tarea el mismo día', 1, true),
      (g.id, 'icfes', 'Práctica Saber 11 con 70% o más', 1, true),
      (g.id, 'quiz_calc', 'Mini-quiz de la calculadora', 1, true),
      (g.id, 'mision', 'Misión semanal cumplida', 1, true),
      (g.id, 'pomodoro', 'Bloques de estudio', 1, true),
      (g.id, 'participacion', 'Participación destacada', 1, false);
  end if;
  -- Todos los estudiantes activos del grupo, con el mismo id que su perfil del ICFES
  insert into estudiantes(id, curso_id, nombre, activo)
    select pe.id, g.id, pe.nombre, true from public.perfiles pe
    where pe.grupo_id = g.id and pe.rol = 'estudiante' and coalesce(pe.estado, 'activo') = 'activo'
      and not exists (select 1 from estudiantes e where e.id = pe.id and not e.activo)   -- retirado por el docente: se respeta
    on conflict (id) do update set nombre = excluded.nombre, curso_id = excluded.curso_id;
  if p.rol = 'estudiante' and not exists (select 1 from estudiantes where id = p.id and activo) then
    raise exception 'Tu cuenta aún no está en un grupo';
  end if;
  insert into sesiones(rol, persona_id, curso_id) values (case when p.rol = 'estudiante' then 'estudiante' else 'docente' end, p.id, g.id)
    returning token into v_token;
  return v_token;
end $$;
revoke execute on function sesion_desde_auth(uuid) from public, anon;
grant execute on function sesion_desde_auth(uuid) to authenticated;

-- ---------- Permisos del esquema para la API (PostgREST) ----------
grant usage on schema curso to anon, authenticated, service_role;
grant select on all tables in schema curso to anon, authenticated;          -- RLS decide qué filas
grant all on all tables in schema curso to service_role;
grant all on all sequences in schema curso to service_role;
grant execute on all functions in schema curso to anon, authenticated, service_role;
revoke execute on function sesion_desde_auth(uuid) from anon;
alter default privileges in schema curso grant select on tables to anon, authenticated;
alter default privileges in schema curso grant all on tables to service_role;
alter default privileges in schema curso grant execute on functions to anon, authenticated, service_role;
select 'curso: ' || count(*) || ' tablas' as resultado from pg_tables where schemaname = 'curso';
