# Contabilidade e consultoria — auditoria pós-publicação 01/12/2026

- Domínio oficial: atlasonesystem.com. Deployment ativo verificado: dpl_Hg49kijGMHnK5LX2exi6XQv1WvBf. Base de código da auditoria: 53e061ca01fc7359d2baa49fe43359901c26dd7b.
- Smoke HTTP: 17/17 verificações aprovadas; 11 páginas retornaram 200 e 6 APIs sem sessão retornaram 401. Isso não comprova navegação autenticada nem renderização completa.
- Logs Vercel: nenhum grupo de erros/fatais retornado para o deployment na janela consultada de 1h.
- Banco real: somente leitura de metadados; datas de entrada/emissão são timestamptz, competência da folha é texto, valores são numeric.
- Testes simulados executados: cenários, prazos, monitoramento HTTP e nova auditoria de integração. A nova cobertura simula os filtros, paginação, contagem e falhas do SDK; não grava no Supabase. Inclui fronteiras do mês em Brasília, notas sem data, separação de empresas, documentos em rascunho, duas páginas sem repetição, limite de 1000 registros, valor nulo e falha da fonte.
- Alteração restrita a testes e documentação em branch separada; produção não alterada.

## Aceite pendente
1. Master: abrir /contabilidade e /consultoria/implantacao no desktop, tablet e celular, consultar uma competência e comparar totais com os relatórios de origem. Não gravar dados fictícios na empresa real.
2. Contador: comprovar CNPJ, CNAE, regime/anexo, inscrições, RBT12 e segregação, classificação NCM/CFOP, créditos elegíveis, faturamento, balancete/CMV, despesas e folha/encargos. Conferir os quatro cenários manualmente, com mesma competência e fonte.
3. Certificado A1: homologar cofre, criptografia e gerenciamento de chaves, validade, titular, cadeia e revogação antes de habilitar upload; nunca pedir senha/PFX via chat. Autorizações fiscais e integrações somente após teste de leitura isolado.
4. Fiscal automático: manter bloqueado até regras e fontes versionadas, conciliação e validação contábil. Monitoramento do Atlas permanece desativado até ativação e homologação explícitas.
5. Revisão de qualidade: não houve especialista humano independente nem acesso a sessão Master real nesta rodada; status técnico parcial aprovado, aceite final pendente.
