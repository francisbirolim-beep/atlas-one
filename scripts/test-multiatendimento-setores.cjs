// Setores, contato que cai direto com a pessoa certa e aviso no particular de quem demora. Cópia vazia do banco; nada é enviado.
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
require.extensions['.ts'] = (m, arq) => m._compile(ts.transpileModule(fs.readFileSync(arq, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, arq)
const u = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0'), E = u(1), ZAP = '5517922220011', FORN = '5517911110001', [MASTER, G, K] = [u(10), u(11), u(12)]
const mig = n => fs.readFileSync('supabase/migrations/' + n, 'utf8'), W = require('../lib/whatsappAutomacao.ts')

// Almoço e espera
const f = [{ inicio: '08:00', fim: '12:00' }, { inicio: '13:00', fim: '18:00' }], H = { seg: f, ter: [f[0]], dom: [] }, em = s => new Date(s + '-03:00')
assert.equal(W.noIntervalo(H, em('2027-01-11T12:30:00')), true); assert.equal(W.noIntervalo(H, em('2027-01-11T11:30:00')), false); assert.equal(W.noIntervalo(H, em('2027-01-11T18:30:00')), false); assert.equal(W.noIntervalo(H, em('2027-01-11T07:30:00')), false)
assert.equal(W.noIntervalo(H, em('2027-01-12T12:30:00')), false, 'dia que não abre à tarde não é almoço'); assert.equal(W.noIntervalo(H, em('2027-01-10T12:30:00')), false); assert.equal(W.noIntervalo(null, em('2027-01-11T12:30:00')), false)
assert.equal(W.minutosEsperando(0, 30 * 60000, 4), 4, 'mensagem da madrugada conta da abertura'); assert.equal(W.minutosEsperando(0, 3 * 60000, 200), 3); assert.equal(W.minutosEsperando(0, 3 * 60000, null), 3)

;(async () => {
  const nova = mig('20261229020000_whatsapp_setores_particular_v1.sql')
  const b = await require('../lib/testador/bancoPostgres.ts').criarBancoPostgres([
    'create schema if not exists storage; create table if not exists storage.objects(id uuid default gen_random_uuid(), bucket_id text, name text, metadata jsonb, created_at timestamptz default now())',
    mig('20261227120000_plantao_almoco_v1.sql'), mig('20261227150000_plantao_midia_v1.sql'), nova, nova]), sql = b.sql // duas vezes: pode repetir sem erro
  const um = async s => (await sql(s))[0]
  await sql('set session_replication_role=replica')
  for (const s of [`insert into empresas(id,nome,slug) values('${E}','E','e')`, ...[[MASTER, 'Dono', 'master'], [G, 'Compras', 'funcionario'], [K, 'Recepção', 'funcionario']].flatMap(([i, n, r]) => [`insert into auth.users(id) values('${i}')`, `insert into usuarios(id,nome,email,role,empresa_id) values('${i}','${n}','${i}@x.invalid','${r}','${E}')`]),
    `insert into atendimento_whatsapp_canais(id,empresa_id,nome,principal,ativo,gateway_status,horario_atendimento_ativo,horario_semanal) values('${u(31)}','${E}','P',true,true,'connected',false,'{}')`,
    `insert into whatsapp_pessoas(usuario_id,empresa_id,telefone,confirmado_em) values('${G}','${E}','${ZAP}',now())`,
    `insert into atendimento_conversas(id,empresa_id,canal,telefone,contato_nome,status,responsavel_id,responsavel_nome,whatsapp_canal_id,whatsapp_chat_tipo,ultima_mensagem_em) values('${u(51)}','${E}','whatsapp','${FORN}','Perfil','finalizado','${K}','Recepção','${u(31)}','contato',now())`]) await sql(s)
  await sql('set session_replication_role=origin')
  const conversa = () => um(`select * from atendimento_conversas where id='${u(51)}'`)
  // O que o recebimento faz hoje: volta para aguardando mantendo o responsável e o nome do perfil.
  const chegou = async () => { const c = await conversa(); await sql(`update atendimento_conversas set status='aguardando', contato_nome='Perfil', responsavel_id='${c.responsavel_id}', responsavel_nome='${c.responsavel_nome}' where id='${u(51)}'`)
    await sql(`update atendimento_conversas set status='aguardando', nao_lidas=nao_lidas+1, ultima_mensagem_em=clock_timestamp(), ultima_entrada_em=clock_timestamp() where id='${u(51)}'`); return conversa() }

  let c = await chegou(); assert.equal(c.responsavel_id, K, 'sem pessoa fixa nada muda'); assert.equal(c.contato_nome, 'Perfil')
  await sql(`update atendimento_conversas set status='finalizado', contato_tipo='fornecedor', contato_nome_salvo='Vidros Modelo · Ana', atende_sempre_id='${G}' where id='${u(51)}'`)
  assert.equal((await conversa()).responsavel_id, K, 'cadastrar não muda quem está com a conversa')
  c = await chegou(); assert.equal(c.responsavel_id, G, 'conversa nova cai direto'); assert.equal(c.responsavel_nome, 'Compras'); assert.equal(c.contato_nome, 'Vidros Modelo · Ana', 'o nome salvo fica')
  await sql(`update atendimento_conversas set responsavel_id='${K}', responsavel_nome='Recepção', status='aguardando' where id='${u(51)}'`); assert.equal((await conversa()).responsavel_id, K, 'transferir para outra pessoa vale')
  c = await chegou(); assert.equal(c.responsavel_id, K, 'no meio do assunto fica com quem está')
  await sql(`update atendimento_conversas set ultima_mensagem_em=now()-interval '13 hours' where id='${u(51)}'`); await sql(`update atendimento_conversas set nao_lidas=0 where id='${u(51)}'`); assert.equal((await conversa()).responsavel_id, K, 'só abrir ou marcar como lida não muda')
  c = await chegou(); assert.equal(c.responsavel_id, G, 'parada há mais de 12 h: volta para quem atende sempre')
  await sql(`update atendimento_conversas set ultima_mensagem_em=now()-interval '2 days' where id='${u(51)}'`); await sql(`update atendimento_conversas set responsavel_id='${K}', status='aguardando' where id='${u(51)}'`); assert.equal((await conversa()).responsavel_id, K, 'transferência de conversa antiga também vale')
  await sql(`update atendimento_conversas set responsavel_id='${G}', responsavel_nome='Compras', ultima_mensagem_em=now() where id='${u(51)}'`)

  // Aviso no particular
  let n = 100; const chega = t => sql(`insert into atendimento_mensagens(id,empresa_id,conversa_id,direcao,tipo,texto,payload,created_at) values('${u(++n)}','${E}','${u(51)}','entrada','texto','${t}','{}',now()+interval '${n} milliseconds')`)
  const avisar = async (ids = [u(51)]) => Number((await um(`select atlas_avisar_particular('${E}','${u(31)}','${G}',${ids ? `'{${ids.join(',')}}'` : 'null'}::uuid[]) r`)).r)
  const zap = async (id, texto, cit) => (await um(`select atlas_zap_principal('${E}','${u(31)}','${ZAP}','${ZAP}@s.whatsapp.net','${id}','text','${texto}','${cit}') r`)).r
  await chega('Chegou o vidro'); assert.equal(await avisar(), 0, 'sem a pessoa ligar, não recebe')
  await assert.rejects(sql(`insert into whatsapp_pessoas(usuario_id,empresa_id,receber_demora) values('${K}','${E}',true)`), /demora_chk/, 'só com o número confirmado')
  await sql(`update whatsapp_pessoas set receber_demora=true where usuario_id='${G}'`)
  assert.equal(await avisar(null), 0, 'quem não é do plantão não recebe o plantão'); assert.equal(await avisar([u(99)]), 0); assert.equal(await avisar(), 1); assert.equal(await avisar(), 0, 'um aviso por mensagem')
  const e = (await um(`select atlas_envio_proximo('${E}','${u(31)}') r`)).r; assert.equal(e.telefone, ZAP); assert.match(e.texto, /Vidros Modelo · Ana[^]*Chegou o vidro/); await sql(`select atlas_envio_confirmar('${E}','${u(31)}','${e.id}',true,'P1',null)`)
  assert.equal(await zap('R0', 'Oi', ''), 'aviso', 'sem Responder não vai a ninguém, nem com a empresa aberta')
  assert.equal(await zap('R1', 'Pode entregar', 'P1'), 'respondida'); const q = await um('select telefone,texto from atendimento_fila_saida'); assert.deepEqual([q.telefone, q.texto], [FORN, 'Compras diz:\nPode entregar'])
  await chega('Outra'); await sql(`update whatsapp_pessoas set receber_demora=false where usuario_id='${G}'`); assert.equal(await avisar(), 0, 'desligou, parou'); assert.equal(await zap('R2', 'Oi', 'P1'), null, 'desligado: segue como mensagem comum')

  // Busca nas mensagens
  await chega('Orçamento da porta pivotante em São José'); const busca = t => sql(`select * from atlas_atendimento_buscar('${E}','${t}')`)
  assert.equal((await busca('ORCAMENTO sao jose'))[0].conversa_id, u(51), 'sem acento e fora de ordem'); assert.match((await busca('pivotante'))[0].trecho, /pivotante/); assert.equal((await busca('janela')).length, 0); assert.equal((await busca('100%')).length, 0); assert.equal((await busca('  ')).length, 0)
  assert.equal((await sql(`select * from atlas_atendimento_buscar('${u(2)}','pivotante')`)).length, 0, 'outra empresa não acha')

  for (const r of ['anon', 'authenticated']) assert.equal((await um(`select has_table_privilege('${r}','public.atendimento_setores','select') or has_function_privilege('${r}','public.atlas_avisar_particular(uuid,uuid,uuid,uuid[])','execute') p`)).p, false, r)
  await b.fechar(); console.log('Setores, pessoa fixa e aviso no particular: ok')
})().catch(e => { console.error(e); process.exitCode = 1 })
