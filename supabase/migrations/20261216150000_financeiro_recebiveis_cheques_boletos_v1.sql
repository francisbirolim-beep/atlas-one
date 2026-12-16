-- Cheques e boletos a compensar (v1). Migration ADITIVA: só cria tabelas,
-- bucket privado e funções novas. Nenhuma tabela, função ou política existente
-- é alterada. Rollback: DROP das 2 funções, das 2 tabelas e do bucket novo.
--
-- Regra do Francis (16/12/2026), igual ao banco: o cheque ou o boleto fica
-- registrado no cliente, mas a parcela continua EM ABERTO até o financeiro
-- confirmar que compensou. Só então é feita a baixa (recebimento normal, na
-- data da compensação). Se o cheque voltar, a parcela simplesmente continua
-- em aberto. No fluxo de caixa ele aparece como previsto na data de depósito.

CREATE TABLE IF NOT EXISTS public.financeiro_recebiveis (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id),
  tipo text NOT NULL CHECK (tipo IN ('cheque','boleto')),
  cliente_id uuid NOT NULL REFERENCES public.clientes(id),
  cliente_nome text NOT NULL,
  -- Parcelas que este cheque/boleto vai pagar: [{conta_receber_id, valor}]
  alocacoes jsonb NOT NULL CHECK (jsonb_typeof(alocacoes) = 'array'),
  -- Recebimento feito na mesma hora com as outras formas (ex.: o dinheiro), se houver.
  recebimento_origem_id uuid REFERENCES public.financeiro_recebimentos(id),
  -- Baixa gerada quando compensou.
  recebimento_id uuid REFERENCES public.financeiro_recebimentos(id),
  banco text CHECK (banco IS NULL OR char_length(banco) <= 80),
  agencia text CHECK (agencia IS NULL OR char_length(agencia) <= 20),
  conta text CHECK (conta IS NULL OR char_length(conta) <= 30),
  numero text CHECK (numero IS NULL OR char_length(numero) <= 60),
  emitente_nome text CHECK (emitente_nome IS NULL OR char_length(emitente_nome) <= 160),
  emitente_documento text CHECK (emitente_documento IS NULL OR char_length(emitente_documento) <= 20),
  valor numeric(14,2) NOT NULL CHECK (valor > 0),
  data_recebido date NOT NULL DEFAULT current_date,
  data_emissao date,
  data_bom_para date NOT NULL,
  status text NOT NULL DEFAULT 'em_aberto'
    CHECK (status IN ('em_aberto','depositado','compensado','devolvido','cancelado')),
  data_deposito date,
  data_compensacao date,
  data_devolucao date,
  motivo_status text CHECK (motivo_status IS NULL OR char_length(motivo_status) <= 500),
  foto_frente_path text CHECK (foto_frente_path IS NULL OR char_length(foto_frente_path) <= 300),
  foto_verso_path text CHECK (foto_verso_path IS NULL OR char_length(foto_verso_path) <= 300),
  observacoes text CHECK (observacoes IS NULL OR char_length(observacoes) <= 500),
  criado_por_id uuid,
  criado_por_nome text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (tipo <> 'cheque' OR (banco IS NOT NULL AND numero IS NOT NULL AND emitente_nome IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS idx_financeiro_recebiveis_empresa_status_data
  ON public.financeiro_recebiveis(empresa_id, status, data_bom_para);
CREATE INDEX IF NOT EXISTS idx_financeiro_recebiveis_empresa_cliente
  ON public.financeiro_recebiveis(empresa_id, cliente_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.financeiro_recebiveis_historico (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id),
  recebivel_id uuid NOT NULL REFERENCES public.financeiro_recebiveis(id),
  acao text NOT NULL CHECK (char_length(acao) BETWEEN 1 AND 40),
  status_anterior text,
  status_novo text,
  data_evento date,
  motivo text CHECK (motivo IS NULL OR char_length(motivo) <= 500),
  usuario_id uuid,
  usuario_nome text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_financeiro_recebiveis_hist
  ON public.financeiro_recebiveis_historico(empresa_id, recebivel_id, created_at DESC);

-- Acesso só pelo backend (service_role), como as telas novas do Financeiro.
ALTER TABLE public.financeiro_recebiveis ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.financeiro_recebiveis_historico ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.financeiro_recebiveis FROM PUBLIC, anon, authenticated;
REVOKE ALL ON public.financeiro_recebiveis_historico FROM PUBLIC, anon, authenticated;

-- Fotos do cheque e arquivo do boleto em bucket PRIVADO (links assinados pelo backend).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('financeiro-recebiveis', 'financeiro-recebiveis', false, 10485760,
        ARRAY['image/jpeg','image/png','image/webp','application/pdf'])
ON CONFLICT (id) DO NOTHING;

-- Quanto de cada parcela já está reservado para cheques/boletos ainda não compensados.
CREATE OR REPLACE FUNCTION private.recebiveis_pendentes_por_conta(p_empresa uuid, p_ignorar uuid DEFAULT NULL)
RETURNS TABLE (conta_receber_id uuid, valor numeric)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  select (a->>'conta_receber_id')::uuid, sum((a->>'valor')::numeric)
    from public.financeiro_recebiveis r, jsonb_array_elements(r.alocacoes) a
   where r.empresa_id = p_empresa and r.status in ('em_aberto','depositado')
     and (p_ignorar is null or r.id <> p_ignorar)
   group by 1
$function$;
REVOKE ALL ON FUNCTION private.recebiveis_pendentes_por_conta(uuid,uuid) FROM PUBLIC, anon, authenticated;

-- Recebimento do cliente com várias formas. As formas "na hora" (dinheiro, PIX,
-- cartão, boleto já pago...) dão baixa como antes, na mesma transação. Cheques e
-- boletos a compensar ficam registrados e reservam o valor das parcelas, sem baixa.
-- p_formas: [{forma, valor, parcelas?, alocacoes?: [{conta_receber_id, valor}], recebivel?: {...}}]
--   forma 'cheque' ou 'boleto_a_receber' = a compensar (exige alocacoes e recebivel).
-- p_alocacoes: parcelas da parte paga na hora (pode ser vazio se tudo for a compensar).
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
  v_imediatas jsonb := '[]'::jsonb;
  v_total_imediato numeric := 0;
  v_total_alocado numeric;
  v_aloc record;
  v_rec jsonb;
  v_resultado jsonb := '{}'::jsonb;
  v_recebimento_id uuid;
  v_ordem integer := 0;
  v_qtd_imediatas integer;
  v_cliente_nome text;
  v_recebiveis integer := 0;
  v_venda_balcao uuid;
  v_qtd_vendas integer;
  v_data date := coalesce(p_data_recebimento, current_date);
  v_id uuid;
begin
  select empresa_id into v_empresa from public.usuarios where id = p_usuario_id;
  if v_empresa is null then raise exception 'Usuário não pertence a empresa.'; end if;
  select nome into v_cliente_nome from public.clientes where id = p_cliente_id and empresa_id = v_empresa;
  if p_cliente_id is null or v_cliente_nome is null then raise exception 'Cliente inválido para esta empresa.'; end if;
  if p_formas is null or jsonb_typeof(p_formas) <> 'array'
     or jsonb_array_length(p_formas) < 1 or jsonb_array_length(p_formas) > 30 then
    raise exception 'Informe de 1 a 30 formas de pagamento.';
  end if;
  if p_alocacoes is null or jsonb_typeof(p_alocacoes) <> 'array' or jsonb_array_length(p_alocacoes) > 100 then
    raise exception 'Parcelas inválidas.';
  end if;

  -- 1) Valida cada forma e separa as da hora das a compensar.
  for v_item in select value from jsonb_array_elements(p_formas) loop
    if jsonb_typeof(v_item.value) <> 'object' then raise exception 'Linha de pagamento inválida.'; end if;
    v_forma := lower(btrim(coalesce(v_item.value->>'forma','')));
    if coalesce(v_item.value->>'valor','') !~ '^[0-9]+([.][0-9]{1,2})?$' then raise exception 'Valor de pagamento inválido.'; end if;
    v_valor := (v_item.value->>'valor')::numeric;
    if v_valor <= 0 or v_valor > 999999999999.99 then raise exception 'Valor de pagamento fora do limite.'; end if;
    if v_forma in ('cheque','boleto_a_receber') then
      v_rec := v_item.value->'recebivel';
      if v_rec is null or jsonb_typeof(v_rec) <> 'object'
         or coalesce(v_rec->>'data_bom_para','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
        raise exception 'Informe a data para depósito/vencimento de cada cheque ou boleto.';
      end if;
      if v_forma = 'cheque' and (nullif(btrim(coalesce(v_rec->>'banco','')),'') is null
         or nullif(btrim(coalesce(v_rec->>'numero','')),'') is null
         or nullif(btrim(coalesce(v_rec->>'emitente_nome','')),'') is null) then
        raise exception 'Cheque sem banco, número ou emitente.';
      end if;
      if (coalesce(v_rec->>'foto_frente_path','') <> '' and v_rec->>'foto_frente_path' not like v_empresa::text || '/%')
         or (coalesce(v_rec->>'foto_verso_path','') <> '' and v_rec->>'foto_verso_path' not like v_empresa::text || '/%') then
        raise exception 'Arquivo do cheque/boleto inválido.';
      end if;
      if jsonb_typeof(v_item.value->'alocacoes') is distinct from 'array'
         or jsonb_array_length(v_item.value->'alocacoes') < 1 then
        raise exception 'Cheque ou boleto sem parcela vinculada.';
      end if;
      select coalesce(sum(valor),0) into v_total_alocado
        from jsonb_to_recordset(v_item.value->'alocacoes') as x(conta_receber_id uuid, valor numeric);
      if abs(v_total_alocado - v_valor) > 0.009 then raise exception 'Parcelas do cheque/boleto não fecham com o valor.'; end if;
    elsif v_forma in ('pix','dinheiro','boleto','cartao','cartao_credito','cartao_debito','transferencia') then
      if v_forma = 'cartao_credito' and (coalesce(v_item.value->>'parcelas','') !~ '^[0-9]{1,2}$'
         or (v_item.value->>'parcelas')::integer not between 1 and 18) then
        raise exception 'Cartão de crédito exige número de parcelas de 1 a 18.';
      end if;
      v_imediatas := v_imediatas || jsonb_build_array(v_item.value);
      v_total_imediato := v_total_imediato + v_valor;
    else
      raise exception 'Forma de pagamento inválida: %', v_forma;
    end if;
  end loop;
  v_qtd_imediatas := jsonb_array_length(v_imediatas);
  select coalesce(sum(valor),0) into v_total_alocado from jsonb_to_recordset(p_alocacoes) as x(conta_receber_id uuid, valor numeric);
  if abs(v_total_alocado - v_total_imediato) > 0.009 then
    raise exception 'A parte paga na hora não fecha com as parcelas.';
  end if;

  -- 2) Nenhuma parcela pode receber (na hora + a compensar + já reservado) mais que o saldo.
  for v_aloc in
    with todas as (
      select x.conta_receber_id, x.valor from jsonb_to_recordset(p_alocacoes) as x(conta_receber_id uuid, valor numeric)
      union all
      select x.conta_receber_id, x.valor
        from jsonb_array_elements(p_formas) f,
             jsonb_to_recordset(case when f->>'forma' in ('cheque','boleto_a_receber') then f->'alocacoes' else '[]'::jsonb end)
               as x(conta_receber_id uuid, valor numeric)
    )
    select t.conta_receber_id, sum(t.valor) valor from todas t group by 1
  loop
    if v_aloc.valor is null or v_aloc.valor <= 0 then raise exception 'Valor de parcela inválido.'; end if;
    if not exists (
      select 1 from public.financeiro_contas_receber c
       where c.id = v_aloc.conta_receber_id and c.empresa_id = v_empresa and c.cliente_id = p_cliente_id
         and c.status <> 'cancelado'
         and v_aloc.valor + coalesce((select p.valor from private.recebiveis_pendentes_por_conta(v_empresa) p where p.conta_receber_id = c.id),0)
             <= c.valor - coalesce(c.valor_pago,0) - coalesce(c.valor_desconto,0) + 0.009
    ) then
      raise exception 'O valor passa do saldo da parcela (já contando cheques/boletos em aberto). Atualize a tela.';
    end if;
  end loop;

  if p_caixa_id is not null then
    select * into v_caixa from public.balcao_caixas where id = p_caixa_id and empresa_id = v_empresa for update;
    if v_caixa.id is null or v_caixa.status <> 'aberto' or v_caixa.operador_id is distinct from p_usuario_id then
      raise exception 'Caixa fechado ou pertencente a outro operador.';
    end if;
  end if;

  perform set_config('request.jwt.claim.sub', p_usuario_id::text, true);
  if private.current_empresa_id() is distinct from v_empresa then raise exception 'Contexto de empresa inconsistente.'; end if;

  -- 3) Baixa da parte paga na hora (mesma rotina homologada).
  if v_qtd_imediatas > 0 then
    v_resultado := public.registrar_recebimento_cliente_parcelas(
      p_cliente_id, p_cliente_nome, v_data,
      case when v_qtd_imediatas > 1 then 'multiplo' else lower(btrim(v_imediatas->0->>'forma')) end,
      p_referencia, p_observacoes, p_alocacoes, p_usuario_id, p_usuario_nome);
    v_recebimento_id := (v_resultado->>'recebimento_id')::uuid;
    if v_recebimento_id is null or abs(coalesce((v_resultado->>'valor')::numeric,0) - v_total_imediato) > 0.009 then
      raise exception 'Divergência no recebimento, operação revertida.';
    end if;
    if v_qtd_imediatas > 1 then
      for v_item in select value from jsonb_array_elements(v_imediatas) loop
        v_ordem := v_ordem + 1;
        insert into public.financeiro_recebimento_formas (empresa_id, recebimento_id, ordem, forma, valor, parcelas)
        values (v_empresa, v_recebimento_id, v_ordem, lower(btrim(v_item.value->>'forma')), (v_item.value->>'valor')::numeric,
                case when lower(btrim(v_item.value->>'forma')) = 'cartao_credito' then (v_item.value->>'parcelas')::smallint end);
      end loop;
    elsif lower(btrim(v_imediatas->0->>'forma')) = 'cartao_credito' then
      update public.financeiro_recebimentos set cartao_parcelas = (v_imediatas->0->>'parcelas')::smallint
       where id = v_recebimento_id and empresa_id = v_empresa;
    end if;
  end if;

  select count(distinct c.venda_balcao_id), (array_agg(distinct c.venda_balcao_id))[1] into v_qtd_vendas, v_venda_balcao
    from public.financeiro_contas_receber c
   where c.empresa_id = v_empresa and c.venda_balcao_id is not null
     and c.id in (select (a->>'conta_receber_id')::uuid from jsonb_array_elements(p_alocacoes) a
                  union select (a->>'conta_receber_id')::uuid from jsonb_array_elements(p_formas) f,
                    jsonb_array_elements(case when f->>'forma' in ('cheque','boleto_a_receber') then f->'alocacoes' else '[]'::jsonb end) a);
  if coalesce(v_qtd_vendas,0) <> 1 then v_venda_balcao := null; end if;

  -- 4) Cheques e boletos a compensar; movimentos do Caixa (cheque fica fisicamente no caixa).
  for v_item in select value from jsonb_array_elements(p_formas) loop
    v_forma := lower(btrim(v_item.value->>'forma'));
    v_valor := (v_item.value->>'valor')::numeric;
    if v_forma in ('cheque','boleto_a_receber') then
      v_rec := v_item.value->'recebivel';
      insert into public.financeiro_recebiveis (
        empresa_id, tipo, cliente_id, cliente_nome, alocacoes, recebimento_origem_id,
        banco, agencia, conta, numero, emitente_nome, emitente_documento, valor,
        data_recebido, data_emissao, data_bom_para, foto_frente_path, foto_verso_path, observacoes,
        criado_por_id, criado_por_nome
      ) values (
        v_empresa, case when v_forma = 'cheque' then 'cheque' else 'boleto' end, p_cliente_id, v_cliente_nome,
        (select jsonb_agg(jsonb_build_object('conta_receber_id', x.conta_receber_id, 'valor', round(x.valor,2)))
           from jsonb_to_recordset(v_item.value->'alocacoes') as x(conta_receber_id uuid, valor numeric)),
        v_recebimento_id,
        nullif(left(btrim(coalesce(v_rec->>'banco','')),80),''), nullif(left(btrim(coalesce(v_rec->>'agencia','')),20),''),
        nullif(left(btrim(coalesce(v_rec->>'conta','')),30),''), nullif(left(btrim(coalesce(v_rec->>'numero','')),60),''),
        nullif(left(btrim(coalesce(v_rec->>'emitente_nome','')),160),''), nullif(left(btrim(coalesce(v_rec->>'emitente_documento','')),20),''),
        v_valor, v_data,
        case when coalesce(v_rec->>'data_emissao','') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then (v_rec->>'data_emissao')::date end,
        (v_rec->>'data_bom_para')::date,
        nullif(v_rec->>'foto_frente_path',''), nullif(v_rec->>'foto_verso_path',''),
        nullif(left(btrim(coalesce(v_rec->>'observacoes','')),500),''),
        p_usuario_id, p_usuario_nome
      ) returning id into v_id;
      insert into public.financeiro_recebiveis_historico (empresa_id, recebivel_id, acao, status_novo, data_evento, usuario_id, usuario_nome)
      values (v_empresa, v_id, 'registrado', 'em_aberto', v_data, p_usuario_id, p_usuario_nome);
      v_recebiveis := v_recebiveis + 1;
    end if;
    if v_caixa.id is not null and v_forma <> 'boleto_a_receber' then
      insert into public.balcao_caixa_movimentos (caixa_id, venda_id, tipo, forma_pagamento, entrada, saida, descricao, criado_por_id, criado_por_nome, empresa_id)
      values (v_caixa.id, v_venda_balcao, 'recebimento', v_forma, v_valor, 0,
        case when v_forma = 'cheque'
          then 'Cheque a compensar nº ' || left(btrim(v_item.value->'recebivel'->>'numero'),30) || ' - ' || v_cliente_nome
          else 'Recebimento Atlas ' || coalesce(v_recebimento_id::text,'') || ' - ' || v_forma end,
        p_usuario_id, p_usuario_nome, v_empresa);
    end if;
  end loop;

  return jsonb_build_object('ok', true, 'recebimento_id', v_recebimento_id, 'valor', v_total_imediato,
    'parcelas', coalesce((v_resultado->>'parcelas')::integer, 0), 'recebiveis', v_recebiveis,
    'caixa_id', v_caixa.id);
