# Setor Tributário (14/12/2026)
Fase 1 (feita): `/tributario` (só Master) compara Simples Nacional, Simples híbrido, Lucro Presumido e Lucro Real a partir do DRE real (`/api/financeiro/dre`), com calculadora de faturamento e custo extra de folha (INSS patronal, RAT, terceiros).
- Motor: `lib/tributario/motor.ts` (puro, teste `scripts/test-tributario-motor.cjs`). Premissas editáveis em `tributario_premissas` (migration 20261214013000, RLS sem policies, acesso só via API).
- CBS/IBS: calculadora oficial da Receita (ReceitaFederal/calculadora-rtc-regime-regular, MIT, Java/Spring) via `lib/tributario/rfb.ts` e `/api/tributario/rfb`. URL em `TRIBUTARIO_RFB_URL` (padrão: piloto-cbs.tributos.gov.br). Ela NÃO calcula IRPJ, CSLL, INSS nem Lucro Real: esses usam tabelas próprias. Se a API cair, o motor usa alíquotas das premissas.
- Pendente de conferência com o contador: parcela de PIS/Cofins dentro do DAS (aprox. 15%), RAT/FAP, presunções, Anexo/Fator R. Tudo é ESTIMATIVA.
- Próximas fases: 2) custo do colaborador detalhado, 3) agente diário (cron + histórico + alerta WhatsApp).
