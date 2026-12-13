-- Performance (advisor auth_rls_initplan + duplicate_index). Equivalente: nao muda quem tem acesso.
-- Rollback: restaurar as expressoes originais de public.backup_policies_perf_20261213 (ver docs/ai-handoff/ROLLBACK_PERF_RLS_20261213.md)
create table if not exists public.backup_policies_perf_20261213 as
select schemaname, tablename, policyname, qual, with_check, now() as salvo_em
from pg_policies where schemaname='public';
alter table public.backup_policies_perf_20261213 enable row level security;

do $$
declare r record; q text; w text; stmt text;
begin
  for r in
    select tablename, policyname, qual, with_check from pg_policies
    where schemaname='public'
      and (coalesce(qual,'')||coalesce(with_check,'')) ~ 'auth\.(uid|jwt|role)\(\)'
  loop
    q := r.qual; w := r.with_check;
    if q is not null then
      q := regexp_replace(q, '\( SELECT auth\.(uid|jwt|role)\(\) AS (uid|jwt|role)\)', '@@W\1@@', 'g');
      q := regexp_replace(q, 'auth\.(uid|jwt|role)\(\)', '(select auth.\1())', 'g');
      q := regexp_replace(q, '@@W(uid|jwt|role)@@', '(select auth.\1())', 'g');
    end if;
    if w is not null then
      w := regexp_replace(w, '\( SELECT auth\.(uid|jwt|role)\(\) AS (uid|jwt|role)\)', '@@W\1@@', 'g');
      w := regexp_replace(w, 'auth\.(uid|jwt|role)\(\)', '(select auth.\1())', 'g');
      w := regexp_replace(w, '@@W(uid|jwt|role)@@', '(select auth.\1())', 'g');
    end if;
    if q is distinct from r.qual or w is distinct from r.with_check then
      stmt := format('alter policy %I on public.%I', r.policyname, r.tablename);
      if q is not null then stmt := stmt || ' using (' || q || ')'; end if;
      if w is not null then stmt := stmt || ' with check (' || w || ')'; end if;
      execute stmt;
    end if;
  end loop;
end $$;

drop index if exists public.idx_atlas_melhorias_empresa_dedupe;
drop index if exists public.idx_atlas_melhorias_empresa_status;
drop index if exists public.venda_instalacao_itens_empresa_venda_idx;
