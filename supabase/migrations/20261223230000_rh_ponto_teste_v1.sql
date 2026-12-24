-- Atlas Ponto, primeira fatia em MODO DE TESTE. Não substitui o ponto oficial da empresa.
-- Só tabelas novas. Acesso só pelas rotas do servidor; RLS ligada sem políticas.
-- A marcação é gravada pelo banco com a hora do servidor e não pode ser alterada nem apagada.
create table if not exists public.rh_ponto_participantes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete restrict,
  rh_pessoa_id uuid not null references public.rh_pessoas(id) on delete restrict,
  usuario_id uuid not null,
  desde date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  ativo boolean not null default true,
  criado_por_id uuid,
  criado_por_nome text,
  created_at timestamptz not null default now(),
  encerrado_em timestamptz,
  aviso_foto_local_em timestamptz
);
create unique index if not exists rh_ponto_participantes_pessoa_uq on public.rh_ponto_participantes (empresa_id, rh_pessoa_id) where ativo;
create unique index if not exists rh_ponto_participantes_usuario_uq on public.rh_ponto_participantes (empresa_id, usuario_id) where ativo;

-- Locais fixos da empresa e a regra de cada colaborador: só na empresa ou também fora (obra).
create table if not exists public.rh_ponto_locais (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete restrict,
  nome text not null check (char_length(trim(nome)) between 2 and 80),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  raio_m integer not null default 150 check (raio_m between 50 and 2000),
  ativo boolean not null default true,
  criado_por_id uuid,
  criado_por_nome text,
  created_at timestamptz not null default now()
);
create table if not exists public.rh_ponto_regras_local (
  empresa_id uuid not null references public.empresas(id) on delete restrict,
  rh_pessoa_id uuid not null references public.rh_pessoas(id) on delete restrict,
  modo text not null check (modo in ('empresa', 'externo')),
  local_id uuid references public.rh_ponto_locais(id) on delete restrict,
  atualizado_por_id uuid,
  atualizado_por_nome text,
  updated_at timestamptz not null default now(),
  primary key (empresa_id, rh_pessoa_id),
  check (modo = 'externo' or local_id is not null)
);

create table if not exists public.rh_ponto_marcacoes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references public.empresas(id) on delete restrict,
  nsr bigint not null,
  rh_pessoa_id uuid not null references public.rh_pessoas(id) on delete restrict,
  usuario_id uuid not null,
  marcado_em timestamptz not null,
  data_local date not null,
  modo text not null default 'teste' check (modo = 'teste'),
  chave uuid not null,
  local_situacao text not null check (local_situacao in ('na_empresa', 'externo', 'fora', 'impreciso', 'sem_gps', 'sem_regra')),
  local_nome text,
  distancia_m integer,
  unique (empresa_id, nsr),
  unique (empresa_id, usuario_id, chave)
);
create index if not exists rh_ponto_marcacoes_pessoa_idx on public.rh_ponto_marcacoes (empresa_id, rh_pessoa_id, data_local);

-- Foto e coordenada ficam separadas da marcação: vencido o prazo de guarda, podem ser apagadas sem tocar no ponto.
create table if not exists public.rh_ponto_evidencias (
  marcacao_id uuid primary key references public.rh_ponto_marcacoes(id) on delete restrict,
  empresa_id uuid not null references public.empresas(id) on delete restrict,
  latitude double precision,
  longitude double precision,
  precisao_m integer,
  foto_path text,
  foto_recebida_em timestamptz
);

-- Cada decisão é um registro novo; vale a mais recente. A marcação original não muda.
create table if not exists public.rh_ponto_decisoes (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.empresas(id) on delete restrict,
  marcacao_id uuid not null references public.rh_ponto_marcacoes(id) on delete restrict,
  decisao text not null check (decisao in ('aprovada', 'recusada')),
  motivo text check (motivo is null or char_length(motivo) <= 300),
  considerado_min integer check (considerado_min between 0 and 1439),
  decidido_por_id uuid not null,
  decidido_por_nome text not null,
  created_at timestamptz not null default now(),
  check (decisao = 'aprovada' or char_length(trim(coalesce(motivo, ''))) >= 5)
);
create index if not exists rh_ponto_decisoes_marcacao_idx on public.rh_ponto_decisoes (empresa_id, marcacao_id, id desc);

create or replace function public.rh_ponto_imutavel() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Registro de ponto não pode ser alterado nem apagado.';
end $$;
create or replace trigger rh_ponto_marcacoes_imutavel before update or delete on public.rh_ponto_marcacoes for each row execute function public.rh_ponto_imutavel();
create or replace trigger rh_ponto_decisoes_imutavel before update or delete on public.rh_ponto_decisoes for each row execute function public.rh_ponto_imutavel();

