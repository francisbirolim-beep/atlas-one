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

-- Perda, sobra e sucata: regra do orçamento, regra usada em cada cálculo e menor pedaço aproveitável de cada perfil.
alter table public.orcamentos add column if not exists aproveitamento jsonb not null default '{}'::jsonb;
alter table public.pacotes_tecnicos add column if not exists regras_sobra jsonb;
alter table public.produtos add column if not exists sobra_minima_mm numeric check (sobra_minima_mm between 0 and 12000);
alter table public.produtos add column if not exists sobra_minima_validada_em timestamptz;
alter table public.produtos add column if not exists sobra_minima_validada_por text;

create or replace function public.salvar_sobra_minima_perfil_v1(p_produto_id uuid, p_minimo_mm numeric) returns boolean language plpgsql security definer set search_path = '' as $f$
declare v_empresa uuid := private.current_empresa_id();
begin
  if v_empresa is null or not private.pode_validar_preco(auth.uid()) then raise exception 'Sem permissão para validar a sobra do perfil.' using errcode = '42501'; end if;
  if p_minimo_mm is null or p_minimo_mm < 0 or p_minimo_mm > 12000 then raise exception 'Medida inválida.' using errcode = '22023'; end if;
  update public.produtos set sobra_minima_mm = p_minimo_mm, sobra_minima_validada_em = now(), sobra_minima_validada_por = (select u.nome from public.usuarios u where u.id = auth.uid())
   where id = p_produto_id and empresa_id = v_empresa;
  return found;
end; $f$;
revoke all on function public.salvar_sobra_minima_perfil_v1(uuid, numeric) from public, anon;
grant execute on function public.salvar_sobra_minima_perfil_v1(uuid, numeric) to authenticated;
