# Perfil Acesso total (gerente) — 13/12/2026

- Role `acesso_total`: ve/edita tudo (via `temAcessoTotal` em lib/perfilAcesso.ts); NAO exclui, nao muda configuracao, usuarios, perfis, WhatsApp, IA (continuam `role === 'master'`).
- Banco (migration 20261213203000): check de role, `private.is_acesso_total_atlas()`, policy RESTRICTIVE `acesso_total_sem_exclusao` (DELETE) em 27 tabelas centrais, trigger `trg_usuarios_bloqueia_troca_perfil` (so Master troca role/empresa).
- Backup das policies: `public.backup_policies_acesso_total_20261213`.
- Rollback: `drop policy acesso_total_sem_exclusao on <tabela>` (27 tabelas), `drop trigger trg_usuarios_bloqueia_troca_perfil on public.usuarios`, dropar as 2 funcoes, e voltar o check para `role in ('master','funcionario')` (so se nenhum usuario for acesso_total). App: promover o deployment anterior da Vercel.
- Pendente: tela de usuarios com a 3a opcao (etapa 3), tabela `atlas_auditoria` + triggers (etapa 4), tela Historico por setor (etapa 5). Classificar areas que ainda checam `=== 'master'` e deveriam aceitar Acesso total.
