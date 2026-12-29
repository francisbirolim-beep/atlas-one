-- Atlas Ponto (modo de teste): justificativa fora do horário, batida sem internet enviada depois e batida só de teste.
-- A marcação continua imutável. Batida sem internet guarda a hora em que foi feita, a hora em que chegou e sempre pede conferência.
-- Volta: as colunas novas podem ficar; recriar rh_ponto_registrar de 20261223230000.
alter table public.rh_ponto_marcacoes add column if not exists justificativa text check (justificativa is null or char_length(justificativa) <= 300);
alter table public.rh_ponto_marcacoes add column if not exists origem text not null default 'online' check (origem in ('online', 'offline'));
alter table public.rh_ponto_marcacoes add column if not exists recebido_em timestamptz;
alter table public.rh_ponto_marcacoes add column if not exists relogio_dif_seg integer;
-- Rua e bairro do GPS, só para leitura. A posição original continua guardada como veio.
alter table public.rh_ponto_evidencias add column if not exists endereco text check (endereco is null or char_length(endereco) <= 200);
grant update (endereco) on public.rh_ponto_evidencias to service_role;

-- Uma batida de teste por pessoa: a nova substitui a anterior. Nunca entra na folha.
create table if not exists public.rh_ponto_testes (
  rh_pessoa_id uuid primary key references public.rh_pessoas(id) on delete cascade,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  usuario_id uuid not null,
  chave uuid not null,
  marcado_em timestamptz not null,
  recebido_em timestamptz not null default now(),
  origem text not null default 'online' check (origem in ('online', 'offline')),
  local_situacao text not null,
  local_nome text,
  distancia_m integer,
  latitude double precision,
  longitude double precision,
  precisao_m integer,
  foto_path text,
  endereco text check (endereco is null or char_length(endereco) <= 200)
);
alter table public.rh_ponto_testes enable row level security;
revoke all on public.rh_ponto_testes from public, anon, authenticated, service_role;
grant select, update (foto_path, endereco) on public.rh_ponto_testes to service_role;

-- Mesma conta de antes, agora usada pela batida e pelo teste.
create or replace function public.rh_ponto_situacao_local(p_empresa_id uuid, p_pessoa uuid, p_lat double precision, p_lng double precision, p_precisao integer, out situacao text, out nome text, out distancia integer)
language plpgsql stable security definer set search_path = '' as $f$
declare v_modo text; v_local public.rh_ponto_locais;
begin
  select modo into v_modo from public.rh_ponto_regras_local where empresa_id = p_empresa_id and rh_pessoa_id = p_pessoa;
  if v_modo = 'empresa' then
    select l.* into v_local from public.rh_ponto_regras_local g join public.rh_ponto_locais l on l.id = g.local_id and l.empresa_id = g.empresa_id
    where g.empresa_id = p_empresa_id and g.rh_pessoa_id = p_pessoa;
    if p_lat is not null then
      distancia := round(12742000 * asin(least(1, sqrt(power(sin(radians(p_lat - v_local.latitude) / 2), 2)
        + cos(radians(v_local.latitude)) * cos(radians(p_lat)) * power(sin(radians(p_lng - v_local.longitude) / 2), 2)))));
    end if;
  end if;
  nome := v_local.nome;
  situacao := case when p_lat is null then 'sem_gps' when v_modo is null then 'sem_regra' when v_modo = 'externo' then 'externo'
    when distancia <= v_local.raio_m then 'na_empresa' when distancia - coalesce(p_precisao, 0) <= v_local.raio_m then 'impreciso' else 'fora' end;
end $f$;

-- Com internet, vale a hora do banco. Sem internet, a hora é a do banco menos o tempo que a batida ficou guardada no celular:
-- relógio errado no aparelho não muda o resultado, a menos que alguém o altere entre a batida e o envio. Por isso ela sempre fica pendente.
drop function if exists public.rh_ponto_registrar(uuid, uuid, uuid, double precision, double precision, integer);
create or replace function public.rh_ponto_registrar(p_empresa_id uuid, p_usuario_id uuid, p_chave uuid, p_lat double precision default null, p_lng double precision default null, p_precisao integer default null,
  p_justificativa text default null, p_guardada_seg integer default null, p_relogio_dif_seg integer default null)
