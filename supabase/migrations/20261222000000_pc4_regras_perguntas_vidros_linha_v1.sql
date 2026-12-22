-- Regras das perguntas da porta de correr 04 folhas Suprema e vidros permitidos por linha (v1).
-- Pedido do Francis (21/12/2026): contramarco geral com exceção por tipologia; com contramarco o arremate é
-- obrigatório; sem contramarco pergunta "quer manter o arremate?"; com fechadura o perfil lateral é largo;
-- com reforço de aba só perfil largo; reforço interno/externo/os dois; trilho; vidros por linha (Suprema sem 8 mm);
-- Master reordena, liga/desliga e cria perguntas por tipologia.
-- ADITIVA: novas colunas com padrão, tabelas novas e inserts idempotentes. Nada é apagado.
-- Rollback: drop das tabelas engenharia_tipologia_regras e engenharia_vidros_permitidos, drop da coluna
-- engenharia_tipologia_variaveis.ativo, apagar a variável reforco_aba e a opção interno_externo de reforco,
-- restaurar a ordem/obrigatorio dos vínculos da PC4 do backup backup.engenharia_tipologia_variaveis_pc4regras_20261222
-- e a receita (pecas/vidro/acessorios/versao=3) do backup backup.engenharia_tipologia_formulas_corte_pc4regras_20261222.

-- 1) Pergunta ligada/desligada por tipologia (flag do Master). Padrão: ligada.
alter table public.engenharia_tipologia_variaveis add column if not exists ativo boolean not null default true;

-- 2) Regras entre perguntas (base técnica compartilhada; tipologia_id nulo = vale para todas).
create table if not exists public.engenharia_tipologia_regras (
  id uuid primary key default gen_random_uuid(),
  tipologia_id uuid references public.tipologias(id) on delete cascade,
  tipo text not null check (tipo in ('permitir', 'validadas', 'padrao', 'ocultar', 'pergunta')),
  quando jsonb not null default '{}'::jsonb,
  variavel_chave text not null,
  opcoes text[] not null default '{}',
  valor_padrao text,
  mensagem text,
  ordem integer not null default 0,
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists engenharia_tipologia_regras_tipologia_idx on public.engenharia_tipologia_regras (tipologia_id, ordem);
alter table public.engenharia_tipologia_regras enable row level security;
revoke all on public.engenharia_tipologia_regras from anon, authenticated;

-- 3) Vidros permitidos por linha (e opcionalmente por tipologia), por empresa.
create table if not exists public.engenharia_vidros_permitidos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null,
  linha_id uuid not null references public.linhas_tecnicas(id) on delete cascade,
  tipologia_id uuid references public.tipologias(id) on delete cascade,
  vidro_referencia_id uuid not null references public.wvetro_referencias_vidros(id) on delete cascade,
  padrao boolean not null default false,
  ordem integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists engenharia_vidros_permitidos_unico on public.engenharia_vidros_permitidos
  (empresa_id, linha_id, coalesce(tipologia_id, '00000000-0000-0000-0000-000000000000'::uuid), vidro_referencia_id);
alter table public.engenharia_vidros_permitidos enable row level security;
revoke all on public.engenharia_vidros_permitidos from anon, authenticated;

-- 4) Perguntas novas no catálogo
insert into public.engenharia_variaveis (chave, label, ordem)
select 'reforco_aba', 'Reforço de aba (onde vai a fechadura)', (select coalesce(max(ordem), -1) + 1 from public.engenharia_variaveis)
where not exists (select 1 from public.engenharia_variaveis where chave = 'reforco_aba');
insert into public.engenharia_variavel_opcoes (variavel_id, chave, label, ordem)
select v.id, o.chave, o.label, o.ordem from public.engenharia_variaveis v,
  (values ('sim', 'Sim', 0), ('nao', 'Não', 1)) as o(chave, label, ordem)
where v.chave = 'reforco_aba'
  and not exists (select 1 from public.engenharia_variavel_opcoes x where x.variavel_id = v.id and x.chave = o.chave);
