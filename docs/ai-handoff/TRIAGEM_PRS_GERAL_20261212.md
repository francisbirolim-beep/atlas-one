# Triagem geral de PRs — 12/12/2026

Base: main = f0ff3f7. 168 PRs abertos no início (fora o #1179). Apenas leitura + fechamento de PRs já incorporados. Branches nunca foram apagadas.

## Já fechados nesta triagem (conteúdo já está na main)
#833 #834 #838 #839 #560 (cabeça já é ancestral da main) e #840 #419 #380 #373 (commits equivalentes já na main). Financeiro (feito antes): #1156 #1089 #1003 #1120 #985 #911 #909 #904 #902 #900.

## Grupos dos PRs restantes
1. **Segurança P0/P1 de 05/09 (#361–#421, ~50 PRs, #427/#428)**: pilha de correções multi-tenant/RLS/IAM/backup. Muitos empilhados em outras branches (base != main) e 28 PRs com conflito. NÃO fechar: são a base da frente "Segurança e banco". Passo seguinte: consolidar em poucos PRs sobre a main atual, aplicando só após autorização (banco de produção).
2. **Em andamento recente (manter)**: #1176 #1175 #1174 #1172 #1170 #1166 #1161 #1160 #1158 #1157 #1140 #1137 #1134 #1114 (Kanban, Tarefas, W.Vetro, recibos, backup, contabilidade, financeiro).
3. **Metas (ChatGPT, não mexer)**: #1178.
4. **Candidatos a fechar por duplicidade/superação (a confirmar)**:
   - Orçamento Sob Medida W.Vetro clone: #591 #593 #597 #599 (manter #604) e #445
   - Prospecção: #1105 #1107 #1112 (manter #1117, que é a homologação sobre main atual)
   - Processos/organograma: #1123 (manter #1126)
   - Venda parcial: #906 (manter #907) ; Fotos de orçamento: #928 #936 (manter #937)
   - Tarefas/lembretes: #891 #893 #1067 (manter #1066)
   - WhatsApp triagem: #873 #874 (manter #876); CRM: #885 #886 (manter #887)
   - Catálogo: #895 #898 #899 #901 #903 ; W.Vetro prévias: #835 #836 #837
   - Book/relatórios: #832 ; estoque prévias: #849 #856
5. **Funcionalidades isoladas a decidir com o usuário**: Marketing (#896), Site (#897), Chat interno (#457), Central de Melhorias (#622), Mobile (#777), Permissões (#954), etc.

## Meta
~20 abertos exige: fechar o grupo 4 (~35), consolidar o grupo 1 (~50 → ~5) e decidir o grupo 5.
