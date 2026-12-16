-- Cheques recebidos de clientes (v1). Migration ADITIVA: só cria tabelas,
-- bucket privado e funções novas. Nenhuma tabela, função ou política existente
-- é alterada. Rollback: DROP das 2 funções, das 2 tabelas e do bucket novo.
--
-- Regra combinada com o Francis (16/12/2026): o cheque abate a dívida do
-- cliente na hora do recebimento e fica como PREVISTO no fluxo de caixa até
-- compensar. Se o cheque voltar, um novo título a receber reabre a dívida.

CREATE TABLE IF NOT EXISTS public.financeiro_cheques (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id),
  recebimento_id uuid NOT NULL REFERENCES public.financeiro_recebimentos(id),
  recebimento_forma_ordem integer NOT NULL CHECK (recebimento_forma_ordem BETWEEN 1 AND 30),
  cliente_id uuid NOT NULL REFERENCES public.clientes(id),
  cliente_nome text NOT NULL,
  banco text NOT NULL CHECK (char_length(btrim(banco)) BETWEEN 1 AND 80),
  agencia text CHECK (agencia IS NULL OR char_length(agencia) <= 20),
  conta text CHECK (conta IS NULL OR char_length(conta) <= 30),
  numero text NOT NULL CHECK (char_length(btrim(numero)) BETWEEN 1 AND 30),
  emitente_nome text NOT NULL CHECK (char_length(btrim(emitente_nome)) BETWEEN 1 AND 160),
  emitente_documento text CHECK (emitente_documento IS NULL OR char_length(emitente_documento) <= 20),
  valor numeric(14,2) NOT NULL CHECK (valor > 0),
  data_emissao date,
  data_bom_para date NOT NULL,
  status text NOT NULL DEFAULT 'em_carteira'
    CHECK (status IN ('em_carteira','depositado','compensado','devolvido','repassado','cancelado')),
  data_deposito date,
  data_compensacao date,
  data_devolucao date,
  motivo_status text CHECK (motivo_status IS NULL OR char_length(motivo_status) <= 500),
  conta_receber_reaberta_id uuid REFERENCES public.financeiro_contas_receber(id),
  foto_frente_path text CHECK (foto_frente_path IS NULL OR char_length(foto_frente_path) <= 300),
  foto_verso_path text CHECK (foto_verso_path IS NULL OR char_length(foto_verso_path) <= 300),
  observacoes text CHECK (observacoes IS NULL OR char_length(observacoes) <= 500),
  criado_por_id uuid,
  criado_por_nome text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (recebimento_id, recebimento_forma_ordem)
);
CREATE INDEX IF NOT EXISTS idx_financeiro_cheques_empresa_status_data
  ON public.financeiro_cheques(empresa_id, status, data_bom_para);
