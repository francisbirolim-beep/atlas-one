-- Atlas Ponto: hora extra e banco de horas. O que passa do horário entra como hora extra; dali é pago ou passa para o banco, e pode voltar.
-- Pagamento, folga, transferência e estorno são lançamentos à parte: batida, decisão e folha fechada não mudam.
-- O lançamento nunca é alterado nem apagado; engano se corrige com estorno. Só acréscimos.
-- Volta: as tabelas e as funções podem ficar sem uso.
create table if not exists public.rh_banco_horas_lancamentos (
  id uuid primary key,
  empresa_id uuid not null references public.empresas(id) on delete restrict,
  rh_pessoa_id uuid not null references public.rh_pessoas(id) on delete restrict,
  tipo text not null check (tipo in ('pagamento', 'folga', 'para_banco', 'para_extra', 'estorno')),
  extra_min integer not null default 0,
  banco_min integer not null default 0,
  competencia text not null check (competencia ~ '^20[0-9]{2}-(0[1-9]|1[0-2])$'),
  data_folga date,
  observacao text check (observacao is null or char_length(observacao) <= 300),
  estorno_de uuid unique references public.rh_banco_horas_lancamentos(id) on delete restrict,
  extra_antes integer not null,
  banco_antes integer not null,
  holerite_confirmado boolean not null default false,
  criado_por_id uuid not null,
  criado_por_nome text not null,
  created_at timestamptz not null default now(),
  check (greatest(abs(extra_min), abs(banco_min)) between 1 and 60000),
  check ((tipo = 'estorno') = (estorno_de is not null)),
  check (case tipo when 'pagamento' then extra_min < 0 and banco_min = 0 and holerite_confirmado
    when 'folga' then extra_min = 0 and banco_min < 0 and data_folga is not null
    when 'para_banco' then extra_min < 0 and banco_min = -extra_min
    when 'para_extra' then extra_min > 0 and banco_min = -extra_min else true end)
);
create index if not exists rh_banco_horas_pessoa_idx on public.rh_banco_horas_lancamentos (empresa_id, rh_pessoa_id, created_at);

-- Recibo assinado de um lançamento. Trocar a foto acrescenta outra linha; a anterior continua guardada.
create table if not exists public.rh_banco_horas_recibos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete restrict,
  lancamento_id uuid not null references public.rh_banco_horas_lancamentos(id) on delete restrict,
  arquivo_path text not null unique,
  guardado_por_id uuid not null,
  guardado_por_nome text not null,
  created_at timestamptz not null default now()
);
create index if not exists rh_banco_horas_recibos_idx on public.rh_banco_horas_recibos (empresa_id, lancamento_id);

create or replace function public.rh_banco_horas_imutavel() returns trigger language plpgsql set search_path = '' as $f$
begin raise exception 'Lançamento do banco de horas não pode ser alterado nem apagado'; end $f$;
revoke all on function public.rh_banco_horas_imutavel() from public, anon, authenticated;
drop trigger if exists rh_banco_horas_imutavel on public.rh_banco_horas_lancamentos;
create trigger rh_banco_horas_imutavel before update or delete on public.rh_banco_horas_lancamentos for each row execute function public.rh_banco_horas_imutavel();
drop trigger if exists rh_banco_horas_recibo_imutavel on public.rh_banco_horas_recibos;
create trigger rh_banco_horas_recibo_imutavel before update or delete on public.rh_banco_horas_recibos for each row execute function public.rh_banco_horas_imutavel();

