import assert from 'node:assert/strict'
import { proximoCodigoLivre } from '../lib/produtoCodigo'
assert.equal(proximoCodigoLivre('PL65', ['PL65']), 'PL66')
assert.equal(proximoCodigoLivre('pl009', ['PL009', 'PL010']), 'PL011')
assert.equal(proximoCodigoLivre('JCL20', ['JCL20', 'JCL21']), 'JCL22')
assert.equal(proximoCodigoLivre('PORTA-A', ['PORTA-A', 'PORTA-A-2']), 'PORTA-A-3')
assert.equal(proximoCodigoLivre(null, []), '')
assert.equal(proximoCodigoLivre('  ', ['X']), '')
console.log('ok: duplicar produto gera código livre')
