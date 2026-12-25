// Chama todas as rotas de API com o login exclusivo do ponto e falha se alguma, fora as do ponto, atender.
// Uso: npm run build && node scripts/test-ponto-isolamento.cjs (sobe um Supabase falso; não usa rede nem banco real)
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), { spawn } = require('node:child_process')
const U = '11111111-1111-4111-a111-111111111111', E = '22222222-2222-4222-a222-222222222222', X = '33333333-3333-4333-a333-333333333333'
const PERMITIDAS = new Set(['/api/ponto', '/api/ponto/ciencia', '/api/ponto/espelho', '/api/ponto/foto', '/api/entrada'])
const escritas = []; let atual = ''
const falso = http.createServer((q, r) => {
  const url = new URL(q.url, 'http://x'), corpo = []
  q.on('data', c => corpo.push(c)); q.on('end', () => {
    const json = (o, s = 200) => { r.writeHead(s, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)) }
    if (url.pathname === '/auth/v1/user') return (q.headers.authorization || '').includes('PONTO') ? json({ id: U, aud: 'authenticated', role: 'atlas_ponto', email: 'p@x' }) : json({ msg: 'invalid' }, 401)
    if (q.method !== 'GET' && q.method !== 'HEAD') escritas.push(`${atual} -> ${q.method} ${url.pathname}`)
    if (url.pathname === '/rest/v1/atlas_ponto_logins') return json([{ empresa_id: E, rh_pessoas: { nome: 'Teste' } }])
    if (String(q.headers.accept).includes('vnd.pgrst.object')) return json({ code: 'PGRST116', message: '0 rows' }, 406)
    json([])
  })
}).listen(54399)
const rotas = []; (function ler(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) ler(p); else if (f.name === 'route.ts') rotas.push([p, '/' + path.relative('app', d).split(path.sep).filter(x => !/^\(.*\)$/.test(x)).map(x => x.startsWith('[') ? X : x).join('/')]) } })('app/api')
const porta = 3198, srv = spawn('npx', ['next', 'start', '-p', String(porta)], { detached: true, stdio: 'ignore', env: { ...process.env, SUPABASE_SECRET_KEY: 'x', CRON_SECRET: 'segredo-do-teste' } })
const chamar = async (m, u, token) => { try { const r = await fetch(`http://127.0.0.1:${porta}${u}`, { method: m, redirect: 'manual', signal: AbortSignal.timeout(20000), headers: { ...(token ? { authorization: 'Bearer ' + token } : {}), ...(m === 'GET' ? {} : { 'content-type': 'application/json' }) }, body: m === 'GET' ? undefined : '{}' }); return r.status } catch { return 0 } }
;(async () => {
  for (let i = 0; i < 40 && !(await chamar('GET', '/api/entrada')); i++) await new Promise(r => setTimeout(r, 500))
  const abertas = [], suspeitas = [], publicas = []; let n = 0
  for (const [f, u] of rotas) {
    const src = fs.readFileSync(f, 'utf8')
    for (const m of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) {
      if (!new RegExp(`export\\s+(async\\s+function|const|function)\\s+${m}\\b|export\\s*\\{[^}]*\\b${m}\\b`).test(src)) continue
      n++; const anonimo = await chamar(m, u); atual = `${m} ${u}`; const antes = escritas.length, ponto = await chamar(m, u, 'PONTO')
      const gravou = escritas.length > antes
      if (PERMITIDAS.has(u)) continue
      if (ponto >= 200 && ponto < 300) (anonimo === ponto ? publicas : abertas).push(`${m} ${u} (${ponto}, sem login ${anonimo})`)
      else if (gravou || ![401, 403, 404, 405].includes(ponto) && ponto !== anonimo) suspeitas.push(`${m} ${u} (${ponto}, sem login ${anonimo}${gravou ? ', gravou' : ''})`)
    }
  }
  console.log(`${n} chamadas`); console.log('Já atendem sem nenhum login:', publicas); console.log('Conferir:', suspeitas)
  if (abertas.length || suspeitas.length) { console.error('FALHA: atendem o login do ponto:', abertas); process.exitCode = 1 } else console.log('PASS: o login exclusivo do ponto não abre nenhuma rota do Atlas.')
  try { process.kill(-srv.pid) } catch {} falso.close(); setTimeout(() => process.exit(), 300)
})()
