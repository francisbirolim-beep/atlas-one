// Vigia de leis: leitura das páginas, classificação, respostas pela base e conta da empresa completa.
const assert = require('node:assert/strict'), fs = require('node:fs'), ts = require('typescript')
require.extensions['.ts'] = (m, a) => m._compile(ts.transpileModule(fs.readFileSync(a, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText, a)
const F = require('../lib/vigia/fontes.ts'), B = require('../lib/vigia/base.ts'), T = require('../lib/tributario/motor.ts')
const c = (t, a = 'tributario') => F.classificar(t, a)
// Títulos reais publicados em novembro e dezembro de 2026.
for (const [t, a, n] of [
  ['Receita Federal e Comitê Gestor ampliam prazo para pagar CBS e IBS de janeiro a outubro de 2027', 'tributario', 'urgente'],
  ['Prazo para cancelamento das opções pelo Simples Nacional e pelo regime regular do IBS e da CBS termina em 20 de dezembro', 'tributario', 'urgente'],
  ['Comitê Gestor do IBS, Ministério da Fazenda e AGU preparam acordo para adiamento da Reforma Tributária', 'tributario', 'urgente'],
  ['Fim da escala 6x1: empregadores devem informar as mudanças nas jornadas de trabalho no eSocial até 15 de janeiro', 'rh', 'urgente'],
  ['Receita Federal divulga documentação da nova API do PGDAS-D.', 'tributario', 'info'],
]) { const r = c(t, a); assert.ok(r, t); assert.equal(r.nivel, n, t); assert.ok(r.areas.includes(a), t) }
for (const t of ['Receita Federal retém 31 quilos de cocaína em Santa Catarina', 'Receita Federal abre consulta ao lote residual de restituição do IRPF 2026 nesta terça-feira (22)', 'Fim da escala 6x1: empregador doméstico precisa atualizar o contrato de todos os empregados no eSocial',
  'Programa Conheça Nossa Aduana recebe estudantes da Faculdade Asces de Caruaru no Porto de Suape', 'Comitê Gestor do IBS publica portaria e instala Comissão de Ética formada por Conselheiros e Servidores', 'Parada do eSocial em 31/07/2026, 19h: manutenção programada para implantação do CNPJ alfanumérico']) assert.equal(c(t), null, t)
assert.deepEqual(c('Prazo para opção pelo Simples Nacional termina hoje').regimes, ['simples', 'hibrido'])
const receita = F.FONTES_VIGIA[0], u = receita.url + '/2026/dezembro/'
const html = `<nav><a href="${receita.url}">Todas as notícias da Receita Federal</a></nav><li><a href="${u}simples-nacional-prazo"><img></a><h2><a href="${u}simples-nacional-prazo">Simples Nacional 2027: prazo termina em 20 de dezembro</a></h2><span>16/12/2026</span></li><li><h2><a href="/receitafederal/pt-br/assuntos/noticias/2026/dezembro/saldos-pis-cofins">Receita regulamenta saldos de PIS e Cofins com a&nbsp;CBS</a></h2><span>14/12/2026</span></li>`
const p = F.extrairPublicacoes(html, receita)
assert.deepEqual(p.map(x => x.publicado_em), ['2026-12-16', '2026-12-14']); assert.match(p[1].url, /^https:\/\/www\.gov\.br\/.*saldos-pis-cofins$/)
const real = B.responderPelaBase('E se eu tivesse no lucro real, o que mudaria?')
assert.deepEqual(real.regimes, ['real']); assert.ok(real.itens.some(i => i.id === 'folha-fora-simples') && !real.itens.some(i => i.id === 'caixa'))
assert.ok(B.responderPelaBase('O que muda no RH?').itens.every(i => i.area === 'rh'))
assert.equal(B.responderPelaBase('Posso abater o frete da obra?'), null)
for (const i of B.O_QUE_MUDA) assert.ok(/^https:\/\//.test(i.url) && i.fazer && i.regimes.length, i.id)
for (const c of B.CLAUSULAS) assert.ok(/^https:\/\//.test(c.url) && c.cuidado && c.porque, c.id)
// Empresa completa
const pr = { ...T.PREMISSAS_PADRAO, rbt12: 1200000, folhaMes: 12000, proLaboreMes: 3000 }, d = { receita: 100000, cmv: 40000, despesasOp: 15000, despesasFin: 0, tributosPagos: 0 }
const e = T.empresaCompleta(pr, d)
assert.equal(e[0].pessoal, 17400) // 12.000 x 13,3333/12 x 1,08 + 3.000
assert.equal(e[0].lucro, 100000 - 40000 - 15000 - 17400 - 9325)
assert.equal(e[0].encargosExtras, 0); assert.ok(e[2].encargosExtras > 0 && e[2].encargosExtras === e[3].encargosExtras)
for (const x of e) assert.ok(Math.abs(x.receita - x.compras - x.despesas - x.pessoal - x.encargosExtras - x.contador - x.impostos - x.lucro) < 0.03, x.regime)
assert.equal(T.empresaCompleta({ ...pr, folhaNasDespesas: 1 }, d)[0].pessoal, 0)
assert.equal(T.anoRegra('2027-02'), 2026); assert.equal(T.anoRegra('2027-03'), 2027)
console.log('OK: vigia de leis e empresa completa')
// Avisos no WhatsApp: urgente na hora, importante no resumo do dia, simples só na tela.
{
  const A = require('../lib/vigia/avisos.ts'), PF = require('../lib/vigia/perfil.ts'), pf = PF.PERFIL_PADRAO, al = (id, nivel, created_at) => ({ id, nivel, created_at, titulo: 'T' + id, url: 'https://x/' + id, fonte: 'F', areas: ['tributario', 'rh'] })
  const c = A.lerConfigAvisos(JSON.stringify({ ativo: true, usuarioId: 'u', desde: '2027-01-05T12:00:00Z', hora: 18 }))
  const l = [al('velho', 'urgente', '2027-01-05T11:00:00Z'), al('u', 'urgente', '2027-01-05T13:00:00Z'), al('i', 'atencao', '2027-01-05T13:00:00Z'), al('s', 'info', '2027-01-05T13:00:00Z')], ids = x => x.map(a => a.id)
  let r = A.escolherAvisos(c, l, pf, new Date('2027-01-05T16:20:00Z')); assert.deepEqual([ids(r.urgentes), ids(r.resumo)], [['u'], []])
  r = A.escolherAvisos(c, l, pf, new Date('2027-01-05T21:20:00Z')); assert.deepEqual(ids(r.resumo), ['i'])
  assert.deepEqual(A.escolherAvisos({ ...c, ativo: false }, l, pf, new Date()), { urgentes: [], resumo: [], noticias: [] })
  for (const ruim of [null, '', '{', '{"ativo":true}', '{"ativo":true,"usuarioId":"u","desde":"x"}']) assert.equal(A.lerConfigAvisos(ruim).ativo, false)
  // Títulos reais: o que não é da empresa não vira aviso, e o motivo aparece.
  const an = (titulo, extra = {}, p = {}) => { const k = F.classificar(titulo, 'tributario') || { areas: ['tributario'], regimes: ['simples', 'hibrido', 'presumido', 'real'] }; return PF.analisar({ titulo, ...k, ...extra }, { ...pf, uf: 'SP', ...p }) }
  for (const [t, e, p] of [
    ['Receita Federal orienta empresas exportadoras sobre habilitação para suspensão do IBS e da CBS', 'nao_afeta'], ['Receita Federal orienta empresas exportadoras sobre habilitação para suspensão do IBS e da CBS', 'conferir', { exporta: true }],
    ['Orientação para os MEI desenquadrados por excesso de receita bruta em 2026', 'nao_afeta'], ['Receita Federal divulga documentação da nova API do PGDAS-D.', 'nao_afeta'],
    ['MTE e DIEESE premiam pesquisas sobre o salário mínimo e lançam edição especial de revista científica', 'nao_afeta'], ['Codefat ratifica duas parcelas adicionais do seguro-desemprego em Tupanciretã (RS)', 'nao_afeta'],
    ['Lucro presumido: novo prazo da ECF', 'nao_afeta'], ['Lucro presumido: novo prazo', 'afeta', { regime: 'presumido' }],
    ['Receita Federal e Comitê Gestor ampliam prazo para pagar CBS e IBS de janeiro a outubro de 2027', 'conferir'], ['Receita Federal e Comitê Gestor ampliam prazo para pagar CBS e IBS de janeiro a outubro de 2027', 'afeta', { regime: 'real' }],
    ['Prazo para cancelamento das opções pelo Simples Nacional termina em 20 de dezembro', 'afeta'], ['Nova regra de IPI para esquadrias de alumínio', 'afeta', { ramo: 'Esquadrias de alumínio' }],
    ['Fim da escala 6x1: empregadores devem informar as mudanças nas jornadas de trabalho no eSocial até 15 de janeiro', 'afeta'], ['Fim da escala 6x1: empregadores devem informar as mudanças nas jornadas de trabalho no eSocial até 15 de janeiro', 'nao_afeta', { funcionarios: false }],
  ]) assert.equal(an(t, {}, p).efeito, e, t + JSON.stringify(an(t, {}, p)))
  assert.deepEqual(PF.lerPerfil('{', 'real').regime, 'real'); assert.deepEqual(PF.lerPerfil({ uf: 'xx', regime: 'z' }), pf)
  const exp = { ...al('e', 'urgente', '2027-01-05T13:00:00Z'), titulo: 'Empresas exportadoras: prazo da CBS' }; assert.deepEqual(A.escolherAvisos(c, [exp], pf, new Date('2027-01-05T22:00:00Z')).urgentes, [])
  r = A.escolherAvisos(c, [exp, ...l], pf, new Date('2027-01-05T22:00:00Z')); assert.deepEqual(ids(r.noticias), ['e', 's'], 'o que não afeta e o que é só para saber'); assert.deepEqual(A.escolherAvisos(c, [exp], pf, new Date('2027-01-09T22:00:00Z')).noticias, [], 'notícia velha não chega')
  const html = '<nav><p>A partir de 1º de janeiro este menu não pode aparecer na lista de pontos.</p></nav><main><p>A Receita Federal publicou hoje uma nota sobre o assunto para todos. A partir de 15 de janeiro de 2027, a empresa deve informar a nova jornada no eSocial. O texto agradece a participação de todos os envolvidos no trabalho.</p><ul><li>A multa pode chegar a R$ 3.000 por empregado não informado.</li></ul></main>'
  const tp = F.extrairTopicos(html); assert.equal(tp.length, 3); assert.match(tp[1], /^A partir de 15 de janeiro/); assert.match(tp[2], /multa/); assert.ok(!tp.join().includes('menu'))
  const manha = new Date('2027-01-05T13:00:00Z'), pr = { ...al('x', 'urgente', ''), titulo: 'Simples Nacional: prazo termina', analise: { efeito: 'afeta', porque: 'é do regime da empresa, Simples Nacional.' }, topicos: tp, base: F.extrairBaseLegal('<p>Conforme o art. 82 da Lei Complementar nº 214, de 16 de janeiro de 2025, e o Ato Conjunto RFB/CGIBS nº 24/2026. A LC e a Lei Complementar nº 214/2025 seguem.</p>', 1) }, tudo = [A.textoAviso('FRANCIS X', [pr], true, manha), A.textoOQueMudou([pr]), A.textoEscritorio([pr], pf), A.textoSemana('FRANCIS X', [pr, { ...exp, analise: PF.analisar(exp, pf), topicos: [] }], pf, [], manha)]
  assert.match(tudo[0], /^\*TRIBUTÁRIO E RH\* · com prazo\n\nÔ Francis, bom dia! Tudo certo aí\?[\s\S]*tem prazo[\s\S]*É do regime[\s\S]*O que mudou:\n• [\s\S]*Isso está no art\. 82 da Lei Complementar 214\/2025\./); assert.match(tudo[1], /• A partir de 15/); assert.match(tudo[2], /Simples Nacional\.[\s\S]*Isso afeta a gente\?/); assert.match(tudo[3], /tem uma que pode afetar vocês[\s\S]*Não é para vocês\*[\s\S]*exporta/)
  assert.deepEqual(A.porTopico([{ areas: ['rh'] }, { areas: ['tributario'] }, { areas: ['rh'] }]).map(([t, x]) => [t, x.length]), [['RH', 2], ['TRIBUTÁRIO', 1]]); assert.match(tudo[1], /^\*TRIBUTÁRIO E RH\* · o que mudou/); assert.ok(!/TRIBUTÁRIO/.test(tudo[2]), 'o texto do escritório vai limpo'); assert.match(tudo[3], /^\*RESUMO DA SEMANA\*[\s\S]*• \*TRIBUTÁRIO E RH\*: /)
  assert.match(A.textoSemana('', [], pf, ['eSocial'], manha), /não saiu novidade[\s\S]*eSocial/); for (const x of tudo) assert.ok(!/atlas/i.test(x), x); if (process.env.VER) console.log(tudo.join('\n-----\n'))
  assert.match(A.textoNoticias('FRANCIS', [{ ...exp, analise: PF.analisar(exp, pf), topicos: [] }], manha), /ficar por dentro[\s\S]*Não afeta vocês: é para empresa que exporta/)
  assert.deepEqual(F.extrairBaseLegal('<p>A Emenda Constitucional nº 141/2026 e o Decreto nº 12.345, de 2 de maio de 2026. Portaria sem número. Lei boa.</p>'), ['Emenda Constitucional 141/2026', 'Decreto 12.345/2026']); assert.deepEqual(F.extrairBaseLegal('<p>Nada.</p>'), [])
  // Resumo da semana: sexta às 18h; se a rotina falhar, ainda sai no sábado ou no domingo; nunca de semana anterior a ligar.
  const s6 = h => A.semanaDoResumo(c, new Date(h)); assert.equal(c.dia, 5); assert.equal(s6('2027-01-08T20:00:00Z'), null); assert.equal(s6('2027-01-08T21:30:00Z'), '2027-01-08'); assert.equal(s6('2027-01-09T13:00:00Z'), '2027-01-08'); assert.equal(s6('2027-01-11T13:00:00Z'), null)
  assert.equal(A.semanaDoResumo({ ...c, desde: '2027-01-09T12:00:00Z' }, new Date('2027-01-09T21:30:00Z')), null)
  const ag = new Date('2027-01-20T15:00:00Z')
  assert.deepEqual(A.periodoPergunta('O que mudou este mês?', ag), { nome: 'neste mês', desde: '2027-01-01', area: null })
  assert.deepEqual(A.periodoPergunta('O que mudou esta semana no RH?', ag), { nome: 'nos últimos 7 dias', desde: '2027-01-13', area: 'rh' })
  assert.equal(A.periodoPergunta('O que muda para o Simples?', ag), null); assert.equal(A.periodoPergunta('Se eu estivesse no Lucro Real, o que mudaria?', ag), null)
  const h = F.extrairPublicacoes('<a href="https://www.cgibs.gov.br/adiamento-da-reforma">Comit&ecirc; Gestor emite comunicado sobre adiamento da Reforma Tribut&aacute;ria</a>', F.FONTES_VIGIA[2])
  assert.equal(h[0].titulo, 'Comitê Gestor emite comunicado sobre adiamento da Reforma Tributária')
  console.log('OK: avisos de leis no WhatsApp')
}
// Resumo da semana no servidor: uma vez só por semana, sempre pelo número de envio, e volta atrás se a fila falhar.
;(async () => {
  const path = require('node:path'), Module = require('node:module'), antigo = Module._resolveFilename
  Module._resolveFilename = function (r, ...x) { return antigo.call(this, r.startsWith('@/') ? path.join(__dirname, '..', r.slice(2)) : r, ...x) }
  const cfg = { 'vigia_avisos:e': JSON.stringify({ ativo: true, usuarioId: 'u', desde: '2027-01-01T00:00:00Z', hora: 18, dia: 5 }), 'voz_relatorios:e': '{}' }, envios = [], audios = [], alertas = []; let filaCai = false
  const fixo = { usuarios: { nome: 'Ana', role: 'master' }, whatsapp_pessoas: { telefone: '5517999990000' }, whatsapp_envio_config: { tributario_canal_id: 'c' }, whatsapp_canais_envio: { id: 'c', numero_conectado: '5517999990000', gateway_status: 'connected', ativo: true }, vigia_rodadas: { fontes: [{ nome: 'eSocial', ok: false }] } }
  const from = t => { const f = {}; let ins, up; const q = {}; for (const k of ['select', 'is', 'in', 'neq', 'gte', 'order', 'limit', 'maybeSingle']) q[k] = () => q
    q.eq = (k, v) => (f[k] = v, q); q.in = (k, v) => (k === 'id' && (f.ids = v), q); q.insert = v => (ins = v, q); q.update = v => (up = v, q)
    q.then = (ok, no) => Promise.resolve().then(() => {
      if (t === 'configuracoes_gerais') { if (ins) { if (cfg[ins.chave] !== undefined) return { error: { code: '23505' } }; cfg[ins.chave] = ins.valor; return { data: [{}], error: null } }
        if (up) { if (cfg[f.chave] !== f.valor) return { data: [], error: null }; cfg[f.chave] = up.valor; return { data: [{}], error: null } } return { data: cfg[f.chave] === undefined ? null : { valor: cfg[f.chave] }, error: null } }
      if (t === 'whatsapp_envios') { if (filaCai) return { error: Error('x') }; envios.push(ins); return { error: null } }
      if (t === 'audios_voz') { audios.push(ins); return { error: null } }
      return { data: t === 'vigia_alertas' ? (up ? alertas.filter(a => f.ids.includes(a.id)).map(a => (alertas.splice(alertas.indexOf(a), 1), { id: a.id })) : [...alertas]) : fixo[t] || null, error: null } }).then(ok, no); return q }
  const alvo = path.join(__dirname, '../lib/supabaseAdmin.ts'); require.cache[alvo] = { id: alvo, filename: alvo, loaded: true, exports: { supabaseAdmin: { from } } }
  const S = require('../lib/vigia/avisosServidor.ts'), sexta = new Date('2027-01-08T21:20:00Z')
  filaCai = true; await assert.rejects(S.enviarAvisos('e', sexta)); filaCai = false
  assert.deepEqual(await Promise.all([S.enviarAvisos('e', sexta), S.enviarAvisos('e', sexta)]).then(x => x.sort()), [0, 1], 'duas rotinas juntas mandam uma vez'); assert.equal(await S.enviarAvisos('e', new Date('2027-01-09T21:20:00Z')), 0)
  assert.equal(envios.length, 1); assert.equal(envios[0].canal_envio_id, 'c'); assert.match(envios[0].texto, /não saiu novidade[\s\S]*eSocial/)
  assert.equal(await S.enviarAvisos('e', new Date('2027-01-15T21:20:00Z')), 1, 'na semana seguinte sai de novo')
  // Um dia inteiro (terça): notícia às 7h20, nada nas rotinas seguintes, lembrete às 16h20 e só um.
  cfg['vigia_avisos:e'] = JSON.stringify({ ativo: true, usuarioId: 'u', desde: '2027-01-01T00:00:00Z', hora: 7, dia: 5 }); envios.length = 0
  const noticia = id => ({ id, nivel: 'info', created_at: '2027-01-19T09:00:00Z', titulo: 'Lei nova do FGTS', url: 'https://x/' + id, fonte: 'Agência Brasil', areas: ['rh'] }); alertas.push(noticia('n1'), noticia('n2'))
  const dia = []; for (const h of ['10', '13', '16', '19', '21', '23']) { if (h === '13') alertas.push(noticia('n3')); dia.push(await S.enviarAvisos('e', new Date(`2027-01-19T${h}:20:00Z`))) }
  assert.deepEqual(dia, [1, 0, 0, 1, 0, 0]); assert.match(envios[0].texto, /· notícias/); assert.match(envios[1].texto, /lembrete[\s\S]*nas 2 novidades/)
  assert.equal(await S.enviarAvisos('e', new Date('2027-01-20T10:20:00Z')), 1, 'o que apareceu depois sai na manhã seguinte'); assert.equal(audios.length, 0, 'voz desligada não gera áudio')
  cfg['voz_relatorios:e'] = JSON.stringify({ ativo: true, leis: true, usuarioId: 'u', limiteUsd: 1 }); alertas.push({ ...noticia('n4'), created_at: '2027-01-21T09:00:00Z' }, { ...noticia('n5'), created_at: '2027-01-21T09:00:00Z', areas: ['tributario'] }); envios.length = 0
  assert.equal(await S.enviarAvisos('e', new Date('2027-01-21T10:20:00Z')), 2); assert.equal(envios.length, 2, 'um recado por assunto'); assert.equal(audios.length, 1, 'um áudio só'); assert.match(audios[0].roteiro, /^Ô Ana, bom dia! Separei duas notícias/)
  console.log('OK: resumo da semana e dia de notícias')
})().catch(e => { console.error(e); process.exitCode = 1 })

// Notícias da imprensa: só acontecimento de imposto ou trabalho, sempre "só para saber", recente e sem repetir a mesma notícia.
{
  const f = F.FONTES_VIGIA.find(x => x.id === 'contabeis'), agora = new Date('2026-12-30T15:00:00Z')
  const it = (n, t, d = 'Wed, 30 Dec 2026 11:00:02 -0300') => `<item><title><![CDATA[${t}]]></title><link>https://www.contabeis.com.br/noticias/${n}/${'x-' + n}/</link><description><![CDATA[<p>oi</p>]]></description><pubDate>${d}</pubDate></item>`
  const xml = `<rss><channel><title>Portal</title>${it(1, 'Lei nº 15.601 entra em vigor e fixa FGTS de 2% a 6% no contrato de primeiro emprego')}${it(2, 'ASO de retorno ao trabalho é obrigatório?')}${it(3, 'Profissões em alta em 2027: veja áreas com salários de até R$ 93,5 mil')}${it(4, 'Governo publica decreto com nova tabela de imposto', 'Mon, 21 Dec 2026 11:00:02 -0300')}${it(5, 'Nota fiscal: veja o que muda para empresas em 2027')}</channel></rss>`
  const r = F.extrairFeed(xml, f, agora)
  assert.deepEqual(r.map(x => x.url.split('/')[4]), ['1', '5']); assert.ok(r.every(x => x.nivel === 'info' && x.publicado_em === '2026-12-30')); assert.deepEqual(r[0].areas, ['rh'])
  assert.deepEqual(F.extrairFeed(xml.replaceAll('www.contabeis.com.br', 'outro.com'), f, agora), [])
  const dup = { ...r[0], fonte: 'Agência Brasil', url: 'https://agenciabrasil.ebc.com.br/a', titulo: 'Entra em vigor lei que fixa FGTS de 2% a 6% para contrato de primeiro emprego' }
  assert.equal(F.semRepetidas([r[0], dup, r[1]]).length, 2)
  console.log('OK: notícias da imprensa no vigia')
}

// Notícias uma vez por dia e lembrete à tarde.
{
  const A = require('../lib/vigia/avisos.ts'), PF = require('../lib/vigia/perfil.ts')
  const c = A.lerConfigAvisos({ ativo: true, usuarioId: 'u', desde: '2027-01-05T00:00:00Z', hora: 7 }), l = [{ id: 'a', nivel: 'info', created_at: '2027-01-05T09:00:00Z', titulo: 'T', url: 'https://x', fonte: 'F', areas: ['rh'] }, { id: 'u', nivel: 'urgente', created_at: '2027-01-05T09:00:00Z', titulo: 'T', url: 'https://x', fonte: 'F', areas: ['rh'] }]
  const manha = new Date('2027-01-05T10:20:00Z'), tarde = new Date('2027-01-05T19:20:00Z')
  assert.equal(A.escolherAvisos(c, l, PF.PERFIL_PADRAO, manha).noticias.length, 1)
  const depois = A.escolherAvisos(c, l, PF.PERFIL_PADRAO, tarde, true); assert.deepEqual([depois.noticias.length, depois.resumo.length, depois.urgentes.length], [0, 0, 1], 'urgente continua saindo na hora')
  const d = A.novoDia(3, manha); assert.deepEqual(A.lerDia(JSON.stringify(d), tarde), d); assert.equal(A.lerDia(JSON.stringify(d), new Date('2027-01-06T10:20:00Z')), null); assert.equal(A.lerDia('{', tarde), null)
  assert.ok(A.horaDoLembrete(d, tarde)); assert.ok(!A.horaDoLembrete(d, new Date('2027-01-05T16:20:00Z'))); assert.ok(!A.horaDoLembrete({ ...d, lembrou: true }, tarde)); assert.ok(!A.horaDoLembrete(A.novoDia(0, manha), tarde)); assert.ok(!A.horaDoLembrete(A.novoDia(2, new Date('2027-01-05T19:20:00Z')), tarde))
  assert.match(A.textoLembrete('FRANCIS X', 3, tarde), /^\*NOTÍCIAS\*[\s\S]*Ô Francis, boa tarde![\s\S]*nas 3 novidades/)
  console.log('OK: notícias de manhã e lembrete à tarde')
}
