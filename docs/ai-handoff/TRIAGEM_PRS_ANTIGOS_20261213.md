# Triagem de PRs antigos (13/12/2026)

Critério: fração das linhas adicionadas pelo PR que já existem nos mesmos arquivos da main. Fechados (87% a 100%), aprovados pelo usuário, sem apagar branches: #905, #1170, #1126, #1054, #910, #848, #604, #741, #846.

Mantidos abertos: #400 e PRs ativos do ChatGPT (#1178). Recentes com correções ainda não incorporadas (candidatos a revisar/mergear): #1176, #1175, #1174, #1166, #1161, #1160, #1140, #1114, #1086, #1050. Prévias/rascunhos grandes de outubro (0% a 15%, podem ter sido reescritos na main): #897, #896, #853, #907, #446, #803, #794, #692, #754 e demais. Em dúvida: #810 (81%), #821 (65%).

## Segunda rodada (13/12): 10 PRs recentes
- Integrados neste PR (merge limpo, typecheck e testes relacionados ok): #1176, #1175, #1174, #1166, #1160, #1140, #1050, #1114 (docs de handoff do #1114 descartados por conflito).
- Fechados como superados: #1161 (main já ordena por id; teste do PR esperava página de 1000, main usa 500) e #1086 (main já tem o filtro de vendas confirmadas por obra, commit 305a1600).
- Sem mudança de banco, sem migration, sem RLS.