-- p_saldo_ponto é o que as batidas confirmadas somam, calculado no servidor. Os lançamentos são somados aqui, com a pessoa travada:
-- dois cliques ao mesmo tempo entram um de cada vez e o segundo já enxerga o primeiro.
create or replace function public.rh_banco_horas_lancar(p_empresa_id uuid, p_id uuid, p_rh_pessoa_id uuid, p_tipo text, p_minutos integer, p_competencia text, p_data_folga date, p_observacao text, p_saldo_ponto integer, p_holerite boolean, p_usuario_id uuid, p_nome text)
returns public.rh_banco_horas_lancamentos language plpgsql security definer set search_path = '' as $f$
declare l public.rh_banco_horas_lancamentos; v_extra integer; v_banco integer; d_extra integer; d_banco integer;
begin
  if p_tipo not in ('pagamento', 'folga', 'para_banco', 'para_extra') or coalesce(p_minutos, 0) < 1 or p_saldo_ponto is null then raise exception 'BANCO_INVALIDO'; end if;
  if p_tipo = 'pagamento' and p_holerite is not true then raise exception 'BANCO_HOLERITE'; end if;
  d_extra := case p_tipo when 'pagamento' then -p_minutos when 'para_banco' then -p_minutos when 'para_extra' then p_minutos else 0 end;
  d_banco := case p_tipo when 'folga' then -p_minutos when 'para_banco' then p_minutos when 'para_extra' then -p_minutos else 0 end;
  perform pg_advisory_xact_lock(hashtextextended('banco_horas:' || p_empresa_id || ':' || p_rh_pessoa_id, 0));
  select * into l from public.rh_banco_horas_lancamentos where id = p_id;
  if found then
    -- Reenvio do mesmo pedido, depois de queda de sinal, devolve o que já foi gravado.
    if (l.empresa_id, l.rh_pessoa_id, l.tipo, l.extra_min, l.banco_min) is distinct from (p_empresa_id, p_rh_pessoa_id, p_tipo, d_extra, d_banco) then raise exception 'BANCO_CHAVE'; end if;
    return l;
  end if;
  if not exists (select 1 from public.rh_pessoas where empresa_id = p_empresa_id and id = p_rh_pessoa_id) then raise exception 'BANCO_PESSOA'; end if;
  if p_tipo = 'folga' then
    -- Sem a folga lançada, o dia sairia como falta e a hora seria descontada duas vezes.
    if not exists (select 1 from public.rh_afastamentos where empresa_id = p_empresa_id and rh_pessoa_id = p_rh_pessoa_id and tipo = 'folga' and cancelado_em is null and p_data_folga between inicio and fim) then raise exception 'BANCO_SEM_FOLGA'; end if;
    if exists (select 1 from public.rh_banco_horas_lancamentos a where a.empresa_id = p_empresa_id and a.rh_pessoa_id = p_rh_pessoa_id and a.tipo = 'folga' and a.data_folga = p_data_folga and not exists (select 1 from public.rh_banco_horas_lancamentos e where e.estorno_de = a.id)) then raise exception 'BANCO_FOLGA_REPETIDA'; end if;
  end if;
  select p_saldo_ponto + coalesce(sum(extra_min), 0), coalesce(sum(banco_min), 0) into v_extra, v_banco from public.rh_banco_horas_lancamentos where empresa_id = p_empresa_id and rh_pessoa_id = p_rh_pessoa_id;
  -- Sai só do que existe naquele lado, e pagamento ou folga nunca passa do total confirmado (hora a menos já descontada).
  if (d_extra < 0 and v_extra + d_extra < 0) or (d_banco < 0 and v_banco + d_banco < 0) or v_extra + v_banco + d_extra + d_banco < 0 then raise exception 'BANCO_SALDO'; end if;
  insert into public.rh_banco_horas_lancamentos (id, empresa_id, rh_pessoa_id, tipo, extra_min, banco_min, competencia, data_folga, observacao, extra_antes, banco_antes, holerite_confirmado, criado_por_id, criado_por_nome)
    values (p_id, p_empresa_id, p_rh_pessoa_id, p_tipo, d_extra, d_banco, case when p_tipo = 'folga' then to_char(p_data_folga, 'YYYY-MM') else p_competencia end, case when p_tipo = 'folga' then p_data_folga end, nullif(btrim(p_observacao), ''), v_extra, v_banco, p_tipo = 'pagamento', p_usuario_id, p_nome)
    returning * into l;
  return l;
end $f$;

create or replace function public.rh_banco_horas_estornar(p_empresa_id uuid, p_id uuid, p_lancamento uuid, p_motivo text, p_saldo_ponto integer, p_usuario_id uuid, p_nome text)
returns public.rh_banco_horas_lancamentos language plpgsql security definer set search_path = '' as $f$
declare o public.rh_banco_horas_lancamentos; l public.rh_banco_horas_lancamentos; v_extra integer; v_banco integer;
begin
  if char_length(btrim(coalesce(p_motivo, ''))) < 5 then raise exception 'BANCO_MOTIVO'; end if;
  select * into o from public.rh_banco_horas_lancamentos where empresa_id = p_empresa_id and id = p_lancamento and tipo <> 'estorno';
  if not found then raise exception 'BANCO_NAO_ENCONTRADO'; end if;
  perform pg_advisory_xact_lock(hashtextextended('banco_horas:' || p_empresa_id || ':' || o.rh_pessoa_id, 0));
  select * into l from public.rh_banco_horas_lancamentos where estorno_de = o.id;
  if found then return l; end if;
  select p_saldo_ponto + coalesce(sum(extra_min), 0), coalesce(sum(banco_min), 0) into v_extra, v_banco from public.rh_banco_horas_lancamentos where empresa_id = p_empresa_id and rh_pessoa_id = o.rh_pessoa_id;
  -- Desfazer uma transferência que já foi usada deixaria um lado negativo: primeiro se estorna o que usou.
  if (o.extra_min > 0 and v_extra < o.extra_min) or (o.banco_min > 0 and v_banco < o.banco_min) then raise exception 'BANCO_JA_USADO'; end if;
  insert into public.rh_banco_horas_lancamentos (id, empresa_id, rh_pessoa_id, tipo, extra_min, banco_min, competencia, data_folga, observacao, estorno_de, extra_antes, banco_antes, criado_por_id, criado_por_nome)
    values (p_id, p_empresa_id, o.rh_pessoa_id, 'estorno', -o.extra_min, -o.banco_min, o.competencia, o.data_folga, btrim(p_motivo), o.id, v_extra, v_banco, p_usuario_id, p_nome)
    returning * into l;
  return l;
end $f$;
revoke all on function public.rh_banco_horas_lancar(uuid, uuid, uuid, text, integer, text, date, text, integer, boolean, uuid, text) from public, anon, authenticated;
revoke all on function public.rh_banco_horas_estornar(uuid, uuid, uuid, text, integer, uuid, text) from public, anon, authenticated;
grant execute on function public.rh_banco_horas_lancar(uuid, uuid, uuid, text, integer, text, date, text, integer, boolean, uuid, text) to service_role;
grant execute on function public.rh_banco_horas_estornar(uuid, uuid, uuid, text, integer, uuid, text) to service_role;

alter table public.rh_banco_horas_lancamentos enable row level security;
alter table public.rh_banco_horas_recibos enable row level security;
revoke all on public.rh_banco_horas_lancamentos, public.rh_banco_horas_recibos from public, anon, authenticated, service_role;
grant select on public.rh_banco_horas_lancamentos to service_role;
grant select, insert on public.rh_banco_horas_recibos to service_role;
