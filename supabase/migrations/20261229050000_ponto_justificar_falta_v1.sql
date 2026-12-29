-- Atlas Ponto: a pessoa justifica a falta com foto ou PDF e o RH valida.
-- Aceita, o dia deixa de ser falta e o arquivo entra nos documentos da pessoa. Nada é apagado: cada mudança fica no histórico.
-- Volta: a tabela nova pode ficar sem uso; os tipos a mais nas duas listas não afetam o que já existe.
alter table public.rh_afastamentos drop constraint if exists rh_afastamentos_tipo_check;
alter table public.rh_afastamentos add constraint rh_afastamentos_tipo_check check (tipo in ('ferias', 'folga', 'feriado', 'atestado', 'justificada', 'falta'));
alter table public.rh_documentos drop constraint if exists rh_documentos_tipo_check;
alter table public.rh_documentos add constraint rh_documentos_tipo_check check (tipo in ('contrato', 'aditivo', 'atestado', 'outro'));

create table if not exists public.rh_justificativas (
  id uuid primary key,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  rh_pessoa_id uuid not null references public.rh_pessoas(id) on delete restrict,
  usuario_id uuid not null,
  motivo text not null check (motivo in ('atestado', 'comparecimento', 'legal', 'outro')),
  inicio date not null,
  fim date not null,
  -- Só parte do dia: consulta, exame. Sem horas, vale o dia inteiro.
  hora_de time,
  hora_ate time,
  detalhe text check (detalhe is null or char_length(detalhe) <= 300),
  arquivo_path text unique,
  arquivo_nome text check (arquivo_nome is null or char_length(arquivo_nome) <= 200),
  situacao text not null default 'pendente' check (situacao in ('pendente', 'aceita', 'recusada', 'cancelada')),
  resposta text check (resposta is null or char_length(resposta) <= 300),
  decidido_por_id uuid,
  decidido_por_nome text,
  decidido_em timestamptz,
  original_em timestamptz,
  original_por_nome text,
  afastamento_id uuid references public.rh_afastamentos(id) on delete restrict,
  historico jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  check (fim >= inicio and fim - inicio <= 365),
  check ((hora_de is null) = (hora_ate is null)),
  check (hora_de is null or (hora_ate > hora_de and inicio = fim))
);
create index if not exists rh_justificativas_pessoa_idx on public.rh_justificativas (empresa_id, rh_pessoa_id, inicio desc);
create index if not exists rh_justificativas_pendentes_idx on public.rh_justificativas (empresa_id) where situacao = 'pendente';
create unique index if not exists rh_justificativas_afastamento_uq on public.rh_justificativas (afastamento_id) where afastamento_id is not null;
alter table public.rh_justificativas enable row level security;
revoke all on public.rh_justificativas from public, anon, authenticated;
grant select, insert, update on public.rh_justificativas to service_role;