returns public.rh_ponto_marcacoes language plpgsql security definer set search_path = '' as $f$
declare v_pessoa uuid; v_agora timestamptz; r public.rh_ponto_marcacoes; v record; v_quando timestamptz;
begin
  perform pg_advisory_xact_lock(hashtextextended('rh_ponto:' || p_empresa_id::text, 0));
  select * into r from public.rh_ponto_marcacoes where empresa_id = p_empresa_id and usuario_id = p_usuario_id and chave = p_chave;
  if found then return r; end if;
  select rh_pessoa_id into v_pessoa from public.rh_ponto_participantes where empresa_id = p_empresa_id and usuario_id = p_usuario_id and ativo;
  if v_pessoa is null then raise exception 'PONTO_SEM_PARTICIPANTE'; end if;
  if p_guardada_seg is not null and p_guardada_seg not between 0 and 1296000 then raise exception 'PONTO_PRAZO'; end if; -- 15 dias
  v_agora := clock_timestamp(); v_quando := v_agora - make_interval(secs => coalesce(p_guardada_seg, 0));
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then p_lat := null; p_lng := null; p_precisao := null; end if;
  select * into v from public.rh_ponto_situacao_local(p_empresa_id, v_pessoa, p_lat, p_lng, p_precisao);
  insert into public.rh_ponto_marcacoes (empresa_id, nsr, rh_pessoa_id, usuario_id, marcado_em, data_local, chave, local_situacao, local_nome, distancia_m, justificativa, origem, recebido_em, relogio_dif_seg)
  values (p_empresa_id, (select coalesce(max(nsr), 0) + 1 from public.rh_ponto_marcacoes where empresa_id = p_empresa_id),
    v_pessoa, p_usuario_id, v_quando, (v_quando at time zone 'America/Sao_Paulo')::date, p_chave, v.situacao, v.nome, v.distancia,
    nullif(btrim(left(p_justificativa, 300)), ''), case when p_guardada_seg is null then 'online' else 'offline' end, v_agora, case when p_guardada_seg is not null then p_relogio_dif_seg end)
  returning * into r;
  insert into public.rh_ponto_evidencias (marcacao_id, empresa_id, latitude, longitude, precisao_m) values (r.id, p_empresa_id, p_lat, p_lng, p_precisao);
  return r;
end $f$;

create or replace function public.rh_ponto_testar(p_empresa_id uuid, p_usuario_id uuid, p_chave uuid, p_lat double precision default null, p_lng double precision default null, p_precisao integer default null, p_guardada_seg integer default null)
returns public.rh_ponto_testes language plpgsql security definer set search_path = '' as $f$
declare v_pessoa uuid; r public.rh_ponto_testes; v record;
begin
  select rh_pessoa_id into v_pessoa from public.rh_ponto_participantes where empresa_id = p_empresa_id and usuario_id = p_usuario_id and ativo;
  if v_pessoa is null then raise exception 'PONTO_SEM_PARTICIPANTE'; end if;
  if p_guardada_seg is not null and p_guardada_seg not between 0 and 1296000 then raise exception 'PONTO_PRAZO'; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then p_lat := null; p_lng := null; p_precisao := null; end if;
  select * into v from public.rh_ponto_situacao_local(p_empresa_id, v_pessoa, p_lat, p_lng, p_precisao);
  insert into public.rh_ponto_testes as t (rh_pessoa_id, empresa_id, usuario_id, chave, marcado_em, recebido_em, origem, local_situacao, local_nome, distancia_m, latitude, longitude, precisao_m)
  values (v_pessoa, p_empresa_id, p_usuario_id, p_chave, clock_timestamp() - make_interval(secs => coalesce(p_guardada_seg, 0)), clock_timestamp(), case when p_guardada_seg is null then 'online' else 'offline' end, v.situacao, v.nome, v.distancia, p_lat, p_lng, p_precisao)
  on conflict (rh_pessoa_id) do update set usuario_id = excluded.usuario_id, chave = excluded.chave, marcado_em = excluded.marcado_em, recebido_em = excluded.recebido_em, origem = excluded.origem, local_situacao = excluded.local_situacao,
    local_nome = excluded.local_nome, distancia_m = excluded.distancia_m, latitude = excluded.latitude, longitude = excluded.longitude, precisao_m = excluded.precisao_m, foto_path = case when t.chave = excluded.chave then t.foto_path end
  returning * into r;
  return r;
end $f$;
revoke all on function public.rh_ponto_situacao_local(uuid, uuid, double precision, double precision, integer), public.rh_ponto_registrar(uuid, uuid, uuid, double precision, double precision, integer, text, integer, integer),
  public.rh_ponto_testar(uuid, uuid, uuid, double precision, double precision, integer, integer) from public, anon, authenticated;
grant execute on function public.rh_ponto_registrar(uuid, uuid, uuid, double precision, double precision, integer, text, integer, integer), public.rh_ponto_testar(uuid, uuid, uuid, double precision, double precision, integer, integer) to service_role;
