-- Clone W.Vetro v1: fórmulas aprendidas dos orçamentos W.Vetro já importados no Atlas.
-- Aditiva: cria tabelas e funções novas. Não altera tabela, política, orçamento ou fluxo existente.
-- Tudo nasce como rascunho. Preço sugerido vem do W.Vetro e fica pendente até o Master validar.
-- Leitura: master e acesso_total da mesma empresa. Gravação: somente pelas rotas do servidor (Master).
-- Rollback: drop table public.clone_wvetro_componentes, public.clone_wvetro_tipologias;
--           drop function public.clone_wvetro_amostras(uuid, text), public.clone_wvetro_disponiveis(uuid);

create table if not exists public.clone_wvetro_tipologias (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  wvetro_codigo text not null check (char_length(btrim(wvetro_codigo)) between 1 and 120),
  nome text not null default '' check (char_length(nome) <= 400),
  linha text not null default '' check (char_length(linha) <= 160),
  amostras integer not null default 0,
  acerto_perfis numeric(5,1),
  acerto_vidros numeric(5,1),
  acerto_acessorios numeric(5,1),
  status text not null default 'rascunho' check (status in ('rascunho', 'validada')),
  aprendido_em timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (empresa_id, wvetro_codigo)
);

create table if not exists public.clone_wvetro_componentes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  tipologia_id uuid not null references public.clone_wvetro_tipologias(id) on delete cascade,
  categoria text not null check (categoria in ('perfil', 'vidro', 'acessorio')),
  chave text not null check (char_length(chave) <= 400),
  codigo text not null default '',
  nome text not null default '',
  posicao text not null default '',
  corte text not null default '',
  regra jsonb not null default '{}'::jsonb check (jsonb_typeof(regra) = 'object'),
  presenca numeric(5,1) not null default 100,
  amostras integer not null default 0,
  acertos integer not null default 0,
  preco_sugerido numeric(14,4),
  preco_unidade text not null default '',
  preco_validado numeric(14,4),
  preco_status text not null default 'pendente' check (preco_status in ('pendente', 'validado')),
  preco_validado_por uuid references public.usuarios(id) on delete set null,
  preco_validado_em timestamptz,
  ordem integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tipologia_id, chave)
);
create index if not exists clone_wvetro_componentes_tipologia_idx on public.clone_wvetro_componentes(tipologia_id, categoria, ordem);
create index if not exists clone_wvetro_componentes_empresa_idx on public.clone_wvetro_componentes(empresa_id);

alter table public.clone_wvetro_tipologias enable row level security;
alter table public.clone_wvetro_componentes enable row level security;

create policy clone_wvetro_tipologias_select on public.clone_wvetro_tipologias for select to authenticated
  using (empresa_id = (select private.current_empresa_id()) and ((select private.is_master_atlas()) or (select private.is_acesso_total_atlas())));
create policy clone_wvetro_componentes_select on public.clone_wvetro_componentes for select to authenticated
  using (empresa_id = (select private.current_empresa_id()) and ((select private.is_master_atlas()) or (select private.is_acesso_total_atlas())));

grant select on public.clone_wvetro_tipologias, public.clone_wvetro_componentes to authenticated;
revoke all on public.clone_wvetro_tipologias, public.clone_wvetro_componentes from anon;

create trigger trg_atlas_auditoria after insert or update or delete on public.clone_wvetro_tipologias
  for each row execute function private.atlas_auditar();
create trigger trg_atlas_auditoria after insert or update or delete on public.clone_wvetro_componentes
  for each row execute function private.atlas_auditar();

-- Amostras: itens de orçamento importados do W.Vetro (última versão de cada item), com medida e composição.
create or replace function public.clone_wvetro_amostras(p_empresa uuid, p_codigo text)
returns table (item_id text, orcamento_id uuid, largura numeric, altura numeric, quantidade numeric, nome text, linha text, composicao jsonb)
language sql stable set search_path to '' as $$
  select distinct on (i->>'id')
    i->>'id',
    p.orcamento_id,
    (i->>'largura_mm')::numeric,
    (i->>'altura_mm')::numeric,
    case when coalesce(i->>'quantidade','') ~ '^[0-9]+(\.[0-9]+)?$' and (i->>'quantidade')::numeric > 0 then (i->>'quantidade')::numeric else 1 end,
    coalesce(i->'wvetro_item'->>'Nome', ''),
    coalesce(i->'wvetro_item'->>'Linha', ''),
    i->'wvetro_composicao'
  from public.pacotes_tecnicos p
  cross join lateral jsonb_array_elements(case when jsonb_typeof(p.snapshot_itens) = 'array' then p.snapshot_itens else '[]'::jsonb end) i
  where p.empresa_id = p_empresa
    and i->'wvetro_item'->>'Codigo' = p_codigo
    and coalesce(i->>'largura_mm','') ~ '^[0-9]+(\.[0-9]+)?$'
    and coalesce(i->>'altura_mm','') ~ '^[0-9]+(\.[0-9]+)?$'
    and jsonb_typeof(i->'wvetro_composicao') = 'object'
  order by i->>'id', p.updated_at desc
$$;

-- Tipologias W.Vetro disponíveis para aprender, com a quantidade de itens já orçados.
create or replace function public.clone_wvetro_disponiveis(p_empresa uuid)
returns table (codigo text, nome text, linha text, itens bigint)
language sql stable set search_path to '' as $$
  with it as (
    select distinct on (i->>'id') i
    from public.pacotes_tecnicos p
    cross join lateral jsonb_array_elements(case when jsonb_typeof(p.snapshot_itens) = 'array' then p.snapshot_itens else '[]'::jsonb end) i
    where p.empresa_id = p_empresa and i ? 'wvetro_item' and jsonb_typeof(i->'wvetro_composicao') = 'object'
    order by i->>'id', p.updated_at desc
  )
  select i->'wvetro_item'->>'Codigo', max(i->'wvetro_item'->>'Nome'), max(i->'wvetro_item'->>'Linha'), count(*)
  from it where coalesce(i->'wvetro_item'->>'Codigo','') <> ''
  group by 1 order by 4 desc
$$;

revoke execute on function public.clone_wvetro_amostras(uuid, text) from public, anon, authenticated;
revoke execute on function public.clone_wvetro_disponiveis(uuid) from public, anon, authenticated;
grant execute on function public.clone_wvetro_amostras(uuid, text) to service_role;
grant execute on function public.clone_wvetro_disponiveis(uuid) to service_role;
