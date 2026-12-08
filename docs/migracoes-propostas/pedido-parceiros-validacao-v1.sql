-- PROPOSTA COMERCIAL: aplicar após beneficiarios-comissao-v1 e pedido-parceiros-v1.
-- Função não exposta pela API, acionada exclusivamente na gravação de parceiros.
begin;
set local lock_timeout='2s';
set local statement_timeout='15s';
create function private.fn_validar_parceiros_pedido_v1() returns trigger
language plpgsql security definer set search_path='' as $$
declare p jsonb; b uuid; v_nome text; v_atividade text;
begin
 if tg_op='UPDATE' then
  if new.parceiros_obra is not distinct from old.parceiros_obra then return new;end if;
  if old.revisao_atual is distinct from true or old.status not in ('rascunho','enviado','aprovado') or exists(select 1 from public.vendas_obras v where v.empresa_id=old.empresa_id and v.orcamento_id=old.id) then raise exception 'Parceiros de venda ou revisão histórica não podem ser alterados' using errcode='23514';end if;
 end if;
 if new.parceiros_obra is null then return new;end if;
 if jsonb_typeof(new.parceiros_obra)<>'array' then raise exception 'Lista de parceiros inválida' using errcode='23514';end if;
 if jsonb_array_length(new.parceiros_obra)>50 then raise exception 'Limite de 50 parceiros por pedido' using errcode='23514';end if;
 for p in select value from jsonb_array_elements(new.parceiros_obra) loop
  v_nome:=trim(p->>'nome');v_atividade:=trim(p->>'atividade');
  if jsonb_typeof(p) is distinct from 'object' or jsonb_typeof(p->'id') is distinct from 'string' or length(trim(p->>'id')) not between 1 and 100 or jsonb_typeof(p->'nome') is distinct from 'string' or length(v_nome) not between 1 and 160 or jsonb_typeof(p->'atividade') is distinct from 'string' or length(v_atividade) not between 1 and 80 then raise exception 'Identificação de parceiro inválida' using errcode='23514';end if;
  if p->>'beneficiarioId' is not null then
   begin b:=(p->>'beneficiarioId')::uuid;exception when invalid_text_representation then raise exception 'Cadastro de parceiro inválido' using errcode='23514';end;
   if not exists(select 1 from public.comercial_beneficiarios c where c.empresa_id=new.empresa_id and c.id=b and c.tipo='parceiro' and lower(trim(c.nome))=lower(v_nome)) then raise exception 'Cadastro de parceiro inválido nesta empresa' using errcode='23514';end if;
  end if;
 end loop;
 if exists(select 1 from jsonb_array_elements(new.parceiros_obra) x group by x->>'id' having count(*)>1) or exists(select 1 from jsonb_array_elements(new.parceiros_obra) x where x->>'beneficiarioId' is not null group by lower(x->>'beneficiarioId') having count(*)>1) then raise exception 'Parceiro duplicado' using errcode='23514';end if;
 return new;
end $$;
revoke all on function private.fn_validar_parceiros_pedido_v1() from public,anon,authenticated,service_role;
create trigger trg_validar_parceiros_pedido_insert_v1 before insert on public.orcamentos for each row when (new.parceiros_obra is not null) execute function private.fn_validar_parceiros_pedido_v1();
create trigger trg_validar_parceiros_pedido_update_v1 before update of parceiros_obra on public.orcamentos for each row when (old.parceiros_obra is distinct from new.parceiros_obra) execute function private.fn_validar_parceiros_pedido_v1();
commit;
