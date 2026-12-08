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
commit;
