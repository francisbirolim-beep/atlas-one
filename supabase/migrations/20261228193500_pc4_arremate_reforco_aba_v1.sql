-- PC4 Suprema (Francis, 28/12/2026): com contramarco o arremate é sempre na face interna, sem outra escolha;
-- com reforço de aba, a única escolha é aba interna (SU280) ou aba dupla, interna e externa (SU280D).
-- O corte do SU280D é igual ao do SU280: 2 peças na mesma altura, como nos orçamentos do W.Vetro.
-- O trilho é sempre o de embutir. Mão-de-amigo comum com reforço interno usa SU047 no lugar do SU040, como no W.Vetro.
-- Rollback: apagar a regra 'permitir' do trilho (ordem 56) as 'ocultar' do perfil_contramarco, do arremate_piso e da altura_travessa_mm, a variável folhas_lado_esquerdo com suas opções e regras, as regras novas de modo_fechamento, puxador e roldana com as opções delas, as regras e variáveis usa_bandeira e altura_bandeira_mm, a variável altura_travessa_mm, as seis opções novas de montagem e restaurar opcoes/valor_padrao/mensagem das regras e pecas da receita a partir dos backups abaixo,
-- apagar os três vidros incluídos na linha Suprema (ordem acima de 100), voltar o nome da opção largo_reforco_aba para 'Perfil largo com reforço de aba' e apagar a opção largo_reforco_aba_dupla.

create table if not exists backup.engenharia_tipologia_regras_pc4_20261228 as
  select * from public.engenharia_tipologia_regras where tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4';
create table if not exists backup.engenharia_tipologia_formulas_corte_pc4_20261228 as
  select * from public.engenharia_tipologia_formulas_corte where tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4';

-- Vidros da linha Suprema: entram o incolor 4 mm comum, o mini boreal 4 mm e o laminado 3+3. O de 8 mm continua fora.
create table if not exists backup.engenharia_vidros_permitidos_20261228 as select * from public.engenharia_vidros_permitidos;
insert into public.engenharia_vidros_permitidos (empresa_id, linha_id, tipologia_id, vidro_referencia_id, padrao, ordem)
select '87897d68-1334-491c-b29b-4065cd83760c', '739bc0f7-90b5-48e3-93cd-13e9f375f215', null, v.id, false, 100 + row_number() over (order by v.especificacao)
from public.wvetro_referencias_vidros v
where v.especificacao in ('INCOLOR 04MM - COMUM', 'MINI-BOREAL 04MM - COMUM', 'LAMINADO INCOLOR 3+3 - LAPIDADO')
on conflict do nothing;

-- 1) Arremate travado com contramarco.
update public.engenharia_tipologia_regras
set opcoes = array['face_interna'], valor_padrao = 'face_interna', mensagem = 'Com contramarco o arremate é sempre na face interna.'
where tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4'
  and variavel_chave = 'arremate' and tipo = 'permitir' and quando = '{"_contramarco":["com"]}'::jsonb;

