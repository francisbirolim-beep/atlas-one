-- PC4 Suprema (Francis, 28/12/2026): com contramarco o arremate é sempre na face interna, sem outra escolha;
-- com reforço de aba, a única escolha é aba interna (SU280) ou aba dupla, interna e externa (SU280D).
-- O corte do SU280D é igual ao do SU280: 2 peças na mesma altura, como nos orçamentos do W.Vetro.
-- O trilho é sempre o de embutir. Mão-de-amigo comum com reforço interno usa SU047 no lugar do SU040, como no W.Vetro.
-- Rollback: apagar a regra 'permitir' do trilho (ordem 56) e a 'ocultar' do arremate_piso e restaurar opcoes/valor_padrao/mensagem das regras e pecas da receita a partir dos backups abaixo,
-- voltar o nome da opção largo_reforco_aba para 'Perfil largo com reforço de aba' e apagar a opção largo_reforco_aba_dupla.

create table if not exists backup.engenharia_tipologia_regras_pc4_20261228 as
  select * from public.engenharia_tipologia_regras where tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4';
create table if not exists backup.engenharia_tipologia_formulas_corte_pc4_20261228 as
  select * from public.engenharia_tipologia_formulas_corte where tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4';

-- 1) Arremate travado com contramarco.
update public.engenharia_tipologia_regras
set opcoes = array['face_interna'], valor_padrao = 'face_interna', mensagem = 'Com contramarco o arremate é sempre na face interna.'
where tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4'
  and variavel_chave = 'arremate' and tipo = 'permitir' and quando = '{"_contramarco":["com"]}'::jsonb;

-- 2) Opção nova do montante lateral.
update public.engenharia_variavel_opcoes o set label = 'Perfil largo com reforço de aba interna'
from public.engenharia_variaveis v
where v.id = o.variavel_id and v.chave = 'montante_lateral_movel' and o.chave = 'largo_reforco_aba';
insert into public.engenharia_variavel_opcoes (variavel_id, chave, label, ordem)
select v.id, 'largo_reforco_aba_dupla', 'Perfil largo com reforço de aba dupla (interna e externa)', 7
from public.engenharia_variaveis v
where v.chave = 'montante_lateral_movel'
  and not exists (select 1 from public.engenharia_variavel_opcoes x where x.variavel_id = v.id and x.chave = 'largo_reforco_aba_dupla');

-- 3) Regras: fechadura aceita a aba dupla; reforço de aba deixa escolher entre interna e dupla.
update public.engenharia_tipologia_regras
set opcoes = array['largo_sem_reforco','largo_reforco_aba','largo_reforco_aba_dupla','largo_reforco_tubular']
where tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4'
  and variavel_chave = 'montante_lateral_movel' and tipo = 'permitir' and quando = '{"fechadura":["sim"]}'::jsonb;
update public.engenharia_tipologia_regras
set opcoes = array['largo_reforco_aba','largo_reforco_aba_dupla'], valor_padrao = 'largo_reforco_aba', mensagem = 'Com reforço de aba, escolha só aba interna ou aba dupla.'
where tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4'
  and variavel_chave = 'montante_lateral_movel' and tipo = 'permitir' and quando = '{"reforco_aba":["sim"]}'::jsonb;
update public.engenharia_tipologia_regras
set opcoes = array['largo_reforco_aba','largo_reforco_aba_dupla']
where tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4'
  and variavel_chave = 'montante_lateral_movel' and tipo = 'validadas';

insert into public.engenharia_tipologia_regras (tipologia_id, tipo, quando, variavel_chave, opcoes, valor_padrao, mensagem, ordem)
select 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4', 'permitir', '{}'::jsonb, 'trilho', array['embutir'], 'embutir', null, 56
where not exists (select 1 from public.engenharia_tipologia_regras x where x.tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4' and x.variavel_chave = 'trilho' and x.tipo = 'permitir');

-- O reforço do mão-de-amigo depende do vento e do tamanho: a pessoa escolhe, sem padrão automático.
update public.engenharia_tipologia_regras
set valor_padrao = null, mensagem = 'Escolha conforme a obra. O comum é o mais usado e o largo é para porta muito grande. O reforço depende da pressão do vento.'
where tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4'
  and variavel_chave = 'montante_mao_amigo' and tipo = 'padrao';

-- Arremate de piso não é usado: some da tela.
insert into public.engenharia_tipologia_regras (tipologia_id, tipo, quando, variavel_chave, opcoes, valor_padrao, mensagem, ordem)
select 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4', 'ocultar', '{}'::jsonb, 'arremate_piso', array[]::text[], null, null, 35
where not exists (select 1 from public.engenharia_tipologia_regras x where x.tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4' and x.variavel_chave = 'arremate_piso' and x.tipo = 'ocultar');

-- Montagem: sequencial é o mesmo que todas móveis; abertura central e canto entram como opção, ainda sem receita própria.
update public.engenharia_tipologia_regras
set opcoes = array['todas_moveis','fixa_movel','abertura_central','canto']
where tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4'
  and variavel_chave = 'montagem' and tipo = 'permitir' and quando = '{}'::jsonb;

-- 4) Receita ativa: aba dupla usa SU280D (as outras respostas do lateral continuam no SU280) e o mão-de-amigo comum ganha os perfis com reforço interno.
update public.engenharia_tipologia_formulas_corte f
set pecas = (
  select jsonb_agg(case when p.peca->>'codigo' = 'SU280' then (p.peca - 'codigo') || '{"grupo":"montante_lateral","variaveis_chave":["montante_lateral_movel"],"mapa_codigo":{"":"SU280","comum_sem_reforco":"SU280","comum_reforco_aba":"SU280","comum_reforco_tubular":"SU280","largo_sem_reforco":"SU280","largo_reforco_aba":"SU280","largo_reforco_tubular":"SU280","largo_reforco_aba_dupla":"SU280D"}}'::jsonb 
    when p.peca->>'grupo' = 'mao_amiga_interna' then jsonb_set(p.peca, '{mapa_codigo}', (p.peca->'mapa_codigo') || '{"comum_reforco_interno":"SU047","comum_reforco_interno_externo":"SU047"}'::jsonb)
    when p.peca->>'grupo' = 'mao_amiga_externa' then jsonb_set(p.peca, '{mapa_codigo}', (p.peca->'mapa_codigo') || '{"comum_reforco_interno":"SU041","comum_reforco_interno_externo":"SU049"}'::jsonb)
    else p.peca end order by p.ordem)
  from jsonb_array_elements(f.pecas) with ordinality as p(peca, ordem)
),
-- Vedações medidas pelo montante lateral passam a seguir o perfil escolhido, SU280 ou SU280D.
acessorios = (
  select jsonb_agg(case when a.item->>'formula_quantidade' ~ '\mSU280\M' then jsonb_set(a.item, '{formula_quantidade}', to_jsonb(regexp_replace(a.item->>'formula_quantidade', '\mSU280\M', 'montante_lateral', 'g'))) else a.item end order by a.ordem)
  from jsonb_array_elements(f.acessorios) with ordinality as a(item, ordem)
)
where f.id = '19bb34a2-dd8b-4511-881b-8ef7d716bd9f' and f.tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4'
  and exists (select 1 from jsonb_array_elements(f.pecas) x where x->>'codigo' = 'SU280');
