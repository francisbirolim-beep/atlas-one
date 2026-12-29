-- Grupos do WhatsApp sem "aceitar atendimento": cada pessoa tem as próprias mensagens não lidas.
-- Volta: drop function public.atlas_grupos_nao_lidas(uuid, uuid, uuid[]); drop table public.atendimento_leituras.
create table if not exists public.atendimento_leituras (
  conversa_id uuid not null references public.atendimento_conversas(id) on delete cascade,
  usuario_id uuid not null references public.usuarios(id) on delete cascade,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  lida_em timestamptz not null default now(),
  primary key (conversa_id, usuario_id)
);
create index if not exists atendimento_leituras_usuario_idx on public.atendimento_leituras (usuario_id);
alter table public.atendimento_leituras enable row level security;
revoke all on public.atendimento_leituras from public, anon, authenticated;
grant select, insert, update, delete on public.atendimento_leituras to service_role;

-- Quem nunca abriu o grupo começa contando os últimos 3 dias, para não estrear com centenas.
create or replace function public.atlas_grupos_nao_lidas(p_empresa uuid, p_usuario uuid, p_conversas uuid[]) returns table (conversa_id uuid, nao_lidas int) language sql stable security definer set search_path = '' as $f$
  select c.id, (select count(*)::int from (select 1 from public.atendimento_mensagens m
      where m.conversa_id = c.id and m.direcao = 'entrada' and m.tipo not in ('reacao', 'sistema') and m.created_at > coalesce(l.lida_em, now() - interval '3 days') limit 100) x)
  from public.atendimento_conversas c left join public.atendimento_leituras l on l.conversa_id = c.id and l.usuario_id = p_usuario
  where c.empresa_id = p_empresa and c.whatsapp_chat_tipo = 'grupo' and c.id = any (p_conversas);
$f$;
revoke all on function public.atlas_grupos_nao_lidas(uuid, uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.atlas_grupos_nao_lidas(uuid, uuid, uuid[]) to service_role;
