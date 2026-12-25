#!/usr/bin/env node
// Pergunta as senhas no próprio computador e grava ~/.atlas-backup.env só para este usuário. Quem digita é o dono do Atlas.
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { createInterface } from 'node:readline'
import { lerConfig, semRepetir } from './backup.mjs'

const opcao = n => process.argv.find(x => x.startsWith(n + '='))?.slice(n.length + 1)
// --arquivo=... usa outra configuração; --so=DB_SENHA pergunta só esse item.
const arq = opcao('--arquivo') || join(homedir(), '.atlas-backup.env'), atual = existsSync(arq) ? lerConfig(readFileSync(arq, 'utf8')) : {}
const PERGUNTAS = [
  ['DESTINO', 'Pasta do backup'],
  ['DB_HOST', 'Endereço do banco (Supabase › Connect › Session pooler › host)'],
  ['DB_USER', 'Usuário do banco (na mesma tela)'],
  ['DB_SENHA', 'Senha do banco', true],
  ['SUPABASE_URL', 'Endereço do projeto Supabase (https://...)'],
  ['SUPABASE_SECRET_KEY', 'Chave secreta do Supabase (Settings › API Keys)', true],
  ['REPOSITORIO', 'Endereço do código no GitHub'],
]
const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true })
let esconder = false; const escrever = rl._writeToOutput.bind(rl)
rl._writeToOutput = t => { if (!esconder) escrever(t) }
// O texto da pergunta sai antes de esconder; depois disso nada do que for digitado aparece.
const perguntar = (texto, secreto) => new Promise(ok => {
  rl.question(texto + ': ', r => {
    esconder = false
    const v = secreto ? semRepetir(r.trim()) : r.trim()
    if (secreto) process.stdout.write(`\n   Recebida: ${v.length} caracteres${v === r.trim() ? '' : ', colada mais de uma vez; ficou só uma'}.\n\n`)
    ok(v)
  })
  esconder = Boolean(secreto)
})
const recusar = { SUPABASE_SECRET_KEY: v => /^(sb_secret_|eyJ)/.test(v) ? '' : 'Esta não é a chave secreta. Ela começa com sb_secret_.', DB_SENHA: v => /^sb_(secret|publishable)_/.test(v) ? 'Esta é uma chave. Aqui vai a senha do banco.' : '' }
const c = { DB_PORT: '5432', MANTER_DIAS: '30', ...atual }
// --senhas: pergunta só as senhas; o restante já precisa estar no arquivo.
const soSenhas = process.argv.includes('--senhas')
for (const [k, texto, secreto] of PERGUNTAS) {
  if (opcao('--so') && opcao('--so') !== k) continue
  if (soSenhas && !secreto && atual[k]) continue
  const padrao = atual[k] ? (secreto ? ' [Enter mantém a que já está]' : ` [${atual[k]}]`) : ''
  while (true) { const r = await perguntar(texto + padrao, secreto) || atual[k]; const motivo = r && recusar[k]?.(r); if (motivo) { console.log('   ' + motivo); continue }; if (r) { c[k] = r; break } }
}
rl.close()
if (c.DESTINO && arq.startsWith(resolve(c.DESTINO) + sep)) throw new Error('A pasta de backup não pode conter o arquivo de senhas.')
writeFileSync(arq, Object.entries(c).map(([k, v]) => `${k}="${v}"`).join('\n') + '\n', { mode: 0o600 }); chmodSync(arq, 0o600)
console.log('Guardado neste computador, fora do OneDrive. Agora rode o backup.')
