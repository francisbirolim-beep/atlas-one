#!/usr/bin/env node
// Remonta o banco do Atlas, a partir de uma cópia, em um projeto Supabase NOVO E VAZIO, e confere linha por linha a contagem.
// Uso: node restaurar.mjs <config do projeto novo> <atlas-....dump>
// Com --conferir no fim, só compara a contagem, sem gravar nada (serve para repetir a conferência depois da volta).
// Nunca roda em projeto com tabelas nem no banco de onde o backup sai. Tarefas agendadas e chamadas externas NÃO são religadas.
import { spawn, spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { lerConfig } from './backup.mjs'

const DO_ATLAS = ['public', 'private', 'backup', 'supabase_migrations']
const DO_LOGIN = ['auth.users', 'auth.identities', 'storage.buckets']
const PAPEIS = ['atlas_ponto', 'atlas_schema_reader']

/** Separa o índice da cópia em três partes, na ordem em que o Supabase aceita. */
export function separar(lista) {
  const antes = [], principal = [], depois = []
  for (const l of lista.split(/\r?\n/)) {
    const m = /^\d+; \d+ \d+ ([A-Z]+(?: [A-Z]+)*) (-|[a-z_]\w*) (.*)$/.exec(l); if (!m) continue
    const [, tipo, esquema, resto] = m
    if (tipo === 'TABLE DATA' && ((esquema === 'auth' && /^(users|identities) /.test(resto)) || (esquema === 'storage' && /^buckets /.test(resto)))) antes.push(l)
    else if (tipo === 'POLICY' && esquema === 'storage' && /^objects /.test(resto)) depois.push(l)
    else if (tipo === 'DEFAULT ACL' && / supabase_admin$/.test(resto)) continue
    else if (tipo === 'SCHEMA') { if (DO_ATLAS.includes(resto.split(' ')[0]) && !resto.startsWith('public ')) principal.push(l) }
    else if (DO_ATLAS.includes(esquema) || ((tipo === 'ACL' || tipo === 'COMMENT') && esquema === '-' && DO_ATLAS.some(e => resto.startsWith(`SCHEMA ${e} `)))) principal.push(l)
  }
  // O usuário precisa entrar antes da identidade de login dele, que aponta para ele.
  antes.sort((a, b) => Number(/ auth identities /.test(a)) - Number(/ auth identities /.test(b)))
  return { antes, principal, depois }
}

async function main() {
  const conferir = process.argv.includes('--conferir'), [arqCfg, copia] = process.argv.slice(2).filter(a => a !== '--conferir')
  if (!arqCfg || !copia || !existsSync(copia)) throw new Error('Uso: node restaurar.mjs <configuração do projeto novo> <arquivo .dump>')
  const c = lerConfig(readFileSync(resolve(arqCfg), 'utf8')), arqBackup = join(homedir(), '.atlas-backup.env')
  const origem = existsSync(arqBackup) ? lerConfig(readFileSync(arqBackup, 'utf8')) : {}
  if (origem.DB_USER && (c.DB_USER === origem.DB_USER)) throw new Error('Esta configuração é a do Atlas de verdade. Parei sem tocar em nada.')
  const pg = n => c.PG_BIN ? join(c.PG_BIN, n) : n
  const env = h => ({ ...process.env, PGHOST: h, PGPORT: c.DB_PORT || '5432', PGUSER: c.DB_USER, PGDATABASE: c.DB_NOME || 'postgres', PGPASSWORD: c.DB_SENHA, PGSSLMODE: c.DB_SSL || 'require', PGCONNECT_TIMEOUT: '15' })
  let host = ''; let ultimo = ''
  for (const h of c.DB_HOST.split(',')) { const r = spawnSync(pg('psql'), ['-XAtc', 'select 1'], { encoding: 'utf8', env: env(h) }); if (r.status === 0) { host = h; break } ultimo = r.stderr.trim().split('\n').pop() }
  if (!host) throw new Error('Não conectou no projeto novo: ' + ultimo)
  const E = env(host)
  const sql = q => { const r = spawnSync(pg('psql'), ['-XAtq', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8', env: E, maxBuffer: 1e8 }); if (r.status !== 0) throw new Error(r.stderr.trim().slice(-400)); return r.stdout.trim() }
  if (!conferir && Number(sql("select count(*) from pg_tables where schemaname='public'"))) throw new Error('O projeto de destino já tem tabelas. A volta só é feita em projeto vazio.')
  console.log(conferir ? 'Conectado. Só conferência, nada será gravado.' : 'Conectado no projeto novo, vazio.')

  const tmp = mkdtempSync(join(tmpdir(), 'atlas-volta-')), problemas = []
  const lista = spawnSync(pg('pg_restore'), ['--list', copia], { encoding: 'utf8', maxBuffer: 1e8 }); if (lista.status !== 0) throw new Error('A cópia não abre: ' + lista.stderr)
  const partes = conferir ? {} : separar(lista.stdout)
  if (!conferir) for (const p of PAPEIS) sql(`do $$ begin if not exists(select 1 from pg_roles where rolname='${p}') then create role ${p} nologin noinherit; end if; end $$`)
  for (const [nome, itens] of Object.entries(partes)) {
    if (!itens.length) continue
    const f = join(tmp, nome + '.txt'); writeFileSync(f, itens.join('\n') + '\n')
    const ini = Date.now(), r = spawnSync(pg('pg_restore'), ['--no-owner', '--use-list=' + f, '--dbname=' + E.PGDATABASE, copia], { encoding: 'utf8', env: E, maxBuffer: 1e8 })
    const erros = (r.stderr.match(/pg_restore: error: .*/g) || []).filter(x => !/errors ignored/.test(x)); problemas.push(...erros)
    console.log(`Parte ${nome}: ${itens.length} itens em ${Math.round((Date.now() - ini) / 1000)} s, ${erros.length} avisos`)
  }
  rmSync(tmp, { recursive: true, force: true })
  if (!conferir) try { if (sql("select to_regprocedure('public.atlas_conferir_acesso()') is not null") === 't') sql("alter role authenticator set pgrst.db_pre_request='public.atlas_conferir_acesso'; notify pgrst, 'reload config'; notify pgrst, 'reload schema'") } catch (e) { problemas.push('conferência do login de teste: ' + e.message) }

  // Conta as linhas dentro da própria cópia e compara com o que entrou.
  const naCopia = new Map(), p = spawn(pg('pg_restore'), ['--data-only', '--file=-', ...[...DO_ATLAS, 'auth', 'storage'].map(s => '--schema=' + s), copia]); let atual = ''
  const interessa = t => DO_LOGIN.includes(t) || DO_ATLAS.includes(t.split('.')[0])
  p.stderr.on('data', () => {})
  for await (const l of createInterface({ input: p.stdout, crlfDelay: Infinity })) {
    if (atual) { if (l === '\\.') atual = ''; else if (naCopia.has(atual)) naCopia.set(atual, naCopia.get(atual) + 1) }
    else { const m = /^COPY (\S+) \(.*\) FROM stdin;$/.exec(l); if (m) { atual = m[1].replace(/"/g, ''); if (interessa(atual)) naCopia.set(atual, 0) } }
  }
  const entrou = new Map(sql(`select string_agg(format('select %L, count(*) from %I.%I', schemaname||'.'||tablename, schemaname, tablename), ' union all ') from pg_tables where schemaname in (${DO_ATLAS.map(s => `'${s}'`)}) or schemaname||'.'||tablename in (${DO_LOGIN.map(s => `'${s}'`)})`).split('\u0000').flatMap(q => sql(q).split('\n')).map(x => x.split('|')).map(([a, b]) => [a, Number(b)]))
  const dif = [...naCopia].filter(([t, n]) => entrou.get(t) !== n), linhas = [...naCopia.values()].reduce((a, b) => a + b, 0)
  console.log(`\nTabelas na cópia: ${naCopia.size}. Linhas: ${linhas.toLocaleString('pt-BR')}. Tabelas com diferença: ${dif.length}`)
  for (const [t, n] of dif.slice(0, 20)) console.log(`   ${t}: cópia ${n}, projeto novo ${entrou.get(t) ?? 'não existe'}`)
  console.log(`Usuários de login: ${sql('select count(*) from auth.users')}. Pastas de arquivos: ${sql('select count(*) from storage.buckets')}.`)
  if (problemas.length) { console.log(`\nAvisos (${problemas.length}):`); for (const x of [...new Set(problemas)].slice(0, 40)) console.log('   ' + x.slice(0, 260)) }
  console.log(dif.length ? '\nRESULTADO: FALTOU COISA' : problemas.length ? '\nRESULTADO: TODAS AS LINHAS CONFEREM, MAS HÁ AVISOS PARA VER' : '\nRESULTADO: BANCO REMONTADO, TODAS AS LINHAS CONFEREM')
  process.exit(dif.length ? 1 : 0)
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error('ERRO ' + e.message); process.exit(1) })
