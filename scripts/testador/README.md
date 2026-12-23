# Testador do Atlas

Roda o código real do Atlas com um banco em memória. Não grava nada em produção.

- Tela do Master: Configurações › Testes (`/configuracoes/testes`, rota `/api/testes`). Hoje: orçamento sob medida e conta a pagar com fluxo de caixa. Resultado na tela e em PDF.
- Linha de comando: `node scripts/testador/rodar.cjs financeiro` ou `orcamento <dados.json> <cenarios.json> [saida.json]` (dados extraídos do banco não vão para o repositório).
- `gerarPacote.cjs` junta os arquivos do Atlas usados nos testes em `lib/testador/atlas.gerado.js` (fora do git). Roda sozinho antes do dev, do typecheck e do build.

Para um teste novo: incluir a rota ou lib em `ENTRADAS` (gerarPacote.cjs), criar `lib/testador/<teste>.ts`, tratar em `/api/testes` e acrescentar a opção na tela. O que o banco em memória ainda não souber fazer dá erro claro.

Não cobre: cliques nas telas, RLS e funções do banco.
