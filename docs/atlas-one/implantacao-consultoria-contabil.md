# Implantação consolidada — Consultoria e Contabilidade
Acordo de 30/11/2026: preparar e homologar as etapas em uma única versão isolada; publicar uma única vez após validação integrada. Não modificar rotinas operacionais existentes.

1. Cadastro fiscal e validação — 11 grupos, evidência, autoria, data, revisão. Começar sem autorização da Receita, sem presumir dados fiscais validados. Master inicial; delegação nominal do contador a homologar.
2. Consultoria semanal — quarta-feira, registro por competência, responsáveis, recomendações e pendências. Preservar caderno histórico.
3. Monitoramento público — 02:00 de Brasília (05:00 UTC); consultas em pequenos lotes, histórico de mudanças potenciais, falhas explícitas. Cron desativado por padrão via ATLAS_CONSULTORIA_MONITOR_ENABLED. Não altera regras fiscais. Conferir fontes e limites em homologação; ampliar para DOU, SEFAZ-SP, legislação municipal, convenções coletivas e fontes setoriais.
4. Calendário de obrigações — fonte, ato, data de publicação, vigência, prazo, aplicabilidade por CNPJ/CNAE, revisão, alertas prévios (proposta: 30, 15, 7 e 1 dia), confirmação e responsáveis. Cadastro manual com revisão e alertas no painel implementado em código; extração automática e notificações pendentes.
5. Integração fiscal — documentação oficial CBS v2: https://docs.receitafederal.gov.br/apuracao-cbs/ ; autorização: https://servicos.receitafederal.gov.br ; calculadora oficial: https://consumo.tributos.gov.br/servico/calcular-tributos-consumo/calculadora/documentacao . Credencial somente em cofre de servidor; acesso somente leitura, homologação separada, limites de requisição e controle de janela incremental. Não gerar DARF nem transmitir dados sem nova autorização. Não enviar dados internos para fontes públicas.
6. Dados do Atlas — integrar entradas XML/PDF/manual, saídas, compras, CMV, estoque, financeiro, DRE, RH; identificar origem, competência, reconciliação e faltantes. Não duplicar lançamentos nem tratar DRE gerencial como apuração fiscal.
7. Simulador — Simples, IBS/CBS regular fora do DAS, Lucro Presumido e Lucro Real; parâmetros versionados por vigência, cálculo auditável, cenários, créditos efetivamente elegíveis, margem e efeito de caixa. Bloquear conclusão se dados ou regras faltarem.
8. Homologação — regressão, isolamento por empresa, acesso Master/contador, armazenamento e políticas, dados reais com autorização, testes de carga, auditoria fiscal e validação humana. Conferir projeto e versão em produção antes de deploy, preparar rollback, publicar somente após testes integrados.

Cadastro inicial confirmado pelo responsável em 30/11/2026: CNPJ 38.370.906/0001-70. CNAE principal de referência 2512-8/00 e Simples Nacional informado, pendentes de comprovação documental. Sugestões vinculadas à empresa autenticada, nunca tratadas como validação oficial; o cadastro existente tem precedência.

Competência: complementos com fonte e revisão persistente, totais de notas e holerites emitidos, quadro comparativo com valores manuais. Motor oficial de apuração, integração de créditos fiscais e emissão de alertas externos permanecem bloqueados até validação.

Armazenamento: bucket atlas-consultoria-dados-privado separado do caderno histórico; MIME JSON, limite 512 KiB, acesso direto de anon/authenticated bloqueado por política restritiva; APIs validam tenant e autorização.

Caderno atualizado: utiliza as 31 visões gerenciais existentes, permite escolher período, reconsultar fontes, imprimir/salvar PDF e incluir anexo de validação fiscal, notas, RH, complementos e cenários manuais de mês completo. O original de agosto é imutável. As visões fiscais sem fonte homologada permanecem pendentes e o anexo não transforma dados manuais em DRE oficial.

Painel de implantação: /consultoria/implantacao. Consolida requisitos fiscais, fontes automáticas por competência, complementos manuais, documentos externos, responsáveis e acesso ao caderno. A1 confirmado como existente pelo responsável em 30/11/2026. Não aceitar PFX ou senha até homologar cofre com controle de acesso, criptografia, gestão de chaves, validação ICP-Brasil/CNPJ/validade e revogação. Integração fiscal somente leitura, com NSU e limites oficiais; não confundir distribuição de documentos com emissão.

Central de documentos: consulta paginada das notas de entrada já cadastradas no Atlas por emissão, com cobertura parcial explícita, inclusive documentos sem data de emissão. Saídas e distribuição externa sinalizadas como indisponíveis, sem apresentar total zero.
