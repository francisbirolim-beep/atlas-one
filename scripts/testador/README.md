# Testador do Atlas

Roda o código real do Atlas com um banco em memória. Não grava nada em produção.

- Tela do Master: Configurações › Testes (`/configuracoes/testes`, rota `/api/testes`). Hoje: orçamento sob medida e conta a pagar com fluxo de caixa. Resultado na tela e em PDF.
- Linha de comando: `node scripts/testador/rodar.cjs financeiro` ou `orcamento <dados.json> <cenarios.json> [saida.json]` (dados extraídos do banco não vão para o repositório).
- `gerarPacote.cjs` junta os arquivos do Atlas usados nos testes em `lib/testador/atlas.gerado.js` (fora do git). Roda sozinho antes do dev, do typecheck e do build.

- Fluxo completo (orçamento → venda → comissão → medição → compra → chegada → custo → produção → instalação → finalização): `npm run test:testador-fluxo` ou a tela. Usa um PostgreSQL em memória (PGlite) com a cópia **vazia** das tabelas, funções e gatilhos reais (`lib/testador/esquema.json`), e só lê do banco as colunas dos quadros e as automações da empresa. O código real das telas e rotas roda sobre essa cópia, que some no fim.
  - Quando a corrente quebra, o passo fica marcado, o testador faz à mão e segue. As quebras conhecidas estão em `rodar.cjs`; uma quebra nova reprova.
  - Mudou o banco? Rode `scripts/testador/esquema.sql` (só leitura) e `node scripts/testador/gerarEsquema.cjs <resultado.json>`.
  - `configFluxo.json` é a configuração usada na linha de comando, sem pessoas nem clientes.

Para um teste novo: incluir a rota ou lib em `ENTRADAS` (gerarPacote.cjs), criar `lib/testador/<teste>.ts`, tratar em `/api/testes` e acrescentar a opção na tela. O que o banco em memória ainda não souber fazer dá erro claro.

Não cobre: cliques nas telas e RLS (a cópia roda como dono do banco). Permissões de usuário são respondidas como liberadas. Funções e gatilhos do banco só no fluxo completo.
