// Imprime os padrões em JSON (usado nos testes de banco).
const path = require('node:path'), { raiz } = require('./comparar.cjs')
process.stdout.write(JSON.stringify(require(path.join(raiz, 'lib/padroesTipologia/index.ts')).PADROES_TIPOLOGIA))