end;
$function$;
REVOKE ALL ON FUNCTION public.registrar_recebimento_cliente_composto_v1(uuid,text,date,jsonb,text,text,jsonb,uuid,text,uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_recebimento_cliente_composto_v1(uuid,text,date,jsonb,text,text,jsonb,uuid,text,uuid)
  TO service_role;

-- Situação do cheque/boleto. "compensado" faz a baixa nas parcelas (recebimento
-- normal na data da compensação). Devolvido/cancelado só liberam a reserva: a
-- parcela já estava em aberto e continua em aberto.
CREATE OR REPLACE FUNCTION public.atualizar_recebivel_status_v1(
  p_recebivel_id uuid,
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
  v_r public.financeiro_recebiveis%rowtype;
  v_status text := lower(btrim(coalesce(p_status,'')));
  v_data date := coalesce(p_data, current_date);
  v_restante numeric;
  v_saldo numeric;
  v_parte numeric;
  v_alocs jsonb := '[]'::jsonb;
  v_conta record;
  v_resultado jsonb;
  v_recebimento uuid;
begin
  select empresa_id into v_empresa from public.usuarios where id = p_usuario_id;
  if v_empresa is null then raise exception 'Usuário não pertence a empresa.'; end if;
  select * into v_r from public.financeiro_recebiveis where id = p_recebivel_id and empresa_id = v_empresa for update;
  if v_r.id is null then raise exception 'Cheque/boleto não encontrado.'; end if;
  if v_status not in ('em_aberto','depositado','compensado','devolvido','cancelado') then raise exception 'Situação inválida.'; end if;
  if v_r.status = v_status then raise exception 'Já está nesta situação.'; end if;
  if v_r.status in ('compensado','devolvido','cancelado') then
    raise exception 'Este cheque/boleto já foi encerrado (compensado, devolvido ou cancelado).';
  end if;
  if v_r.tipo = 'boleto' and v_status in ('depositado','devolvido') then raise exception 'Situação inválida para boleto.'; end if;
  if v_r.tipo = 'cheque' and v_status = 'cancelado' then raise exception 'Para cheque use "devolvido".'; end if;
  if v_status in ('devolvido','cancelado') and char_length(btrim(coalesce(p_motivo,''))) < 3 then raise exception 'Informe o motivo.'; end if;
  if v_data > current_date then raise exception 'A data não pode ser futura.'; end if;

  if v_status = 'compensado' then
    -- Paga as parcelas reservadas; se alguma já foi paga por outro meio, usa as
    -- demais parcelas em aberto do cliente (mais antigas primeiro).
    v_restante := v_r.valor;
    for v_conta in
      select c.id,
             c.valor - coalesce(c.valor_pago,0) - coalesce(c.valor_desconto,0)
               - coalesce((select p.valor from private.recebiveis_pendentes_por_conta(v_empresa, v_r.id) p where p.conta_receber_id = c.id),0) as livre,
             coalesce((select sum((a->>'valor')::numeric) from jsonb_array_elements(v_r.alocacoes) a where (a->>'conta_receber_id')::uuid = c.id),0) as reservado,
             c.vencimento
        from public.financeiro_contas_receber c
       where c.empresa_id = v_empresa and c.cliente_id = v_r.cliente_id and c.status <> 'cancelado'
       order by (exists (select 1 from jsonb_array_elements(v_r.alocacoes) a where (a->>'conta_receber_id')::uuid = c.id)) desc,
                c.vencimento nulls last, c.created_at
       for update of c
    loop
      exit when v_restante <= 0.009;
      v_saldo := greatest(0, v_conta.livre);
      if v_saldo <= 0.009 then continue; end if;
      v_parte := least(v_saldo, v_restante);
      v_alocs := v_alocs || jsonb_build_array(jsonb_build_object('conta_receber_id', v_conta.id, 'valor', round(v_parte,2)));
      v_restante := v_restante - round(v_parte,2);
    end loop;
    if v_restante > 0.009 then
      raise exception 'O cliente não tem saldo em aberto suficiente para baixar este valor. Confira as parcelas antes de compensar.';
    end if;
    perform set_config('request.jwt.claim.sub', p_usuario_id::text, true);
    if private.current_empresa_id() is distinct from v_empresa then raise exception 'Contexto de empresa inconsistente.'; end if;
    v_resultado := public.registrar_recebimento_cliente_parcelas(
      v_r.cliente_id, v_r.cliente_nome, v_data, case when v_r.tipo = 'cheque' then 'cheque' else 'boleto' end,
      left(case when v_r.tipo = 'cheque' then 'Cheque nº ' || coalesce(v_r.numero,'') || ' - ' || coalesce(v_r.banco,'')
                else 'Boleto ' || coalesce(v_r.numero,'') end, 140),
      'Compensado em ' || to_char(v_data,'DD/MM/YYYY') || '. Recebido em ' || to_char(v_r.data_recebido,'DD/MM/YYYY') || '.',
      v_alocs, p_usuario_id, p_usuario_nome);
    v_recebimento := (v_resultado->>'recebimento_id')::uuid;
    if v_recebimento is null then raise exception 'Falha na baixa.'; end if;
  end if;

  update public.financeiro_recebiveis set
    status = v_status,
    data_deposito = case when v_status = 'depositado' then v_data
                         when v_status = 'compensado' and tipo = 'cheque' then coalesce(data_deposito, v_data)
                         when v_status = 'em_aberto' then null else data_deposito end,
    data_compensacao = case when v_status = 'compensado' then v_data else data_compensacao end,
    data_devolucao = case when v_status in ('devolvido','cancelado') then v_data else data_devolucao end,
    motivo_status = nullif(left(btrim(coalesce(p_motivo,'')),500),''),
    recebimento_id = coalesce(v_recebimento, recebimento_id),
    updated_at = now()
  where id = v_r.id;

  insert into public.financeiro_recebiveis_historico (empresa_id, recebivel_id, acao, status_anterior, status_novo, data_evento, motivo, usuario_id, usuario_nome)
  values (v_empresa, v_r.id, 'situacao', v_r.status, v_status, v_data, nullif(left(btrim(coalesce(p_motivo,'')),500),''), p_usuario_id, p_usuario_nome);
  return jsonb_build_object('ok', true, 'status', v_status, 'recebimento_id', v_recebimento);
end;
$function$;
REVOKE ALL ON FUNCTION public.atualizar_recebivel_status_v1(uuid,text,date,text,uuid,text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.atualizar_recebivel_status_v1(uuid,text,date,text,uuid,text)
  TO service_role;