CREATE INDEX IF NOT EXISTS idx_financeiro_cheques_empresa_cliente
  ON public.financeiro_cheques(empresa_id, cliente_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_financeiro_cheques_recebimento
  ON public.financeiro_cheques(empresa_id, recebimento_id);

CREATE TABLE IF NOT EXISTS public.financeiro_cheques_historico (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id),
  cheque_id uuid NOT NULL REFERENCES public.financeiro_cheques(id),
  acao text NOT NULL CHECK (char_length(acao) BETWEEN 1 AND 40),
  status_anterior text,
  status_novo text,
  data_evento date,
  motivo text CHECK (motivo IS NULL OR char_length(motivo) <= 500),
  usuario_id uuid,
  usuario_nome text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_financeiro_cheques_hist_cheque
  ON public.financeiro_cheques_historico(empresa_id, cheque_id, created_at DESC);

-- Acesso só pelo backend (service_role), como as telas novas do Financeiro.
ALTER TABLE public.financeiro_cheques ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financeiro_cheques_historico ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.financeiro_cheques FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.financeiro_cheques_historico FROM PUBLIC, anon, authenticated;

-- Fotos (frente e verso) em bucket PRIVADO; leitura por link assinado do backend.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('financeiro-cheques', 'financeiro-cheques', false, 8388608,
        ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO NOTHING;

-- Recebimento do cliente com várias formas (dinheiro + vários cheques etc.).
-- Mesma baixa já homologada (registrar_recebimento_cliente_parcelas), na MESMA
-- transação: composição por forma, cheques e, se vier do Caixa, os movimentos
-- do caixa por forma. Qualquer erro desfaz tudo.
CREATE OR REPLACE FUNCTION public.registrar_recebimento_cliente_composto_v1(
  p_cliente_id uuid,
  p_cliente_nome text,
  p_data_recebimento date,
  p_formas jsonb,
  p_referencia text,
  p_observacoes text,
  p_alocacoes jsonb,
  p_usuario_id uuid,
  p_usuario_nome text,
  p_caixa_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
  v_empresa uuid;
  v_caixa public.balcao_caixas%rowtype;
  v_item record;
  v_forma text;
  v_valor numeric;
  v_total_formas numeric := 0;
  v_total_alocacoes numeric := 0;
  v_qtd integer;
  v_ordem integer := 0;
  v_cheque jsonb;
  v_resultado jsonb;
  v_recebimento_id uuid;
  v_venda_balcao uuid;
  v_qtd_vendas integer;
  v_movimentos numeric := 0;
  v_cheques integer := 0;
  v_cliente_nome text;
begin
  select empresa_id into v_empresa from public.usuarios where id = p_usuario_id;
  if v_empresa is null then raise exception 'Usuário não pertence a empresa.'; end if;
  select nome into v_cliente_nome from public.clientes where id = p_cliente_id and empresa_id = v_empresa;
  if p_cliente_id is null or v_cliente_nome is null then
    raise exception 'Cliente inválido para esta empresa.';
  end if;
  if p_formas is null or jsonb_typeof(p_formas) <> 'array' then
    raise exception 'Informe as formas de pagamento.';
  end if;
  v_qtd := jsonb_array_length(p_formas);
  if v_qtd < 1 or v_qtd > 30 then raise exception 'Informe de 1 a 30 formas de pagamento.'; end if;
  if p_alocacoes is null or jsonb_typeof(p_alocacoes) <> 'array'
     or jsonb_array_length(p_alocacoes) = 0 or jsonb_array_length(p_alocacoes) > 100 then
    raise exception 'Informe de 1 a 100 parcelas.';
  end if;

  for v_item in select value from jsonb_array_elements(p_formas) loop
    if jsonb_typeof(v_item.value) <> 'object' then raise exception 'Linha de pagamento inválida.'; end if;
    v_forma := lower(btrim(coalesce(v_item.value->>'forma','')));
    if v_forma not in ('pix','dinheiro','boleto','cartao','cartao_credito','cartao_debito','transferencia','cheque') then
      raise exception 'Forma de pagamento inválida: %', v_forma;
    end if;
    if coalesce(v_item.value->>'valor','') !~ '^[0-9]+([.][0-9]{1,2})?$' then
      raise exception 'Valor de pagamento inválido.';
    end if;
    v_valor := (v_item.value->>'valor')::numeric;
    if v_valor <= 0 or v_valor > 999999999999.99 then raise exception 'Valor de pagamento fora do limite.'; end if;
    if v_forma = 'cartao_credito' then
      if coalesce(v_item.value->>'parcelas','') !~ '^[0-9]{1,2}$'
         or (v_item.value->>'parcelas')::integer not between 1 and 18 then
        raise exception 'Cartão de crédito exige número de parcelas de 1 a 18.';
      end if;
    end if;
    if v_forma = 'cheque' then
      v_cheque := v_item.value->'cheque';
      if v_cheque is null or jsonb_typeof(v_cheque) <> 'object' then
        raise exception 'Informe os dados de cada cheque.';
      end if;
      if nullif(btrim(coalesce(v_cheque->>'banco','')),'') is null
         or nullif(btrim(coalesce(v_cheque->>'numero','')),'') is null
         or nullif(btrim(coalesce(v_cheque->>'emitente_nome','')),'') is null
         or coalesce(v_cheque->>'data_bom_para','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
        raise exception 'Cheque sem banco, número, emitente ou data para depósito.';
      end if;
      if (v_cheque->>'data_bom_para')::date < coalesce(p_data_recebimento,current_date) - 180 then
        raise exception 'Data para depósito do cheque muito antiga.';
      end if;
      if coalesce(v_cheque->>'foto_frente_path','') <> '' and v_cheque->>'foto_frente_path' not like v_empresa::text || '/%' then
        raise exception 'Foto do cheque inválida.';
      end if;
      if coalesce(v_cheque->>'foto_verso_path','') <> '' and v_cheque->>'foto_verso_path' not like v_empresa::text || '/%' then
        raise exception 'Foto do cheque inválida.';
      end if;
    end if;
    v_total_formas := v_total_formas + v_valor;
  end loop;

  select coalesce(sum(valor),0) into v_total_alocacoes
    from jsonb_to_recordset(p_alocacoes) as x(conta_receber_id uuid, valor numeric);
  if abs(v_total_formas - v_total_alocacoes) > 0.009 then
    raise exception 'A soma das formas de pagamento deve ser igual ao total recebido nas parcelas.';
  end if;

  if p_caixa_id is not null then
    select * into v_caixa from public.balcao_caixas
     where id = p_caixa_id and empresa_id = v_empresa for update;
    if v_caixa.id is null or v_caixa.status <> 'aberto'
       or v_caixa.operador_id is distinct from p_usuario_id then
      raise exception 'Caixa fechado ou pertencente a outro operador.';
    end if;
  end if;

  -- Mesmo contexto de usuário usado pelas RPCs de recebimento homologadas.
  perform set_config('request.jwt.claim.sub', p_usuario_id::text, true);
  if private.current_empresa_id() is distinct from v_empresa then
    raise exception 'Contexto de empresa inconsistente.';
  end if;

  v_resultado := public.registrar_recebimento_cliente_parcelas(
    p_cliente_id, p_cliente_nome, p_data_recebimento,
    case when v_qtd > 1 then 'multiplo' else lower(btrim(p_formas->0->>'forma')) end,
    p_referencia, p_observacoes, p_alocacoes, p_usuario_id, p_usuario_nome
  );
  v_recebimento_id := (v_resultado->>'recebimento_id')::uuid;
  if v_recebimento_id is null or not exists (
    select 1 from public.financeiro_recebimentos
     where id = v_recebimento_id and empresa_id = v_empresa and cliente_id = p_cliente_id
  ) then
    raise exception 'Recebimento financeiro inválido.';
  end if;
  if abs(coalesce((v_resultado->>'valor')::numeric,0) - v_total_formas) > 0.009 then
    raise exception 'Divergência entre formas e recebimento, operação revertida.';
  end if;
  if v_qtd = 1 and lower(btrim(p_formas->0->>'forma')) = 'cartao_credito' then
    update public.financeiro_recebimentos set cartao_parcelas = (p_formas->0->>'parcelas')::smallint
     where id = v_recebimento_id and empresa_id = v_empresa;
  end if;

  -- Venda do balcão (quando todas as parcelas são da mesma venda) para o movimento do Caixa.
  select count(distinct c.venda_balcao_id), (array_agg(distinct c.venda_balcao_id))[1]
    into v_qtd_vendas, v_venda_balcao
    from (select distinct conta_receber_id from jsonb_to_recordset(p_alocacoes) as x(conta_receber_id uuid, valor numeric)) a
    join public.financeiro_contas_receber c on c.id = a.conta_receber_id and c.empresa_id = v_empresa
   where c.venda_balcao_id is not null;
  if coalesce(v_qtd_vendas,0) <> 1 then v_venda_balcao := null; end if;

  for v_item in select value from jsonb_array_elements(p_formas) loop
    v_ordem := v_ordem + 1;
    v_forma := lower(btrim(v_item.value->>'forma'));
    v_valor := (v_item.value->>'valor')::numeric;
    insert into public.financeiro_recebimento_formas (empresa_id, recebimento_id, ordem, forma, valor, parcelas)
    values (v_empresa, v_recebimento_id, v_ordem, v_forma, v_valor,
            case when v_forma = 'cartao_credito' then (v_item.value->>'parcelas')::smallint else null end);
    if v_forma = 'cheque' then
      v_cheque := v_item.value->'cheque';
      insert into public.financeiro_cheques (
        empresa_id, recebimento_id, recebimento_forma_ordem, cliente_id, cliente_nome,
        banco, agencia, conta, numero, emitente_nome, emitente_documento, valor,
        data_emissao, data_bom_para, foto_frente_path, foto_verso_path, observacoes,
        criado_por_id, criado_por_nome
      ) values (
        v_empresa, v_recebimento_id, v_ordem, p_cliente_id, v_cliente_nome,
        left(btrim(v_cheque->>'banco'),80), nullif(left(btrim(coalesce(v_cheque->>'agencia','')),20),''),
        nullif(left(btrim(coalesce(v_cheque->>'conta','')),30),''), left(btrim(v_cheque->>'numero'),30),
        left(btrim(v_cheque->>'emitente_nome'),160), nullif(left(btrim(coalesce(v_cheque->>'emitente_documento','')),20),''),
        v_valor,
        case when coalesce(v_cheque->>'data_emissao','') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then (v_cheque->>'data_emissao')::date end,
        (v_cheque->>'data_bom_para')::date,
        nullif(v_cheque->>'foto_frente_path',''), nullif(v_cheque->>'foto_verso_path',''),
        nullif(left(btrim(coalesce(v_cheque->>'observacoes','')),500),''),
        p_usuario_id, p_usuario_nome
      );
      insert into public.financeiro_cheques_historico (empresa_id, cheque_id, acao, status_novo, data_evento, usuario_id, usuario_nome)
      select v_empresa, id, 'recebido', 'em_carteira', coalesce(p_data_recebimento,current_date), p_usuario_id, p_usuario_nome
        from public.financeiro_cheques where recebimento_id = v_recebimento_id and recebimento_forma_ordem = v_ordem;
      v_cheques := v_cheques + 1;
    end if;
    if v_caixa.id is not null then
      insert into public.balcao_caixa_movimentos (
        caixa_id, venda_id, tipo, forma_pagamento, entrada, saida,
        descricao, criado_por_id, criado_por_nome, empresa_id
      ) values (
        v_caixa.id, v_venda_balcao, 'recebimento', v_forma, v_valor, 0,
        'Recebimento Atlas ' || v_recebimento_id::text || ' - ' ||
          case when v_forma = 'cheque' then 'Cheque nº ' || left(btrim(v_item.value->'cheque'->>'numero'),30) else v_forma end,
        p_usuario_id, p_usuario_nome, v_empresa
      );
      v_movimentos := v_movimentos + v_valor;
    end if;
  end loop;

  if v_caixa.id is not null and abs(v_movimentos - v_total_formas) > 0.009 then
    raise exception 'Divergência entre recebimento e caixa, operação revertida.';
  end if;
  return v_resultado || jsonb_build_object('formas', v_ordem, 'cheques', v_cheques,
    'caixa_id', v_caixa.id, 'origem', case when v_caixa.id is null then 'cliente' else 'caixa' end);
end;
$function$;
REVOKE ALL ON FUNCTION public.registrar_recebimento_cliente_composto_v1(uuid,text,date,jsonb,text,text,jsonb,uuid,text,uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_recebimento_cliente_composto_v1(uuid,text,date,jsonb,text,text,jsonb,uuid,text,uuid)
  TO service_role;

-- Mudança de situação do cheque, com histórico. Devolvido reabre a dívida
-- num título novo (os recebimentos e parcelas antigos não são alterados).
CREATE OR REPLACE FUNCTION public.atualizar_cheque_status_v1(
  p_cheque_id uuid,
  p_status text,
  p_data date,
  p_motivo text,
  p_usuario_id uuid,
  p_usuario_nome text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
  v_empresa uuid;
  v_cheque public.financeiro_cheques%rowtype;
  v_status text := lower(btrim(coalesce(p_status,'')));
  v_data date := coalesce(p_data, current_date);
  v_obra uuid;
  v_conta uuid;
begin
  select empresa_id into v_empresa from public.usuarios where id = p_usuario_id;
  if v_empresa is null then raise exception 'Usuário não pertence a empresa.'; end if;
  select * into v_cheque from public.financeiro_cheques
   where id = p_cheque_id and empresa_id = v_empresa for update;
  if v_cheque.id is null then raise exception 'Cheque não encontrado.'; end if;
  if v_status not in ('em_carteira','depositado','compensado','devolvido','repassado') then
    raise exception 'Situação inválida.';
  end if;
  if v_cheque.status = v_status then raise exception 'O cheque já está nesta situação.'; end if;
  if v_cheque.status in ('devolvido','cancelado') then
    raise exception 'Cheque devolvido não muda de situação. Registre um novo recebimento.';
  end if;
  if v_cheque.status = 'compensado' and v_status <> 'devolvido' then
    raise exception 'Cheque compensado só pode ser marcado como devolvido.';
  end if;
  if v_status in ('devolvido','repassado') and char_length(btrim(coalesce(p_motivo,''))) < 3 then
    raise exception 'Informe o motivo.';
  end if;
  if v_data > current_date + 1 then raise exception 'A data não pode ser futura.'; end if;

  if v_status = 'devolvido' then
    perform set_config('request.jwt.claim.sub', p_usuario_id::text, true);
    select obra_id into v_obra from public.financeiro_recebimentos where id = v_cheque.recebimento_id;
    insert into public.financeiro_contas_receber (
      empresa_id, cliente_id, cliente_nome, documento, parcela, total_parcelas,
      data_emissao, vencimento, valor, status, forma, obra_id, observacoes,
      criado_por_id, criado_por_nome
    ) values (
      v_empresa, v_cheque.cliente_id, v_cheque.cliente_nome,
      left('Cheque devolvido nº ' || v_cheque.numero || ' - ' || v_cheque.banco, 200), 1, 1,
      v_data, v_data, v_cheque.valor, 'aberto', 'cheque', v_obra,
      left('Cheque devolvido. Motivo: ' || btrim(p_motivo), 800),
      p_usuario_id, p_usuario_nome
    ) returning id into v_conta;
  end if;

  update public.financeiro_cheques set
    status = v_status,
    data_deposito = case when v_status = 'depositado' then v_data
                         when v_status = 'compensado' then coalesce(data_deposito, v_data)
                         else data_deposito end,
    data_compensacao = case when v_status = 'compensado' then v_data
                            when v_status = 'em_carteira' then null else data_compensacao end,
    data_devolucao = case when v_status = 'devolvido' then v_data else data_devolucao end,
    motivo_status = nullif(left(btrim(coalesce(p_motivo,'')),500),''),
    conta_receber_reaberta_id = coalesce(v_conta, conta_receber_reaberta_id),
    updated_at = now()
  where id = v_cheque.id;

  insert into public.financeiro_cheques_historico (
    empresa_id, cheque_id, acao, status_anterior, status_novo, data_evento, motivo, usuario_id, usuario_nome
  ) values (
    v_empresa, v_cheque.id, 'situacao', v_cheque.status, v_status, v_data,
    nullif(left(btrim(coalesce(p_motivo,'')),500),''), p_usuario_id, p_usuario_nome
  );
  return jsonb_build_object('ok', true, 'status', v_status, 'conta_receber_id', v_conta);
end;
$function$;
REVOKE ALL ON FUNCTION public.atualizar_cheque_status_v1(uuid,text,date,text,uuid,text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atualizar_cheque_status_v1(uuid,text,date,text,uuid,text)
  TO service_role;
