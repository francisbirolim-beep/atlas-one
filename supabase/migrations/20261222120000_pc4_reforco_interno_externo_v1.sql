-- PC4 Suprema receita v5: mão-de-amigo com reforço INTERNO E EXTERNO (comum e largo), igual ao W.Vetro
-- (orçamento 1455, 22/12/2026 08:10 e 08:14, 2000x2200 sem contramarco, fechadura, SU246).
-- Regra do Francis (22/12/2026): o reforço não muda folga nem medida; só troca o código do perfil.
--   comum: interno reforçado = SU047, externo reforçado = SU049.
--   largo: interno reforçado = SU289, externo reforçado = SU290 (mesmas folgas do largo com reforço externo).
--   comum só com reforço interno (regra do Francis, sem teste próprio no W.Vetro: os códigos já são conhecidos):
--   interno SU047 + externo comum SU041, mesmas medidas; tampa NYL357 só do lado reforçado (6).
--   Com os dois reforços entram as tampas NYL357 dos dois lados (6 + 6).
-- ADITIVA: só acrescenta o mapeamento e a condição; as amostras já validadas (v3/v4) não mudam.
-- Rollback: restaurar pecas/acessorios/versao=4 de backup.engenharia_tipologia_formulas_corte_pc4reforco_20261222
-- e a regra 'validadas' de montante_mao_amigo de backup.engenharia_tipologia_regras_pc4reforco_20261222.

-- O largo com os dois reforços usa as mesmas fórmulas do largo com reforço externo: toda condição
-- {"montante_mao_amigo": ["largo_reforco_externo"]} passa a valer também para "largo_reforco_interno_externo".
update public.engenharia_tipologia_formulas_corte f
set pecas = (
      select jsonb_agg(
        case
          when p->>'grupo' = 'mao_amiga_interna'
            then jsonb_set(jsonb_set(jsonb_set(p, '{mapa_codigo,comum_reforco_interno_externo}', '"SU047"'), '{mapa_codigo,largo_reforco_interno_externo}', '"SU289"'), '{mapa_codigo,comum_reforco_interno}', '"SU047"')
          when p->>'grupo' = 'mao_amiga_externa'
            then jsonb_set(jsonb_set(jsonb_set(p, '{mapa_codigo,comum_reforco_interno_externo}', '"SU049"'), '{mapa_codigo,largo_reforco_interno_externo}', '"SU290"'), '{mapa_codigo,comum_reforco_interno}', '"SU041"')
          else p
        end order by ord)
      from jsonb_array_elements(replace(f.pecas::text, '"montante_mao_amigo": ["largo_reforco_externo"]', '"montante_mao_amigo": ["largo_reforco_externo", "largo_reforco_interno_externo"]')::jsonb) with ordinality as x(p, ord)
    ),
    vidro = replace(f.vidro::text, '"montante_mao_amigo": ["largo_reforco_externo"]', '"montante_mao_amigo": ["largo_reforco_externo", "largo_reforco_interno_externo"]')::jsonb,
    acessorios = (
      select jsonb_agg(
        case
          when a->>'codigo' = 'NYL357'
            then a || '{"condicoes":[{"quando":{"montante_mao_amigo":["comum_reforco_interno_externo","largo_reforco_interno_externo"]},"formula":"12"}]}'::jsonb
          else a
        end order by ord)
      from jsonb_array_elements(replace(f.acessorios::text, '"montante_mao_amigo": ["largo_reforco_externo"]', '"montante_mao_amigo": ["largo_reforco_externo", "largo_reforco_interno_externo"]')::jsonb) with ordinality as x(a, ord)
    ),
    versao = 5,
    observacoes = coalesce(observacoes, '') || E'\n22/12/2026: v5 com mão-de-amigo comum com reforço interno e externo comum SU047/SU049 e largo SU289/SU290, NYL357 = 12), igual ao W.Vetro.',
    metadados_editor = coalesce(metadados_editor, '{}'::jsonb) || '{"validacao_wvetro_reforco_ie_20261222": {"orcamento_wvetro": 1455, "amostras": 2, "divergencias": 0}}'::jsonb
where f.id = '19bb34a2-dd8b-4511-881b-8ef7d716bd9f' and f.tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4' and f.versao = 4;

-- Opção passa a contar como conferida com o W.Vetro.
update public.engenharia_tipologia_regras
set opcoes = array(select distinct unnest(opcoes || array['comum_reforco_interno', 'comum_reforco_interno_externo', 'largo_reforco_interno_externo']) order by 1)
where tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4' and tipo = 'validadas' and variavel_chave = 'montante_mao_amigo';
