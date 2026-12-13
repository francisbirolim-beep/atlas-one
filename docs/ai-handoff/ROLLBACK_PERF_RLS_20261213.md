# Rollback — performance RLS (13/12/2026)

Migration 20261213100633: troca `auth.uid()` por `(select auth.uid())` nas policies (mesmo acesso) e remove 3 índices duplicados.
Backup das expressões originais: tabela `public.backup_policies_perf_20261213` (482 policies).

Voltar uma policy: `alter policy "<policyname>" on public.<tablename> using (<qual do backup>) with check (<with_check do backup>);`
Recriar índices removidos:
- `create index idx_atlas_melhorias_empresa_dedupe on public.atlas_melhorias (empresa_id, dedupe_key) where dedupe_key is not null;`
- `create index idx_atlas_melhorias_empresa_status on public.atlas_melhorias (empresa_id, status, created_at desc);`
- `create index venda_instalacao_itens_empresa_venda_idx on public.venda_instalacao_itens (empresa_id, venda_obra_id, status);`
