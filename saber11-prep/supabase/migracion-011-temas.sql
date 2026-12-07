-- Migración 011: temas y subtemas (práctica por tema), fichas de glosario.
-- La taxonomía (content/temas.json) se siembra desde la app; aquí solo las columnas y la tabla de fichas.
-- Ejecutar en Supabase → SQL Editor. Es idempotente.

alter table preguntas add column if not exists subtema_id text;           -- null = sin clasificar
create index if not exists preguntas_subtema on preguntas (subtema_id);

alter table intentos add column if not exists subtema_id text, add column if not exists tema_id text,
  add column if not exists orden_opciones text[];                          -- orden en que el estudiante vio las opciones (barajado)
create index if not exists intentos_estudiante_subtema on intentos (estudiante_id, subtema_id);

create table if not exists fichas (                                        -- glosario: una ficha por tema y por subtema
  id text primary key,                                                     -- igual al id del tema o del subtema
  nivel text not null check (nivel in ('tema','subtema')),
  que_es text, para_que text,
  formulas jsonb default '[]', ejemplo jsonb, errores_comunes jsonb default '[]',
  estado text not null default 'borrador' check (estado in ('borrador','publicada')),
  editada_por uuid, actualizado timestamptz default now()
);
alter table fichas enable row level security;
drop policy if exists fichas_leer on fichas;
create policy fichas_leer on fichas for select using (auth.role() = 'authenticated');
drop policy if exists fichas_escribir on fichas;
create policy fichas_escribir on fichas for all using (rol_actual() in ('docente','admin')) with check (rol_actual() in ('docente','admin'));
