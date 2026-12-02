# Contabilidade — competência e solicitação ao contador

Base: main 53e061ca e auditoria de 01/12. Alteração restrita à Central Contábil e Implantação e pendências; nenhuma alteração de banco, API operacional, DRE original, compras, folha ou permissões.

- Central: consulta as três fontes já existentes em paralelo, com limite de 20 segundos por requisição HTTP. Valida competência/período da resposta. Preserva histórico geral de compras em cartão separado. Exibe notas confirmadas por data de entrada e holerites emitidos pela competência da folha, sem somar esses valores ao DRE.
- Lista de conferência: exporta localmente arquivo TXT por competência, contendo somente grupos de documentos, estados predefinidos, responsáveis por função e orientações estáticas. Não exporta valores, evidências, nomes, identificadores nem credenciais. Rejeita competência inválida e não reaproveita dados de outro mês.
- Testes executados: test-contabilidade-central-pendencias-20261202.cjs, test-consultoria-auditoria-20261201.cjs, test-contabilidade-cenarios-20261130.cjs; TypeScript sem emissão aprovado. Dados fictícios. Nenhuma operação real de gravação.
- Aceite pendente: abrir tela com Master real em homologação, conferir valores com as fontes e fazer download no computador, tablet e celular. A validação independente por pessoa especialista ainda não ocorreu. Não tratar o relatório como parecer contábil.
- Certificado A1, integração fiscal, cálculo tributário oficial e monitoramento automático não foram ativados.
