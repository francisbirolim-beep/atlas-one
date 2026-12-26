-- Atendimento: prioridade, adiar, equipes, macros e filtros salvos. Tudo novo e vazio; a tela atual do WhatsApp não muda.
-- Acesso só pelas rotas do servidor: RLS ligada, sem políticas.
create table if not exists public.atendimento_equipes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 2 and 60),
  descricao text check (descricao is null or char_length(descricao) <= 200),
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index if not exists atendimento_equipes_nome_uq on public.atendimento_equipes (empresa_id, lower(btrim(nome))) where ativo;
create table if not exists public.atendimento_equipe_membros (
  equipe_id uuid not null references public.atendimento_equipes(id) on delete cascade,
  usuario_id uuid not null references public.usuarios(id) on delete cascade,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  primary key (equipe_id, usuario_id)
);
create index if not exists atendimento_equipe_membros_usuario_idx on public.atendimento_equipe_membros (empresa_id, usuario_id);

alter table public.atendimento_conversas
  add column if not exists prioridade text check (prioridade in ('baixa', 'media', 'alta', 'urgente')),
  add column if not exists equipe_id uuid references public.atendimento_equipes(id) on delete set null,
  add column if not exists adiada_em timestamptz,
  add column if not exists adiada_ate timestamptz,
  add column if not exists adiada_por uuid;
create index if not exists atendimento_conversas_adiada_idx on public.atendimento_conversas (adiada_ate) where adiada_ate is not null;

create table if not exists public.atendimento_macros (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 2 and 80),
  visibilidade text not null default 'pessoal' check (visibilidade in ('pessoal', 'todos')),
  acoes jsonb not null check (jsonb_typeof(acoes) = 'array' and jsonb_array_length(acoes) between 1 and 15),
  criado_por_id uuid not null references public.usuarios(id) on delete cascade,
  criado_por_nome text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists atendimento_macros_empresa_idx on public.atendimento_macros (empresa_id);
create table if not exists public.atendimento_filtros (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  usuario_id uuid not null references public.usuarios(id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 2 and 60),
  condicoes jsonb not null check (jsonb_typeof(condicoes) = 'object'),
  created_at timestamptz not null default now()
);
create index if not exists atendimento_filtros_usuario_idx on public.atendimento_filtros (empresa_id, usuario_id);

alter table public.atendimento_equipes enable row level security;
alter table public.atendimento_equipe_membros enable row level security;
alter table public.atendimento_macros enable row level security;
alter table public.atendimento_filtros enable row level security;
revoke all on public.atendimento_equipes, public.atendimento_equipe_membros, public.atendimento_macros, public.atendimento_filtros from public, anon, authenticated;
grant select, insert, update, delete on public.atendimento_equipes, public.atendimento_equipe_membros, public.atendimento_macros, public.atendimento_filtros to service_role;

