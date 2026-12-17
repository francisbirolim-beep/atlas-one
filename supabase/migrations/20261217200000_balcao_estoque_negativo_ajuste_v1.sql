-- Atlas One — Balcão vende sem saldo baixando o estoque (pode ficar negativo) + ajuste manual de estoque
-- Pedido do Francis (17/12/2026): o estoque ainda não é confiável; a venda não pode travar,
-- mas deve dar baixa e avisar. Saldo negativo mostra onde conferir. Bloquear continua configurável
-- (balcao_permitir_venda_sem_estoque / produtos.permite_venda_sem_estoque).

-- 1) Saldo físico pode ficar negativo; reserva continua nunca maior que o físico positivo.
alter table public.estoque_saldos drop constraint if exists estoque_saldos_reserva_valida;
alter table public.estoque_saldos add constraint estoque_saldos_reserva_valida
  check (quantidade_reservada >= 0 and quantidade_reservada <= greatest(quantidade, 0));

-- 2) Baixa de venda sem saldo suficiente no local do caixa: debita a linha sem endereço do local.
create or replace function public.balcao_baixar_sem_saldo(
  p_produto_id uuid, p_local_id uuid, p_quantidade numeric, p_unidade text,
  p_venda_id uuid, p_numero bigint, p_usuario_id uuid, p_usuario_nome text
) returns numeric
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_s record;
  v_prod record;
  v_custo numeric;
  v_nova numeric;
begin
  if p_quantidade is null or p_quantidade <= 0 then raise exception 'Quantidade inválida.'; end if;
  select id, empresa_id, custo, unidade into v_prod from public.produtos where id = p_produto_id;
  if v_prod.id is null then raise exception 'Produto não encontrado.'; end if;

  select * into v_s from public.estoque_saldos
   where produto_id = p_produto_id and local_id = p_local_id and endereco_id is null
   for update;
  if v_s.id is null then
    insert into public.estoque_saldos(empresa_id, produto_id, local_id, unidade, quantidade, quantidade_reservada, custo_medio, valor_estoque)
    values (v_prod.empresa_id, p_produto_id, p_local_id, coalesce(p_unidade, v_prod.unidade), 0, 0, v_prod.custo, 0)
    returning * into v_s;
  end if;

  v_custo := coalesce(v_s.custo_medio, v_prod.custo, 0);
  v_nova := v_s.quantidade - p_quantidade;
  if v_s.quantidade_reservada > greatest(v_nova, 0) then
    raise exception 'Estoque com reservas: confira as reservas deste produto antes de vender sem saldo.';
  end if;

  update public.estoque_saldos
     set quantidade = v_nova,
         valor_estoque = greatest(v_nova, 0) * coalesce(custo_medio, 0),
         updated_at = now()
   where id = v_s.id;

  insert into public.estoque_movimentos(
    produto_id, tipo, quantidade, unidade, custo_unitario, valor_total, origem_tipo, origem_id,
    observacoes, criado_por_id, criado_por_nome, local_origem_id
  ) values (
    p_produto_id, 'saida', p_quantidade, coalesce(v_s.unidade, p_unidade, v_prod.unidade), v_custo, p_quantidade * v_custo,
    'venda_balcao', p_venda_id,
    'Venda balcão #' || p_numero || ' sem saldo suficiente — estoque ficou em ' || trim(trailing '.' from to_char(v_nova, 'FM999999990.###')) || '. Conferir estoque.',
    p_usuario_id, p_usuario_nome, p_local_id
  );
  return v_custo;
end;
$function$;
revoke all on function public.balcao_baixar_sem_saldo(uuid, uuid, numeric, text, uuid, bigint, uuid, text) from public, anon, authenticated;

-- 3) Vendas do balcão: sem saldo no próprio local do caixa → baixa (pode negativar) e item entregue.
--    Outras unidades continuam como antes (aguardando estoque). Edição pontual do corpo atual.
do $migracao$
declare
  v_def text;
  v_novo text;
  v_trecho constant text := E'    if v_sem_estoque then\n      if not v_permitir_sem_estoque';
  v_bloco text;