-- Aceitar, recusar ou mudar a decisão, tudo de uma vez: ou grava tudo ou não grava nada.
create or replace function public.rh_justificativa_decidir(p_empresa_id uuid, p_id uuid, p_decisao text, p_resposta text, p_usuario_id uuid, p_nome text)
returns public.rh_justificativas language plpgsql security definer set search_path = '' as $f$
declare j public.rh_justificativas; v_afastamento uuid;
begin
  if p_decisao not in ('aceita', 'recusada') then raise exception 'JUSTIFICATIVA_DECISAO'; end if;
  select * into j from public.rh_justificativas where empresa_id = p_empresa_id and id = p_id for update;
  if not found then raise exception 'JUSTIFICATIVA_NAO_ENCONTRADA'; end if;
  if j.situacao = p_decisao then return j; end if;
  if j.situacao = 'cancelada' then raise exception 'JUSTIFICATIVA_CANCELADA'; end if;

  if p_decisao = 'aceita' then
    if j.hora_de is null then
      -- Falta já lançada nesses mesmos dias deixa de valer. Outro lançamento no período precisa ser visto pelo RH.
      update public.rh_afastamentos set cancelado_em = now(), cancelado_por_id = p_usuario_id, cancelado_por_nome = p_nome
        where empresa_id = p_empresa_id and rh_pessoa_id = j.rh_pessoa_id and cancelado_em is null and tipo = 'falta' and inicio >= j.inicio and fim <= j.fim;
      if exists (select 1 from public.rh_afastamentos a where a.empresa_id = p_empresa_id and a.rh_pessoa_id = j.rh_pessoa_id and a.cancelado_em is null and a.inicio <= j.fim and a.fim >= j.inicio)
        then raise exception 'JUSTIFICATIVA_CONFLITO'; end if;
      insert into public.rh_afastamentos (empresa_id, rh_pessoa_id, tipo, inicio, fim, observacao, lote_id, criado_por_id, criado_por_nome)
        values (p_empresa_id, j.rh_pessoa_id, case when j.motivo = 'atestado' then 'atestado' else 'justificada' end, j.inicio, j.fim, 'Justificativa enviada pelo ponto', gen_random_uuid(), p_usuario_id, p_nome)
        returning id into v_afastamento;
    end if;
    if j.arquivo_path is not null then
      insert into public.rh_documentos (empresa_id, rh_pessoa_id, tipo, titulo, data_documento, arquivo_path, arquivo_nome, criado_por_id, criado_por_nome)
        values (p_empresa_id, j.rh_pessoa_id, 'atestado', case j.motivo when 'atestado' then 'Atestado' when 'comparecimento' then 'Declaração de comparecimento' else 'Justificativa de falta' end || ' de ' || to_char(j.inicio, 'DD/MM/YYYY'), j.inicio, j.arquivo_path, j.arquivo_nome, p_usuario_id, p_nome)
        on conflict (arquivo_path) do nothing;
    end if;
  elsif j.afastamento_id is not null then
    -- Solta o vínculo antes, para o cancelamento abaixo não devolver a justificativa para validação.
    update public.rh_justificativas set afastamento_id = null where id = j.id;
    update public.rh_afastamentos set cancelado_em = now(), cancelado_por_id = p_usuario_id, cancelado_por_nome = p_nome where id = j.afastamento_id and cancelado_em is null;
  end if;

  update public.rh_justificativas set situacao = p_decisao, resposta = nullif(left(btrim(coalesce(p_resposta, '')), 300), ''), decidido_por_id = p_usuario_id, decidido_por_nome = p_nome, decidido_em = now(),
    afastamento_id = v_afastamento, historico = historico || jsonb_build_object('em', now(), 'por', p_nome, 'de', j.situacao, 'para', p_decisao, 'resposta', p_resposta)
    where id = j.id returning * into j;
  return j;
end $f$;
revoke all on function public.rh_justificativa_decidir(uuid, uuid, text, text, uuid, text) from public, anon, authenticated;
grant execute on function public.rh_justificativa_decidir(uuid, uuid, text, text, uuid, text) to service_role;

-- O RH cancelou o dia pela outra tela: a justificativa volta a esperar validação, em vez de continuar dizendo que foi aceita.
create or replace function public.rh_justificativa_reabrir() returns trigger language plpgsql security definer set search_path = '' as $f$
begin
  update public.rh_justificativas set situacao = 'pendente', afastamento_id = null,
    historico = historico || jsonb_build_object('em', now(), 'por', new.cancelado_por_nome, 'de', situacao, 'para', 'pendente', 'resposta', 'Lançamento do dia cancelado no RH')
    where afastamento_id = new.id and situacao = 'aceita';
  return null;
end $f$;
revoke all on function public.rh_justificativa_reabrir() from public, anon, authenticated;
drop trigger if exists rh_justificativa_reabrir on public.rh_afastamentos;
create trigger rh_justificativa_reabrir after update of cancelado_em on public.rh_afastamentos for each row when (old.cancelado_em is null and new.cancelado_em is not null) execute function public.rh_justificativa_reabrir();
