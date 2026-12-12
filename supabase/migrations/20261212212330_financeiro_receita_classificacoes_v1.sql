SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '45s';
-- Aditiva: vinculo de classificacao DRE para recebimentos (receitas). A tabela de classificacoes
-- existente so liga conta_pagar_id e nao e alterada. Rollback: remover esta tabela.
CREATE TABLE IF NOT EXISTS public.financeiro_receita_classificacoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id),
  recebimento_id uuid NOT NULL REFERENCES public.financeiro_recebimentos(id) ON DELETE CASCADE,
  plano_conta_id uuid NOT NULL,
  classificado_por_id uuid,
  classificado_por_nome text,
  classificado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, recebimento_id),
  FOREIGN KEY (plano_conta_id, empresa_id) REFERENCES public.financeiro_plano_contas (id, empresa_id)
);
CREATE INDEX IF NOT EXISTS idx_financeiro_receita_classif_plano ON public.financeiro_receita_classificacoes (empresa_id, plano_conta_id);
ALTER TABLE public.financeiro_receita_classificacoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.financeiro_receita_classificacoes FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.financeiro_receita_classificacoes TO service_role;
