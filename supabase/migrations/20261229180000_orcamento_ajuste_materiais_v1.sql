-- Ajuste de materiais no orçamento: tamanho e tipo do vidro, desfazer, e o padrão que cada empresa deixa por tipologia.
-- A receita técnica compartilhada não muda: o padrão da empresa entra por cima dela, só nos orçamentos dela.
-- Volta: voltar o deployment. A coluna e a tabela podem ficar; sem o código novo ninguém as lê.
alter table public.orcamento_item_componentes_overrides add column if not exists dados jsonb not null default '{}'::jsonb;

create table if not exists public.orcamento_componentes_padrao (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null default private.current_empresa_id() references public.empresas(id) on delete cascade,
  tipologia_id uuid not null references public.tipologias(id) on delete cascade,
  componente_tipo text not null check (componente_tipo in ('perfil', 'acessorio')),
  acao text not null check (acao in ('adicionar', 'remover', 'substituir')),
  codigo_origem text,
  codigo_destino text,
  produto_destino_id uuid references public.produtos(id) on delete set null,
  descricao_destino text,
  quantidade_override numeric check (quantidade_override is null or quantidade_override > 0),
  comprimento_override_mm numeric check (comprimento_override_mm is null or comprimento_override_mm > 0),
  dados jsonb not null default '{}'::jsonb,
  justificativa text not null check (char_length(btrim(justificativa)) >= 3),
  ativo boolean not null default true,
  criado_por_id uuid references public.usuarios(id) on delete set null,
  criado_por_nome text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (acao = 'adicionar' or codigo_origem is not null),
  check (acao = 'remover' or codigo_destino is not null)
);
create index if not exists orcamento_componentes_padrao_uso_idx on public.orcamento_componentes_padrao (empresa_id, tipologia_id) where ativo;
alter table public.orcamento_componentes_padrao enable row level security;
revoke all on public.orcamento_componentes_padrao from public, anon, authenticated;
grant select on public.orcamento_componentes_padrao to authenticated;
grant insert (tipologia_id, componente_tipo, acao, codigo_origem, codigo_destino, produto_destino_id, descricao_destino, quantidade_override, comprimento_override_mm, dados, justificativa, criado_por_id, criado_por_nome) on public.orcamento_componentes_padrao to authenticated;
grant update (ativo, updated_at) on public.orcamento_componentes_padrao to authenticated;
grant select, insert, update, delete on public.orcamento_componentes_padrao to service_role;
drop policy if exists padrao_ver on public.orcamento_componentes_padrao;
create policy padrao_ver on public.orcamento_componentes_padrao for select to authenticated using (empresa_id = (select private.current_empresa_id()));
drop policy if exists teste_prazo on public.orcamento_componentes_padrao;
create policy teste_prazo on public.orcamento_componentes_padrao as restrictive for all to authenticated using ((select private.teste_libera('orcamento_componentes_padrao')));
-- Quem valida preço é quem pode deixar um padrão para os próximos orçamentos.
drop policy if exists padrao_criar on public.orcamento_componentes_padrao;
create policy padrao_criar on public.orcamento_componentes_padrao for insert to authenticated with check (empresa_id = (select private.current_empresa_id()) and (select public.pode_validar_preco_v1()));
drop policy if exists padrao_desligar on public.orcamento_componentes_padrao;
create policy padrao_desligar on public.orcamento_componentes_padrao for update to authenticated using (empresa_id = (select private.current_empresa_id()) and (select public.pode_validar_preco_v1())) with check (empresa_id = (select private.current_empresa_id()));

-- A revisão do orçamento leva junto os ajustes completos. O resto da função fica igual.
do $$ declare d text; begin
  d := pg_get_functiondef('public.criar_revisao_orcamento(uuid,text,text,uuid,text)'::regprocedure);
  if position('escopo,dados,justificativa' in d) > 0 then return; end if;
  if (length(d) - length(replace(d, 'comprimento_override_mm,escopo,justificativa', ''))) <> 2 * length('comprimento_override_mm,escopo,justificativa') then raise exception 'criar_revisao_orcamento mudou: conferir antes de aplicar'; end if;
  execute replace(d, 'comprimento_override_mm,escopo,justificativa', 'comprimento_override_mm,escopo,dados,justificativa');
end $$;

-- Quilo do alumínio por cor: ajuste só deste orçamento, e o adicional que cada empresa pratica em cada cor.
-- A lista de cores é compartilhada; o valor da empresa entra por cima só para ela.
alter table public.orcamentos add column if not exists precos_kg jsonb not null default '{}'::jsonb;
create table if not exists public.cores_adicional_empresa (
  empresa_id uuid not null default private.current_empresa_id() references public.empresas(id) on delete cascade,
  cor_id uuid not null references public.cores(id) on delete cascade,
  adicional_kg numeric not null check (adicional_kg between -1000 and 5000),
  atualizado_por_nome text,
  updated_at timestamptz not null default now(),
  primary key (empresa_id, cor_id)
);
alter table public.cores_adicional_empresa enable row level security;
revoke all on public.cores_adicional_empresa from public, anon, authenticated;
grant select on public.cores_adicional_empresa to authenticated;
grant insert (cor_id, adicional_kg, atualizado_por_nome, updated_at) on public.cores_adicional_empresa to authenticated;
grant update (adicional_kg, atualizado_por_nome, updated_at) on public.cores_adicional_empresa to authenticated;
grant select, insert, update, delete on public.cores_adicional_empresa to service_role;
drop policy if exists teste_prazo on public.cores_adicional_empresa;
create policy teste_prazo on public.cores_adicional_empresa as restrictive for all to authenticated using ((select private.teste_libera('cores_adicional_empresa')));
drop policy if exists cor_ver on public.cores_adicional_empresa;
create policy cor_ver on public.cores_adicional_empresa for select to authenticated using (empresa_id = (select private.current_empresa_id()));
drop policy if exists cor_criar on public.cores_adicional_empresa;
create policy cor_criar on public.cores_adicional_empresa for insert to authenticated with check (empresa_id = (select private.current_empresa_id()) and (select public.pode_validar_preco_v1()));
drop policy if exists cor_mudar on public.cores_adicional_empresa;
create policy cor_mudar on public.cores_adicional_empresa for update to authenticated using (empresa_id = (select private.current_empresa_id()) and (select public.pode_validar_preco_v1())) with check (empresa_id = (select private.current_empresa_id()));
