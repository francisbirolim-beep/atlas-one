SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '45s';
-- Aditiva. Movimentos avulsos de conta (tarifas, juros, aportes) e transferencias entre contas.
-- Nao tocam Contas a Pagar/Receber nem baixas existentes. Rollback: remover esta tabela.
CREATE TABLE IF NOT EXISTS public.financeiro_movimentos_conta (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id),
  tipo text NOT NULL CHECK (tipo IN ('entrada','saida','transferencia')),
  data date NOT NULL,
  descricao text NOT NULL CHECK (length(btrim(descricao)) BETWEEN 2 AND 200),
  valor numeric(14,2) NOT NULL CHECK (valor > 0),
  conta_id uuid NOT NULL,
  conta_destino_id uuid,
  plano_conta_id uuid,
  chave_idempotencia text NOT NULL CHECK (length(chave_idempotencia) BETWEEN 8 AND 80),
  criado_por_id uuid,
  criado_por_nome text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  estornado_em timestamptz,
  estornado_por_nome text,
  estorno_motivo text,
  UNIQUE (empresa_id, chave_idempotencia),
  FOREIGN KEY (conta_id, empresa_id) REFERENCES public.financeiro_contas_bancarias (id, empresa_id),
  FOREIGN KEY (conta_destino_id, empresa_id) REFERENCES public.financeiro_contas_bancarias (id, empresa_id),
  FOREIGN KEY (plano_conta_id, empresa_id) REFERENCES public.financeiro_plano_contas (id, empresa_id),
  CHECK ((tipo = 'transferencia' AND conta_destino_id IS NOT NULL AND conta_destino_id <> conta_id)
      OR (tipo <> 'transferencia' AND conta_destino_id IS NULL)),
  CHECK (estornado_em IS NULL OR length(btrim(coalesce(estorno_motivo,''))) >= 3)
);
CREATE INDEX IF NOT EXISTS idx_financeiro_movimentos_conta_data ON public.financeiro_movimentos_conta (empresa_id, data);
ALTER TABLE public.financeiro_movimentos_conta ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.financeiro_movimentos_conta FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.financeiro_movimentos_conta TO service_role;
