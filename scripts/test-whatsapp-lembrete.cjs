// Aviso no celular quando o Atlas manda mensagem no WhatsApp particular (Postgres em memória, dados fictícios).
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), ts = require('typescript')
require.extensions['.ts'] = (m, a) => m._compile(ts.transpileModule(fs.readFileSync(a, 'utf8'), { compilerOptions: { module: 1, target: 9, esModuleInterop: true } }).outputText, a)
const mig = fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261229170000_whatsapp_lembrete_celular_v1.sql'), 'utf8')
;(async () => {
  const banco = await require('../lib/testador/bancoPostgres.ts').criarBancoPostgres([mig, mig]), sql = async t => { const r = await banco.sql(t); return Array.isArray(r) ? r : r.rows }
  await sql('drop trigger if exists zz_lembrete_whatsapp on public.whatsapp_envios'); await sql('set session_replication_role=replica')
  const E = '11111111-1111-4111-8111-111111111111', U = '22222222-2222-4222-8222-222222222222', V = '33333333-3333-4333-8333-333333333333', C = '44444444-4444-4444-8444-444444444444'
  await sql(`insert into public.empresas(id,nome,slug) values('${E}','Modelo','modelo')`)
  await sql(`insert into public.usuarios(id,empresa_id,nome,email,role) values('${U}','${E}','Ana','a@x.co','funcionario'),('${V}','${E}','Bia','b@x.co','funcionario')`)
  await sql(`insert into public.whatsapp_pessoas(usuario_id,empresa_id,telefone,confirmado_em) values('${V}','${E}','5517999990000',now())`)
  await sql('set session_replication_role=origin'); await sql(mig.slice(mig.indexOf('create or replace trigger')))
  const novo = async (origem, tel, u, tipo, texto) => { await sql('set session_replication_role=replica'); const r = await sql(`insert into public.whatsapp_envios(empresa_id,canal_envio_id,origem,telefone,usuario_id,tipo,texto) values('${E}','${C}','${origem}','${tel}',${u ? `'${u}'` : 'null'},'${tipo}','${texto}') returning id`); await sql('set session_replication_role=origin'); return r[0].id }
  const envia = id => sql(`update public.whatsapp_envios set status='enviado' where id='${id}'`), avisos = () => sql('select * from public.notificacoes order by created_at')
  const a = await novo('relatorio', '5517999990001', U, 'text', '*RH* · com prazo'); assert.equal((await avisos()).length, 0, 'só avisa depois de enviado')
  await envia(a); await envia(a); let n = await avisos(); assert.equal(n.length, 1); assert.deepEqual([n[0].usuario_id, n[0].mensagem, n[0].push_status], [U, 'RH · com prazo', 'pendente'])
  await envia(await novo('relatorio', '5517999990001', U, 'document', '')); assert.equal((await avisos()).length, 1, 'envios seguidos tocam uma vez')
  await envia(await novo('relatorio', '5517999990000', null, 'document', '')); n = await avisos(); assert.equal(n.length, 2, 'acha a pessoa pelo número confirmado'); assert.ok(n.some(x => x.usuario_id === V && /PDF/.test(x.mensagem)))
  await envia(await novo('relatorio', '5511999990009', null, 'text', 'oi')); assert.equal((await avisos()).length, 2, 'número de fora não avisa ninguém')
  await sql("update public.notificacoes set created_at = now() - interval '10 minutes'"); await envia(await novo('chat', '5517999990001', U, 'text', 'oi')); assert.equal((await avisos()).length, 2, 'chat já toca sozinho')
  await sql('alter table public.notificacoes rename to notificacoes_x'); const z = await novo('aviso', '5517999990001', U, 'text', 'oi'); await envia(z); assert.equal((await sql(`select status from public.whatsapp_envios where id='${z}'`))[0].status, 'enviado', 'falha no aviso não desfaz o envio')
  await banco.fechar(); console.log('PASS: aviso no celular quando chega WhatsApp do Atlas')
})().catch(e => { console.error(e); process.exitCode = 1 })
