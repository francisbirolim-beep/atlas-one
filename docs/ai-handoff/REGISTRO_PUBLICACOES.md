# Registro de publicações (Vercel)

Deploys são manuais pela CLI. Para saber qual versão está no ar, **cada publicação adiciona uma linha aqui** (no mesmo PR ou em commit de docs logo após `npm run vercel:prod`).

| Data (BRT) | Commit da main | Ambiente | Quem publicou | URL do deploy | Observação / rollback |
|---|---|---|---|---|---|
| 2026-12-06 | 4543a82f | prod | (GitHub deployment) | — | último deploy registrado no GitHub |
| 2026-12-12 | d660c65 | prod | Claude (conector Vercel) | atlas-oo3unbz06-francisbirolim-beeps-projects.vercel.app (dpl_Ef4L2fmeAjDVk4yAys5xcqRwKBcB) | Inclui #1172 e #1137. Rollback: promover dpl_4FRLHUaKCChKWMRkWSnyEwZCJ4ZC (f0ff3f78, prod anterior). Migration 20261119084000 (#1137) aplicada no Supabase em 12/12 após o deploy (só cria tabela financeiro_venda_conciliacoes_titulo e função fn_conciliar_titulo_venda_ajustada_v1; verificadas, anon sem execute). Rollback do banco: DROP FUNCTION public.fn_conciliar_titulo_venda_ajustada_v1(uuid,numeric,numeric); DROP TABLE public.financeiro_venda_conciliacoes_titulo; (tabela vazia na aplicação). |
| 2026-12-12 | af418aa | prod | Claude (conector Vercel) | atlas-hg7nbge5s-francisbirolim-beeps-projects.vercel.app (dpl_GUBRUgPY2gyJ3Li8ScWwVoVz4mhw) | Inclui #1183 (segurança APIs), #1185 e #1187 (Fluxo de Caixa; migrations 20261212210541, 20261212211129, 20261212212330, aditivas). Rollback: promover o deploy anterior (d660c65); remover as 3 tabelas novas se necessário. |
| 2026-12-12 | 2950413 | prod | Claude (conector Vercel) | atlas-8hi0ashs8-francisbirolim-beeps-projects.vercel.app (dpl_9DSyoudJZzTY8194R6QYYb4My2NC) | Inclui #1190 (inadimplência), #1191 (centros de custo, migration 20261212214741 aditiva) e #1192 (DRE por competência). Rollback: promover dpl_GUBRUgPY2gyJ3Li8ScWwVoVz4mhw (af418aa). |
| 2026-12-13 | f2fe61c | prod | Claude (conector Vercel) | atlas-4ccd88u4r-francisbirolim-beeps-projects.vercel.app (dpl_3eBA7y3q3HFjenNSWmgyQr3zVyTX) | Inclui #1196 (comissões; migrations 20261212222921 e 20261212230901 aditivas, já aplicadas). Rollback: promover dpl_D595faNDRWNNdbCWofQG15BYJ2mm ou reverter #1196 e, se vazias, apagar as 4 tabelas comercial_*_comissao*. |
| 2026-12-13 | dddc614 | prod | Claude (conector Vercel) | atlas-ezti3vuax-francisbirolim-beeps-projects.vercel.app (dpl_5T2We7hv2P1H5NwLqDADH93nUAJ7) | Inclui #1207 (comissão por valor recebido; sem migration). Rollback: promover dpl_3eBA7y3q3HFjenNSWmgyQr3zVyTX. |
| 2026-12-13 | f25a3d8 | prod | Claude (conector Vercel) | atlas-7huh2zlti-francisbirolim-beeps-projects.vercel.app (dpl_7Dtasfk1PrmvkF58UbzCaTgGmLcY) | Inclui #1218 (telas novas do financeiro por permissão; sem migration) e #1217 (docs). Rollback: promover dpl_BfwDhiYfhcAhKes2RazqzgiXuGKD (4a02865). |
| 2026-12-14 | c448973 | prod | Claude (conector Vercel) | atlas-r1brpql8j-francisbirolim-beeps-projects.vercel.app (dpl_KEceBam39BpLVqYVq7rgm4XrziLf) | Inclui #1230 (menu Fluxo/DRE/Inadimplência; saldo das obras por permissão via /api/financeiro/saldo-obras; sem migration). Rollback: promover dpl_98TJtTDKWrSVuJDes1UA2gEvtPWD (79f5b9a). |

Rollback: `vercel rollback <url-do-deploy-anterior>` ou promover o deploy anterior no painel.

Proposta de automação (a decidir): script `scripts/registrar-publicacao.cjs` chamado ao final de `npm run vercel:prod`, que acrescenta a linha com `git rev-parse HEAD` e a URL.
