begin;
set local lock_timeout='1s';
create table public.atlas_chat_fotos_perfil(
 empresa_id uuid not null, usuario_id uuid not null, foto text,
 updated_at timestamptz not null default now(),
 primary key(empresa_id,usuario_id),
 check(foto is null or (length(foto)<=100000 and foto like 'data:image/jpeg;base64,/%'))
);
alter table public.atlas_chat_fotos_perfil enable row level security;
revoke all on public.atlas_chat_fotos_perfil from public,anon,authenticated;
grant select,insert,update on public.atlas_chat_fotos_perfil to service_role;
commit;