-- Pedido sem contramarco: o perfil do contramarco nem aparece (a montagem dele já era ocultada). Só fica o arremate, para escolher.
insert into public.engenharia_tipologia_regras (tipologia_id, tipo, quando, variavel_chave, opcoes, valor_padrao, mensagem, ordem)
select 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4', 'ocultar', '{"_contramarco":["sem"]}'::jsonb, 'perfil_contramarco', array[]::text[], null, null, 11
where not exists (select 1 from public.engenharia_tipologia_regras x where x.tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4' and x.variavel_chave = 'perfil_contramarco' and x.tipo = 'ocultar');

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

-- Montagem: sequencial é o mesmo que todas móveis e sai. As outras entram como opção, ainda sem receita própria.
insert into public.engenharia_variavel_opcoes (variavel_id, chave, label, ordem)
select v.id, n.chave, n.label, n.ordem
from public.engenharia_variaveis v
cross join (values ('fixa_movel_esquerda', 'Uma fixa e uma móvel, fixa à esquerda', 11), ('fixa_movel_direita', 'Uma fixa e uma móvel, fixa à direita', 12),
  ('abertura_central_fixas', 'Abertura central com as laterais fixas', 13), ('abertura_central_lateral', 'Abertura central e lateral', 14),
  ('canto_fixas', 'Canto, abre no meio com as laterais fixas', 15), ('canto_lateral', 'Canto, abre no meio e nas laterais', 16)) as n(chave, label, ordem)
where v.chave = 'montagem' and not exists (select 1 from public.engenharia_variavel_opcoes x where x.variavel_id = v.id and x.chave = n.chave);
update public.engenharia_tipologia_regras
set opcoes = array['todas_moveis','fixa_movel_esquerda','fixa_movel_direita','abertura_central_fixas','abertura_central_lateral','canto_fixas','canto_lateral']
where tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4'
  and variavel_chave = 'montagem' and tipo = 'permitir' and quando = '{}'::jsonb;

-- Travessa: quando usa, pergunta a altura dela, logo abaixo.
insert into public.engenharia_variaveis (chave, label, ordem)
select 'altura_travessa_mm', 'Altura da travessa, medida do piso (mm)', coalesce(max(ordem), 0) + 1 from public.engenharia_variaveis
having not exists (select 1 from public.engenharia_variaveis where chave = 'altura_travessa_mm');
update public.engenharia_tipologia_variaveis tv set ordem = tv.ordem + 1
where tv.tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4' and tv.ordem >= 14
  and not exists (select 1 from public.engenharia_tipologia_variaveis x join public.engenharia_variaveis v on v.id = x.variavel_id where x.tipologia_id = tv.tipologia_id and v.chave = 'altura_travessa_mm');
insert into public.engenharia_tipologia_variaveis (tipologia_id, variavel_id, ordem, obrigatorio)
select 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4', v.id, 14, true from public.engenharia_variaveis v
where v.chave = 'altura_travessa_mm' and not exists (select 1 from public.engenharia_tipologia_variaveis x where x.tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4' and x.variavel_id = v.id);
insert into public.engenharia_tipologia_regras (tipologia_id, tipo, quando, variavel_chave, opcoes, valor_padrao, mensagem, ordem)
select 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4', 'ocultar', '{"usa_travessa":["nao"]}'::jsonb, 'altura_travessa_mm', array[]::text[], null, null, 36
where not exists (select 1 from public.engenharia_tipologia_regras x where x.tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4' and x.variavel_chave = 'altura_travessa_mm' and x.tipo = 'ocultar');

-- Bandeira fixa: vidro fixo em cima, separado das folhas por um tubo. A altura digitada no pedido é a total.
insert into public.engenharia_variaveis (chave, label, ordem)
select n.chave, n.label, (select coalesce(max(ordem), 0) from public.engenharia_variaveis) + n.ordem
from (values ('usa_bandeira', 'Bandeira fixa em cima da porta', 1), ('altura_bandeira_mm', 'Altura da bandeira fixa (mm)', 2)) as n(chave, label, ordem)
where not exists (select 1 from public.engenharia_variaveis x where x.chave = n.chave);
insert into public.engenharia_variavel_opcoes (variavel_id, chave, label, ordem)
select v.id, n.chave, n.label, n.ordem from public.engenharia_variaveis v cross join (values ('nao', 'Não', 1), ('sim', 'Sim', 2)) as n(chave, label, ordem)
where v.chave = 'usa_bandeira' and not exists (select 1 from public.engenharia_variavel_opcoes x where x.variavel_id = v.id and x.chave = n.chave);
update public.engenharia_tipologia_variaveis tv set ordem = tv.ordem + 2
where tv.tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4' and tv.ordem >= 15
  and not exists (select 1 from public.engenharia_tipologia_variaveis x join public.engenharia_variaveis v on v.id = x.variavel_id where x.tipologia_id = tv.tipologia_id and v.chave = 'usa_bandeira');
insert into public.engenharia_tipologia_variaveis (tipologia_id, variavel_id, ordem, obrigatorio)
select 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4', v.id, case v.chave when 'usa_bandeira' then 15 else 16 end, true from public.engenharia_variaveis v
where v.chave in ('usa_bandeira', 'altura_bandeira_mm') and not exists (select 1 from public.engenharia_tipologia_variaveis x where x.tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4' and x.variavel_id = v.id);
insert into public.engenharia_tipologia_regras (tipologia_id, tipo, quando, variavel_chave, opcoes, valor_padrao, mensagem, ordem)
select 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4', n.tipo, n.quando::jsonb, n.chave, n.opcoes, n.padrao, null, n.ordem
from (values ('padrao', '{}', 'usa_bandeira', array[]::text[], 'nao', 37), ('ocultar', '{"usa_bandeira":["nao"]}', 'altura_bandeira_mm', array[]::text[], null, 38), ('validadas', '{}', 'usa_bandeira', array['nao'], null, 65)) as n(tipo, quando, chave, opcoes, padrao, ordem)
where not exists (select 1 from public.engenharia_tipologia_regras x where x.tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4' and x.variavel_chave = n.chave and x.tipo = n.tipo);

-- Fechamento: vale a pergunta "Fechadura" (bico de papagaio); "Modo de fechamento" repetia a mesma coisa e sai.
-- Puxador com medida e roldana de 80 ou 100 kg.
insert into public.engenharia_variavel_opcoes (variavel_id, chave, label, ordem)
select v.id, n.chave, n.label, n.ordem from public.engenharia_variaveis v
join (values ('puxador', '600', 'Puxador de 600 mm', 11), ('puxador', '800', 'Puxador de 800 mm', 12), ('puxador', '1000', 'Puxador de 1.000 mm', 13), ('puxador', '1200', 'Puxador de 1.200 mm', 14),
  ('roldana', '80kg', 'Roldana até 80 kg', 0)) as n(variavel, chave, label, ordem) on n.variavel = v.chave
where not exists (select 1 from public.engenharia_variavel_opcoes x where x.variavel_id = v.id and x.chave = n.chave);
insert into public.engenharia_tipologia_regras (tipologia_id, tipo, quando, variavel_chave, opcoes, valor_padrao, mensagem, ordem)
select 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4', n.tipo, '{}'::jsonb, n.chave, n.opcoes, n.padrao, null, n.ordem
from (values ('ocultar', 'modo_fechamento', array[]::text[], null, 39), ('permitir', 'puxador', array['nao','600','800','1000','1200'], 'nao', 40), ('permitir', 'roldana', array['80kg','100kg'], '100kg', 41)) as n(tipo, chave, opcoes, padrao, ordem)
where not exists (select 1 from public.engenharia_tipologia_regras x where x.tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4' and x.variavel_chave = n.chave and x.tipo = n.tipo);

-- Canto: quantas folhas ficam do lado esquerdo; o resto vai para o direito.
insert into public.engenharia_variaveis (chave, label, ordem)
select 'folhas_lado_esquerdo', 'Canto: quantas folhas do lado esquerdo', coalesce(max(ordem), 0) + 1 from public.engenharia_variaveis
having not exists (select 1 from public.engenharia_variaveis where chave = 'folhas_lado_esquerdo');
insert into public.engenharia_variavel_opcoes (variavel_id, chave, label, ordem)
select v.id, n::text, case n when 1 then '1 folha' else n || ' folhas' end, n from public.engenharia_variaveis v cross join generate_series(1, 7) as n
where v.chave = 'folhas_lado_esquerdo' and not exists (select 1 from public.engenharia_variavel_opcoes x where x.variavel_id = v.id and x.chave = n::text);
update public.engenharia_tipologia_variaveis tv set ordem = tv.ordem + 1
where tv.tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4' and tv.ordem >= 11
  and not exists (select 1 from public.engenharia_tipologia_variaveis x join public.engenharia_variaveis v on v.id = x.variavel_id where x.tipologia_id = tv.tipologia_id and v.chave = 'folhas_lado_esquerdo');
insert into public.engenharia_tipologia_variaveis (tipologia_id, variavel_id, ordem, obrigatorio)
select 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4', v.id, 11, true from public.engenharia_variaveis v
where v.chave = 'folhas_lado_esquerdo' and not exists (select 1 from public.engenharia_tipologia_variaveis x where x.tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4' and x.variavel_id = v.id);
insert into public.engenharia_tipologia_regras (tipologia_id, tipo, quando, variavel_chave, opcoes, valor_padrao, mensagem, ordem)
select 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4', n.tipo, n.quando::jsonb, 'folhas_lado_esquerdo', n.opcoes, n.padrao, n.mensagem, n.ordem
from (values ('ocultar', '{"montagem":["todas_moveis","fixa_movel_esquerda","fixa_movel_direita","abertura_central_fixas","abertura_central_lateral"]}', array[]::text[], null, null, 42),
  ('permitir', '{"montagem":["canto_fixas","canto_lateral"]}', array['1','2','3'], '2', 'As outras folhas ficam do lado direito.', 43)) as n(tipo, quando, opcoes, padrao, mensagem, ordem)
where not exists (select 1 from public.engenharia_tipologia_regras x where x.tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4' and x.variavel_chave = 'folhas_lado_esquerdo' and x.tipo = n.tipo);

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
  select jsonb_agg(case when a.item->>'formula_quantidade' ~ '\mSU280\M' then jsonb_set(a.item, '{formula_quantidade}', to_jsonb(regexp_replace(a.item->>'formula_quantidade', '\mSU280\M', 'montante_lateral', 'g')))
    -- Sem fechadura, a fechadura e o contrafecho dela não entram no custo.
    when a.item->>'codigo' in ('FRA820', 'CON409') then a.item || '{"condicao_inativa":{"fechadura":["nao"]}}'::jsonb
    else a.item end order by a.ordem)
  from jsonb_array_elements(f.acessorios) with ordinality as a(item, ordem)
)
where f.id = '19bb34a2-dd8b-4511-881b-8ef7d716bd9f' and f.tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4'
  and exists (select 1 from jsonb_array_elements(f.pecas) x where x->>'codigo' = 'SU280');