-- Relatório de contatos (sem grupos). Tempo de resposta: da primeira mensagem do cliente que ficou esperando até a resposta
-- de uma pessoa. Mensagem automática não conta como resposta.
create or replace function public.atendimento_relatorio(p_empresa uuid, p_inicio timestamptz, p_fim timestamptz, p_tz text)
returns jsonb language sql stable set search_path = '' as $f$
  with c as (
    select id from public.atendimento_conversas where empresa_id = p_empresa and whatsapp_chat_tipo is distinct from 'grupo'
  ), m as (
    select x.id, x.conversa_id, x.direcao, x.usuario_id, x.usuario_nome, x.created_at
    from public.atendimento_mensagens x join c on c.id = x.conversa_id
    where x.empresa_id = p_empresa and x.tipo <> 'reacao' and x.created_at >= p_inicio - interval '15 days' and x.created_at < p_fim
      and (x.direcao = 'entrada' or (x.payload->>'automacao' is null and x.usuario_nome is distinct from 'Mensagem automática'))
  ), o as (
    -- "bloco" junta cada mensagem do cliente com a próxima resposta da mesma conversa.
    select *, lag(direcao) over (partition by conversa_id order by created_at, id) as antes,
      count(*) filter (where direcao = 'saida') over (partition by conversa_id order by created_at desc, id desc) as bloco from m
  ), b as (
    select conversa_id, direcao, antes, created_at as inicio,
      max(created_at) filter (where direcao = 'saida') over w as resposta,
      (max(usuario_id::text) filter (where direcao = 'saida') over w)::uuid as usuario_id,
      max(usuario_nome) filter (where direcao = 'saida') over w as usuario_nome
    from o window w as (partition by conversa_id, bloco)
  ), espera as (
    select conversa_id, inicio, resposta, usuario_id, usuario_nome from b
    where direcao = 'entrada' and antes is distinct from 'entrada' and inicio >= p_inicio
  ), fim as (
    select v.usuario_id, v.usuario_nome, v.created_at, s.created_at as aberta
    from public.atendimento_eventos v join c on c.id = v.conversa_id left join public.atendimento_sessoes s on s.id = v.sessao_id
    where v.empresa_id = p_empresa and v.tipo = 'conversa_finalizada' and v.created_at >= p_inicio and v.created_at < p_fim
  ), p as (select * from m where created_at >= p_inicio)
  select jsonb_build_object(
    'conversas', (select count(distinct conversa_id) from p where direcao = 'entrada'),
    'recebidas', (select count(*) from p where direcao = 'entrada'),
    'enviadas', (select count(*) from p where direcao = 'saida'),
    'resolvidas', (select count(*) from fim),
    'sem_resposta', (select count(*) from espera where resposta is null),
    'resposta_mediana', (select percentile_cont(0.5) within group (order by extract(epoch from resposta - inicio)) from espera where resposta is not null),
    'resposta_media', (select avg(extract(epoch from resposta - inicio)) from espera where resposta is not null),
    'resolucao_mediana', (select percentile_cont(0.5) within group (order by extract(epoch from created_at - aberta)) from fim where aberta is not null),
    'dias', (select coalesce(jsonb_agg(d order by d->>'dia'), '[]') from (
      select jsonb_build_object('dia', to_char(created_at at time zone p_tz, 'YYYY-MM-DD'), 'recebidas', count(*) filter (where direcao = 'entrada'), 'enviadas', count(*) filter (where direcao = 'saida')) d
      from p group by to_char(created_at at time zone p_tz, 'YYYY-MM-DD')) q),
    'horas', (select coalesce(jsonb_agg(h), '[]') from (
      select jsonb_build_object('semana', extract(dow from created_at at time zone p_tz)::int, 'hora', extract(hour from created_at at time zone p_tz)::int, 'n', count(*)) h
      from p where direcao = 'entrada' group by extract(dow from created_at at time zone p_tz), extract(hour from created_at at time zone p_tz)) q),
    'atendentes', (select coalesce(jsonb_agg(a), '[]') from (
      select jsonb_build_object('id', k.usuario_id, 'nome', max(k.nome), 'enviadas', sum(k.env), 'respostas', sum(k.resp), 'resolvidas', sum(k.res),
        'resposta_mediana', (select percentile_cont(0.5) within group (order by extract(epoch from e.resposta - e.inicio)) from espera e where e.resposta is not null and e.usuario_id is not distinct from k.usuario_id)) a
      from (
        select usuario_id, max(usuario_nome) nome, count(*) env, 0 resp, 0 res from p where direcao = 'saida' group by usuario_id
        union all select usuario_id, max(usuario_nome), 0, count(*), 0 from espera where resposta is not null group by usuario_id
        union all select usuario_id, max(usuario_nome), 0, 0, count(*) from fim group by usuario_id
      ) k group by k.usuario_id) q)
  )
$f$;
revoke all on function public.atendimento_relatorio(uuid, timestamptz, timestamptz, text) from public, anon, authenticated;
grant execute on function public.atendimento_relatorio(uuid, timestamptz, timestamptz, text) to service_role;
