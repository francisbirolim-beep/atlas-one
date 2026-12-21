-- Regras das perguntas da porta de correr 04 folhas Suprema e vidros permitidos por linha (v1).
-- Pedido do Francis (21/12/2026): contramarco geral com exceção por tipologia; com contramarco o arremate é
-- obrigatório; sem contramarco pergunta "quer manter o arremate?"; com fechadura o perfil lateral é largo;
-- com reforço de aba só perfil largo; reforço interno/externo/os dois; trilho; vidros por linha (Suprema sem 8 mm);
-- Master reordena, liga/desliga e cria perguntas por tipologia.
-- ADITIVA: novas colunas com padrão, tabelas novas e inserts idempotentes. Nada é apagado.
-- Rollback: drop das tabelas engenharia_tipologia_regras e engenharia_vidros_permitidos, drop da coluna
-- engenharia_tipologia_variaveis.ativo, apagar a variável reforco_aba e a opção interno_externo de reforco,
-- e restaurar a ordem/obrigatorio dos vínculos da PC4 do backup backup.engenharia_tipologia_variaveis_pc4regras_20261222.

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
  ('permitir', '{"_contramarco":["com"]}', 'perfil_contramarco', array['cm200','cm060','cm174'], 'cm200', null, 12),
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
  ('validadas', '{}', 'montante_mao_amigo', array['comum_sem_reforco','comum_reforco_externo'], null, null, 56),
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
