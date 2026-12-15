#!/usr/bin/env node
// E2E de homologacao: entra como cada perfil de teste (login real contra o branch Supabase FICTICIO),
// abre as telas principais e registra o resultado (URL final, mensagem de acesso negado, erros de JS/rede).
// Uso: BASE_URL=http://localhost:3100 CREDENCIAIS=/tmp/credenciais-homologacao.json RELATORIO=/tmp/relatorio-e2e.json node e2e-perfis.cjs
const { chromium } = require('playwright')
const fs = require('fs')

const BASE = process.env.BASE_URL || 'http://localhost:3100'
const cred = JSON.parse(fs.readFileSync(process.env.CREDENCIAIS, 'utf8'))
const SAIDA = process.env.RELATORIO || '/tmp/relatorio-e2e.json'
const NEGADO = /setor ou tela sem permiss|acesso negado|sem permiss[ãa]o para visualizar/i

// MATRIZ OFICIAL aprovada pelo Francis em 15/12/2026: [nome, rota, quem DEVE ter acesso]
// Vendedor ve so as proprias metas/comissoes; Gerente abre Configuracoes so para consulta;
// Instalador e Restrito NAO veem a Central de Kanbans.
const TELAS = [
  ['Inicio', '/', ['*']],
  ['Prospeccao', '/prospeccao', ['master', 'gerente', 'vendedor']],
  ['Orcamento rapido', '/orcamento-rapido', ['master', 'gerente', 'vendedor', 'orcamentista']],
  ['Cadastro', '/cadastro', ['master', 'gerente', 'vendedor', 'orcamentista']],
  ['Central de Kanbans', '/kanban', ['master', 'gerente', 'vendedor', 'orcamentista', 'financeiro', 'producao']],
  ['Metas', '/crm/metas', ['master', 'gerente', 'vendedor']],
  ['Comissoes', '/crm/comissoes', ['master', 'gerente', 'vendedor', 'financeiro']],
  ['Contas a pagar', '/financeiro/contas-pagar', ['master', 'gerente', 'financeiro']],
  ['DRE', '/financeiro/dre', ['master', 'gerente', 'financeiro']],
  ['Producao', '/producao', ['master', 'gerente', 'producao']],
  ['Estoque', '/estoque', ['master', 'gerente', 'producao']],
  ['Medicao final', '/medicao-final', ['master', 'gerente', 'instalador']],
  ['Assistencias', '/assistencias', ['master', 'gerente', 'vendedor', 'instalador', 'restrito']],
  ['Configuracoes', '/configuracoes', ['master', 'gerente']],
]

async function entrar(page, u) {
  await page.goto(BASE + '/login', { waitUntil: 'domcontentloaded' })
  await page.locator('input[placeholder="Usuário ou e-mail"]').first().fill(u.email)
  await page.locator('input[type="password"]').first().fill(u.senha)
  await page.locator('button[type="submit"]').first().click()
  await page.waitForURL(url => !url.pathname.startsWith('/login'), { timeout: 30000 })
}

;(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] })
  const rel = []
  let falhas = 0
  for (const u of cred.usuarios) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }) // celular
    const page = await ctx.newPage()
    const erros = []
    page.on('pageerror', e => erros.push('js: ' + String(e).slice(0, 140)))
    let logou = true
    try { await entrar(page, u) } catch (e) { logou = false; erros.push('login: ' + String(e).slice(0, 140)) }
    const item = { perfil: u.perfil, logou, telas: [] }
    if (!logou) falhas++
    else {
      for (const [nome, rota, quem] of TELAS) {
        const antes = erros.length
        let r = { nome, rota, ok: true }
        try {
          await page.goto(BASE + rota, { waitUntil: 'domcontentloaded', timeout: 45000 })
          // A guarda de permissao e assincrona: espera ate 12s por "sem permissao" ou por conteudo real da tela.
          let texto = ''
          for (let t = 0; t < 24; t++) {
            await page.waitForTimeout(500)
            texto = (await page.locator('body').innerText()).slice(0, 4000)
            const semChrome = texto.replace(/WhatsApp Atlas[^\n]*/g, '').trim()
            if (NEGADO.test(texto) || semChrome.length > 700) break
          }
          const url = new URL(page.url())
          const negado = NEGADO.test(texto) || url.pathname !== rota
          const deveter = quem.includes('*') || quem.includes(u.perfil)
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 2)
          r = { nome, rota, urlFinal: url.pathname, inicio: texto.replace(/\s+/g, ' ').slice(0, 110), negado, deveter, overflowHorizontal: overflow, vazia: texto.trim().length < 20, errosJs: erros.length - antes }
          r.ok = (deveter ? !negado : negado) && !r.vazia && !r.errosJs
        } catch (e) { r.ok = false; r.erro = String(e).slice(0, 140) }
        if (!r.ok) falhas++
        item.telas.push(r)
      }
    }
    item.errosGerais = erros.slice(0, 10)
    rel.push(item)
    await ctx.close()
  }
  await browser.close()
  fs.writeFileSync(SAIDA, JSON.stringify({ geradoEm: new Date().toISOString(), falhas, rel }, null, 2))
  for (const p of rel) {
    const ruins = p.telas.filter(t => !t.ok)
    console.log(`${p.perfil.padEnd(13)} login=${p.logou ? 'ok' : 'FALHOU'} telas ok=${p.telas.length - ruins.length}/${p.telas.length}` + (ruins.length ? ' | divergencias: ' + ruins.map(t => `${t.nome}(${t.erro ? 'erro' : t.deveter ? 'bloqueada' : 'liberada indevidamente'}${t.errosJs ? '+js' : ''}${t.vazia ? '+vazia' : ''})`).join(', ') : ''))
  }
  for (const p of rel) for (const t of p.telas.filter(x => !x.ok)) console.log(`  [${p.perfil}] ${t.nome} -> ${t.urlFinal} negado=${t.negado} deveter=${t.deveter} overflow=${t.overflowHorizontal} :: ${t.inicio || t.erro}`)
  console.log('Telas com overflow horizontal (390px):', rel.flatMap(p => p.telas.filter(t => t.overflowHorizontal).map(t => p.perfil + ':' + t.nome)).join(', ') || 'nenhuma')
  console.log('Total de divergencias:', falhas)
  process.exit(0) // descoberta: relatorio nao quebra o job ainda
})()
