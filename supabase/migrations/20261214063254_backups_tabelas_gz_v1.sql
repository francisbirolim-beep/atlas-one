-- Backup diario voltou a falhar porque o INSERT do snapshot (~45 MB em jsonb) estoura o
-- statement_timeout de 8s do Supabase (compressao pglz). O snapshot passa a ser gravado
-- compactado (gzip+base64) em coluna nova. Aditiva e nao destrutiva; backups antigos
-- continuam em "tabelas". Rollback: alter table public.backups drop column tabelas_gz;
alter table public.backups add column if not exists tabelas_gz text;
alter table public.backups alter column tabelas set default '{}'::jsonb;
alter table public.backups alter column tabelas_gz set storage external;
