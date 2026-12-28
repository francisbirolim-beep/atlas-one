-- PC4 Suprema: com contramarco o arremate é sempre na face interna, sem outra escolha (Francis, 28/12/2026).
-- Rollback: update public.engenharia_tipologia_regras set opcoes = array['face_interna','arremate_face_interna_reto']
--   where tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4' and variavel_chave = 'arremate' and tipo = 'permitir' and quando = '{"_contramarco":["com"]}'::jsonb;
update public.engenharia_tipologia_regras
set opcoes = array['face_interna'], valor_padrao = 'face_interna', mensagem = 'Com contramarco o arremate é sempre na face interna.'
where tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4'
  and variavel_chave = 'arremate' and tipo = 'permitir' and quando = '{"_contramarco":["com"]}'::jsonb;
