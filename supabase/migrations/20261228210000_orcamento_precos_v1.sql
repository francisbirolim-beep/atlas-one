-- Preço de acessório e de vidro no orçamento (Francis, 28/12/2026): provisório ou definitivo, com data da última atualização.
-- Definitivo atualiza a tabela de preço. Só o Master valida; outros usuários dependem de liberação nominal
-- (Cadastros 360, Precificação, "Validar preço"). Preço provisório deixa o orçamento seguir e trava só a confirmação da venda.
-- Rollback: drop trigger trg_00_preco_provisorio_trava_venda em vendas_obras trg_produtos_custo_data em produtos, trg_compra_atualiza_preco em estoque_movimentos e
-- trg_00_catalogo_custo_autorizado em catalogo_custos_tecnicos, drop das funções criadas aqui (as colunas novas podem ficar: ninguém depende delas), apagar a regra 'permitir' do montante_lateral_movel de ordem 19
-- e a 'padrao' do arremate de ordem 15, e restaurar regras, opções da roldana e acessórios da receita pelos backups abaixo.

create table if not exists backup.engenharia_tipologia_regras_pc4_20261228b as
  select * from public.engenharia_tipologia_regras where tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4';
create table if not exists backup.engenharia_tipologia_formulas_corte_pc4_20261228b as
  select * from public.engenharia_tipologia_formulas_corte where tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4';
create table if not exists backup.engenharia_variavel_opcoes_roldana_20261228 as
  select o.* from public.engenharia_variavel_opcoes o join public.engenharia_variaveis v on v.id = o.variavel_id where v.chave = 'roldana';

-- 1) Data e responsável pelo custo do produto.
alter table public.produtos
  add column if not exists custo_atualizado_em timestamptz,
  add column if not exists custo_atualizado_por_nome text,
  add column if not exists custo_validado_em timestamptz,
  add column if not exists custo_validado_por_nome text,
  add column if not exists ultima_compra_custo numeric,
  add column if not exists ultima_compra_em timestamptz;

