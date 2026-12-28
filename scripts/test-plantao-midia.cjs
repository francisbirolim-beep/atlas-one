// Plantão com arquivos, sobre a cópia vazia do banco: cliente → particular → cliente.
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
require.extensions['.ts'] = (m, arq) => m._compile(ts.transpileModule(fs.readFileSync(arq, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, arq)
const u = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0'), E = u(1), EU = '5517922220011', CLI = '5517911110001'
;(async () => {
  const b = await require('../lib/testador/bancoPostgres.ts').criarBancoPostgres([
    'create schema if not exists storage; create table if not exists storage.objects(id uuid default gen_random_uuid(), bucket_id text, name text, metadata jsonb, created_at timestamptz default now())',
    // A cópia pode ser anterior à migration do almoço.
    fs.readFileSync('supabase/migrations/20261227120000_plantao_almoco_v1.sql', 'utf8'), fs.readFileSync('supabase/migrations/20261227150000_plantao_midia_v1.sql', 'utf8')])
  const sql = b.sql
  await sql('set session_replication_role=replica')
  for (const s of [`insert into empresas(id,nome,slug) values('${E}','E','e')`, `insert into auth.users(id) values('${u(11)}')`, `insert into usuarios(id,nome,email,role,empresa_id) values('${u(11)}','Dono','d@x.invalid','master','${E}')`,
    `insert into atendimento_whatsapp_canais(id,empresa_id,nome,principal,ativo,gateway_status,horario_atendimento_ativo,horario_semanal) values('${u(31)}','${E}','P',true,true,'connected',true,'{}')`,
    `insert into whatsapp_pessoas(usuario_id,empresa_id,telefone,confirmado_em,receber_plantao) values('${u(11)}','${E}','${EU}',now(),true)`,
    `insert into atendimento_conversas(id,empresa_id,canal,telefone,contato_nome,status,responsavel_id,whatsapp_canal_id,whatsapp_chat_tipo) values('${u(51)}','${E}','whatsapp','${CLI}','Cliente A','aguardando','${u(11)}','${u(31)}','contato')`]) await sql(s)
  await sql('set session_replication_role=origin')
  let n = 100
  const chega = (tipo, texto, mime, arq) => sql(`insert into atendimento_mensagens(id,empresa_id,conversa_id,direcao,tipo,texto,media_url,mime_type,payload,created_at) values('${u(++n)}','${E}','${u(51)}','entrada','${tipo}','${texto}',${arq ? `'${arq}'` : 'null'},${mime ? `'${mime}'` : 'null'},'{"fileName":"arq"}',now()+interval '${n} milliseconds')`)
  const avisar = async () => Number((await sql(`select atlas_plantao_avisar('${E}','${u(31)}','${u(11)}') r`))[0].r)
  const prox = async () => (await sql(`select atlas_envio_proximo('${E}','${u(31)}') r`))[0].r
  const conf = (id, ok, w) => sql(`select atlas_envio_confirmar('${E}','${u(31)}','${id}',${ok},'${w}',${ok ? 'null' : "'falhou'"})`)
  const zap = async (id, tipo, texto, cit) => (await sql(`select atlas_zap_principal('${E}','${u(31)}','${EU}','${EU}@s.whatsapp.net','${id}','${tipo}','${texto}','${cit}') r`))[0].r

  await chega('texto', 'Bom dia'); await chega('imagem', '📷 Imagem', 'image/jpeg', 'a/foto.jpg'); await chega('imagem', 'Quero igual', 'image/png', 'a/f2.png'); await chega('audio', '🎤 Áudio', 'audio/ogg', 'a/v.ogg')
  await chega('video', '🎥 Vídeo', 'video/mp4', 'a/v.mp4'); await chega('documento', 'planta.pdf', 'application/pdf', 'a/p.pdf'); await chega('imagem', '🖼️ Figurinha', 'image/webp', 'a/s.webp'); await chega('imagem', '📷 Imagem', 'image/jpeg')
  assert.equal(await avisar(), 8); assert.equal(await avisar(), 0, 'um aviso por mensagem')
  const saiu = []; for (let x; (x = await prox());) { saiu.push(x); await conf(x.id, true, 'P' + saiu.length) }
  assert.deepEqual(saiu.map(x => x.tipo), ['text', 'image', 'image', 'text', 'audio', 'video', 'document', 'text', 'text'], 'na ordem, com o nome antes do áudio')
  assert.ok(saiu.every(x => x.telefone === EU)); assert.equal(saiu[1].payload.mediaPath, 'a/foto.jpg'); assert.match(saiu[1].texto, /^\*Cliente A\* \(5517911110001\) enviou uma foto\.\n\n_Use/); assert.match(saiu[2].texto, /Quero igual/); assert.match(saiu[3].texto, /áudio, logo abaixo/); assert.equal(saiu[4].payload.ptt, true)
  assert.match(saiu[0].texto, /escreveu para a empresa:\nBom dia\n\n/); assert.match(saiu[6].texto, /planta\.pdf/); assert.doesNotMatch(saiu[7].texto, /abra no Atlas/); assert.match(saiu[8].texto, /abra no Atlas/, 'arquivo que não foi guardado')

  // Arquivo que não passa vira aviso em texto, uma vez.
  await chega('imagem', '📷 Imagem', 'image/jpeg', 'a/x.jpg'); await avisar(); const f = await prox(); await conf(f.id, false, ''); const g = await prox(); assert.equal(g.tipo, 'text'); assert.match(g.texto, /não consegui trazer/); await conf(g.id, false, ''); assert.equal(await prox(), null, 'sem laço')

  // Resposta do particular.
  const guarda = (id, nome, mime) => sql(`insert into storage.objects(bucket_id,name,metadata) values('whatsapp-midia','${E}/entrada/'||to_char(now() at time zone 'utc','YYYY-MM')||'/${id}/${u(9)}-${nome}','{"mimetype":"${mime}","size":10}')`)
  const fila = async () => (await sql(`select f.tipo,f.texto,f.telefone,f.payload,m.tipo mt,m.texto mtx,m.media_url from atendimento_fila_saida f join atendimento_mensagens m on m.id=f.mensagem_id order by f.created_at desc limit 1`))[0]
  assert.equal(await zap('R1', 'text', 'Bonita', 'P2'), 'respondida', 'texto citando a foto'); assert.equal((await fila()).texto, 'Dono diz:\nBonita')
  await guarda('R2', 'foto.jpg', 'image/jpeg'); assert.equal(await zap('R2', 'image', '📷 Imagem', 'P2'), 'respondida')
  let q = await fila(); assert.equal(q.tipo, 'image'); assert.equal(q.texto, null); assert.equal(q.telefone, CLI); assert.equal(q.mt, 'imagem'); assert.equal(q.payload.mediaPath, q.media_url); assert.equal(q.payload.fileName, 'foto.jpg')
  await guarda('R3', 'v.ogg', 'audio/ogg'); assert.equal(await zap('R3', 'audio', '🎤 Áudio', 'P5'), 'respondida', 'áudio citando o áudio'); q = await fila(); assert.equal(q.tipo, 'audio'); assert.equal(q.payload.ptt, true)
  await guarda('R4', 'orc.pdf', 'application/pdf'); assert.equal(await zap('R4', 'document', 'orcamento.pdf', 'P4'), 'respondida'); q = await fila(); assert.equal(q.tipo, 'document'); assert.equal(q.payload.fileName, 'orcamento.pdf')
  await guarda('R5', 'f.jpg', 'image/jpeg'); await zap('R5', 'image', 'Esse modelo', 'P2'); assert.equal((await fila()).texto, 'Dono diz:\nEsse modelo')
  assert.equal(await zap('R5', 'image', 'Esse modelo', 'P2'), 'duplicada'); const antes = (await sql('select count(*)::int n from atendimento_fila_saida'))[0].n
  assert.equal(await zap('R6', 'image', '📷 Imagem', 'P2'), 'aviso', 'arquivo não chegou'); assert.equal(await zap('R7', 'sticker', 'x', 'P2'), 'aviso'); await guarda('R8', 'f.jpg', 'image/jpeg'); assert.equal(await zap('R8', 'image', '📷 Imagem', ''), 'aviso', 'sem Responder não vai a ninguém')
  assert.equal((await sql('select count(*)::int n from atendimento_fila_saida'))[0].n, antes)
  await b.fechar(); console.log('Plantão com arquivos: ok')
})().catch(e => { console.error(e); process.exitCode = 1 })
