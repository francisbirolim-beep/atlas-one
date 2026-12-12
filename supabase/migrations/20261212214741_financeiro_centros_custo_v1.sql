CREATE TABLE IF NOT EXISTS public.financeiro_centros_custo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id),
  nome text NOT NULL CHECK (length(btrim(nome)) BETWEEN 2 AND 80),
  ativo boolean NOT NULL DEFAULT true,
  criado_por_nome text,
  criado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, empresa_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_financeiro_centros_custo_nome ON public.financeiro_centros_custo (empresa_id, lower(btrim(nome)));
CREATE TABLE IF NOT EXISTS public.financeiro_centro_custo_vinculos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  empresa_id uuid NOT NULL REFERENCES public.empresas(id),
  origem text NOT NULL CHECK (origem IN ('pagar','recebimento','movimento')),
  origem_id uuid NOT NULL,
  centro_id uuid NOT NULL,
  vinculado_por_nome text,
  vinculado_em timestamptz NOT NULL DEFAULT now(),
  UNIQUE (empresa_id, origem, origem_id),
  FOREIGN KEY (centro_id, empresa_id) REFERENCES public.financeiro_centros_custo (id, empresa_id)
);
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['financeiro_centros_custo','financeiro_centro_custo_vinculos'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM anon, authenticated', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO service_role', t);
  END LOOP;
END $$;