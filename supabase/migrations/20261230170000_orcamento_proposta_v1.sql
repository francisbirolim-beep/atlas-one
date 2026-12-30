-- Proposta comercial do orçamento: condições, desconto e liberação de desconto acima do limite.
alter table public.orcamentos add column if not exists proposta jsonb not null default '{}'::jsonb;

create or replace function private.orcamento_proposta_guarda_v1() returns trigger language plpgsql security definer set search_path = '' as $f$
begin
  if new.proposta is null or jsonb_typeof(new.proposta) <> 'object' then new.proposta := '{}'::jsonb; end if;
  -- Só o master libera desconto acima do limite. Outra pessoa salvando não cria nem muda a liberação.
  if auth.uid() is not null and not private.is_master_atlas() then
    if tg_op = 'INSERT' then
      if new.revisao_origem_id is null then new.proposta := new.proposta - 'liberacao'; end if;
    elsif new.proposta -> 'liberacao' is distinct from old.proposta -> 'liberacao' then
      new.proposta := (new.proposta - 'liberacao') || case when old.proposta ? 'liberacao' then jsonb_build_object('liberacao', old.proposta -> 'liberacao') else '{}'::jsonb end;
    end if;
  end if;
  return new;
end; $f$;
revoke all on function private.orcamento_proposta_guarda_v1() from public;
drop trigger if exists trg_orcamento_proposta_guarda_v1 on public.orcamentos;
create trigger trg_orcamento_proposta_guarda_v1 before insert or update of proposta on public.orcamentos for each row execute function private.orcamento_proposta_guarda_v1();

-- Perda, sobra e sucata: regra do orçamento, regra usada em cada cálculo e menor pedaço aproveitável de cada perfil.
alter table public.orcamentos add column if not exists aproveitamento jsonb not null default '{}'::jsonb;
alter table public.pacotes_tecnicos add column if not exists regras_sobra jsonb;
alter table public.produtos add column if not exists sobra_minima_mm numeric check (sobra_minima_mm between 0 and 12000);
alter table public.produtos add column if not exists sobra_minima_validada_em timestamptz;
alter table public.produtos add column if not exists sobra_minima_validada_por text;

create or replace function public.salvar_sobra_minima_perfil_v1(p_produto_id uuid, p_minimo_mm numeric) returns boolean language plpgsql security definer set search_path = '' as $f$
declare v_empresa uuid := private.current_empresa_id();
begin
  if v_empresa is null or not private.pode_validar_preco(auth.uid()) then raise exception 'Sem permissão para validar a sobra do perfil.' using errcode = '42501'; end if;
  if p_minimo_mm is null or p_minimo_mm < 0 or p_minimo_mm > 12000 then raise exception 'Medida inválida.' using errcode = '22023'; end if;
  update public.produtos set sobra_minima_mm = p_minimo_mm, sobra_minima_validada_em = now(), sobra_minima_validada_por = (select u.nome from public.usuarios u where u.id = auth.uid())
   where id = p_produto_id and empresa_id = v_empresa;
  return found;
end; $f$;
revoke all on function public.salvar_sobra_minima_perfil_v1(uuid, numeric) from public, anon;
grant execute on function public.salvar_sobra_minima_perfil_v1(uuid, numeric) to authenticated;

