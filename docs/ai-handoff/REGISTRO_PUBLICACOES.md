# Registro de publicações (Vercel)

Deploys são manuais pela CLI. Para saber qual versão está no ar, **cada publicação adiciona uma linha aqui** (no mesmo PR ou em commit de docs logo após `npm run vercel:prod`).

| Data (BRT) | Commit da main | Ambiente | Quem publicou | URL do deploy | Observação / rollback |
|---|---|---|---|---|---|
| 2026-12-06 | 4543a82f | prod | (GitHub deployment) | — | último deploy registrado no GitHub |

Rollback: `vercel rollback <url-do-deploy-anterior>` ou promover o deploy anterior no painel.

Proposta de automação (a decidir): script `scripts/registrar-publicacao.cjs` chamado ao final de `npm run vercel:prod`, que acrescenta a linha com `git rev-parse HEAD` e a URL.
