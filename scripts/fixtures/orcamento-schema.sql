-- Só a estrutura das tabelas do orçamento, para testar as funções de versão.
create table public.kanban_colunas (id uuid default gen_random_uuid(), nome text, ordem integer, cor text, created_at timestamp with time zone default now(), sla_amarelo_horas integer, sla_vermelho_horas integer, cor_cards text, sla_amarelo_cor text, sla_vermelho_cor text, gera_medicao_final boolean, empresa_id uuid, nome_exibicao text, ordem_visual integer, personalizada boolean);
create table public.orcamento_item_componentes_overrides (id uuid default gen_random_uuid(), orcamento_id uuid, item_ref text, tipologia_id uuid, formula_id uuid, componente_tipo text, acao text, codigo_origem text, produto_origem_id uuid, codigo_destino text, produto_destino_id uuid, descricao_destino text, quantidade_override numeric, comprimento_override_mm numeric, escopo text, justificativa text, criado_por_id uuid, criado_por_nome text, created_at timestamp with time zone default now(), updated_at timestamp with time zone default now(), empresa_id uuid, dados jsonb);
create table public.orcamento_item_precificacao (id uuid default gen_random_uuid(), orcamento_id uuid, item_ref text, margem_herda_geral boolean, margem_pct numeric, sobra_herda_geral boolean, cobrar_sobra boolean, custo_produtivo numeric, custo_sobra numeric, custo_extras numeric, custo_total numeric, preco_venda numeric, observacoes text, created_at timestamp with time zone default now(), updated_at timestamp with time zone default now(), empresa_id uuid, situacao_tecnica text, situacao_tecnica_motivo text, validado_tecnicamente_em timestamp with time zone, validado_tecnicamente_por_id uuid, validado_tecnicamente_por_nome text);
create table public.orcamento_precificacao_componentes (id uuid default gen_random_uuid(), orcamento_id uuid, pacote_id uuid, material_id uuid, item_ref text, categoria text, produto_id uuid, catalogo_custo_id uuid, codigo text, descricao text, unidade text, quantidade numeric, custo_unitario numeric, custo_total numeric, margem_pct numeric, preco_venda numeric, origem_custo text, custo_pendente boolean, incluido_manual boolean, excluido boolean, observacoes text, created_at timestamp with time zone default now(), updated_at timestamp with time zone default now(), empresa_id uuid, origem_custo_oficial text, referencia_custo_origem text, referencia_custo_valor numeric, referencia_custo_dados jsonb);
create table public.orcamentos (id uuid, created_at timestamp with time zone default now(), updated_at timestamp with time zone default now(), cliente_nome text, cliente_whatsapp text, tipo_esquadria text, largura_mm numeric, altura_mm numeric, quantidade integer, acabamento text, modo_entrada text, descricao_livre text, fotos_urls text[], medidas_trena jsonb, observacoes text, valor_estimado numeric, custo_estimado numeric, status text, created_by text, updated_by text, cliente_id uuid, cidade text, origem text, coluna_id uuid, contramarco text, itens jsonb, criado_por_nome text, criado_por_id uuid, coluna_atualizada_em timestamp with time zone default now(), arquiteto_nome text, arquiteto_contato text, orcamento_iniciado_em timestamp with time zone, orcamento_finalizado_em timestamp with time zone, anexo_url text, anexo_nome text, anexos jsonb, acabamento_outro_texto text, enviado_vendedor_em timestamp with time zone, tipo_medida text, temperatura text, motivo_perda text, eh_assistencia boolean, assistencia_id uuid, numero integer, itens_balcao jsonb, condicoes text, desconto numeric, forma_pagamento text, prazo_entrega_dias integer, obra_endereco text, obra_numero text, obra_complemento text, obra_bairro text, obra_cidade text, obra_uf text, obra_cep text, kanban_entrada_em timestamp with time zone, obra_id uuid, margem_padrao_pct numeric, cobrar_sobra_padrao boolean, custo_otimizado numeric, custo_sobra_cobrada numeric, otimizacao_orcamento jsonb, revisao_grupo_id uuid, revisao_versao integer, revisao_atual boolean, revisao_origem_id uuid, revisao_tipo text, revisao_motivo text, revisao_criada_em timestamp with time zone, revisao_criada_por_id uuid, revisao_criada_por_nome text, empresa_id uuid, sobra_politica_global text, obra_nome text, wvetro_fluxo jsonb, margem_padrao_origem text, margem_regra_cidade_id uuid, ia_criado boolean, ia_validacao_status text, ia_resultado_original jsonb, ia_fontes jsonb, ia_validado_por_id uuid, ia_validado_por_nome text, ia_validado_em timestamp with time zone, ia_correcao jsonb, kanban_motivo_andamento text, kanban_retirado_em timestamp with time zone, kanban_retirado_por_id uuid, kanban_retirado_motivo text, data_venda date, parceiros_obra jsonb, vendedor_id uuid, assumido_por_id uuid, assumido_por_nome text, assumido_em timestamp with time zone, precos_kg jsonb);
create table public.pacotes_tecnicos (id uuid default gen_random_uuid(), orcamento_id uuid, venda_obra_id uuid, cliente_id uuid, obra_id uuid, origem text, versao integer, status text, perda_corte_mm numeric, minimo_sobra_reaproveitavel_mm numeric, custo_previsto numeric, custo_otimizado numeric, snapshot_itens jsonb, observacoes text, criado_por_id uuid, criado_por_nome text, created_at timestamp with time zone default now(), updated_at timestamp with time zone default now(), empresa_id uuid);
create table public.produtos (id uuid default gen_random_uuid(), created_at timestamp with time zone default now(), updated_at timestamp with time zone default now(), nome text, categoria text, preco numeric, unidade text, largura_mm numeric, altura_mm numeric, descricao text, ativo boolean, criado_por_id uuid, criado_por_nome text, foto_url text, custo numeric, margem_percentual numeric, grupo text, peso_kg numeric, marca text, fornecedor_id uuid, ncm text, icms_percentual numeric, ipi_percentual numeric, pis_percentual numeric, cofins_percentual numeric, linha_id uuid, cor_id uuid, codigo text, codigo_origem text, origem text, id_externo_wvetro text, peso_kg_m numeric, tamanho_barra_mm numeric, tamanho_barra_mm_origem numeric, unidade_origem text, qtde_embalagem_origem numeric, dados_origem jsonb, status_validacao text, validado_em timestamp with time zone, validado_por_id uuid, validado_por_nome text, observacao_validacao text, ncm_origem text, ncm_status text, preco_minimo numeric, preco_promocional numeric, ultimo_preco_vendido numeric, ultimo_preco_vendido_em timestamp with time zone, permite_venda_sem_estoque boolean, estoque_minimo numeric, estoque_ideal numeric, custo_wvetro_min numeric, custo_wvetro_max numeric, custo_wvetro_ultimo numeric, custo_wvetro_atualizado_em timestamp with time zone, venda_wvetro_min numeric, venda_wvetro_max numeric, venda_wvetro_ultimo numeric, empresa_id uuid, custo_atualizado_em timestamp with time zone, custo_atualizado_por_nome text, custo_validado_em timestamp with time zone, custo_validado_por_nome text, ultima_compra_custo numeric, ultima_compra_em timestamp with time zone);
create table public.usuarios (id uuid, nome text, email text, role text, created_at timestamp with time zone default now(), whatsapp text, empresa_id uuid, cargo text, setor_principal_id text, observacoes_perfil text);
CREATE OR REPLACE FUNCTION public.criar_revisao_orcamento(p_orcamento_id uuid, p_tipo text, p_motivo text DEFAULT NULL::text, p_usuario_id uuid DEFAULT NULL::uuid, p_usuario_nome text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  v_origem public.orcamentos%rowtype;
  v_grupo uuid;
  v_versao integer;
  v_novo_id uuid := gen_random_uuid();
  v_coluna_inicial uuid;
  v_payload jsonb;
begin
  if p_tipo not in ('alteracao','complemento') then raise exception 'Tipo de revisão inválido.'; end if;

  select * into v_origem from public.orcamentos where id = p_orcamento_id for update;
  if not found then raise exception 'Orçamento não encontrado.'; end if;

  v_grupo := coalesce(v_origem.revisao_grupo_id, v_origem.id);
  perform 1 from public.orcamentos where revisao_grupo_id = v_grupo for update;
  select coalesce(max(revisao_versao), 0) + 1 into v_versao from public.orcamentos where revisao_grupo_id = v_grupo;
  select id into v_coluna_inicial from public.kanban_colunas order by ordem asc limit 1;

  update public.orcamentos set revisao_atual = false, updated_at = now() where revisao_grupo_id = v_grupo and revisao_atual = true;

  v_payload := to_jsonb(v_origem) || jsonb_build_object(
    'id', v_novo_id, 'created_at', now(), 'updated_at', now(), 'numero', v_origem.numero,
    'revisao_grupo_id', v_grupo, 'revisao_versao', v_versao, 'revisao_atual', true,
    'revisao_origem_id', v_origem.id, 'revisao_tipo', p_tipo,
    'revisao_motivo', nullif(trim(coalesce(p_motivo, '')), ''), 'revisao_criada_em', now(),
    'revisao_criada_por_id', p_usuario_id, 'revisao_criada_por_nome', nullif(trim(coalesce(p_usuario_nome, '')), ''),
    'coluna_id', v_coluna_inicial, 'coluna_atualizada_em', now(), 'kanban_entrada_em', now(),
    'status', 'rascunho', 'motivo_perda', null, 'orcamento_iniciado_em', null,
    'orcamento_finalizado_em', null, 'enviado_vendedor_em', null
  );

  insert into public.orcamentos select (jsonb_populate_record(null::public.orcamentos, v_payload)).*;

  insert into public.orcamento_item_precificacao (id,orcamento_id,item_ref,margem_herda_geral,margem_pct,sobra_herda_geral,cobrar_sobra,custo_produtivo,custo_sobra,custo_extras,custo_total,preco_venda,observacoes,created_at,updated_at)
  select gen_random_uuid(),v_novo_id,item_ref,margem_herda_geral,margem_pct,sobra_herda_geral,cobrar_sobra,custo_produtivo,custo_sobra,custo_extras,custo_total,preco_venda,observacoes,now(),now() from public.orcamento_item_precificacao where orcamento_id = v_origem.id;

  insert into public.orcamento_item_componentes_overrides (id,orcamento_id,item_ref,tipologia_id,formula_id,componente_tipo,acao,codigo_origem,produto_origem_id,codigo_destino,produto_destino_id,descricao_destino,quantidade_override,comprimento_override_mm,escopo,dados,justificativa,criado_por_id,criado_por_nome,created_at,updated_at)
  select gen_random_uuid(),v_novo_id,item_ref,tipologia_id,formula_id,componente_tipo,acao,codigo_origem,produto_origem_id,codigo_destino,produto_destino_id,descricao_destino,quantidade_override,comprimento_override_mm,escopo,dados,justificativa,criado_por_id,criado_por_nome,now(),now() from public.orcamento_item_componentes_overrides where orcamento_id = v_origem.id;

  insert into public.orcamento_precificacao_componentes (id,orcamento_id,pacote_id,material_id,item_ref,categoria,produto_id,catalogo_custo_id,codigo,descricao,unidade,quantidade,custo_unitario,custo_total,margem_pct,preco_venda,origem_custo,custo_pendente,incluido_manual,excluido,observacoes,created_at,updated_at)
  select gen_random_uuid(),v_novo_id,null,null,item_ref,categoria,produto_id,catalogo_custo_id,codigo,descricao,unidade,quantidade,custo_unitario,custo_total,margem_pct,preco_venda,origem_custo,custo_pendente,incluido_manual,excluido,observacoes,now(),now() from public.orcamento_precificacao_componentes where orcamento_id = v_origem.id;

  return v_novo_id;
end;
$function$
;
