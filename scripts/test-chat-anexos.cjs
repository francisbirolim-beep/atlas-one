const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
const m = { exports: {} }
new Function('module', 'exports', ts.transpileModule(fs.readFileSync('lib/chatAnexosRegras.ts', 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText)(m, m.exports)
const { caminhoAnexoChat: cam, anexosParaAssinar: faltam, comLinksAssinados: com } = m.exports
const pub = p => 'https://x.supabase.co/storage/v1/object/public/chat-anexos/' + p
assert.equal(cam(pub('u/c/1.png')), 'u/c/1.png'); assert.equal(cam(pub('u/c/1.png?t=1')), 'u/c/1.png')
assert.equal(cam('https://x.supabase.co/storage/v1/object/public/fotos/a.png'), null); assert.equal(cam(null), null)
const msgs = [{ id: 1, anexo_url: pub('b') }, { id: 2, anexo_url: pub('a') }, { id: 3, anexo_url: pub('a') }, { id: 4, anexo_url: null }, { id: 5, anexo_url: 'https://site/x.pdf' }]
assert.deepEqual(faltam(msgs, {}, 0), ['a', 'b'])
const h = 3600e3, links = { a: { url: 'S-a', venceEm: h } }
assert.deepEqual(faltam(msgs, links, 0), ['b']); assert.deepEqual(faltam(msgs, links, 46 * 60e3), ['a', 'b'], 'renova antes de vencer')
assert.deepEqual(com(msgs, links).map(x => x.anexo_url), [null, 'S-a', 'S-a', null, 'https://site/x.pdf'], 'link público nunca chega à tela')
for (const f of ['app/chat/page.tsx', 'app/whatsapp/page.tsx']) assert.ok(fs.readFileSync(f, 'utf8').includes('useAnexosAssinados('), f)
console.log('Links temporários do chat: ok')