-- Nova versão completa (737/1, 737/2). Com itens informados, é a venda parcial: leva só o que foi vendido, pelo preço da proposta.
create or replace function public.criar_versao_orcamento_v1(p_orcamento_id uuid, p_motivo text, p_itens jsonb default null, p_sem_servicos uuid[] default '{}') returns uuid language plpgsql security invoker set search_path = 'public' as $f$
declare v_novo uuid; v_orc public.orcamentos%rowtype; v_itens jsonb; v_bruto numeric; v_custo numeric; v_nome text; v_antes numeric;
begin
  select * into v_orc from public.orcamentos where id = p_orcamento_id for update;
  if not found then raise exception 'Orçamento não encontrado.'; end if;
  if p_itens is not null and v_orc.status in ('vendido', 'convertido') then raise exception 'Este orçamento já foi vendido.'; end if;
  select u.nome into v_nome from public.usuarios u where u.id = auth.uid();
  v_novo := public.criar_revisao_orcamento(p_orcamento_id, 'alteracao', p_motivo, auth.uid(), v_nome);

  -- A cópia leva tudo: preço na mão, motivo e referência de cada material.
  delete from public.orcamento_precificacao_componentes where orcamento_id = v_novo;
  insert into public.orcamento_precificacao_componentes
  select (jsonb_populate_record(null::public.orcamento_precificacao_componentes, to_jsonb(c) || jsonb_build_object('id', gen_random_uuid(), 'orcamento_id', v_novo, 'pacote_id', null, 'material_id', null, 'created_at', now(), 'updated_at', now()))).*
  from public.orcamento_precificacao_componentes c where c.orcamento_id = p_orcamento_id and not (c.item_ref is null and c.id = any(coalesce(p_sem_servicos, '{}')));
  update public.orcamentos set proposta = proposta - 'emitida_em' - 'travada_em' - 'venda_parcial', coluna_id = v_orc.coluna_id where id = v_novo;
  if p_itens is null then return v_novo; end if;

  -- p_itens: [{"ref": "...", "quantidade": 1}]
  create temporary table if not exists _parcial (ref text primary key, fator numeric, qtd numeric) on commit drop;
  truncate _parcial;
  insert into _parcial select x.ref, e.qtd / x.total, e.qtd from (
    select coalesce(nullif(i.v ->> 'id', ''), 'item-' || i.n) as ref, greatest(1, coalesce(nullif(i.v ->> 'quantidade', '')::numeric, 1)) as total from jsonb_array_elements(v_orc.itens) with ordinality i(v, n)) x
    join (select p.v ->> 'ref' as ref, (p.v ->> 'quantidade')::numeric as qtd from jsonb_array_elements(p_itens) p(v)) e using (ref)
    where e.qtd >= 1 and e.qtd = trunc(e.qtd) and e.qtd <= x.total;
  if not exists (select 1 from _parcial) or (select count(*) from _parcial) <> jsonb_array_length(p_itens) then raise exception 'Confira os itens e as quantidades vendidas.'; end if;

  select jsonb_agg(i.v || jsonb_build_object('id', p.ref, 'quantidade', p.qtd) order by i.n) into v_itens
  from jsonb_array_elements(v_orc.itens) with ordinality i(v, n) join _parcial p on p.ref = coalesce(nullif(i.v ->> 'id', ''), 'item-' || i.n);
  delete from public.orcamento_item_precificacao where orcamento_id = v_novo and item_ref not in (select ref from _parcial);
  delete from public.orcamento_item_componentes_overrides where orcamento_id = v_novo and item_ref not in (select ref from _parcial);
  delete from public.orcamento_precificacao_componentes where orcamento_id = v_novo and item_ref is not null and item_ref not in (select ref from _parcial);
  update public.orcamento_item_precificacao o set custo_produtivo = custo_produtivo * p.fator, custo_extras = custo_extras * p.fator, custo_sobra = custo_sobra * p.fator, custo_total = custo_total * p.fator, preco_venda = preco_venda * p.fator from _parcial p where o.orcamento_id = v_novo and o.item_ref = p.ref and p.fator < 1;
  update public.orcamento_precificacao_componentes c set quantidade = c.quantidade * p.fator, custo_total = c.custo_total * p.fator, preco_venda = c.preco_venda * p.fator from _parcial p where c.orcamento_id = v_novo and c.item_ref = p.ref and p.fator < 1;

  select coalesce((select sum(preco_venda) from public.orcamento_item_precificacao where orcamento_id = v_novo), 0) + coalesce((select sum(preco_venda) from public.orcamento_precificacao_componentes where orcamento_id = v_novo and item_ref is null and not coalesce(excluido, false)), 0),
         coalesce((select sum(custo_total) from public.orcamento_item_precificacao where orcamento_id = v_novo), 0) + coalesce((select sum(custo_total) from public.orcamento_precificacao_componentes where orcamento_id = v_novo and item_ref is null and not coalesce(excluido, false)), 0),
         coalesce((select sum(preco_venda) from public.orcamento_item_precificacao where orcamento_id = p_orcamento_id), 0)
    into v_bruto, v_custo, v_antes;
  if v_antes <= 0 or v_bruto <= 0 then raise exception 'Este orçamento não tem preço por item. Calcule os preços antes de vender só uma parte.'; end if;
  update public.orcamentos set itens = v_itens, valor_estimado = v_bruto, custo_estimado = v_custo, custo_otimizado = v_custo,
    proposta = proposta || jsonb_build_object('desconto_aplicado', 0) where id = v_novo;
  update public.orcamentos set proposta = proposta || jsonb_build_object('venda_parcial', jsonb_build_object('versao_id', v_novo, 'itens', p_itens, 'em', now())) where id = p_orcamento_id;
  return v_novo;
end; $f$;
revoke all on function public.criar_versao_orcamento_v1(uuid, text, jsonb, uuid[]) from public, anon;
grant execute on function public.criar_versao_orcamento_v1(uuid, text, jsonb, uuid[]) to authenticated;
