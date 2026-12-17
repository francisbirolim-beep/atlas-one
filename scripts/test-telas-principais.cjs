#!/usr/bin/env node
// Teste de fumaça das telas principais do Atlas (roda no CI antes de publicar).
// Abre cada tela como master, acesso_total e funcionario e confere que não fica em branco
// e não gera erro de JavaScript no console. NÃO usa dados reais: o Supabase é simulado
// no navegador (page.route), então nada é lido nem gravado em produção.
//
// Uso: BASE_URL=http://localhost:3000 node scripts/test-telas-principais.cjs
// Requer `next start` (ou dev) rodando e o pacote `playwright` instalado.
const { chromium } = require('playwright')

const BASE = process.env.BASE_URL || 'http://localhost:3000'
const SUPABASE_HOST = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://example.supabase.co').hostname
const REF = SUPABASE_HOST.split('.')[0]

const TELAS = [
  ['Obras', '/obras'],
  ['Orçamentos', '/orcamento'],
  ['Kanban', '/kanban'],
  ['Prospecção', '/prospeccao'],
  ['Metas', '/crm/metas'],
  ['Comissões', '/crm/comissoes'],
  ['Contas a pagar', '/financeiro/contas-pagar'],
  ['Fluxo de caixa', '/financeiro/fluxo-caixa'],
  ['Cheques', '/financeiro/cheques'],
  ['Relatórios do Financeiro', '/financeiro/relatorios'],
  ['DRE', '/financeiro/dre'],
  ['Histórico de alterações', '/historico'],
]
const PERFIS = ['master', 'acesso_total', 'funcionario']

function usuario(role) {
  return {
    id: '00000000-0000-4000-8000-000000000001', empresa_id: '00000000-0000-4000-8000-0000000000aa',
    nome: `Teste ${role}`, email: `${role}@teste.local`, role, setor_principal_id: null, cargo: null,
    created_at: '2026-01-01T00:00:00Z',
  }
}

async function simularBackend(context, role) {
  const u = usuario(role)
  const authUser = { id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, app_metadata: {}, user_metadata: {}, created_at: u.created_at }
  const sessao = { access_token: 'tok-teste', refresh_token: 'ref-teste', token_type: 'bearer', expires_in: 36000, expires_at: Math.floor(Date.now() / 1000) + 36000, user: authUser }
  await context.addInitScript(([ref, s]) => {
    window.localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(s))
  }, [REF, sessao])

  await context.route(`**://${SUPABASE_HOST}/**`, route => {
    const req = route.request()
    const url = new URL(req.url())
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'content-range' }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
    if (url.pathname.startsWith('/auth/v1/user')) return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(authUser) })
    if (url.pathname.startsWith('/auth/v1/')) return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify({ ...sessao }) })
    const objeto = (req.headers()['accept'] || '').includes('vnd.pgrst.object')
    if (url.pathname === '/rest/v1/usuarios') {
      return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(objeto ? u : [u]) })
    }
    if (req.method() === 'GET' || req.method() === 'HEAD') {
      if (objeto) return route.fulfill({ status: 406, headers: cors, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST116', details: 'The result contains 0 rows', message: 'x' }) })
      return route.fulfill({ status: 200, headers: { ...cors, 'content-range': '*/0' }, contentType: 'application/json', body: '[]' })
    }
    // Escritas nunca chegam ao Supabase real.
    return route.fulfill({ status: 200, headers: cors, contentType: 'application/json', body: '[]' })
  })
  // APIs do próprio app dependem de segredos do servidor: respondem vazio, sem tocar em nada.
  await context.route(`${BASE}/api/**`, route => route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"simulado"}' }))
}

const RUIDO = [/simulado/i, /WebSocket connection/i, /realtime/i, /Failed to load resource/i, /favicon/i, /ResizeObserver loop/i, /Download the React DevTools/i]

async function abrirTela(context, nome, caminho) {
  const page = await context.newPage()
  const erros = []
  page.on('pageerror', e => erros.push(`pageerror: ${e.message}`))
  page.on('console', m => {
    if (m.type() !== 'error') return
    const t = m.text()
    if (!RUIDO.some(r => r.test(t))) erros.push(`console: ${t.slice(0, 300)}`)
  })
  try {
    await page.goto(BASE + caminho, { waitUntil: 'domcontentloaded', timeout: 60000 })
    await page.waitForLoadState('networkidle', { timeout: 20000 }).catch(() => {})
    await page.waitForTimeout(1500)
    const texto = ((await page.evaluate(() => document.body.innerText)) || '').trim()
    const url = page.url()
    if (texto.length < 20) erros.push('tela em branco (quase sem texto)')
    if (/Application error|client-side exception|Internal Server Error|This page could not be found/i.test(texto)) erros.push('tela de erro do Next: ' + texto.slice(0, 120))
    if (url.includes('/login')) erros.push('redirecionou para o login (sessão simulada não aceita)')
  } catch (e) {
    erros.push('falha ao abrir: ' + e.message)
  }
  await page.close()
  return erros
}

;(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH, args: ['--no-sandbox'] } : {})
  let falhas = 0

  // Login: aberto sem sessão, precisa mostrar o formulário.
  {
    const ctx = await browser.newContext()
    const page = await ctx.newPage()
    const erros = []
    page.on('pageerror', e => erros.push(e.message))
    await page.goto(BASE + '/login', { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(1500)
    const campos = await page.locator('input').count()
    const botao = await page.locator('button').count()
    if (campos < 2 || botao < 1) erros.push(`formulário de login ausente (inputs=${campos}, botões=${botao})`)
    console.log(`${erros.length ? 'FALHA' : 'ok   '} Login`)
    erros.forEach(e => console.log('      ' + e))
    falhas += erros.length ? 1 : 0
    await ctx.close()
  }

  for (const role of PERFIS) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } })
    await simularBackend(ctx, role)
    for (const [nome, caminho] of TELAS) {
      const erros = await abrirTela(ctx, nome, caminho)
      console.log(`${erros.length ? 'FALHA' : 'ok   '} [${role}] ${nome} (${caminho})`)
      erros.forEach(e => console.log('      ' + e))
      if (erros.length) falhas += 1
    }
    await ctx.close()
  }
  await browser.close()
  if (falhas) { console.error(`\n${falhas} tela(s) com problema`); process.exit(1) }
  console.log('\nTodas as telas principais abriram sem erro.')
})().catch(e => { console.error(e); process.exit(1) })
