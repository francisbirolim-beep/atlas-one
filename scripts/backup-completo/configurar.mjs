#!/usr/bin/env node
// Pergunta as senhas no próprio computador e grava ~/.atlas-backup.env só para este usuário. Quem digita é o dono do Atlas.
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { createInterface } from 'node:readline'
import { lerConfig } from './backup.mjs'

const arq = join(homedir(), '.atlas-backup.env'), atual = existsSync(arq) ? lerConfig(readFileSync(arq, 'utf8')) : {}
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
const perguntar = (texto, secreto) => new Promise(ok => {
  process.stdout.write(texto + ': '); esconder = Boolean(secreto)
  rl.question('', r => { esconder = false; if (secreto) process.stdout.write('\n'); ok(r.trim()) })
})
const c = { DB_PORT: '5432', MANTER_DIAS: '30', ...atual }
// --senhas: pergunta só as senhas; o restante já precisa estar no arquivo.
const soSenhas = process.argv.includes('--senhas')
for (const [k, texto, secreto] of PERGUNTAS) {
  if (soSenhas && !secreto && atual[k]) continue
  const padrao = atual[k] ? (secreto ? ' [Enter mantém a que já está]' : ` [${atual[k]}]`) : ''
  while (true) { const r = await perguntar(texto + padrao, secreto) || atual[k]; if (r) { c[k] = r; break } }
}
rl.close()
if (arq.startsWith(resolve(c.DESTINO) + sep)) throw new Error('A pasta de backup não pode conter o arquivo de senhas.')
writeFileSync(arq, Object.entries(c).map(([k, v]) => `${k}="${v}"`).join('\n') + '\n', { mode: 0o600 }); chmodSync(arq, 0o600)
console.log('Guardado neste computador, fora do OneDrive. Agora rode o backup.')
