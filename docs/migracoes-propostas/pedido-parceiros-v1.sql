-- PROPOSTA: executar em producao somente apos homologacao do fluxo e regras RLS.
begin;
set local lock_timeout='2s';
set local statement_timeout='15s';
alter table public.orcamentos add column if not exists parceiros_obra jsonb;
alter table public.orcamentos add constraint orcamentos_parceiros_lista_v1 check (parceiros_obra is null or jsonb_typeof(parceiros_obra) = 'array') not valid;
-- A lista nao constitui autorizacao financeira. Beneficiarios e regras precisam
-- ser revalidados por empresa e vigencia no fechamento da venda.
-- Snapshot apenas identificativo: não cria pagamentos nem altera o RPC de vendas.
alter table public.vendas_obras add column if not exists parceiros_obra_snapshot jsonb;
create function public.fn_snapshot_parceiros_venda_v1() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    select o.parceiros_obra into new.parceiros_obra_snapshot
      from public.orcamentos o
      where o.id = new.orcamento_id and o.empresa_id = new.empresa_id;
  elsif new.parceiros_obra_snapshot is distinct from old.parceiros_obra_snapshot then
    raise exception 'O snapshot de parceiros da venda é histórico.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.fn_snapshot_parceiros_venda_v1() from public;
create trigger trg_snapshot_parceiros_venda_v1 before insert or update of parceiros_obra_snapshot on public.vendas_obras
for each row execute function public.fn_snapshot_parceiros_venda_v1();
commit;