create or replace function private.pode_validar_preco(p_usuario_id uuid)
returns boolean language sql stable security definer set search_path to '' as $f$
  select exists (
    select 1 from public.usuarios u
    where u.id = p_usuario_id and u.empresa_id is not null and (
      u.role = 'master'
      or exists (select 1 from public.usuario_cadastros_360_permissoes c
        where c.usuario_id = u.id and c.empresa_id = u.empresa_id and coalesce(c.config #> '{acoes,precificacao}', '[]'::jsonb) ? 'validar_preco')
    )
  );
$f$;

create or replace function public.pode_validar_preco_v1()
returns boolean language sql stable security definer set search_path to '' as $f$
  select private.pode_validar_preco(auth.uid());
$f$;
revoke all on function public.pode_validar_preco_v1() from public, anon;
grant execute on function public.pode_validar_preco_v1() to authenticated;

-- Toda mudança de custo ganha data. Mudou por importação ou por quem não valida: volta a ficar "a validar".
create or replace function private.produto_custo_data()
returns trigger language plpgsql security definer set search_path to '' as $f$
declare v_nome text;
begin
  if tg_op = 'UPDATE' and new.custo is not distinct from old.custo then return new; end if;
  if tg_op = 'INSERT' and coalesce(new.custo, 0) <= 0 then return new; end if;
  if tg_op = 'UPDATE' and new.custo_validado_em is distinct from old.custo_validado_em then return new; end if;
  -- A chegada de compra gravava aqui o custo médio. Acessório segue a regra do mais caro (gatilho do estoque); perfil é cobrado pelo quilo.
  -- O custo médio continua no saldo do estoque.
  if tg_op = 'UPDATE' and old.categoria in ('acessorio', 'perfil') and current_setting('atlas.compra_produto', true) = old.id::text then
    new.custo := old.custo;
    return new;
  end if;
  select u.nome into v_nome from public.usuarios u where u.id = auth.uid();
  new.custo_atualizado_em := now();
  new.custo_atualizado_por_nome := v_nome;
  if coalesce(new.custo, 0) > 0 and auth.uid() is not null and private.pode_validar_preco(auth.uid()) then
    new.custo_validado_em := now();
    new.custo_validado_por_nome := v_nome;
  else
    new.custo_validado_em := null;
    new.custo_validado_por_nome := null;
  end if;
  return new;
end;
$f$;
drop trigger if exists trg_produtos_custo_data on public.produtos;
create trigger trg_produtos_custo_data before insert or update of custo on public.produtos
  for each row execute function private.produto_custo_data();

-- Compra que chega: registra a última compra. No acessório vale sempre o preço mais caro: sobe sozinho e nunca baixa.
create or replace function private.compra_atualiza_preco()
returns trigger language plpgsql security definer set search_path to '' as $f$
declare v_categoria text; v_custo numeric;
begin
  if new.tipo is distinct from 'entrada' or new.origem_tipo not in ('recebimento_nf', 'entrada_manual_romaneio') or new.produto_id is null or coalesce(new.custo_unitario, 0) <= 0 then return new; end if;
  select categoria, custo into v_categoria, v_custo from public.produtos where id = new.produto_id and empresa_id = new.empresa_id;
  update public.produtos set ultima_compra_custo = new.custo_unitario, ultima_compra_em = now()
  where id = new.produto_id and empresa_id = new.empresa_id;
  if v_categoria = 'acessorio' and new.custo_unitario >= coalesce(v_custo, 0) then
    update public.produtos
    set custo = new.custo_unitario, custo_atualizado_em = now(), custo_atualizado_por_nome = 'Entrada de nota', custo_validado_em = clock_timestamp(), custo_validado_por_nome = 'Entrada de nota'
    where id = new.produto_id and empresa_id = new.empresa_id;
  end if;
  perform set_config('atlas.compra_produto', new.produto_id::text, true);
  return new;
end;
$f$;
drop trigger if exists trg_compra_atualiza_preco on public.estoque_movimentos;
create trigger trg_compra_atualiza_preco after insert on public.estoque_movimentos
  for each row execute function private.compra_atualiza_preco();

-- 2) Vidro: a tabela de preço por m² é o catálogo de custos, uma lista por empresa. Só grava quem valida preço.
drop index if exists public.catalogo_custos_tecnicos_chave_uq;
create unique index catalogo_custos_tecnicos_chave_uq on public.catalogo_custos_tecnicos (empresa_id, categoria, lower(chave)) where chave is not null and ativo = true;
create or replace function private.catalogo_custo_autorizado()
returns trigger language plpgsql security definer set search_path to '' as $f$
begin
  if auth.uid() is not null and not private.pode_validar_preco(auth.uid()) then
    raise exception 'Seu usuário não tem autorização para mudar a tabela de preço.';
  end if;
  return new;
end;
$f$;
drop trigger if exists trg_00_catalogo_custo_autorizado on public.catalogo_custos_tecnicos;
create trigger trg_00_catalogo_custo_autorizado before insert or update on public.catalogo_custos_tecnicos
  for each row execute function private.catalogo_custo_autorizado();

-- Validar preço de acessório (produto_id) ou de vidro (vidro_chave e vidro_nome), pelo orçamento ou pelo cadastro.
create or replace function public.validar_precos_v1(p_itens jsonb)
returns integer language plpgsql security definer set search_path to '' as $f$
declare v_uid uuid := auth.uid(); v_empresa uuid; v_nome text; v_total integer := 0; v_item record; v_linhas integer;
begin
  if v_uid is null or not private.pode_validar_preco(v_uid) then raise exception 'Seu usuário não tem autorização para validar preço.'; end if;
  select empresa_id, nome into v_empresa, v_nome from public.usuarios where id = v_uid;
  if p_itens is null or jsonb_typeof(p_itens) <> 'array' or jsonb_array_length(p_itens) not between 1 and 500 then raise exception 'Informe de 1 a 500 preços.'; end if;
  for v_item in select * from jsonb_to_recordset(p_itens) as i(produto_id uuid, vidro_chave text, vidro_nome text, custo numeric) loop
    if v_item.custo is null or v_item.custo <= 0 or v_item.custo > 1000000 then raise exception 'Todo preço precisa ser maior que zero.'; end if;
    if v_item.produto_id is not null then
      update public.produtos
      set custo = v_item.custo, custo_atualizado_em = now(), custo_atualizado_por_nome = v_nome, custo_validado_em = now(), custo_validado_por_nome = v_nome
      where id = v_item.produto_id and empresa_id = v_empresa;
      get diagnostics v_linhas = row_count;
      if v_linhas = 0 then raise exception 'Produto não encontrado nesta empresa.'; end if;
    elsif length(btrim(coalesce(v_item.vidro_chave, ''))) between 2 and 200 then
      update public.catalogo_custos_tecnicos
      set custo_unitario = v_item.custo, unidade = 'M2', atualizado_por_id = v_uid, atualizado_por_nome = v_nome, updated_at = now()
      where empresa_id = v_empresa and categoria = 'vidro' and ativo and lower(chave) = lower(btrim(v_item.vidro_chave));
      get diagnostics v_linhas = row_count;
      if v_linhas = 0 then
        insert into public.catalogo_custos_tecnicos (empresa_id, categoria, chave, descricao, unidade, custo_unitario, atualizado_por_id, atualizado_por_nome)
        values (v_empresa, 'vidro', lower(btrim(v_item.vidro_chave)), coalesce(nullif(btrim(v_item.vidro_nome), ''), v_item.vidro_chave), 'M2', v_item.custo, v_uid, v_nome);
      end if;
    else raise exception 'Preço sem produto nem vidro.';
    end if;
    v_total := v_total + 1;
  end loop;
  return v_total;
end;
$f$;
revoke all on function public.validar_precos_v1(jsonb) from public, anon;
grant execute on function public.validar_precos_v1(jsonb) to authenticated;

-- 3) Venda não confirma com preço provisório.
create or replace function private.preco_provisorio_trava_venda()
returns trigger language plpgsql security definer set search_path to '' as $f$
declare v_total integer;
begin
  select count(*) into v_total from public.orcamento_precificacao_componentes c
  where c.orcamento_id = new.orcamento_id and not coalesce(c.excluido, false) and c.referencia_custo_dados ->> 'preco_provisorio' = 'true';
  if v_total > 0 then
    raise exception 'Este orçamento tem % preço(s) provisório(s). Valide os preços em Conferência de custos antes de confirmar a venda.', v_total;
  end if;
  return new;
