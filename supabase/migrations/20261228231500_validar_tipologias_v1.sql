-- Fila "Validar tipologias" da Engenharia: liberar a receita para o orçamento e voltar para a fila.
-- As receitas entram pela própria tela, vindas de lib/padroesTipologia, sempre inativas até alguém validar.
-- Rollback:
--   drop function if exists public.liberar_tipologia_validada_v1(uuid, jsonb, uuid, text);
--   drop function if exists public.reabrir_tipologia_validada_v1(uuid, uuid, text);
--   delete from public.engenharia_variaveis where chave in ('largura_parede_esquerda_mm','largura_parede_direita_mm');
--   delete from public.engenharia_tipologia_formulas_corte where metadados_editor ? 'fila' and not ativo;
-- Backup das tabelas que a liberação altera:
create schema if not exists backup;
create table if not exists backup.formulas_corte_20261228_fila as select * from public.engenharia_tipologia_formulas_corte;
create table if not exists backup.tipologia_regras_20261228_fila as select * from public.engenharia_tipologia_regras;
create table if not exists backup.tipologia_variaveis_20261228_fila as select * from public.engenharia_tipologia_variaveis;
create table if not exists backup.tipologias_20261228_fila as select * from public.tipologias;
alter table backup.formulas_corte_20261228_fila enable row level security;
alter table backup.tipologia_regras_20261228_fila enable row level security;
alter table backup.tipologia_variaveis_20261228_fila enable row level security;
alter table backup.tipologias_20261228_fila enable row level security;

insert into public.engenharia_variaveis (chave, label, ordem)
select n.chave, n.label, n.ordem from (values
  ('largura_parede_esquerda_mm', 'Canto: largura da parede esquerda (mm)', 133),
  ('largura_parede_direita_mm', 'Canto: largura da parede direita (mm)', 134)) as n(chave, label, ordem)
where not exists (select 1 from public.engenharia_variaveis v where v.chave = n.chave);

create or replace function public.liberar_tipologia_validada_v1(p_formula uuid, p_opcoes jsonb, p_usuario uuid, p_nome text)
returns jsonb language plpgsql security definer set search_path to '' as $f$
declare
  f public.engenharia_tipologia_formulas_corte%rowtype;
  v_fila jsonb; v_anterior uuid; v_tip_ativa boolean; v_regra jsonb; v_var record; v_novas text[] := '{}'; v_regras uuid[] := '{}'; v_vars uuid[] := '{}'; v_id uuid; v_primeira boolean;
