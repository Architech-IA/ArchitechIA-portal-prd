-- Solicitudes del bot de reuniones. Se aplica con psql (nunca prisma db push).
begin;
create table if not exists "BotReunion" (
  id text primary key,
  enlace text not null,
  titulo text not null,
  "programadoPara" timestamp(3) not null,
  "meetingId" text,
  estado text not null default 'PROGRAMADO',
  detalle text,
  "pedirSalir" boolean not null default false,
  latido timestamp(3),
  "entroAt" timestamp(3),
  "salioAt" timestamp(3),
  "segundosAudio" integer not null default 0,
  "tieneAudio" boolean not null default false,
  "borradorId" text unique,
  "creadoPor" text not null,
  "createdAt" timestamp(3) not null default current_timestamp,
  "updatedAt" timestamp(3) not null default current_timestamp
);
create index if not exists "BotReunion_estado_programadoPara_idx" on "BotReunion"(estado, "programadoPara");
alter table "BotReunion" owner to portal_app;
grant select on "BotReunion" to portal_backup;
commit;