begin
  -- com caixa
  v_def := pg_get_functiondef('public.finalizar_venda_balcao_impl(uuid,uuid,text,text,uuid,text,jsonb,jsonb,numeric,text,boolean)'::regprocedure);
  v_bloco := E'    if v_sem_estoque and v_permitir_sem_estoque and v_local_origem_id=v_caixa.local_estoque_id then\n'
          || E'      v_custo:=public.balcao_baixar_sem_saldo(v_prod.id,v_local_origem_id,v_qtd,v_prod.unidade,v_venda_id,v_numero,p_usuario_id,p_usuario_nome);\n'
          || E'      v_margem:=case when v_preco>0 then round(((v_preco-v_custo)/v_preco*100)::numeric,4) else null end;\n'
          || E'      v_atendimento_item:=''entregue'';\n'
          || E'    elsif v_sem_estoque then\n      if not v_permitir_sem_estoque';
  if (length(v_def) - length(replace(v_def, v_trecho, ''))) / length(v_trecho) <> 1 then
    raise exception 'finalizar_venda_balcao_impl mudou; trecho não encontrado uma única vez.';
  end if;
  v_novo := replace(v_def, v_trecho, v_bloco);
  execute v_novo;

  -- sem caixa
  v_def := pg_get_functiondef('public.finalizar_venda_balcao_sem_caixa_impl(uuid,text,text,uuid,text,jsonb,jsonb,numeric,text,boolean)'::regprocedure);
  v_bloco := replace(v_bloco, 'v_local_origem_id=v_caixa.local_estoque_id', 'v_local_origem_id=v_local_padrao_id');
  if (length(v_def) - length(replace(v_def, v_trecho, ''))) / length(v_trecho) <> 1 then
    raise exception 'finalizar_venda_balcao_sem_caixa_impl mudou; trecho não encontrado uma única vez.';
  end if;
  v_novo := replace(v_def, v_trecho, v_bloco);
  execute v_novo;

  -- recebimento de NF sobre saldo negativo: valor do estoque parte do que sobra positivo (custo médio correto)
  v_def := pg_get_functiondef('public.aplicar_estoque_recebimento(uuid,uuid,text)'::regprocedure);
  v_bloco := E'    v_novo_valor := v_saldo.valor_estoque + v_qtd_util * coalesce(v_custo_estoque,0);';
  if (length(v_def) - length(replace(v_def, v_bloco, ''))) / length(v_bloco) <> 1 then
    raise exception 'aplicar_estoque_recebimento mudou; trecho não encontrado uma única vez.';
  end if;
  v_novo := replace(v_def, v_bloco,
    E'    v_novo_valor := case when v_saldo.quantidade < 0 then greatest(v_nova_qtd,0) * coalesce(v_custo_estoque,0) else v_saldo.valor_estoque + v_qtd_util * coalesce(v_custo_estoque,0) end;');
  execute v_novo;
end;
$migracao$;

-- 4) Ajuste manual de estoque (saldo inicial / contagem): informa a quantidade que existe agora.
--    Chamado só pela rota /api/estoque/ajuste (service_role), que confere permissão de Estoque.
create or replace function public.ajustar_estoque_produto(
  p_produto_id uuid, p_local_id uuid, p_quantidade_nova numeric, p_custo_unitario numeric,
  p_motivo text, p_usuario_id uuid, p_usuario_nome text
) returns jsonb
language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_empresa uuid;
  v_prod record;
  v_local uuid;
  v_s record;
  v_diff numeric;
  v_custo numeric;
