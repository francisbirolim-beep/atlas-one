-- Proposta comercial do orçamento: condições, desconto e liberação de desconto acima do limite.
alter table public.orcamentos add column if not exists proposta jsonb not null default '{}'::jsonb;

create or replace function private.orcamento_proposta_guarda_v1() returns trigger language plpgsql security definer set search_path = '' as $f$
begin
  if new.proposta is null or jsonb_typeof(new.proposta) <> 'object' then new.proposta := '{}'::jsonb; end if;
  -- Só o master libera desconto acima do limite. Outra pessoa salvando não cria nem muda a liberação.
  if auth.uid() is not null and not private.is_master_atlas() then
    if tg_op = 'INSERT' then
      if new.revisao_origem_id is null then new.proposta := new.proposta - 'liberacao'; end if;
    elsif new.proposta -> 'liberacao' is distinct from old.proposta -> 'liberacao' then
      new.proposta := (new.proposta - 'liberacao') || case when old.proposta ? 'liberacao' then jsonb_build_object('liberacao', old.proposta -> 'liberacao') else '{}'::jsonb end;
    end if;
  end if;
  return new;
end; $f$;
revoke all on function private.orcamento_proposta_guarda_v1() from public;
drop trigger if exists trg_orcamento_proposta_guarda_v1 on public.orcamentos;
create trigger trg_orcamento_proposta_guarda_v1 before insert or update of proposta on public.orcamentos for each row execute function private.orcamento_proposta_guarda_v1();