insert into public.engenharia_variavel_opcoes (variavel_id, chave, label, ordem)
select v.id, 'interno_externo', 'Reforço interno e externo', 3 from public.engenharia_variaveis v
where v.chave = 'reforco'
  and not exists (select 1 from public.engenharia_variavel_opcoes x where x.variavel_id = v.id and x.chave = 'interno_externo');

-- 5) PC4 Suprema: liga Fechadura e Reforço de aba e reordena na sequência do Francis
insert into public.engenharia_tipologia_variaveis (tipologia_id, variavel_id, ordem, obrigatorio)
select 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4', v.id, 0, true from public.engenharia_variaveis v
where v.chave in ('fechadura', 'reforco_aba')
  and not exists (select 1 from public.engenharia_tipologia_variaveis tv where tv.tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4' and tv.variavel_id = v.id);
update public.engenharia_tipologia_variaveis tv set ordem = o.ordem
from public.engenharia_variaveis v,
  (values ('perfil_contramarco', 1), ('montagem_contramarco', 2), ('arremate', 3), ('fechadura', 4), ('reforco_aba', 5),
          ('montante_lateral_movel', 6), ('montante_mao_amigo', 7), ('trilho', 8), ('arremate_piso', 9), ('montagem', 10),
          ('largura_inferior_folha', 11), ('perfil_superior_folha', 12), ('usa_travessa', 13), ('baguete', 14),
          ('modo_fechamento', 15), ('puxador', 16), ('roldana', 17), ('folga_largura_mm', 18), ('folga_altura_mm', 19), ('folhas', 20)) as o(chave, ordem)
where tv.variavel_id = v.id and v.chave = o.chave and tv.tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4';

-- 6) Regras da PC4 Suprema. "_contramarco" = resposta com/sem do orçamento (geral da obra ou da tipologia).
insert into public.engenharia_tipologia_regras (tipologia_id, tipo, quando, variavel_chave, opcoes, valor_padrao, mensagem, ordem)
select 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4', r.tipo, r.quando::jsonb, r.variavel_chave, r.opcoes, r.valor_padrao, r.mensagem, r.ordem
from (values
  ('permitir', '{"_contramarco":["sem"]}', 'perfil_contramarco', array['sem_contramarco'], 'sem_contramarco', null, 10),
  ('ocultar',  '{"_contramarco":["sem"]}', 'montagem_contramarco', array[]::text[], null, null, 11),
  -- Contramarcos que a empresa usa nesta tipologia: CM060 e CM200 (CM174 continua no catálogo, só não aparece aqui).
  ('permitir', '{}', 'perfil_contramarco', array['sem_contramarco','cm200','cm060'], null, null, 9),
  ('permitir', '{"_contramarco":["com"]}', 'perfil_contramarco', array['cm200','cm060'], 'cm200', null, 12),
  ('permitir', '{"_contramarco":["com"]}', 'arremate', array['face_interna','arremate_face_interna_reto'], 'face_interna', 'Com contramarco o arremate é obrigatório.', 13),
  ('pergunta', '{"_contramarco":["sem"]}', 'arremate', array[]::text[], null, 'Sem contramarco: quer manter o arremate?', 14),
  ('permitir', '{"fechadura":["sim"]}', 'montante_lateral_movel', array['largo_sem_reforco','largo_reforco_aba','largo_reforco_tubular'], 'largo_reforco_aba', 'Com fechadura o perfil lateral tem que ser largo.', 20),
  ('permitir', '{"reforco_aba":["sim"]}', 'montante_lateral_movel', array['largo_reforco_aba'], 'largo_reforco_aba', 'Com reforço de aba só existe perfil largo.', 21),
  ('permitir', '{"reforco_aba":["nao"]}', 'montante_lateral_movel', array['comum_sem_reforco','comum_reforco_tubular','largo_sem_reforco','largo_reforco_tubular'], null, null, 22),
  ('permitir', '{}', 'montagem', array['todas_moveis','fixa_movel'], 'todas_moveis', null, 23),
  ('padrao', '{}', 'fechadura', array[]::text[], 'sim', null, 30),
  ('padrao', '{}', 'reforco_aba', array[]::text[], 'sim', null, 31),
  ('padrao', '{}', 'montante_mao_amigo', array[]::text[], 'comum_reforco_externo', null, 32),
  ('padrao', '{}', 'trilho', array[]::text[], 'embutir', null, 33),
  ('padrao', '{}', 'arremate_piso', array[]::text[], 'nao', null, 34),
  ('padrao', '{}', 'largura_inferior_folha', array[]::text[], 'perfil_su225', null, 35),
  ('padrao', '{}', 'montagem_contramarco', array[]::text[], 'conector_plastico', null, 36),
  -- Opções conferidas com o W.Vetro (orçamento 1455). As demais aparecem com aviso "ainda não validado".
  ('validadas', '{}', 'perfil_contramarco', array['sem_contramarco','cm200'], null, null, 50),
  ('validadas', '{}', 'montagem_contramarco', array['conector_plastico'], null, null, 51),
  ('validadas', '{}', 'arremate', array['face_interna','sem'], null, null, 52),
  ('validadas', '{}', 'fechadura', array['sim'], null, null, 53),
  ('validadas', '{}', 'reforco_aba', array['sim'], null, null, 54),
  ('validadas', '{}', 'montante_lateral_movel', array['largo_reforco_aba'], null, null, 55),
  ('validadas', '{}', 'montante_mao_amigo', array['comum_sem_reforco','comum_reforco_externo','largo_reforco_externo'], null, null, 56),
  ('validadas', '{}', 'trilho', array['embutir'], null, null, 57),
  ('validadas', '{}', 'arremate_piso', array['nao'], null, null, 58),
  ('validadas', '{}', 'montagem', array['todas_moveis'], null, null, 59),
  ('validadas', '{}', 'largura_inferior_folha', array['perfil_su225','perfil_su246'], null, null, 60),
  ('validadas', '{}', 'usa_travessa', array['nao'], null, null, 61),
  ('validadas', '{}', 'baguete', array['quadrado'], null, null, 62),
  ('validadas', '{}', 'puxador', array['nao'], null, null, 63),
  ('validadas', '{}', 'roldana', array['100kg'], null, null, 64)
) as r(tipo, quando, variavel_chave, opcoes, valor_padrao, mensagem, ordem)
where not exists (select 1 from public.engenharia_tipologia_regras x where x.tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4');

-- 7) Vidros por linha da empresa atual (cada empresa configura os seus; sem cadastro a linha mostra todos).
-- Linha Suprema: 6 mm (comum, temperado, espelho, refletivo, película) e "sem vidro"; nada de 8 mm ou maior.
insert into public.engenharia_vidros_permitidos (empresa_id, linha_id, tipologia_id, vidro_referencia_id, padrao, ordem)
select '87897d68-1334-491c-b29b-4065cd83760c', '739bc0f7-90b5-48e3-93cd-13e9f375f215', null, v.id,
  v.especificacao = 'INCOLOR 06MM - TEMPERADO', row_number() over (order by v.especificacao)
