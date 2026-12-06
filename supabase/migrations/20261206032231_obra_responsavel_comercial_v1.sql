begin;
set local lock_timeout='2s';
set local statement_timeout='15s';
create table public.obra_responsavel_comercial (
 obra_id uuid primary key references public.obras(id) on delete cascade,
 empresa_id uuid not null references public.empresas(id),
 vendedor_id uuid references public.usuarios(id) on delete set null,
 vendedor_nome text not null,
 origem text not null check (origem in ('prospeccao','confirmacao_manual')),
 prospeccao_id uuid references public.prospeccoes(id) on delete set null,
 registrado_por uuid references public.usuarios(id) on delete set null,
 registrado_em timestamptz not null default now()
);
alter table public.obra_responsavel_comercial enable row level security;
revoke all on public.obra_responsavel_comercial from public,anon,authenticated;
grant select on public.obra_responsavel_comercial to authenticated;
grant insert(obra_id,empresa_id,vendedor_id,vendedor_nome,origem,prospeccao_id,registrado_por) on public.obra_responsavel_comercial to authenticated;
grant select,insert on public.obra_responsavel_comercial to service_role;
create policy obra_vendedor_leitura on public.obra_responsavel_comercial for select to authenticated
using (empresa_id=(select private.current_empresa_id())
 and (vendedor_id=(select auth.uid()) or (select private.is_master_atlas())));
-- A única gravação direta do usuário comum é o responsável da sua própria prospecção convertida.
-- Cadastro manual inicial é feito por API com validação Master e tenant.
create policy obra_vendedor_origem on public.obra_responsavel_comercial for insert to authenticated
with check (empresa_id=(select private.current_empresa_id())
 and registrado_por=(select auth.uid())
 and origem='prospeccao'
 and exists(select 1 from public.usuarios u where u.id=obra_responsavel_comercial.vendedor_id and u.empresa_id=obra_responsavel_comercial.empresa_id and u.nome=obra_responsavel_comercial.vendedor_nome)
 and exists(select 1 from public.prospeccoes p join public.obras o on o.id=p.obra_id and o.cliente_id=p.cliente_id and o.empresa_id=p.empresa_id where p.id=obra_responsavel_comercial.prospeccao_id
   and p.empresa_id=obra_responsavel_comercial.empresa_id
   and p.obra_id=obra_responsavel_comercial.obra_id
   and p.status='convertido' and p.responsavel_id=obra_responsavel_comercial.vendedor_id
   and p.convertido_em=transaction_timestamp()
   and o.created_at=transaction_timestamp()
   and o.criado_por_id=(select auth.uid())
   and (p.responsavel_id=(select auth.uid()) or (select private.is_master_atlas())))
 and exists(select 1 from public.obras o where o.id=obra_responsavel_comercial.obra_id
   and o.empresa_id=obra_responsavel_comercial.empresa_id));
create or replace function public.fn_converter_prospeccao_v1(
  p_prospeccao_id uuid,
  p_cliente_existente_id uuid default null,
  p_criar_obra boolean default true
)
returns jsonb
language plpgsql
security invoker
set search_path=''
as $$
declare
  v_uid uuid := auth.uid();
  v_empresa_id uuid := private.current_empresa_id();
  v_p public.prospeccoes%rowtype;
  v_cliente_id uuid;
  v_obra_id uuid;
begin
  if v_uid is null or v_empresa_id is null then raise exception 'Usuário não autenticado'; end if;

  select * into v_p from public.prospeccoes
  where id=p_prospeccao_id and empresa_id=v_empresa_id
    and (responsavel_id=v_uid or private.is_master_atlas())
  for update;
  if not found then raise exception 'Prospecção não encontrada ou sem acesso'; end if;
  if v_p.status='convertido' and v_p.cliente_id is not null then
    return jsonb_build_object('cliente_id',v_p.cliente_id,'obra_id',v_p.obra_id,'ja_convertido',true);
  end if;

  if p_cliente_existente_id is not null then
    select id into v_cliente_id from public.clientes where id=p_cliente_existente_id and empresa_id=v_empresa_id;
    if v_cliente_id is null then raise exception 'Cliente existente inválido'; end if;
  else
    insert into public.clientes(empresa_id,nome,whatsapp,telefone,cidade,endereco,bairro,origem,responsavel,observacoes)
    values(v_empresa_id,v_p.nome_cliente,nullif(v_p.telefone,''),nullif(v_p.telefone,''),v_p.cidade,v_p.endereco,v_p.bairro,
      'prospeccao_campo',v_p.responsavel_nome,
      concat_ws(E'\n',nullif(v_p.observacoes,''),'Criado a partir da Prospecção em Campo.'))
    returning id into v_cliente_id;
  end if;

  if p_criar_obra then
    insert into public.obras(empresa_id,cliente_id,nome,status,endereco,complemento,bairro,cidade,uf,cep,responsavel,observacoes,criado_por_id,criado_por_nome)
    values(v_empresa_id,v_cliente_id,coalesce(nullif(v_p.nome_obra,''),'Obra de '||v_p.nome_cliente),'planejamento',v_p.endereco,v_p.complemento,v_p.bairro,v_p.cidade,v_p.uf,v_p.cep,
      v_p.nome_cliente,concat_ws(E'\n',
        -- Observações legadas podem conter um GPS antigo ou uma confirmação
        -- de outro ponto. Preserve o texto como histórico, sem interpretá-lo como GPS da nova obra.
        nullif(regexp_replace(v_p.observacoes,'^([[:blank:]]*Localização( conferida)?[[:blank:]]*:)','Histórico da prospecção — \1','gim'),''),
        'Origem: Prospecção em Campo.',
        case when v_p.latitude between -90 and 90 and v_p.longitude between -180 and 180 then
          'Localização: '||round(v_p.latitude,6)::text||','||round(v_p.longitude,6)::text end),v_uid,v_p.responsavel_nome)
    returning id into v_obra_id;
  end if;

  update public.prospeccoes set cliente_id=v_cliente_id,obra_id=v_obra_id,status='convertido',convertido_em=now(),status_atualizado_em=now(),
    proxima_acao=null,proxima_acao_em=null
  where id=v_p.id;

  if v_obra_id is not null then
    insert into public.obra_responsavel_comercial(obra_id,empresa_id,vendedor_id,vendedor_nome,origem,prospeccao_id,registrado_por)
    select v_obra_id,v_empresa_id,u.id,u.nome,'prospeccao',v_p.id,v_uid
    from public.usuarios u where u.id=v_p.responsavel_id and u.empresa_id=v_empresa_id;
  end if;

  insert into public.prospeccao_interacoes(empresa_id,prospeccao_id,tipo,descricao,status_anterior,status_novo,usuario_id,usuario_nome)
  values(v_empresa_id,v_p.id,'conversao','Prospecção convertida em Cliente 360'||case when v_obra_id is not null then ' e obra' else '' end,
    v_p.status,'convertido',v_uid,v_p.responsavel_nome);

  return jsonb_build_object('cliente_id',v_cliente_id,'obra_id',v_obra_id,'ja_convertido',false);
end;
$$;
commit;
