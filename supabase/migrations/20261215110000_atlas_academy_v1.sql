-- Atlas Academy v1: trilhas de aprendizado por setor, com processos passo a passo.
-- Aditiva: cria tabelas novas e não altera nenhuma tabela, política ou fluxo existente.
-- Visibilidade:
--   master e acesso_total veem tudo (inclusive rascunhos) e editam; só o master exclui.
--   funcionario vê processos publicados; os marcados como restritos só para quem é do setor
--   (setor principal ou permissão de consulta/edição em um dos setores do Atlas ligados à trilha).

create table if not exists public.academy_setores (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 1 and 80),
  descricao text not null default '' check (char_length(descricao) <= 2000),
  setores_atlas text[] not null default '{}',
  ordem integer not null default 0,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists academy_setores_empresa_idx on public.academy_setores(empresa_id, ordem);

create table if not exists public.academy_processos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  setor_id uuid not null references public.academy_setores(id) on delete restrict,
  titulo text not null check (char_length(btrim(titulo)) between 1 and 160),
  resumo text not null default '' check (char_length(resumo) <= 4000),
  passos jsonb not null default '[]'::jsonb check (jsonb_typeof(passos) = 'array' and jsonb_array_length(passos) <= 80),
  video_url text check (video_url is null or (char_length(video_url) <= 600 and video_url ~ '^https://')),
  restrito boolean not null default false,
  status text not null default 'rascunho' check (status in ('rascunho', 'publicado')),
  ordem integer not null default 0,
  versao integer not null default 1,
  criado_por uuid references public.usuarios(id) on delete set null,
  atualizado_por uuid references public.usuarios(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists academy_processos_setor_idx on public.academy_processos(setor_id, ordem);
create index if not exists academy_processos_empresa_idx on public.academy_processos(empresa_id);

create table if not exists public.academy_progresso (
  usuario_id uuid not null references public.usuarios(id) on delete cascade,
  processo_id uuid not null references public.academy_processos(id) on delete cascade,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  concluido_em timestamptz not null default now(),
  primary key (usuario_id, processo_id)
);
create index if not exists academy_progresso_processo_idx on public.academy_progresso(processo_id);
create index if not exists academy_progresso_empresa_idx on public.academy_progresso(empresa_id);

-- O usuário logado pertence à trilha? (setor principal ou permissão em um setor do Atlas ligado a ela)
create or replace function private.academy_usuario_no_setor(p_setor_id uuid)
returns boolean language sql stable security definer set search_path to '' as $$
  select exists (
    select 1
    from public.academy_setores s
    join public.usuarios u on u.id = (select auth.uid()) and u.empresa_id = s.empresa_id
    where s.id = p_setor_id
      and (
        u.setor_principal_id = any(s.setores_atlas)
        or exists (
          select 1 from public.permissoes p
          where p.usuario_id = u.id and p.empresa_id = u.empresa_id
            and p.setor_id = any(s.setores_atlas) and p.nivel in ('consulta', 'edicao')
        )
      )
  );
$$;
revoke execute on function private.academy_usuario_no_setor(uuid) from public, anon;
grant execute on function private.academy_usuario_no_setor(uuid) to authenticated;

alter table public.academy_setores enable row level security;
alter table public.academy_processos enable row level security;
alter table public.academy_progresso enable row level security;

create policy academy_setores_select on public.academy_setores for select to authenticated
  using (empresa_id = (select private.current_empresa_id()));
create policy academy_setores_insert on public.academy_setores for insert to authenticated
  with check (empresa_id = (select private.current_empresa_id()) and ((select private.is_master_atlas()) or (select private.is_acesso_total_atlas())));
create policy academy_setores_update on public.academy_setores for update to authenticated
  using (empresa_id = (select private.current_empresa_id()) and ((select private.is_master_atlas()) or (select private.is_acesso_total_atlas())))
  with check (empresa_id = (select private.current_empresa_id()));
create policy academy_setores_delete on public.academy_setores for delete to authenticated
  using (empresa_id = (select private.current_empresa_id()) and (select private.is_master_atlas()));

create policy academy_processos_select on public.academy_processos for select to authenticated
  using (
    empresa_id = (select private.current_empresa_id())
    and (
      (select private.is_master_atlas()) or (select private.is_acesso_total_atlas())
      or (status = 'publicado' and (not restrito or private.academy_usuario_no_setor(setor_id)))
    )
  );
create policy academy_processos_insert on public.academy_processos for insert to authenticated
  with check (empresa_id = (select private.current_empresa_id()) and ((select private.is_master_atlas()) or (select private.is_acesso_total_atlas())));
create policy academy_processos_update on public.academy_processos for update to authenticated
  using (empresa_id = (select private.current_empresa_id()) and ((select private.is_master_atlas()) or (select private.is_acesso_total_atlas())))
  with check (empresa_id = (select private.current_empresa_id()));
create policy academy_processos_delete on public.academy_processos for delete to authenticated
  using (empresa_id = (select private.current_empresa_id()) and (select private.is_master_atlas()));

-- Progresso: cada um marca o seu; master e gestor acompanham a equipe.
create policy academy_progresso_select on public.academy_progresso for select to authenticated
  using (
    empresa_id = (select private.current_empresa_id())
    and (usuario_id = (select auth.uid()) or (select private.is_master_atlas()) or (select private.is_acesso_total_atlas()))
  );
create policy academy_progresso_insert on public.academy_progresso for insert to authenticated
  with check (
    usuario_id = (select auth.uid()) and empresa_id = (select private.current_empresa_id())
    and exists (select 1 from public.academy_processos p where p.id = processo_id)
  );
create policy academy_progresso_delete on public.academy_progresso for delete to authenticated
  using (usuario_id = (select auth.uid()) and empresa_id = (select private.current_empresa_id()));

grant select, insert, update, delete on public.academy_setores, public.academy_processos to authenticated;
grant select, insert, delete on public.academy_progresso to authenticated;
revoke all on public.academy_setores, public.academy_processos, public.academy_progresso from anon;

-- Histórico de alterações (atlas_auditoria) para o conteúdo da Academy.
create trigger trg_atlas_auditoria after insert or update or delete on public.academy_setores
  for each row execute function private.atlas_auditar();
create trigger trg_atlas_auditoria after insert or update or delete on public.academy_processos
  for each row execute function private.atlas_auditar();

-- Trilhas iniciais e dois processos de exemplo (rascunho: só master/gestor veem até publicar).
insert into public.academy_setores (empresa_id, nome, descricao, setores_atlas, ordem)
select e.id, v.nome, v.descricao, v.setores, v.ordem
from public.empresas e
cross join (values
  ('Comercial', 'Atendimento, orçamentos, vendas e Cliente 360.', array['crm','orcamentos','venda-balcao','representantes','contratos','comissoes'], 10),
  ('Financeiro', 'Contas a pagar e receber, caixa e recebimentos.', array['financeiro','recebimento-vendas','caixa-balcao','relatorios-balcao','fiscal'], 20),
  ('RH', 'Pessoas, holerites e adiantamentos.', array['rh'], 30),
  ('Estoque e Compras', 'Pedidos de compra, recebimento, conferência e estoque.', array['estoque','compras','recebimento','compras-perfis','compras-acessorios','compras-vidros','compras-outros'], 40),
  ('Produção', 'Medição final, separação de materiais e fabricação.', array['producao','medida-final-msdwtt9y','medicao','mee','engenharia-projeto','instalacao'], 50)
) as v(nome, descricao, setores, ordem)
where not exists (select 1 from public.academy_setores s where s.empresa_id = e.id);

insert into public.academy_processos (empresa_id, setor_id, titulo, resumo, passos, ordem)
select s.empresa_id, s.id, v.titulo, v.resumo, v.passos::jsonb, v.ordem
from public.academy_setores s
cross join (values
  ('Como fazer um pedido de orçamento',
   'Do atendimento ao pedido de orçamento, usando o cadastro do cliente no Cliente 360.',
   '[{"titulo":"Abrir o Atlas e ir em Clientes (Cliente 360)","descricao":"No menu, abra Comercial › Clientes.","responsavel":"Vendedor"},{"titulo":"Procurar o cliente","descricao":"Pesquise pelo nome, telefone ou documento.","responsavel":"Vendedor","decisao":"O cliente já está cadastrado?","sim":"Use o mesmo cadastro. Não crie outro.","nao":"Cadastre o cliente no Cliente 360 antes de seguir."},{"titulo":"Abrir o pedido de orçamento","descricao":"A partir do cliente, abra um novo pedido de orçamento.","responsavel":"Vendedor"},{"titulo":"Lançar os itens","descricao":"Informe as peças, medidas, linha, cor e observações.","responsavel":"Vendedor"},{"titulo":"Revisar e salvar","descricao":"Confira os dados com o cliente e salve o orçamento.","responsavel":"Vendedor"}]',
   10),
  ('Processo de venda',
   'O que fazer depois que o cliente fecha a venda.',
   '[{"titulo":"Venda fechada","descricao":"O cliente aprovou o orçamento.","responsavel":"Vendedor"},{"titulo":"Completar o cadastro do cliente","descricao":"Preencha todos os dados do cliente no Cliente 360.","responsavel":"Vendedor"},{"titulo":"Confirmar a venda no Atlas","descricao":"Mova o orçamento para Vendido e conclua a confirmação da venda.","responsavel":"Vendedor"},{"titulo":"Imprimir a lista de corte","descricao":"Imprima a lista de corte e deixe pronta.","responsavel":"Comercial"},{"titulo":"Deixar pronto para conferência","descricao":"Separe a documentação para a conferência do projeto.","responsavel":"Comercial"}]',
   20)
) as v(titulo, resumo, passos, ordem)
where s.nome = 'Comercial'
  and not exists (select 1 from public.academy_processos p where p.setor_id = s.id);