from public.wvetro_referencias_vidros v
where (v.especificacao ~* '(^|[^0-9])0?6 ?MM' or v.especificacao = 'SEM VIDRO') and v.especificacao !~* 'LAMINADO'
on conflict do nothing;
-- Maxim-Ar (L. Suprema): padrão mini-boreal 4 mm comum; opções 6 mm temperado e 6 mm comum.
insert into public.engenharia_vidros_permitidos (empresa_id, linha_id, tipologia_id, vidro_referencia_id, padrao, ordem)
select '87897d68-1334-491c-b29b-4065cd83760c', '739bc0f7-90b5-48e3-93cd-13e9f375f215', '4aeb8629-221b-42cd-9379-c0ae1bcaf045', v.id,
  v.especificacao = 'MINI-BOREAL 04MM - COMUM', case v.especificacao when 'MINI-BOREAL 04MM - COMUM' then 1 when 'INCOLOR 06MM - TEMPERADO' then 2 else 3 end
from public.wvetro_referencias_vidros v
where v.especificacao in ('MINI-BOREAL 04MM - COMUM', 'INCOLOR 06MM - TEMPERADO', 'INCOLOR 06MM - COMUM')
on conflict do nothing;

-- 8) Receita v4 da PC4 Suprema: mão-de-amigo LARGO com reforço externo (W.Vetro orçamento 1455, 2500x2500).
-- Interno SU243 + externo SU290; travessas, baguete horizontal e vidro 16 mm menores por folha; GUA171 acompanha.
-- Só troca a receita se ainda estiver na versão 3 (a validada em 21/12/2026). As 6 amostras da v3 continuam iguais
-- (scripts/test-pc4-suprema-largo-wvetro.cjs). Largo conferido em 4 amostras: 2000x2200 e 2500x2500, sem e com contramarco CM200.
update public.engenharia_tipologia_formulas_corte
set pecas = $rc$[{"eixo":"L","codigo":"CM200","formula":"Largura - 48","descricao":"Contramarco horizontal","quantidade":1,"condicao_ativa":{"perfil_contramarco":["cm200"]}},{"eixo":"H","codigo":"CM200","formula":"Altura - 24","descricao":"Contramarco vertical","quantidade":2,"condicao_ativa":{"perfil_contramarco":["cm200"]}},{"eixo":"L","codigo":"MP347","formula":"LF + 48","condicoes":[{"quando":{"perfil_contramarco":["cm200"]},"formula":"LF + 24"}],"descricao":"Arremate interno horizontal","quantidade":1,"condicao_ativa":{"arremate":["face_interna","arremate_face_interna_reto"]}},{"eixo":"H","codigo":"MP347","formula":"HF + 26","condicoes":[{"quando":{"perfil_contramarco":["cm200"]},"formula":"HF + 14"}],"descricao":"Arremate interno vertical","quantidade":2,"condicao_ativa":{"arremate":["face_interna","arremate_face_interna_reto"]}},{"eixo":"L","codigo":"SU121","formula":"LF - 26","condicoes":[{"quando":{"perfil_contramarco":["cm200"]},"formula":"LF - 50"}],"descricao":"Marco superior / correr 4","quantidade":1},{"eixo":"L","codigo":"TMC","formula":"LF - 26","condicoes":[{"quando":{"perfil_contramarco":["cm200"]},"formula":"LF - 50"}],"descricao":"Trilho macarrão embutido","quantidade":4},{"eixo":"H","codigo":"SU123","formula":"HF","condicoes":[{"quando":{"perfil_contramarco":["cm200"]},"formula":"HF - 12"}],"descricao":"Marco lateral / correr 4","quantidade":2},{"eixo":"H","codigo":"SU008","formula":"HF - 13","condicoes":[{"quando":{"perfil_contramarco":["cm200"]},"formula":"HF - 25"}],"descricao":"Mata-junta / complemento do marco","quantidade":2},{"eixo":"L","codigo":"SU053","formula":"(LF - 198.8) / 4","condicoes":[{"quando":{"perfil_contramarco":["cm200"]},"formula":"(LF - 222.8) / 4"},{"quando":{"montante_mao_amigo":["largo_reforco_externo"]},"formula":"(LF - 263.8) / 4"},{"quando":{"perfil_contramarco":["cm200"],"montante_mao_amigo":["largo_reforco_externo"]},"formula":"(LF - 287.8) / 4"}],"descricao":"Travessa superior da folha","quantidade":4,"arredondamento":"truncar"},{"eixo":"L","grupo":"travessa_inferior","variaveis_chave":["largura_inferior_folha"],"mapa_codigo":{"":"SU225","perfil_su225":"SU225","perfil_su246":"SU246"},"formula":"(LF - 198.8) / 4","condicoes":[{"quando":{"perfil_contramarco":["cm200"]},"formula":"(LF - 222.8) / 4"},{"quando":{"montante_mao_amigo":["largo_reforco_externo"]},"formula":"(LF - 263.8) / 4"},{"quando":{"perfil_contramarco":["cm200"],"montante_mao_amigo":["largo_reforco_externo"]},"formula":"(LF - 287.8) / 4"}],"descricao":"Travessa inferior da folha","quantidade":4,"arredondamento":"truncar"},{"eixo":"H","codigo":"SU280","formula":"HF - 30","condicoes":[{"quando":{"perfil_contramarco":["cm200"]},"formula":"HF - 42"}],"descricao":"Montante lateral com reforço de aba","quantidade":2},{"eixo":"H","formula":"HF - 30","condicoes":[{"quando":{"perfil_contramarco":["cm200"]},"formula":"HF - 42"}],"descricao":"Mão-amiga interna","quantidade":3,"grupo":"mao_amiga_interna","variaveis_chave":["montante_mao_amigo"],"mapa_codigo":{"":"SU040","comum_sem_reforco":"SU040","comum_reforco_interno":"SU040","comum_reforco_externo":"SU040","comum_reforco_interno_externo":"SU040","largo_reforco_externo":"SU243"}},{"eixo":"H","grupo":"mao_amiga_externa","variaveis_chave":["montante_mao_amigo"],"mapa_codigo":{"":"SU041","comum_sem_reforco":"SU041","comum_reforco_externo":"SU049","largo_reforco_externo":"SU290"},"formula":"HF - 30","condicoes":[{"quando":{"perfil_contramarco":["cm200"]},"formula":"HF - 42"}],"descricao":"Mão-amiga externa","quantidade":3},{"eixo":"L","codigo":"SU102","formula":"(LF - 198.8) / 4","condicoes":[{"quando":{"perfil_contramarco":["cm200"]},"formula":"(LF - 222.8) / 4"},{"quando":{"montante_mao_amigo":["largo_reforco_externo"]},"formula":"(LF - 263.8) / 4"},{"quando":{"perfil_contramarco":["cm200"],"montante_mao_amigo":["largo_reforco_externo"]},"formula":"(LF - 287.8) / 4"}],"descricao":"Baguete horizontal","quantidade":8,"arredondamento":"truncar"},{"eixo":"H","codigo":"SU102","formula":"HF - 181","condicoes":[{"quando":{"perfil_contramarco":["cm200"]},"formula":"HF - 193"},{"quando":{"largura_inferior_folha":["perfil_su246"]},"formula":"HF - 146"},{"quando":{"perfil_contramarco":["cm200"],"largura_inferior_folha":["perfil_su246"]},"formula":"HF - 158"}],"descricao":"Baguete vertical","quantidade":8}]$rc$::jsonb,
    vidro = $rc${"quantidade":4,"formula_largura":"FLOOR((LF - 222.8) / 4)","condicoes_largura":[{"quando":{"perfil_contramarco":["cm200"]},"formula":"FLOOR((LF - 246.8) / 4)"},{"quando":{"montante_mao_amigo":["largo_reforco_externo"]},"formula":"FLOOR((LF - 287.8) / 4)"},{"quando":{"perfil_contramarco":["cm200"],"montante_mao_amigo":["largo_reforco_externo"]},"formula":"FLOOR((LF - 311.8) / 4)"}],"formula_altura":"HF - 163","condicoes_altura":[{"quando":{"perfil_contramarco":["cm200"]},"formula":"HF - 175"},{"quando":{"largura_inferior_folha":["perfil_su246"]},"formula":"HF - 128"},{"quando":{"perfil_contramarco":["cm200"],"largura_inferior_folha":["perfil_su246"]},"formula":"HF - 140"}]}$rc$::jsonb,
    acessorios = $rc$[{"codigo":"NYL335","status":"validada","descricao":"Vedação superior","formula_quantidade":"3"},{"codigo":"NYL332","status":"validada","descricao":"Guia deslizante com placa","formula_quantidade":"16"},{"codigo":"NYL414","status":"validada","descricao":"Batedeira BAT-FLEX","formula_quantidade":"12"},{"codigo":"FRA820","status":"validada","descricao":"Fechadura bico de papagaio","formula_quantidade":"2"},{"codigo":"CON409","status":"validada","descricao":"Contrafecho lateral","formula_quantidade":"2"},{"codigo":"RPCS100","status":"validada","descricao":"Roldana 100 kg","formula_quantidade":"8"},{"codigo":"FIT206","status":"validada","descricao":"Fita 5 x 6 mm","formula_quantidade":"SU280 * 3 / 1000"},{"codigo":"FIT246","status":"validada","descricao":"Fita 7,6 x 6 mm","formula_quantidade":"SU280 * 4 / 1000"},{"codigo":"FIT212","status":"validada","descricao":"Fita 5 x 8 mm","formula_quantidade":"Largura * 4 / 1000","condicoes":[{"quando":{"perfil_contramarco":["cm200"]},"formula":"(Largura - 24) * 4 / 1000"}]},{"codigo":"GUA171","status":"validada","descricao":"Guarnição espuma 11 x 3,2 mm","formula_quantidade":"(SU121 - 170.6) * 2 / 1000","condicoes":[{"quando":{"montante_mao_amigo":["largo_reforco_externo"]},"formula":"(SU121 - 235.6) * 2 / 1000"}]},{"codigo":"GUA258","status":"validada","descricao":"Guarnição espuma 11 x 4,8 mm","formula_quantidade":"SU280 * 8 / 1000"},{"codigo":"GUA259","status":"validada","descricao":"Guarnição cunha do vidro","formula_quantidade":"GUA258 + GUA171"},{"codigo":"PAR435","status":"validada","descricao":"Parafuso de marco/montagem das folhas","formula_quantidade":"32"},{"codigo":"NYL042","status":"validada","descricao":"Botão tampa-furo","formula_quantidade":"16"},{"codigo":"PAR1023","status":"validada","descricao":"Parafuso mata-junta","formula_quantidade":"2 * (CEIL(Altura / 500) + 1)"},{"codigo":"NYL357","status":"validada","descricao":"Tampa da mão de amigo","formula_quantidade":"6"},{"codigo":"NYL190","status":"validada","descricao":"Botão de fixação do arremate","formula_quantidade":"CEIL(Largura / 500) + 2 * CEIL(Altura / 500)","condicao_ativa":{"arremate":["face_interna","arremate_face_interna_reto"]}},{"codigo":"PAR1025","status":"validada","descricao":"Parafuso do contramarco/arremate","formula_quantidade":"CEIL(Largura / 500) + 2 * CEIL(Altura / 500)","condicao_ativa":{"perfil_contramarco":["cm200"]}},{"codigo":"CHU838","status":"validada","descricao":"Chumbador de alumínio multiuso","formula_quantidade":"CEIL(Largura / 500) + 2 * CEIL(Altura / 500)","condicao_ativa":{"perfil_contramarco":["cm200"]}},{"codigo":"NYL-10002","status":"validada","descricao":"Conexão de nylon para contramarco CM","formula_quantidade":"2","condicao_ativa":{"perfil_contramarco":["cm200"],"montagem_contramarco":["conector_plastico"]}},{"codigo":"PAR1037","status":"validada","descricao":"Parafuso de fixação","formula_quantidade":"CEIL(Largura / 500) + 2 * CEIL(Altura / 500)","condicao_inativa":{"perfil_contramarco":["cm200"]}},{"codigo":"BUC755","status":"validada","descricao":"Bucha S-8","formula_quantidade":"CEIL(Largura / 500) + 2 * CEIL(Altura / 500)","condicao_inativa":{"perfil_contramarco":["cm200"]}},{"codigo":"SIL-PU","status":"validada","descricao":"Silicone PU","formula_quantidade":"(Largura * 2 + Altura * 2) / 6000","condicoes":[{"quando":{"perfil_contramarco":["cm200"]},"formula":"((Largura - 24) * 2 + (Altura - 24) * 2) / 6000"}]}]$rc$::jsonb,
    versao = 4,
    observacoes = coalesce(observacoes, '') || E'\n22/12/2026: v4 com mão-de-amigo largo com reforço externo (SU243/SU290), igual ao W.Vetro.',
    metadados_editor = coalesce(metadados_editor, '{}'::jsonb) || '{"validacao_wvetro_largo_20261221": {"orcamento_wvetro": 1455, "amostras": 4, "divergencias": 0}}'::jsonb
where id = '19bb34a2-dd8b-4511-881b-8ef7d716bd9f' and tipologia_id = 'ee553629-edd9-46bb-a68f-35eb0b9f3ef4' and versao = 3;