begin
  select empresa_id into v_empresa from public.usuarios where id = p_usuario_id;
  if v_empresa is null then raise exception 'Usuário sem empresa válida.'; end if;
  if p_quantidade_nova is null then raise exception 'Informe a quantidade.'; end if;
  if p_custo_unitario is not null and p_custo_unitario < 0 then raise exception 'Custo inválido.'; end if;

  select id, empresa_id, custo, unidade, nome into v_prod from public.produtos
   where id = p_produto_id and empresa_id = v_empresa;
  if v_prod.id is null then raise exception 'Produto não encontrado.'; end if;

  if p_local_id is not null then
    select id into v_local from public.estoque_locais where id = p_local_id and empresa_id = v_empresa and ativo = true;
  else
    select l.id into v_local from public.estoque_locais l join public.unidades_operacionais u on u.id = l.unidade_id
     where l.empresa_id = v_empresa and l.ativo = true
     order by case when u.codigo = 'MATRIZ' and l.codigo = 'GERAL' then 0 else 1 end, l.created_at limit 1;
  end if;
  if v_local is null then raise exception 'Local de estoque não encontrado.'; end if;

  perform set_config('request.jwt.claim.sub', p_usuario_id::text, true);

  select * into v_s from public.estoque_saldos
   where empresa_id = v_empresa and produto_id = p_produto_id and local_id = v_local and endereco_id is null
   for update;
  if v_s.id is null then
    insert into public.estoque_saldos(empresa_id, produto_id, local_id, unidade, quantidade, quantidade_reservada, custo_medio, valor_estoque)
    values (v_empresa, p_produto_id, v_local, v_prod.unidade, 0, 0, coalesce(p_custo_unitario, v_prod.custo), 0)
    returning * into v_s;
  end if;

  if v_s.quantidade_reservada > greatest(p_quantidade_nova, 0) then
    raise exception 'Há % reservado deste produto; a quantidade não pode ficar abaixo disso.', v_s.quantidade_reservada;
  end if;

  v_custo := coalesce(p_custo_unitario, v_s.custo_medio, v_prod.custo, 0);
  v_diff := p_quantidade_nova - v_s.quantidade;

  update public.estoque_saldos
     set quantidade = p_quantidade_nova,
         custo_medio = coalesce(p_custo_unitario, custo_medio, v_prod.custo),
         valor_estoque = greatest(p_quantidade_nova, 0) * v_custo,
         updated_at = now()
   where id = v_s.id;

  if v_diff <> 0 then
    insert into public.estoque_movimentos(
      empresa_id, produto_id, tipo, quantidade, unidade, custo_unitario, valor_total, origem_tipo,
      observacoes, criado_por_id, criado_por_nome, local_origem_id, local_destino_id
    ) values (
      v_empresa, p_produto_id, 'ajuste', abs(v_diff), coalesce(v_s.unidade, v_prod.unidade), v_custo, abs(v_diff) * v_custo,
      'ajuste_manual',
      concat_ws(' — ', 'Ajuste de ' || trim(trailing '.' from to_char(v_s.quantidade, 'FM999999990.###')) || ' para ' || trim(trailing '.' from to_char(p_quantidade_nova, 'FM999999990.###')),
                nullif(trim(p_motivo), '')),
      p_usuario_id, p_usuario_nome,
      case when v_diff < 0 then v_local end, case when v_diff > 0 then v_local end
    );
  end if;

  if p_custo_unitario is not null then
    update public.produtos set custo = p_custo_unitario, updated_at = now() where id = p_produto_id and empresa_id = v_empresa;
  end if;

  return jsonb_build_object('ok', true, 'anterior', v_s.quantidade, 'atual', p_quantidade_nova, 'diferenca', v_diff, 'localId', v_local);
end;
$function$;
revoke all on function public.ajustar_estoque_produto(uuid, uuid, numeric, numeric, text, uuid, text) from public, anon, authenticated;
grant execute on function public.ajustar_estoque_produto(uuid, uuid, numeric, numeric, text, uuid, text) to service_role;
grant execute on function public.balcao_baixar_sem_saldo(uuid, uuid, numeric, text, uuid, bigint, uuid, text) to service_role;
