#!/usr/bin/env node
// Backup completo do Atlas para uma pasta (ex.: OneDrive): banco, arquivos, código e instruções de volta.
// Só lê o Atlas; nunca grava nem apaga nada nele. Uso e configuração: scripts/backup-completo/LEIA-ME.md
import { spawnSync } from 'node:child_process'
import { createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'
import { fileURLToPath } from 'node:url'
import { copyFile, rm } from 'node:fs/promises'

const AQUI = dirname(fileURLToPath(import.meta.url))
const ESQUEMAS = ['public', 'private', 'backup', 'auth', 'storage', 'supabase_migrations', 'cron']
const OBRIGATORIOS = ['DESTINO', 'DB_HOST', 'DB_USER', 'DB_SENHA', 'SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'REPOSITORIO']

export function lerConfig(texto) {
  const c = {}
  for (const l of texto.split(/\r?\n/)) { const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(l); if (m) c[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2') }
  return c
}

/** Sem ver o que cola, a pessoa costuma colar a senha mais de uma vez: fica com uma só. */
export function semRepetir(s) {
  for (let n = 1; n <= s.length / 2; n++) if (n >= 8 && s.length % n === 0 && s.slice(0, n).repeat(s.length / n) === s) return s.slice(0, n)
  return s
}

/** Nome que o Windows, o Mac e o OneDrive aceitam. O nome original fica na lista arquivos.json. */
export function caminhoSeguro(bucket, nome) {
  const partes = [bucket, ...nome.split('/')].map(p => {
    let s = p.replace(/[<>:"\\|?*%\x00-\x1f]/g, c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).replace(/[. ]+$/, m => m.replace(/./g, c => '%' + c.charCodeAt(0).toString(16)))
    if (/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(s) || s === '') s = '%_' + s
    return s
  })
  const inteiro = partes.join('/')
  if (inteiro.length <= 180) return inteiro
  const ext = /\.[A-Za-z0-9]{1,8}$/.exec(nome)?.[0] || ''
  return `${partes[0]}/_longos/${createHash('sha256').update(nome).digest('hex')}${ext}`
}

/** Guarda os últimos N dias e o primeiro backup de cada mês para sempre. */
export function paraApagar(nomes, manter) {
  const datas = nomes.filter(n => /^\d{4}-\d{2}-\d{2}$/.test(n)).sort(), meses = new Set(), mensal = new Set()
  for (const d of datas) if (!meses.has(d.slice(0, 7))) { meses.add(d.slice(0, 7)); mensal.add(d) }
  return datas.slice(0, Math.max(0, datas.length - manter)).filter(d => !mensal.has(d))
}

function rodar(cmd, args, extra = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 512 * 1024 * 1024, ...extra })
  if (r.error) throw new Error(`${cmd} não encontrado ou falhou: ${r.error.message}`)
  if (r.status !== 0) throw new Error(`${cmd} falhou: ${String(r.stderr).trim().slice(-600)}`)
  return r.stdout
}

/** O OneDrive às vezes segura uma gravação sem responder: melhor registrar o erro do que ficar parado. */
export function comPrazo(promessa, ms, oque) {
  let t; return Promise.race([promessa, new Promise((_, falha) => { t = setTimeout(() => falha(new Error(`${oque}: a pasta não respondeu em ${Math.round(ms / 60000)} min. Confira se o OneDrive está aberto.`)), ms) })]).finally(() => clearTimeout(t))
}
const PRAZO = 10 * 60_000

async function main() {
  const arqConfig = resolve(process.argv[2] || join(homedir(), '.atlas-backup.env'))
  if (!existsSync(arqConfig)) throw new Error(`Falta a configuração em ${arqConfig}. Veja o LEIA-ME.`)
  const cfg = lerConfig(readFileSync(arqConfig, 'utf8'))
  const falta = OBRIGATORIOS.filter(k => !cfg[k]); if (falta.length) throw new Error('Configuração incompleta: ' + falta.join(', '))
  const destino = resolve(cfg.DESTINO)
  if (/\s$/.test(cfg.DESTINO)) throw new Error('O nome da pasta de backup termina com espaço, e o OneDrive muda esse nome sozinho. Tire o espaço.')
  if (!existsSync(destino)) throw new Error(`A pasta de destino não existe: ${destino}`)
  if (arqConfig.startsWith(destino + sep)) throw new Error('A configuração tem senhas e não pode ficar dentro da pasta de backup.')
  const pg = n => cfg.PG_BIN ? join(cfg.PG_BIN, n) : n
  const env = { ...process.env, PGHOST: cfg.DB_HOST, PGPORT: cfg.DB_PORT || '5432', PGUSER: cfg.DB_USER, PGDATABASE: cfg.DB_NOME || 'postgres', PGPASSWORD: cfg.DB_SENHA, PGSSLMODE: cfg.DB_SSL || 'require', PGOPTIONS: '-c default_transaction_read_only=on' }
  const dia = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
  const pasta = join(destino, 'banco', dia), rel = [], erros = []
  // Tudo é montado e conferido fora do OneDrive e só depois copiado para lá.
  const local = resolve(cfg.PASTA_TRABALHO || join(homedir(), '.atlas-backup-trabalho')); mkdirSync(local, { recursive: true })
  const guardar = async (origem, alvo) => {
    // Nunca recria a pasta de destino: se ela sumiu ou mudou de nome, a cópia iria para o lugar errado.
    if (!existsSync(destino)) throw new Error('a pasta de backup sumiu ou mudou de nome')
    mkdirSync(dirname(alvo), { recursive: true })
    await comPrazo(copyFile(origem, alvo), PRAZO, alvo.split(/[\\/]/).pop())
    if (statSync(alvo).size !== statSync(origem).size) throw new Error('a cópia ficou com tamanho diferente')
  }
  mkdirSync(pasta, { recursive: true }); mkdirSync(join(destino, 'arquivos'), { recursive: true }); mkdirSync(join(destino, 'codigo'), { recursive: true })
  const etapa = async (nome, f) => { try { const t = await f(); rel.push(`OK    ${nome}: ${t}`) } catch (e) { erros.push(nome); rel.push(`ERRO  ${nome}: ${e.message}`) } console.log(rel.at(-1)) }

  await etapa('Banco', async () => {
    const hora = new Date().toLocaleTimeString('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).replace(':', 'h')
    const tmp = join(local, 'atlas.dump'), nome = `atlas-${hora}.dump`
    rodar(pg('pg_dump'), ['--format=custom', '--no-owner', ...ESQUEMAS.map(s => '--schema=' + s), '--file=' + tmp], { env })
    const lista = rodar(pg('pg_restore'), ['--list', tmp])
    const dados = (lista.match(/ TABLE DATA public /g) || []).length
    const reais = Number(rodar(pg('psql'), ['-XAtc', "select count(*) from pg_class where relnamespace='public'::regnamespace and relkind='r'"], { env }))
    if (!dados || dados < reais) throw new Error(`cópia incompleta: ${dados} de ${reais} tabelas`)
    const antigos = readdirSync(pasta).filter(n => /^atlas.*\.dump(\.parcial)?$/.test(n) && n !== nome)
    await guardar(tmp, join(pasta, nome))
    const ext = join(local, 'extensoes.txt'); writeFileSync(ext, rodar(pg('psql'), ['-XAtc', "select extname||' '||extversion from pg_extension order by 1"], { env })); await guardar(ext, join(pasta, 'extensoes.txt'))
    // Fica o mais novo de cada dia. Se não der para apagar o anterior, não é erro: só sobra um a mais.
    for (const n of antigos) await comPrazo(rm(join(pasta, n), { force: true }), 60_000, n).catch(() => {})
    const mb = (statSync(tmp).size / 1048576).toFixed(1); rmSync(tmp, { force: true })
    return `${dados} tabelas, ${mb} MB`
  })

  await etapa('Arquivos', async () => {
    const itens = JSON.parse(rodar(pg('psql'), ['-XAtc', "select coalesce(json_agg(json_build_object('bucket',bucket_id,'nome',name,'tam',(metadata->>'size')::bigint,'em',updated_at,'tipo',metadata->>'mimetype') order by bucket_id,name),'[]') from storage.objects where metadata is not null"], { env }))
    const listaArq = join(destino, 'arquivos', 'arquivos.json'), listaLocal = join(local, 'arquivos.json')
    const antes = new Map((existsSync(listaLocal) ? JSON.parse(readFileSync(listaLocal, 'utf8')) : existsSync(listaArq) ? JSON.parse(readFileSync(listaArq, 'utf8')) : []).map(x => [x.arquivo, x]))
    let novos = 0; const falhas = [], fila = itens.map(i => ({ ...i, arquivo: caminhoSeguro(i.bucket, i.nome) }))
    const baixar = async i => {
      const alvo = join(destino, 'arquivos', i.arquivo), velho = antes.get(i.arquivo), tmp = join(local, createHash('sha1').update(i.arquivo).digest('hex'))
      if (velho?.em === i.em && existsSync(alvo) && statSync(alvo).size === Number(i.tam)) return
      const url = `${cfg.SUPABASE_URL.replace(/\/$/, '')}/storage/v1/object/${encodeURIComponent(i.bucket)}/${i.nome.split('/').map(encodeURIComponent).join('/')}`
      for (let n = 1; ; n++) try {
        const r = await fetch(url, { headers: { apikey: cfg.SUPABASE_SECRET_KEY, Authorization: `Bearer ${cfg.SUPABASE_SECRET_KEY}` }, signal: AbortSignal.timeout(300_000) })
        if (!r.ok || !r.body) throw new Error('HTTP ' + r.status)
        await pipeline(Readable.fromWeb(r.body), createWriteStream(tmp))
        if (statSync(tmp).size !== Number(i.tam)) throw new Error('tamanho diferente')
        await guardar(tmp, alvo); rmSync(tmp, { force: true }); novos++; return
      } catch (e) { if (n === 3) { rmSync(tmp, { force: true }); falhas.push(i.arquivo); return } await new Promise(r => setTimeout(r, n * 1500)) }
    }
    const pend = [...fila]; await Promise.all(Array.from({ length: 6 }, async () => { for (let i; (i = pend.shift());) await baixar(i) }))
    // Arquivo apagado no Atlas continua no backup e na lista, marcado como removido.
    const ruins = new Set(falhas), atuais = new Set(fila.map(i => i.arquivo))
    const lista = [...fila.filter(i => !ruins.has(i.arquivo)), ...[...antes.values()].filter(x => !atuais.has(x.arquivo) || ruins.has(x.arquivo)).map(x => atuais.has(x.arquivo) ? x : { ...x, removido: true })]
    writeFileSync(listaLocal + '.parcial', JSON.stringify(lista, null, 1)); renameSync(listaLocal + '.parcial', listaLocal); await guardar(listaLocal, listaArq)
    if (falhas.length) throw new Error(`${falhas.length} de ${fila.length} não baixaram, por exemplo ${falhas[0]}`)
    return `${fila.length} guardados, ${novos} novos ou alterados`
  })

  await etapa('Código', async () => {
    const espelho = resolve(cfg.PASTA_CODIGO || join(homedir(), '.atlas-backup-codigo.git')), g = { env: { ...process.env, GIT_TERMINAL_PROMPT: '0' } }
    if (existsSync(espelho)) rodar('git', ['-C', espelho, 'remote', 'update', '--prune'], g); else rodar('git', ['clone', '--mirror', cfg.REPOSITORIO, espelho], g)
    const pacote = join(local, 'atlas-one.bundle'), zip = join(local, 'atlas-one-codigo-e-documentos.zip')
    rodar('git', ['-C', espelho, 'bundle', 'create', pacote, '--all'], g); rodar('git', ['-C', espelho, 'bundle', 'verify', pacote], g)
    const ramo = rodar('git', ['-C', espelho, 'symbolic-ref', '--short', 'HEAD'], g).trim()
    rodar('git', ['-C', espelho, 'archive', '--format=zip', '-o', zip, ramo], g)
    for (const f of [pacote, zip]) { await guardar(f, join(destino, 'codigo', f.split(/[\\/]/).pop())); rmSync(f, { force: true }) }
    return `versão ${rodar('git', ['-C', espelho, 'rev-parse', '--short', ramo], g).trim()}, com o histórico`
  })

  await etapa('Instruções', async () => { await guardar(join(AQUI, 'LEIA-ME.md'), join(destino, 'LEIA-ME.md')); return 'LEIA-ME atualizado' })
  if (!erros.length) for (const d of paraApagar(readdirSync(join(destino, 'banco')), Number(cfg.MANTER_DIAS) || 30)) await comPrazo(rm(join(destino, 'banco', d), { recursive: true, force: true }), 60_000, d).catch(() => {})
  const aviso = join(local, 'ULTIMO-BACKUP.txt')
  writeFileSync(aviso, [erros.length ? 'ATENÇÃO: BACKUP COM ERRO' : 'BACKUP COMPLETO', new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }), '', ...rel, ''].join('\n'))
  await guardar(aviso, join(destino, 'ULTIMO-BACKUP.txt'))
  process.exit(erros.length ? 1 : 0)
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error('ERRO ' + e.message); process.exit(1) })