-- Única forma de marcar: hora do banco, número sequencial por empresa, sem horário vindo do celular.
-- Fora do local, sem GPS ou sem regra a marcação é gravada do mesmo jeito; só fica pendente na folha.
-- Repetir a mesma chave (toque duplo ou reenvio) devolve a marcação que já existe.
create or replace function public.rh_ponto_registrar(p_empresa_id uuid, p_usuario_id uuid, p_chave uuid, p_lat double precision default null, p_lng double precision default null, p_precisao integer default null)
returns public.rh_ponto_marcacoes language plpgsql security definer set search_path = '' as $$
declare v_pessoa uuid; v_agora timestamptz; r public.rh_ponto_marcacoes; v_modo text; v_local public.rh_ponto_locais; v_dist integer; v_sit text;
begin
  perform pg_advisory_xact_lock(hashtextextended('rh_ponto:' || p_empresa_id::text, 0));
  select * into r from public.rh_ponto_marcacoes where empresa_id = p_empresa_id and usuario_id = p_usuario_id and chave = p_chave;
  if found then return r; end if;
  select rh_pessoa_id into v_pessoa from public.rh_ponto_participantes where empresa_id = p_empresa_id and usuario_id = p_usuario_id and ativo;
  if v_pessoa is null then raise exception 'PONTO_SEM_PARTICIPANTE'; end if;
  v_agora := clock_timestamp();
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then p_lat := null; p_lng := null; p_precisao := null; end if;
  select modo into v_modo from public.rh_ponto_regras_local where empresa_id = p_empresa_id and rh_pessoa_id = v_pessoa;
  if v_modo = 'empresa' then
    select l.* into v_local from public.rh_ponto_regras_local g join public.rh_ponto_locais l on l.id = g.local_id and l.empresa_id = g.empresa_id
    where g.empresa_id = p_empresa_id and g.rh_pessoa_id = v_pessoa;
    if p_lat is not null then
      v_dist := round(12742000 * asin(least(1, sqrt(power(sin(radians(p_lat - v_local.latitude) / 2), 2)
        + cos(radians(v_local.latitude)) * cos(radians(p_lat)) * power(sin(radians(p_lng - v_local.longitude) / 2), 2)))));
    end if;
  end if;
  v_sit := case when p_lat is null then 'sem_gps' when v_modo is null then 'sem_regra' when v_modo = 'externo' then 'externo'
    when v_dist <= v_local.raio_m then 'na_empresa' when v_dist - coalesce(p_precisao, 0) <= v_local.raio_m then 'impreciso' else 'fora' end;
  insert into public.rh_ponto_marcacoes (empresa_id, nsr, rh_pessoa_id, usuario_id, marcado_em, data_local, chave, local_situacao, local_nome, distancia_m)
  values (p_empresa_id, (select coalesce(max(nsr), 0) + 1 from public.rh_ponto_marcacoes where empresa_id = p_empresa_id),
    v_pessoa, p_usuario_id, v_agora, (v_agora at time zone 'America/Sao_Paulo')::date, p_chave, v_sit, v_local.nome, v_dist)
  returning * into r;
  insert into public.rh_ponto_evidencias (marcacao_id, empresa_id, latitude, longitude, precisao_m) values (r.id, p_empresa_id, p_lat, p_lng, p_precisao);
  return r;
end $$;

alter table public.rh_ponto_participantes enable row level security;
alter table public.rh_ponto_locais enable row level security;
alter table public.rh_ponto_regras_local enable row level security;
alter table public.rh_ponto_evidencias enable row level security;
alter table public.rh_ponto_marcacoes enable row level security;
alter table public.rh_ponto_decisoes enable row level security;
revoke all on public.rh_ponto_participantes, public.rh_ponto_locais, public.rh_ponto_regras_local, public.rh_ponto_evidencias, public.rh_ponto_marcacoes, public.rh_ponto_decisoes from public, anon, authenticated, service_role;
grant select, insert, update on public.rh_ponto_participantes to service_role;
grant select, insert, update on public.rh_ponto_locais, public.rh_ponto_regras_local to service_role;
grant select on public.rh_ponto_marcacoes to service_role;
grant select, update (foto_path, foto_recebida_em) on public.rh_ponto_evidencias to service_role;
grant select, insert on public.rh_ponto_decisoes to service_role;
revoke all on function public.rh_ponto_registrar(uuid, uuid, uuid, double precision, double precision, integer) from public, anon, authenticated;
grant execute on function public.rh_ponto_registrar(uuid, uuid, uuid, double precision, double precision, integer) to service_role;
revoke all on function public.rh_ponto_imutavel() from public, anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rh-ponto-fotos', 'rh-ponto-fotos', false, 1572864, array['image/jpeg'])
on conflict (id) do nothing;
