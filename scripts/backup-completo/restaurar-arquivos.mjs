#!/usr/bin/env node
// Devolve os arquivos do backup (fotos, PDFs, áudios) a um projeto Supabase NOVO, baixa cada um de volta e confere o conteúdo.
// Uso: node restaurar-arquivos.mjs <config do projeto novo> <pasta "arquivos" do backup> [--amostra=60]
// Rodar depois de restaurar.mjs, que cria as pastas (buckets). Recusa o projeto do Atlas de verdade.
import { existsSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { lerConfig } from './backup.mjs'

const PRODUCAO = 'urtqbvjpwnrfaayolymt'

/** Escolhe até n arquivos passando por todas as pastas e, em cada uma, por tipos diferentes. Sem n, todos. */
export function amostra(itens, n) {
  if (!n || n >= itens.length) return [...itens]
  const grupos = new Map()
  for (const i of itens) {
    const g = grupos.get(i.bucket) || new Map(); grupos.set(i.bucket, g)
    g.set(i.tipo, [...(g.get(i.tipo) || []), i])
  }
  const filas = [...grupos.values()].map(g => { const tipos = [...g.values()], f = []; for (let k = 0; tipos.some(t => t[k]); k++) for (const t of tipos) if (t[k]) f.push(t[k]); return f })
  const fora = []
  for (let k = 0; fora.length < n && filas.some(f => f[k]); k++) for (const f of filas) if (f[k] && fora.length < n) fora.push(f[k])
  return fora
}

/** Motivo para não rodar, ou vazio. */
export function recusa(c, origem = {}) {
  if (!c.SUPABASE_URL || !c.SUPABASE_SECRET_KEY) return 'Falta o endereço ou a chave secreta do projeto novo.'
  if (c.SUPABASE_URL.includes(PRODUCAO)) return 'Este é o endereço do Atlas de verdade.'
  const igual = k => origem[k] && origem[k].replace(/\/+$/, '') === c[k].replace(/\/+$/, '')
  if (igual('SUPABASE_URL')) return 'Este é o endereço do Atlas de verdade.'
  if (igual('SUPABASE_SECRET_KEY')) return 'Esta é a chave do Atlas de verdade.'
  // Chave no formato antigo diz de qual projeto é.
  if (c.SUPABASE_SECRET_KEY.startsWith('eyJ')) try { if (JSON.parse(Buffer.from(c.SUPABASE_SECRET_KEY.split('.')[1], 'base64url')).ref === PRODUCAO) return 'Esta é a chave do Atlas de verdade.' } catch { return 'A chave não pôde ser lida.' }
  return ''
}

const sha = b => createHash('sha256').update(b).digest('hex')

export async function devolver(itens, pasta, c, aviso = () => {}) {
  const base = c.SUPABASE_URL.replace(/\/+$/, '') + '/storage/v1/object/', h = { apikey: c.SUPABASE_SECRET_KEY, Authorization: 'Bearer ' + c.SUPABASE_SECRET_KEY }
  const r = { certos: 0, bytes: 0, falhas: [] }, fila = [...itens]
  const um = async i => {
    const caminho = join(pasta, i.arquivo)
    if (!resolve(caminho).startsWith(resolve(pasta) + sep)) throw new Error('caminho fora da pasta')
    if (!existsSync(caminho)) throw new Error('não está no backup')
    const corpo = readFileSync(caminho)
    if (corpo.length !== Number(i.tam)) throw new Error('tamanho diferente do anotado no backup')
    const url = base + encodeURIComponent(i.bucket) + '/' + i.nome.split('/').map(encodeURIComponent).join('/'), tipo = i.tipo || 'application/octet-stream'
    const e = await fetch(url, { method: 'POST', headers: { ...h, 'Content-Type': tipo, 'x-upsert': 'true' }, body: corpo, signal: AbortSignal.timeout(300_000) })
    if (!e.ok) throw new Error(`envio HTTP ${e.status} ${(await e.text()).slice(0, 120)}`)
    await e.arrayBuffer()
    const b = await fetch(url, { headers: h, signal: AbortSignal.timeout(300_000) })
    if (!b.ok) throw new Error('leitura HTTP ' + b.status)
    const voltou = Buffer.from(await b.arrayBuffer())
    if (sha(voltou) !== sha(corpo)) throw new Error('voltou com conteúdo diferente')
    // O Supabase entrega página e XML como texto simples, por segurança. O tipo guardado continua o original.
    const veio = (b.headers.get('content-type') || '').split(';')[0], era = tipo.split(';')[0]
    if (veio !== era && !(veio === 'text/plain' && /^(text|application)\/(xml|html|xhtml\+xml)$/.test(era))) throw new Error('voltou com tipo diferente')
    r.bytes += corpo.length
  }
  let feitos = 0
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let i; (i = fila.shift());) {
      for (let n = 1; ; n++) try { await um(i); r.certos++; break } catch (e) {
        if (n === 3 || /backup|fora da pasta|HTTP 40[0134]/.test(e.message)) { r.falhas.push({ arquivo: i.arquivo, motivo: e.message }); break }
        await new Promise(ok => setTimeout(ok, n * 1000))
      }
      if (++feitos % 20 === 0) aviso(feitos)
    }
  }))
  return r
}

async function main() {
  const n = Number(process.argv.find(a => a.startsWith('--amostra='))?.split('=')[1] || 0), [arqCfg, pasta] = process.argv.slice(2).filter(a => !a.startsWith('--'))
  if (!arqCfg || !pasta || !existsSync(join(pasta, 'arquivos.json'))) throw new Error('Uso: node restaurar-arquivos.mjs <configuração do projeto novo> <pasta arquivos do backup> [--amostra=60]')
  const c = lerConfig(readFileSync(resolve(arqCfg), 'utf8')), arqBackup = join(homedir(), '.atlas-backup.env')
  const nao = recusa(c, existsSync(arqBackup) ? lerConfig(readFileSync(arqBackup, 'utf8')) : {}); if (nao) throw new Error(nao + ' Parei sem enviar nada.')
  const todos = JSON.parse(readFileSync(join(pasta, 'arquivos.json'), 'utf8')).filter(i => !i.removido), itens = amostra(todos, n)
  const pastas = new Map(); for (const i of itens) pastas.set(i.bucket, (pastas.get(i.bucket) || 0) + 1)
  console.log(`Enviando ${itens.length} de ${todos.length} arquivos, de ${pastas.size} pastas.`)
  const r = await devolver(itens, pasta, c, x => console.log(`   ${x} de ${itens.length}`)), ruim = new Map()
  for (const f of r.falhas) { const b = f.arquivo.split('/')[0]; ruim.set(b, (ruim.get(b) || 0) + 1) }
  console.log(''); for (const [b, q] of pastas) console.log(`   ${b}: ${q - (ruim.get(b) || 0)} de ${q} certos`)
  console.log(`\nEnviados, baixados de volta e iguais: ${r.certos} (${(r.bytes / 1048576).toFixed(1)} MB). Com problema: ${r.falhas.length}`)
  for (const f of r.falhas.slice(0, 20)) console.log(`   ${f.arquivo.slice(0, 90)}: ${f.motivo}`)
  console.log(r.falhas.length ? '\nRESULTADO: FALTOU COISA' : '\nRESULTADO: ARQUIVOS VOLTARAM IGUAIS')
  process.exit(r.falhas.length ? 1 : 0)
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error('ERRO ' + e.message); process.exit(1) })
