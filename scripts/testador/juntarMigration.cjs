// Põe uma migration ainda não aplicada na cópia do banco usada nos testes: node scripts/testador/juntarMigration.cjs <arquivo.sql>
// Depois de aplicar no banco, gerarEsquema.cjs recria a cópia inteira.
const fs = require('node:fs'), path = require('node:path'), z = require('node:zlib'), alvo = path.join(__dirname, '../../lib/testador/esquema.json')
const e = JSON.parse(fs.readFileSync(alvo, 'utf8')), etapas = JSON.parse(z.gunzipSync(Buffer.from(e.gz, 'base64'))), sql = fs.readFileSync(process.argv[2], 'utf8')
if (!etapas.some(x => x.includes(sql))) etapas.push([sql])
fs.writeFileSync(alvo, JSON.stringify({ ...e, gz: z.gzipSync(JSON.stringify(etapas), { level: 9 }).toString('base64') }))
