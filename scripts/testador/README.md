# Testador do Atlas

Roda o código real do Atlas com um banco em memória. Não grava nada em produção.

- `orcamento.cjs <dados.json> <cenarios.json> <saida.json>`: responde as perguntas da tipologia, calcula custo e venda, compara com a amostra do W.Vetro.
- `financeiro-pagar.cjs <saida.json>`: conta a pagar, fluxo de caixa, pagamento, reabertura e permissão.
- `pdf.cjs <orcamento.json|-> <financeiro.json|-> <pasta>`: gera os PDFs.

`dados.json` é uma extração somente leitura do Supabase e **não vai para o repositório** (tem custos). Chaves: `engenharia_tipologia_formulas_corte`, `produtos` (inclusive códigos citados em `mapa_codigo`), `configuracoes_precificacao`, `configuracoes_gerais`, `catalogo_custos_tecnicos`, `referencias` (`wvetro_tipologia_componentes` da tipologia), `variaveis` (perguntas com opções), `regras`, `tipologia`, `extraido_em`.

Cada cenário: `id, nome, contramarco (com|sem), largura, altura, cor, vidro, margem_pct, respostas, wvetro (amostra opcional)`.

Não cobre: telas, RLS e funções do banco. Uma função nova usada pelo código testado gera erro claro em `bancoMemoria.cjs`.
