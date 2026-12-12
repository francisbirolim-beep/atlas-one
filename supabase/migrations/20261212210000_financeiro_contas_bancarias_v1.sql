SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '45s';
-- Aditiva: nenhuma tabela existente e alterada. Rollback: DROP TABLE das 3 tabelas abaixo (sem dados de outros modulos).
CREATE TABLE IF NOT EXISTS public.financeiro_contas_bancarias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id),
  nome text NOT NULL CHECK (length(btrim(nome)) BETWEEN 2 AND 80),
  tipo text NOT NULL DEFAULT 'banco' CHECK (tipo IN ('banco','caixa','cartao','outro')),
  banco text,
  saldo_inicial numeric(14,2) NOT NULL DEFAULT 0,
  data_saldo_inicial date NOT NULL,
  ativa boolean NOT NULL DEFAULT true,
  criado_por_id uuid,
  criado_por_nome text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, empresa_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_financeiro_contas_bancarias_nome
  ON public.financeiro_contas_bancarias (empresa_id, lower(btrim(nome)));

-- Vinculo de uma baixa (recebimento ou pagamento) a uma conta. Unico por origem: impede contar duas vezes.
CREATE TABLE IF NOT EXISTS public.financeiro_baixa_conta_bancaria (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id),
  origem text NOT NULL CHECK (origem IN ('recebimento','pagar')),
  origem_id uuid NOT NULL,
  conta_id uuid NOT NULL,
  vinculado_por_id uuid,
  vinculado_por_nome text,
  vinculado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, origem, origem_id),
  FOREIGN KEY (conta_id, empresa_id) REFERENCES public.financeiro_contas_bancarias (id, empresa_id)
);

-- Trilha de auditoria append-only.
CREATE TABLE IF NOT EXISTS public.financeiro_contas_bancarias_auditoria (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL,
  acao text NOT NULL,
  conta_id uuid,
  detalhes jsonb NOT NULL DEFAULT '{}'::jsonb,
  usuario_id uuid,
  usuario_nome text,
  criado_em timestamptz NOT NULL DEFAULT now()
);

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['financeiro_contas_bancarias','financeiro_baixa_conta_bancaria','financeiro_contas_bancarias_auditoria'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO service_role', t);
  END LOOP;
END $$;
