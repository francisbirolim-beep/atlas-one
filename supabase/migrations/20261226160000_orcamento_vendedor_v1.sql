-- Vendedor escolhido no orçamento (coluna orcamentos.vendedor_id, que já existia sem uso) passa para a obra quando a venda é confirmada.
alter table public.obra_responsavel_comercial drop constraint if exists obra_responsavel_comercial_origem_check;
alter table public.obra_responsavel_comercial add constraint obra_responsavel_comercial_origem_check
  check (origem in ('prospeccao', 'confirmacao_manual', 'orcamento'));

-- Só usuário da mesma empresa. Depois da venda o vendedor não muda por aqui: a correção é no vínculo da obra, com registro.
create or replace function private.fn_orcamento_vendedor_v1() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.vendedor_id is not distinct from old.vendedor_id then return new; end if;
  if new.vendedor_id is not null and not exists (select 1 from public.usuarios u where u.id = new.vendedor_id and u.empresa_id = new.empresa_id) then
    -- Revisão de orçamento antigo copia a linha: se o usuário não existe mais, segue sem vendedor.
    if tg_op = 'INSERT' and new.revisao_origem_id is not null then new.vendedor_id := null; return new; end if;
    raise exception 'O vendedor não pertence a esta empresa.' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and exists (select 1 from public.vendas_obras v where v.orcamento_id = new.id and v.excluida_em is null) then
    raise exception 'Venda já confirmada: o vendedor não muda pelo orçamento.' using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function private.fn_orcamento_vendedor_v1() from public, anon, authenticated;
drop trigger if exists trg_orcamento_vendedor_v1 on public.orcamentos;
create trigger trg_orcamento_vendedor_v1 before insert or update of vendedor_id on public.orcamentos
  for each row execute function private.fn_orcamento_vendedor_v1();

-- O vínculo vale desde a confirmação da venda. Obra que já tem responsável não é sobrescrita.
create or replace function private.fn_venda_vendedor_obra_v1() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.obra_id is not null and new.confirmado_em is not null then
    insert into public.obra_responsavel_comercial (obra_id, empresa_id, vendedor_id, vendedor_nome, origem, registrado_por, registrado_em)
    select new.obra_id, new.empresa_id, u.id, u.nome, 'orcamento', r.id, new.confirmado_em
    from public.orcamentos o
    join public.usuarios u on u.id = o.vendedor_id and u.empresa_id = o.empresa_id
    left join public.usuarios r on r.id = new.confirmado_por_id and r.empresa_id = o.empresa_id
    where o.id = new.orcamento_id and o.empresa_id = new.empresa_id
    on conflict (obra_id) do nothing;
  end if;
  return null;
end $$;
revoke all on function private.fn_venda_vendedor_obra_v1() from public, anon, authenticated;
drop trigger if exists trg_venda_vendedor_obra_v1 on public.vendas_obras;
create trigger trg_venda_vendedor_obra_v1 after insert or update of obra_id on public.vendas_obras
  for each row execute function private.fn_venda_vendedor_obra_v1();

-- Comissão de arquiteto liberada por decisão do Francis em 26/12/2026: o Master define o percentual em cada cadastro. Só sai a linha que bloqueava.
create or replace function public.validar_comercial_regra_v1() returns trigger
language plpgsql set search_path='' as $$
declare p public.comercial_beneficiarios%rowtype;
begin
 if not exists(select 1 from public.usuarios u where u.id=new.criado_por and u.empresa_id=new.empresa_id and u.role='master') then
  raise exception 'Master inválido' using errcode='23514';
 end if;
 select * into p from public.comercial_beneficiarios b where b.id=new.beneficiario_id and b.empresa_id=new.empresa_id and b.ativo;
 if not found then raise exception 'Beneficiário inválido' using errcode='23514'; end if;
 if p.tipo='vendedor' and (new.dia_referencia is null or new.meta_economica_centavos is null or new.premio_centavos is null) then
  raise exception 'Regra de vendedor incompleta' using errcode='23514';
 end if;
 if p.tipo='parceiro' and (new.dia_referencia is not null or new.meta_economica_centavos is not null or new.premio_centavos is not null) then
  raise exception 'Regra de parceiro inválida' using errcode='23514';
 end if;
 return new;
end $$;
