# Central Contábil e Consultoria — fase 1
- Rotas isoladas /contabilidade e /consultoria/especialistas; acesso Master inicial.
- Reuso das APIs autenticadas existentes, sem gravar em dados de compras, DRE ou estoque.
- O histórico de NF não tem filtro de competência na API atual: apresentar separado, sem somar à DRE.
- DRE comercial prevista não é receita fiscal, CMV realizado ou lucro líquido.
- Complementos são rascunhos em memória; persistência por empresa/competência, autoria, evidência e revisão são requisitos da próxima fase.
- Próximas etapas: inventariar fontes fiscais e RH, conciliar competência/estoque, importar XML e balancete com deduplicação, RBAC do contador, regras tributárias versionadas por vigência, monitoramento oficial diário, revisão humana e alertas autenticados.
- Não calcular créditos ou recomendar classificação NCM sem documentação e revisão profissional.
- Não publicar sem testes de regressão, build, segurança e aprovação da homologação.