end;
$f$;
drop trigger if exists trg_00_preco_provisorio_trava_venda on public.vendas_obras;
create trigger trg_00_preco_provisorio_trava_venda before insert on public.vendas_obras
  for each row execute function private.preco_provisorio_trava_venda();

-- 4) Porta de correr 04 folhas Suprema: sai o largo com reforço tubular; roldana simples ou dupla; sem contramarco o arremate é escolhido.
insert into public.engenharia_tipologia_regras (tipologia_id, tipo, quando, variavel_chave, opcoes, valor_padrao, mensagem, ordem)
select 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4', 'permitir', '{}'::jsonb, 'montante_lateral_movel',
  array['comum_sem_reforco','comum_reforco_aba','comum_reforco_tubular','largo_sem_reforco','largo_reforco_aba','largo_reforco_aba_dupla'], null, null, 19
where not exists (select 1 from public.engenharia_tipologia_regras x where x.tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4' and x.variavel_chave = 'montante_lateral_movel' and x.tipo = 'permitir' and x.quando = '{}'::jsonb);
insert into public.engenharia_tipologia_regras (tipologia_id, tipo, quando, variavel_chave, opcoes, valor_padrao, mensagem, ordem)
select 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4', 'padrao', '{"_contramarco":["sem"]}'::jsonb, 'arremate', array[]::text[], null, 'Sem contramarco, escolha se vai ter arremate.', 15
where not exists (select 1 from public.engenharia_tipologia_regras x where x.tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4' and x.variavel_chave = 'arremate' and x.tipo = 'padrao');
update public.engenharia_variavel_opcoes o set label = n.label
from public.engenharia_variaveis v, (values ('80kg', 'Roldana simples até 80 kg'), ('100kg', 'Roldana simples até 100 kg'), ('200kg', 'Roldana dupla até 200 kg')) as n(chave, label)
where v.id = o.variavel_id and v.chave = 'roldana' and o.chave = n.chave;
update public.engenharia_tipologia_regras
set opcoes = array['80kg','100kg','200kg'], mensagem = 'Porta muito larga usa a roldana dupla.'
where tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4' and variavel_chave = 'roldana' and tipo = 'permitir';
update public.engenharia_tipologia_formulas_corte f
set acessorios = (
  select jsonb_agg(x.item order by x.ordem, x.parte)
  from (
    select a.ordem, 1 as parte, case when a.item->>'codigo' = 'RPCS100' then a.item || '{"condicao_inativa":{"roldana":["200kg"]}}'::jsonb else a.item end as item
    from jsonb_array_elements(f.acessorios) with ordinality as a(item, ordem)
    union all
    select a.ordem, 2, a.item || '{"codigo":"RPCS200","descricao":"Roldana dupla 200 kg","condicao_ativa":{"roldana":["200kg"]}}'::jsonb
    from jsonb_array_elements(f.acessorios) with ordinality as a(item, ordem) where a.item->>'codigo' = 'RPCS100'
  ) x
)
where f.id = '19bb34a2-dd8b-4511-881b-8ef7d716bd9f' and f.tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4'
  and not exists (select 1 from jsonb_array_elements(f.acessorios) x where x->>'codigo' = 'RPCS200');
