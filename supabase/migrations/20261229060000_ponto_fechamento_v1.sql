-- Atlas Ponto: pedido de correção (batida esquecida) e folha do mês fechada, com cópia que não muda e folha assinada guardada.
-- Só acréscimos. A batida original continua imutável: a correção é um registro à parte, com quem pediu e quem aceitou.
-- Volta: as tabelas novas podem ficar sem uso.
alter table public.rh_documentos drop constraint if exists rh_documentos_tipo_check;
alter table public.rh_documentos add constraint rh_documentos_tipo_check check (tipo in ('contrato', 'aditivo', 'atestado', 'folha_ponto', 'outro'));

create table if not exists public.rh_ponto_ajustes (
  id uuid primary key,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  rh_pessoa_id uuid not null references public.rh_pessoas(id) on delete restrict,
  data date not null,
  hora time not null,
  motivo text not null check (char_length(btrim(motivo)) between 3 and 300),
  situacao text not null default 'pendente' check (situacao in ('pendente', 'aceita', 'recusada', 'cancelada')),
  pedido_por_id uuid not null,
  pedido_por_nome text not null,
  resposta text check (resposta is null or char_length(resposta) <= 300),
  decidido_por_id uuid,
  decidido_por_nome text,
  decidido_em timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists rh_ponto_ajustes_vale_uq on public.rh_ponto_ajustes (empresa_id, rh_pessoa_id, data, hora) where situacao in ('pendente', 'aceita');
create index if not exists rh_ponto_ajustes_pendentes_idx on public.rh_ponto_ajustes (empresa_id) where situacao = 'pendente';

create table if not exists public.rh_ponto_folhas (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete restrict,
  rh_pessoa_id uuid not null references public.rh_pessoas(id) on delete restrict,
  usuario_id uuid not null,
  mes text not null check (mes ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'),
  versao integer not null check (versao > 0),
  conteudo jsonb not null,
  codigo text not null,
  situacao text not null default 'fechada' check (situacao in ('fechada', 'reaberta')),
  fechada_em timestamptz not null default now(),
  fechada_por_id uuid,
  fechada_por_nome text not null,
  conferida_em timestamptz,
  contestada_em timestamptz,
  contestacao text check (contestacao is null or char_length(contestacao) <= 500),
  assinada_em timestamptz,
  assinada_por_nome text,
  assinada_path text,
  reaberta_em timestamptz,
  reaberta_por_id uuid,
  reaberta_por_nome text,
  reaberta_motivo text check (reaberta_motivo is null or char_length(reaberta_motivo) <= 300),
  unique (empresa_id, rh_pessoa_id, mes, versao)
);
create unique index if not exists rh_ponto_folhas_vale_uq on public.rh_ponto_folhas (empresa_id, rh_pessoa_id, mes) where situacao = 'fechada';

-- O que foi fechado não muda. Corrigir é reabrir, com motivo, e fechar uma versão nova.
create or replace function public.rh_ponto_folha_imutavel() returns trigger language plpgsql set search_path = '' as $f$
begin
  if tg_op = 'DELETE' then raise exception 'A folha fechada não pode ser apagada'; end if;
  if (new.empresa_id, new.rh_pessoa_id, new.usuario_id, new.mes, new.versao, new.conteudo, new.codigo, new.fechada_em, new.fechada_por_nome)
    is distinct from (old.empresa_id, old.rh_pessoa_id, old.usuario_id, old.mes, old.versao, old.conteudo, old.codigo, old.fechada_em, old.fechada_por_nome)
    or (old.situacao = 'reaberta') then raise exception 'A folha fechada não pode ser alterada'; end if;
  return new;
end $f$;
revoke all on function public.rh_ponto_folha_imutavel() from public, anon, authenticated;
drop trigger if exists rh_ponto_folha_imutavel on public.rh_ponto_folhas;
create trigger rh_ponto_folha_imutavel before update or delete on public.rh_ponto_folhas for each row execute function public.rh_ponto_folha_imutavel();

alter table public.rh_ponto_ajustes enable row level security;
alter table public.rh_ponto_folhas enable row level security;
revoke all on public.rh_ponto_ajustes, public.rh_ponto_folhas from public, anon, authenticated, service_role;
grant select, insert, update on public.rh_ponto_ajustes, public.rh_ponto_folhas to service_role;
