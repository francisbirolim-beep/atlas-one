begin;
set local lock_timeout='2s';
set local statement_timeout='15s';
CREATE OR REPLACE FUNCTION public.fn_converter_prospeccao_v1(p_prospeccao_id uuid, p_cliente_existente_id uuid DEFAULT NULL::uuid, p_criar_obra boolean DEFAULT true)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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

  insert into public.prospeccao_interacoes(empresa_id,prospeccao_id,tipo,descricao,status_anterior,status_novo,usuario_id,usuario_nome)
  values(v_empresa_id,v_p.id,'conversao','Prospecção convertida em Cliente 360'||case when v_obra_id is not null then ' e obra' else '' end,
    v_p.status,'convertido',v_uid,v_p.responsavel_nome);

  return jsonb_build_object('cliente_id',v_cliente_id,'obra_id',v_obra_id,'ja_convertido',false);
end;
$function$;
commit;
