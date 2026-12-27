-- Número de WhatsApp "só para enviar" (particular de uma pessoa) e fila dos envios que não são atendimento.
-- Fica em tabela separada dos números de atendimento de propósito: a central, as permissões, as regras automáticas e os
-- envios de hoje não enxergam esse número, e conectar um não muda nada do que já funciona. Tudo novo e desligado.
create table if not exists public.whatsapp_canais_envio (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  usuario_id uuid not null references public.usuarios(id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 2 and 60),
  ativo boolean not null default true,
  conexao_pausada boolean not null default false,
  session_slug text not null default 'envio-' || gen_random_uuid(),
  numero_conectado text,
  gateway_status text not null default 'offline',
  gateway_last_seen_at timestamptz,
  gateway_qr_data_url text,
  gateway_qr_updated_at timestamptz,
  gateway_reconnect_requested_at timestamptz,
  criado_por uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists whatsapp_canais_envio_dono_uq on public.whatsapp_canais_envio (empresa_id, usuario_id) where ativo;

create table if not exists public.whatsapp_envio_config (
  empresa_id uuid primary key references public.empresas(id) on delete cascade,
  chat_ativo boolean not null default false,
  metas_canal_id uuid references public.whatsapp_canais_envio(id) on delete restrict,
  tributario_canal_id uuid references public.whatsapp_canais_envio(id) on delete restrict,
  atualizado_por uuid,
  updated_at timestamptz not null default now()
);

-- Número particular de cada pessoa. Só vale depois de confirmado pelo próprio aparelho: o campo whatsapp de usuarios
-- pode ser editado por qualquer pessoa da empresa e não serve para dizer quem está escrevendo.
create table if not exists public.whatsapp_pessoas (
  usuario_id uuid primary key references public.usuarios(id) on delete cascade,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  telefone text check (telefone ~ '^55[1-9][0-9]{9,10}$'),
  confirmado_em timestamptz,
  receber_chat boolean not null default false,
  esperar_abertura boolean not null default true,
  receber_plantao boolean not null default false,
  codigo text check (codigo ~ '^[0-9]{8}$'),
  codigo_ate timestamptz,
  updated_at timestamptz not null default now(),
  check ((telefone is null) = (confirmado_em is null)),
  check (telefone is not null or not (receber_chat or receber_plantao))
);
create unique index if not exists whatsapp_pessoas_telefone_uq on public.whatsapp_pessoas (empresa_id, telefone) where telefone is not null;

create table if not exists public.whatsapp_envios (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  canal_envio_id uuid references public.whatsapp_canais_envio(id) on delete cascade,
  canal_principal_id uuid references public.atendimento_whatsapp_canais(id) on delete cascade,
  origem text not null check (origem in ('chat', 'relatorio', 'plantao', 'aviso')),
  usuario_id uuid references public.usuarios(id) on delete cascade,
  telefone text not null check (telefone ~ '^55[1-9][0-9]{9,10}$'),
  tipo text not null default 'text' check (tipo in ('text', 'document')),
  texto text not null default '',
  payload jsonb not null default '{}',
  chat_conversa_id uuid references public.chat_conversas(id) on delete cascade,
  chat_mensagem_id uuid references public.chat_mensagens(id) on delete cascade,
  atendimento_conversa_id uuid references public.atendimento_conversas(id) on delete cascade,
  atendimento_mensagem_id uuid references public.atendimento_mensagens(id) on delete cascade,
  status text not null default 'pendente' check (status in ('pendente', 'processando', 'enviado', 'erro', 'cancelado')),
  whatsapp_id text,
  erro text,
  created_at timestamptz not null default now(),
  processando_em timestamptz,
  enviado_em timestamptz,
  check (num_nonnulls(canal_envio_id, canal_principal_id) = 1),
  -- Conversa interna e relatório nunca saem pelo número da empresa: quem abre aquele celular leria.
  constraint whatsapp_envios_particular_chk check (origem in ('plantao', 'aviso') or canal_envio_id is not null),
  unique (chat_mensagem_id, usuario_id),
  unique (atendimento_mensagem_id, usuario_id)
);
create index if not exists whatsapp_envios_fila_idx on public.whatsapp_envios (empresa_id, created_at) where status in ('pendente', 'processando');
create index if not exists whatsapp_envios_texto_idx on public.whatsapp_envios (empresa_id, created_at) where texto <> '';
create index if not exists whatsapp_envios_whatsapp_idx on public.whatsapp_envios (empresa_id, whatsapp_id) where whatsapp_id is not null;

create table if not exists public.whatsapp_entradas (
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  whatsapp_id text not null,
  telefone text,
  usuario_id uuid,
  resultado text not null,
  created_at timestamptz not null default now(),
  primary key (empresa_id, whatsapp_id)
);
create index if not exists whatsapp_entradas_telefone_idx on public.whatsapp_entradas (empresa_id, telefone, created_at desc);

alter table public.whatsapp_canais_envio enable row level security;
alter table public.whatsapp_envio_config enable row level security;
alter table public.whatsapp_pessoas enable row level security;
alter table public.whatsapp_envios enable row level security;
alter table public.whatsapp_entradas enable row level security;
revoke all on public.whatsapp_canais_envio, public.whatsapp_envio_config, public.whatsapp_pessoas, public.whatsapp_envios, public.whatsapp_entradas from public, anon, authenticated;
grant select, insert, update, delete on public.whatsapp_canais_envio, public.whatsapp_envio_config, public.whatsapp_pessoas, public.whatsapp_envios, public.whatsapp_entradas to service_role;

-- Do começo do primeiro turno ao fim do último, no fuso da empresa. O almoço conta como aberto; o recesso, como fechado.
create or replace function public.atlas_empresa_aberta(p_empresa uuid, p_agora timestamptz default now()) returns boolean language plpgsql stable security definer set search_path = '' as $f$
declare c record; l timestamp; t jsonb;
begin
  select horario_atendimento_ativo, horario_timezone, horario_semanal, recesso_inicio, recesso_fim into c from public.atendimento_whatsapp_canais where empresa_id = p_empresa and principal and ativo;
  if not found then return true; end if;
  l := p_agora at time zone coalesce(c.horario_timezone, 'America/Sao_Paulo');
  if c.recesso_inicio is not null and l::date between c.recesso_inicio and c.recesso_fim then return false; end if;
  if c.horario_atendimento_ativo is not true then return true; end if;
  t := c.horario_semanal -> (array['dom','seg','ter','qua','qui','sex','sab'])[extract(dow from l)::int + 1];
  if t is null or jsonb_typeof(t) <> 'array' or jsonb_array_length(t) = 0 then return false; end if;
  return (select l::time >= min((x->>'inicio')::time) and l::time < max((x->>'fim')::time) from jsonb_array_elements(t) x);
end $f$;

-- Próximo envio de um número. Serve ao número só de envio e, para avisos de plantão, ao principal.
create or replace function public.atlas_envio_proximo(p_empresa uuid, p_canal uuid) returns jsonb language plpgsql security definer set search_path = '' as $f$
declare s record; v_aberta boolean;
begin
  if not exists (select 1 from public.whatsapp_envios where empresa_id = p_empresa and texto <> '')
    and not exists (select 1 from public.whatsapp_envios where empresa_id = p_empresa and status in ('pendente', 'processando')) then return null; end if;
  -- O texto só fica aqui até o dia seguinte: a conversa está no Atlas.
  update public.whatsapp_envios set texto = '' where empresa_id = p_empresa and texto <> '' and status not in ('pendente', 'processando') and created_at < now() - interval '1 day' and coalesce(enviado_em, '-infinity') < now() - interval '1 day';
  -- Sem confirmação não se manda de novo: poderia chegar duas vezes.
  update public.whatsapp_envios set status = 'erro', erro = 'Sem confirmação do envio.' where empresa_id = p_empresa and status = 'processando' and processando_em < now() - interval '5 minutes';
  update public.whatsapp_envios e set status = 'cancelado' where e.empresa_id = p_empresa and e.status = 'pendente' and (
    e.created_at < now() - case when e.origem = 'chat' then interval '20 days' else interval '2 days' end
    or e.origem = 'chat' and (
      not exists (select 1 from public.whatsapp_envio_config c where c.empresa_id = p_empresa and c.chat_ativo)
      or not exists (select 1 from public.whatsapp_pessoas p where p.usuario_id = e.usuario_id and p.telefone = e.telefone and p.receber_chat)
      -- Já leu no Atlas: não precisa da cópia.
      or exists (select 1 from public.chat_mensagens m join public.chat_participantes cp on cp.conversa_id = m.conversa_id and cp.usuario_id = e.usuario_id where m.id = e.chat_mensagem_id and cp.ultima_leitura_em >= m.created_at))
    or e.origem = 'plantao' and (
      not exists (select 1 from public.whatsapp_pessoas p where p.usuario_id = e.usuario_id and p.telefone = e.telefone and p.receber_plantao)
      or not exists (select 1 from public.atendimento_conversas a where a.id = e.atendimento_conversa_id and a.responsavel_id = e.usuario_id and a.status <> 'finalizado')));
  v_aberta := public.atlas_empresa_aberta(p_empresa);
  select e.* into s from public.whatsapp_envios e left join public.whatsapp_pessoas p on p.usuario_id = e.usuario_id
    where e.empresa_id = p_empresa and e.status = 'pendente' and (e.canal_envio_id = p_canal or e.canal_principal_id = p_canal)
      and (e.origem <> 'chat' or e.created_at < now() - interval '15 seconds' and (v_aberta or not coalesce(p.esperar_abertura, true)))
    order by e.created_at, e.id limit 1 for update of e skip locked;
  if not found then return null; end if;
  update public.whatsapp_envios set status = 'processando', processando_em = now() where id = s.id;
  return jsonb_build_object('id', s.id, 'telefone', s.telefone, 'tipo', s.tipo, 'texto', s.texto, 'payload', s.payload, 'created_at', s.created_at);
end $f$;

create or replace function public.atlas_envio_confirmar(p_empresa uuid, p_canal uuid, p_id uuid, p_ok boolean, p_whatsapp_id text, p_erro text) returns boolean language sql security definer set search_path = '' as $f$
  with x as (update public.whatsapp_envios set status = case when p_ok then 'enviado' else 'erro' end, whatsapp_id = p_whatsapp_id, erro = case when p_ok then null else left(p_erro, 300) end, enviado_em = case when p_ok then now() end
    where id = p_id and empresa_id = p_empresa and (canal_envio_id = p_canal or canal_principal_id = p_canal) and status in ('processando', 'erro') returning 1) select exists (select 1 from x);
$f$;
revoke all on function public.atlas_empresa_aberta(uuid, timestamptz), public.atlas_envio_proximo(uuid, uuid), public.atlas_envio_confirmar(uuid, uuid, uuid, boolean, text, text) from public, anon, authenticated;
grant execute on function public.atlas_empresa_aberta(uuid, timestamptz), public.atlas_envio_proximo(uuid, uuid), public.atlas_envio_confirmar(uuid, uuid, uuid, boolean, text, text) to service_role;