begin
  select * into f from public.engenharia_tipologia_formulas_corte where id = p_formula for update;
  if not found or not (f.metadados_editor ? 'fila') then raise exception 'Esta tipologia não está na fila de validação.'; end if;
  v_fila := f.metadados_editor -> 'fila';
  if v_fila ->> 'situacao' = 'falta_dado' or jsonb_array_length(f.pecas) = 0 then raise exception 'Ainda falta informação para calcular esta tipologia.'; end if;
  v_primeira := not f.ativo;

  if v_primeira then
    select ativo into v_tip_ativa from public.tipologias where id = f.tipologia_id for update;
    select id into v_anterior from public.engenharia_tipologia_formulas_corte where tipologia_id = f.tipologia_id and ativo and id <> f.id order by (status = 'validada') desc, versao desc limit 1;
    update public.engenharia_tipologia_formulas_corte set ativo = false where tipologia_id = f.tipologia_id and ativo and id <> f.id;

    -- Perguntas que a tipologia ainda não tem.
    for v_var in select v.id, x ->> 'chave' as chave, (x ->> 'ordem')::integer as ordem, (x ->> 'obrigatorio')::boolean as obrigatorio
      from jsonb_array_elements(coalesce(v_fila #> '{perguntas,variaveis}', '[]'::jsonb)) x join public.engenharia_variaveis v on v.chave = x ->> 'chave'
    loop
      if not exists (select 1 from public.engenharia_tipologia_variaveis tv where tv.tipologia_id = f.tipologia_id and tv.variavel_id = v_var.id) then
        insert into public.engenharia_tipologia_variaveis (tipologia_id, variavel_id, ordem, obrigatorio, ativo) values (f.tipologia_id, v_var.id, v_var.ordem, v_var.obrigatorio, true) returning id into v_id;
        v_vars := v_vars || v_id;
        v_novas := v_novas || v_var.chave;
      end if;
    end loop;
    -- Regras só para as perguntas novas: regra que alguém já ajustou na tela não muda.
    for v_regra in select x from jsonb_array_elements(coalesce(v_fila #> '{perguntas,regras}', '[]'::jsonb)) x where x ->> 'variavel_chave' = any (v_novas)
    loop
      insert into public.engenharia_tipologia_regras (tipologia_id, tipo, quando, variavel_chave, opcoes, valor_padrao, mensagem, ordem, ativo)
      values (f.tipologia_id, v_regra ->> 'tipo', coalesce(v_regra -> 'quando', '{}'::jsonb), v_regra ->> 'variavel_chave',
        array(select jsonb_array_elements_text(coalesce(v_regra -> 'opcoes', '[]'::jsonb))), v_regra ->> 'valor_padrao', v_regra ->> 'mensagem', (v_regra ->> 'ordem')::integer, true)
      returning id into v_id;
      v_regras := v_regras || v_id;
    end loop;
    v_fila := v_fila || jsonb_build_object('anterior', v_anterior, 'tipologia_estava_ativa', v_tip_ativa, 'variaveis_criadas', to_jsonb(v_vars), 'regras_criadas', to_jsonb(v_regras));
  end if;

  -- As escolhas que a pessoa conferiu deixam de aparecer com o aviso de "não validado".
  update public.engenharia_tipologia_regras r set opcoes = r.opcoes || (p_opcoes ->> r.variavel_chave)
  where r.tipologia_id = f.tipologia_id and r.tipo = 'validadas' and r.quando = '{}'::jsonb and r.ativo
    and coalesce(p_opcoes ->> r.variavel_chave, '') <> '' and not (p_opcoes ->> r.variavel_chave = any (r.opcoes));

  v_fila := v_fila || jsonb_build_object('situacao', 'liberada', 'validacoes',
    coalesce(v_fila -> 'validacoes', '[]'::jsonb) || jsonb_build_array(jsonb_build_object('por', p_nome, 'por_id', p_usuario, 'em', now(), 'opcoes', coalesce(p_opcoes, '{}'::jsonb))));
  update public.engenharia_tipologia_formulas_corte set status = 'validada', ativo = true,
    acessorios = (select coalesce(jsonb_agg(a || '{"status":"validada"}'::jsonb order by o), '[]'::jsonb) from jsonb_array_elements(acessorios) with ordinality as t(a, o)),
    metadados_editor = jsonb_set(metadados_editor, '{fila}', v_fila)
  where id = f.id;
  update public.tipologias set ativo = true where id = f.tipologia_id and not ativo;
  return jsonb_build_object('ok', true, 'primeira', v_primeira);
end;
$f$;

create or replace function public.reabrir_tipologia_validada_v1(p_formula uuid, p_usuario uuid, p_nome text)
returns jsonb language plpgsql security definer set search_path to '' as $f$
declare f public.engenharia_tipologia_formulas_corte%rowtype; v_fila jsonb; v_anterior uuid;
begin
  select * into f from public.engenharia_tipologia_formulas_corte where id = p_formula for update;
  if not found or f.metadados_editor #>> '{fila,situacao}' is distinct from 'liberada' then raise exception 'Esta tipologia não está liberada pela fila.'; end if;
  v_fila := f.metadados_editor -> 'fila';
  v_anterior := nullif(v_fila ->> 'anterior', '')::uuid;
  update public.engenharia_tipologia_formulas_corte set status = 'em_validacao', ativo = false,
    metadados_editor = jsonb_set(metadados_editor, '{fila}', (v_fila - 'anterior' - 'tipologia_estava_ativa' - 'variaveis_criadas' - 'regras_criadas') || jsonb_build_object('situacao', 'a_validar', 'reaberta_por', p_nome, 'reaberta_por_id', p_usuario, 'reaberta_em', now()))
  where id = f.id;
  if v_anterior is not null then update public.engenharia_tipologia_formulas_corte set ativo = true where id = v_anterior and tipologia_id = f.tipologia_id; end if;
  delete from public.engenharia_tipologia_regras where tipologia_id = f.tipologia_id and id in (select x::uuid from jsonb_array_elements_text(coalesce(v_fila -> 'regras_criadas', '[]'::jsonb)) x);
  delete from public.engenharia_tipologia_variaveis where tipologia_id = f.tipologia_id and id in (select x::uuid from jsonb_array_elements_text(coalesce(v_fila -> 'variaveis_criadas', '[]'::jsonb)) x);
  if v_fila ->> 'tipologia_estava_ativa' = 'false' then update public.tipologias set ativo = false where id = f.tipologia_id; end if;
  return jsonb_build_object('ok', true);
end;
$f$;
revoke all on function public.liberar_tipologia_validada_v1(uuid, jsonb, uuid, text) from public, anon, authenticated;
revoke all on function public.reabrir_tipologia_validada_v1(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.liberar_tipologia_validada_v1(uuid, jsonb, uuid, text) to service_role;
grant execute on function public.reabrir_tipologia_validada_v1(uuid, uuid, text) to service_role;
