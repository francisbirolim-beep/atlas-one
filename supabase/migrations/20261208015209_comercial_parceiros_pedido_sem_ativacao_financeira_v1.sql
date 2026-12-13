begin;

set local lock_timeout='2s';
set local statement_timeout='15s';
-- Isolado: nenhum gatilho em vendas, recebimentos, caixa ou contas a pagar.
create table public.comercial_beneficiarios (
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null references public.empresas(id),
 tipo text not null check(tipo in ('vendedor','parceiro')),
 nome text not null check(length(trim(nome)) between 1 and 160),
 categoria text not null check(categoria in ('funcionario','arquiteto','engenheiro','pedreiro','mestre de obras','construtora','representante','designer de interiores','instalador','outro')),
 telefone text check(length(telefone)<=30),
 nascimento date check(nascimento>='1900-01-01'),
 pix_tipo text check(pix_tipo in ('cpf','cnpj','email','telefone','aleatoria')),
 pix_cifrado text check(length(pix_cifrado) between 45 and 800 and pix_cifrado like 'v1.%'),
 check((pix_tipo is null)=(pix_cifrado is null)),
 check(tipo='parceiro' or (telefone is null and nascimento is null and pix_tipo is null)),
 usuario_id uuid references public.usuarios(id),
 rh_pessoa_id uuid references public.rh_pessoas(id),
 ativo boolean not null default true,
 criado_por uuid not null references public.usuarios(id),
 criado_em timestamptz not null default now(),
 unique(empresa_id,id),
 check((tipo='vendedor' and categoria='funcionario' and usuario_id is not null and rh_pessoa_id is not null) or
 (tipo='parceiro' and categoria<>'funcionario' and usuario_id is null and rh_pessoa_id is null))
);
create unique index comercial_beneficiario_usuario_unico on public.comercial_beneficiarios(empresa_id,usuario_id) where usuario_id is not null;
create unique index comercial_beneficiario_rh_unico on public.comercial_beneficiarios(empresa_id,rh_pessoa_id) where rh_pessoa_id is not null;
create unique index comercial_beneficiario_parceiro_nome on public.comercial_beneficiarios(empresa_id,lower(trim(nome)),categoria) where tipo='parceiro';
create table public.comercial_regras_comissao (
 id uuid primary key default gen_random_uuid(),
 empresa_id uuid not null references public.empresas(id),
 beneficiario_id uuid not null,
 inicio date not null check(inicio>='2027-01-01'),
 percentual_bps integer not null check(percentual_bps between 0 and 10000),
 gatilho text not null check(gatilho in ('venda','recebimento')),
 dia_referencia integer check(dia_referencia between 1 and 28),
 meta_economica_centavos bigint check(meta_economica_centavos>0),
 premio_centavos bigint check(premio_centavos>=0),
 estado text not null default 'rascunho' check(estado='rascunho'),
 criado_por uuid not null references public.usuarios(id),
 criado_em timestamptz not null default now(),
 foreign key(empresa_id,beneficiario_id) references public.comercial_beneficiarios(empresa_id,id),
 unique(empresa_id,beneficiario_id,inicio),
 check((meta_economica_centavos is null)=(premio_centavos is null))
);
-- Defesa adicional em novas tabelas: nem o servidor pode gravar vínculos de outra empresa.
create function public.validar_comercial_beneficiario_v1() returns trigger
language plpgsql set search_path='' as $$
begin
 if not exists(select 1 from public.usuarios u where u.id=new.criado_por and u.empresa_id=new.empresa_id and u.role='master') then
  raise exception 'Master inválido' using errcode='23514';
 end if;
 if new.tipo='vendedor' and (
  not exists(select 1 from public.usuarios u where u.id=new.usuario_id and u.empresa_id=new.empresa_id)
  or not exists(select 1 from public.rh_pessoas r where r.id=new.rh_pessoa_id and r.empresa_id=new.empresa_id and r.ativo and r.tipo='funcionario')
 ) then raise exception 'Vínculo inválido' using errcode='23514'; end if;
 return new;
end $$;
create trigger comercial_beneficiario_validar before insert on public.comercial_beneficiarios
for each row execute function public.validar_comercial_beneficiario_v1();
create function public.validar_comercial_regra_v1() returns trigger
language plpgsql set search_path='' as $$
declare p public.comercial_beneficiarios%rowtype;
begin
 if not exists(select 1 from public.usuarios u where u.id=new.criado_por and u.empresa_id=new.empresa_id and u.role='master') then
  raise exception 'Master inválido' using errcode='23514';
 end if;
 select * into p from public.comercial_beneficiarios b where b.id=new.beneficiario_id and b.empresa_id=new.empresa_id and b.ativo;
 if not found then raise exception 'Beneficiário inválido' using errcode='23514'; end if;
 if p.categoria='arquiteto' and new.percentual_bps<>0 then raise exception 'Comissão não permitida' using errcode='23514'; end if;
 if p.tipo='vendedor' and (new.dia_referencia is null or new.meta_economica_centavos is null or new.premio_centavos is null) then
  raise exception 'Regra de vendedor incompleta' using errcode='23514';
 end if;
 if p.tipo='parceiro' and (new.dia_referencia is not null or new.meta_economica_centavos is not null or new.premio_centavos is not null) then
  raise exception 'Regra de parceiro inválida' using errcode='23514';
 end if;
 return new;
end $$;
create trigger comercial_regra_validar before insert on public.comercial_regras_comissao
for each row execute function public.validar_comercial_regra_v1();
revoke all on function public.validar_comercial_beneficiario_v1(),public.validar_comercial_regra_v1() from public,anon,authenticated;
alter table public.comercial_beneficiarios enable row level security;
alter table public.comercial_regras_comissao enable row level security;
revoke all on public.comercial_beneficiarios,public.comercial_regras_comissao from public,anon,authenticated,service_role;
grant select,insert on public.comercial_beneficiarios,public.comercial_regras_comissao to service_role;
-- V1 guarda somente propostas. Não há autorização de pagamento ou alteração de regras históricas.

-- PROPOSTA: executar em producao somente apos homologacao do fluxo e regras RLS.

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

-- PROPOSTA COMERCIAL: aplicar após beneficiarios-comissao-v1 e pedido-parceiros-v1.
-- Função não exposta pela API, acionada exclusivamente na gravação de parceiros.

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