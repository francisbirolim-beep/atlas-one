// Preenchimento inicial das variáveis no orçamento e geometria do croqui de correr.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const ts = require('typescript')
const path = require('node:path')
const Module = require('node:module'), resolver = Module._resolveFilename
Module._resolveFilename = function (id, ...r) { return resolver.call(this, id.startsWith('@/') ? path.join(__dirname, '..', id.slice(2)) : id, ...r) }
require.extensions['.ts'] = function(module, filename) {
  module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }
  }).outputText, filename)
}
const { respostasIniciais, ajustarRespostas, estadosDasPerguntas, semRespostas } = require('../lib/orcamentoVariaveisPadrao.ts')
const { croquiCorrer } = require('../lib/croquiCorrer.ts')

const sql = fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261222000000_pc4_regras_perguntas_vidros_linha_v1.sql'), 'utf8')
const lista = txt => [...txt.matchAll(/'([^']*)'/g)].map(m => m[1])
const regras = []
const re = /^\s*\('(\w+)',\s*'(\{[^']*\})',\s*'(\w+)',\s*array\[([^\]]*)\](?:::text\[\])?,\s*(null|'[^']*'),\s*(null|'[^']*'),\s*(\d+)\)/gm
for (const m of sql.matchAll(re)) {
  regras.push({
    tipo: m[1], quando: JSON.parse(m[2]), variavel_chave: m[3], opcoes: lista(m[4]),
    valor_padrao: m[5] === 'null' ? null : m[5].slice(1, -1),
    mensagem: m[6] === 'null' ? null : m[6].slice(1, -1), ordem: Number(m[7]),
  })
}
assert.ok(regras.length >= 30, 'regras lidas da migration: ' + regras.length)

const opcoes = {
  perfil_contramarco: ['sem_contramarco', 'cm200', 'cm060', 'cm174'],
  montagem_contramarco: ['conexao_cunha', 'conector_plastico', 'corte_90_90'],
  arremate: ['face_interna', 'sem', 'arremate_face_interna_reto'],
  fechadura: ['sim', 'nao'],
  reforco_aba: ['sim', 'nao'],
  montante_lateral_movel: ['comum_sem_reforco', 'comum_reforco_aba', 'comum_reforco_tubular', 'largo_sem_reforco', 'largo_reforco_aba', 'largo_reforco_tubular'],
  montante_mao_amigo: ['comum_sem_reforco', 'comum_reforco_interno', 'comum_reforco_externo', 'comum_reforco_interno_externo', 'largo_sem_reforco', 'largo_reforco_interno', 'largo_reforco_externo', 'largo_reforco_interno_externo'],
  trilho: ['embutir', 'convencional'],
  arremate_piso: ['nao', 'sim'],
  montagem: ['todas_moveis', 'fixa_movel', 'abertura_central', 'sequencial', 'canto'],
  largura_inferior_folha: ['perfil_su225', 'perfil_su246'],
}

// 1) Com contramarco: arremate obrigatório, face interna, sem "sem arremate".

// Regras de 28/12/2026, lidas da migration.
const sql28 = fs.readFileSync(path.join(__dirname, '../supabase/migrations/20261228193500_pc4_arremate_reforco_aba_v1.sql'), 'utf8')
let trocadas = 0
for (const m of sql28.matchAll(/set opcoes = array\[([^\]]*)\][^;]*?variavel_chave = '(\w+)' and tipo = '(\w+)'(?: and quando = '([^']*)')?/g)) {
  const alvo = regras.filter(r => r.variavel_chave === m[2] && r.tipo === m[3] && (!m[4] || JSON.stringify(r.quando) === JSON.stringify(JSON.parse(m[4]))))
  assert.equal(alvo.length, 1, 'uma regra por mudança: ' + m[0]); alvo[0].opcoes = lista(m[1]); trocadas++
}
assert.equal(trocadas, 5)
assert.match(sql28, /'ocultar', '\{\}'::jsonb, 'arremate_piso'/); regras.push({ tipo: 'ocultar', quando: {}, variavel_chave: 'arremate_piso', opcoes: [], ordem: 35 })
assert.match(sql28, /set valor_padrao = null, mensagem = 'Escolha conforme a obra[^;]*variavel_chave = 'montante_mao_amigo' and tipo = 'padrao'/)
for (const r of regras) if (r.tipo === 'padrao' && r.variavel_chave === 'montante_mao_amigo') { r.valor_padrao = null; r.mensagem = 'Escolha conforme a obra.' }
assert.match(sql28, /'trilho', array\['embutir'\], 'embutir', null, 56/)
regras.push({ tipo: 'permitir', quando: {}, variavel_chave: 'trilho', opcoes: ['embutir'], valor_padrao: 'embutir', ordem: 56 })
opcoes.montante_lateral_movel.push('largo_reforco_aba_dupla')
assert.match(sql28, /'ocultar', '\{"_contramarco":\["sem"\]\}'::jsonb, 'perfil_contramarco'/)
regras.push({ tipo: 'ocultar', quando: { _contramarco: ['sem'] }, variavel_chave: 'perfil_contramarco', opcoes: [], ordem: 11 })
const padroes = { perfil_contramarco: 'cm060', montagem_contramarco: 'conexao_cunha', montante_mao_amigo: 'comum_sem_reforco', roldana: '100kg' }
const base = { regras, opcoes, padroes, referencia: {}, atuais: {} }
let v = respostasIniciais({ ...base, contramarco: 'sem' })
assert.ok(!('perfil_contramarco' in v), 'pedido sem contramarco nem pergunta o perfil'); assert.equal(estadosDasPerguntas(regras, 'sem', v).perfil_contramarco.oculta, true); assert.ok(!estadosDasPerguntas(regras, 'com', {}).perfil_contramarco.oculta)
assert.equal(estadosDasPerguntas(regras, 'sem', v).arremate.oculta, false, 'o arremate continua como escolha')
assert.ok(!('montagem_contramarco' in v), 'pergunta oculta não fica respondida')
assert.equal(estadosDasPerguntas(regras, 'sem', v).montagem_contramarco.oculta, true)
assert.deepEqual([v.fechadura, v.reforco_aba, v.montante_lateral_movel, v.roldana], ['sim', 'sim', 'largo_reforco_aba', '100kg'])
assert.ok(!('_contramarco' in v), 'o contexto do pedido não é gravado como variável')
// Mão-de-amigo: a pessoa escolhe; nem o padrão geral nem o histórico respondem por ela.
assert.ok(!('montante_mao_amigo' in v)); assert.ok(!('montante_mao_amigo' in respostasIniciais({ ...base, contramarco: 'sem', referencia: { montante_mao_amigo: 'comum_reforco_externo' } })))
assert.equal(respostasIniciais({ ...base, contramarco: 'sem', atuais: { montante_mao_amigo: 'largo_reforco_externo' } }).montante_mao_amigo, 'largo_reforco_externo', 'a escolha feita é mantida')
assert.deepEqual(estadosDasPerguntas(regras, 'sem', v).montante_mao_amigo.mensagens, ['Escolha conforme a obra.'])
v = respostasIniciais({ ...base, contramarco: 'com' }); assert.equal(v.perfil_contramarco, 'cm200')
assert.equal(respostasIniciais({ ...base, contramarco: 'com', atuais: { perfil_contramarco: 'cm060' } }).perfil_contramarco, 'cm060', 'resposta permitida do usuário é mantida')
for (const perfil of ['cm200', 'cm060']) assert.equal(respostasIniciais({ ...base, contramarco: 'com', atuais: { perfil_contramarco: perfil } }).montagem_contramarco, 'conector_plastico', 'conector plástico é o padrão no ' + perfil)
for (const a of ['sem', 'arremate_face_interna_reto', '']) assert.equal(respostasIniciais({ ...base, contramarco: 'com', atuais: { arremate: a } }).arremate, 'face_interna', 'com contramarco o arremate é sempre face interna')
assert.equal(respostasIniciais({ ...base, contramarco: 'sem', atuais: { arremate: 'sem' } }).arremate, 'sem', 'sem contramarco continua dando para escolher')
for (const reforco of ['sim', 'nao']) for (const lateral of opcoes.montante_lateral_movel) {
  const x = ajustarRespostas(regras, opcoes, 'com', { ...v, fechadura: 'sim', reforco_aba: reforco, montante_lateral_movel: lateral })
  assert.ok(!String(x.montante_lateral_movel || '').startsWith('comum'), 'com fechadura o montante lateral nunca é estreito')
  assert.ok(estadosDasPerguntas(regras, 'com', x).montante_lateral_movel.permitidas.every(o => o.startsWith('largo')), 'e o estreito nem aparece na lista')
}
assert.ok(estadosDasPerguntas(regras, 'com', { fechadura: 'nao', reforco_aba: 'nao' }).montante_lateral_movel.permitidas.includes('comum_sem_reforco'))
assert.equal(ajustarRespostas(regras, opcoes, 'com', { ...v, montagem_contramarco: 'conexao_cunha' }).montagem_contramarco, 'conexao_cunha', 'a outra montagem continua disponível')
assert.equal(ajustarRespostas(regras, opcoes, 'com', { ...v, reforco_aba: 'nao' }).montante_lateral_movel !== 'largo_reforco_aba', true)
assert.deepEqual(respostasIniciais({ ...base, regras: [], referencia: { roldana: '200kg' }, atuais: { trilho: 'embutir' } }), { ...padroes, roldana: '200kg', trilho: 'embutir' }, 'sem regras vale a ordem antiga')
assert.ok(semRespostas({ folhas: '4', numero_folhas: '4' }) && semRespostas(undefined) && !semRespostas({ trilho: 'embutir' }))

let c = croquiCorrer(4, '3500', '2200', 'todas_moveis')
assert.ok(Math.abs(c.largura / c.altura - 3500 / 2200) < 0.001); assert.equal(c.folhas.length, 4); assert.ok(c.folhas.every(f => f.movimento === 'dois')); assert.deepEqual(c.cotas, { largura: '3.500', altura: '2.200' })
assert.ok(!('arremate_piso' in v)); assert.equal(ajustarRespostas(regras, opcoes, 'sem', { arremate_piso: 'nao' }).arremate_piso, undefined, 'arremate de piso não aparece nem fica gravado')
assert.deepEqual(estadosDasPerguntas(regras, 'com', v).montagem.permitidas, ['todas_moveis', 'fixa_movel_esquerda', 'fixa_movel_direita', 'abertura_central_fixas', 'abertura_central_lateral', 'canto_fixas', 'canto_lateral']); assert.equal(v.montagem, 'todas_moveis')
const mov = (m, n = 4) => croquiCorrer(n, 3500, 2200, m).folhas.map(f => f.movimento)
assert.deepEqual(mov('fixa_movel_esquerda'), ['fixa', 'dois', 'fixa', 'dois']); assert.deepEqual(mov('fixa_movel_direita'), ['dois', 'fixa', 'dois', 'fixa'])
assert.deepEqual(mov('abertura_central_fixas'), ['fixa', 'esquerda', 'direita', 'fixa']); assert.deepEqual(mov('abertura_central_lateral'), ['dois', 'esquerda', 'direita', 'dois'])
assert.deepEqual(mov('canto_fixas'), mov('abertura_central_fixas')); assert.deepEqual(mov('canto_lateral'), mov('abertura_central_lateral'))
const trancas = m => croquiCorrer(4, 3500, 2200, m).fechaduras.length
assert.deepEqual(['todas_moveis', 'abertura_central_fixas', 'abertura_central_lateral', 'canto_fixas', 'canto_lateral'].map(trancas), [2, 1, 3, 1, 3])
// Canto com lados diferentes: 5 folhas, 3 de um lado e 2 do outro, fechadura no encontro e nas pontas.
const canto = croquiCorrer(5, 5000, 2500, 'canto_lateral', undefined, undefined, '3')
assert.deepEqual(canto.folhas.map(f => f.movimento), ['dois', 'dois', 'esquerda', 'direita', 'dois']); assert.ok(Math.abs(canto.canto - (canto.x + canto.largura * 0.6)) < 0.001); assert.deepEqual(canto.fechaduras, [canto.x, canto.canto, canto.x + canto.largura])
assert.deepEqual(croquiCorrer(5, 5000, 2500, 'canto_fixas', undefined, undefined, '2').folhas.map(f => f.movimento), ['fixa', 'esquerda', 'direita', 'dois', 'fixa'])
assert.equal(croquiCorrer(4, 1, 1, 'todas_moveis').canto, null); assert.ok(croquiCorrer(4, 1, 1, 'canto_fixas', undefined, undefined, '9').canto, 'quantidade impossível cai na divisão ao meio')
assert.deepEqual(mov('fixa_movel'), [null, null, null, null], 'opção antiga não inventa posição'); assert.deepEqual(mov('abertura_central_fixas', 3), [null, null, null])
// Travessa na altura escolhida, medida do piso.
c = croquiCorrer(4, 3500, 3000, 'todas_moveis', '1000'); assert.ok(Math.abs((c.y + c.altura - c.travessa.y) / c.altura - 1 / 3) < 0.001); assert.equal(c.travessa.cota, '1.000')
assert.equal(croquiCorrer(4, 3500, 3000, 'todas_moveis').travessa, null); assert.equal(croquiCorrer(4, 3500, 3000, 'todas_moveis', '3500').travessa.cota, null)
regras.push({ tipo: 'ocultar', quando: { usa_travessa: ['nao'] }, variavel_chave: 'altura_travessa_mm', opcoes: [], ordem: 36 })
assert.equal(ajustarRespostas(regras, opcoes, 'sem', { usa_travessa: 'sim', altura_travessa_mm: '1000' }).altura_travessa_mm, '1000')
assert.ok(!('altura_travessa_mm' in ajustarRespostas(regras, opcoes, 'sem', { usa_travessa: 'nao', altura_travessa_mm: '1000' })), 'sem travessa a altura sai')
// Bandeira fixa em cima: altura própria, e a travessa fica dentro da folha.
c = croquiCorrer(4, 3500, 3000, 'todas_moveis', undefined, '500'); assert.ok(Math.abs(c.bandeira.parte - 1 / 6) < 0.001); assert.equal(c.bandeira.cota, '500')
assert.equal(croquiCorrer(4, 3500, 3000, 'todas_moveis').bandeira, null); assert.equal(croquiCorrer(4, 3500, 3000, 'todas_moveis', '2600', '500').travessa.cota, null); assert.equal(croquiCorrer(4, 3500, 3000, 'todas_moveis', '2000', '500').travessa.cota, '2.000')
opcoes.usa_bandeira = ['nao', 'sim']
regras.push({ tipo: 'padrao', quando: {}, variavel_chave: 'usa_bandeira', opcoes: [], valor_padrao: 'nao', ordem: 37 }, { tipo: 'ocultar', quando: { usa_bandeira: ['nao'] }, variavel_chave: 'altura_bandeira_mm', opcoes: [], ordem: 38 })
assert.equal(respostasIniciais({ ...base, contramarco: 'sem' }).usa_bandeira, 'nao'); assert.ok(!('altura_bandeira_mm' in ajustarRespostas(regras, opcoes, 'sem', { usa_bandeira: 'nao', altura_bandeira_mm: '500' })))
c = croquiCorrer(2, '', 'abc'); assert.equal(c.cotas, null)
for (const [l, a] of [[100, 9000], [9000, 100], [3500, 2200], [800, 2200]]) { const x = croquiCorrer(8, l, a); assert.ok(x.x >= 36 && x.x + x.largura <= 220.01 && x.y >= 10 && x.y + x.altura <= 144.01, 'cabe no desenho') }
// Reforço de aba: só interna ou dupla, e a dupla troca o perfil sem mudar o corte.
v = respostasIniciais({ ...base, contramarco: 'sem', atuais: { reforco_aba: 'sim' } })
assert.equal(v.montante_lateral_movel, 'largo_reforco_aba')
assert.deepEqual(estadosDasPerguntas(regras, 'sem', v).montante_lateral_movel.permitidas, ['largo_reforco_aba', 'largo_reforco_aba_dupla'])
assert.equal(ajustarRespostas(regras, opcoes, 'sem', { ...v, montante_lateral_movel: 'largo_reforco_aba_dupla' }).montante_lateral_movel, 'largo_reforco_aba_dupla')
const { calcularFormulasCorte } = require('../lib/formulasCorteEngine.ts')
const { receita } = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/pc4-suprema-receita-v4-largo.json'), 'utf8'))
const mapas = Object.fromEntries([...sql28.matchAll(/'(mao_amiga_\w+)' then jsonb_set\(p\.peca, '\{mapa_codigo\}', \(p\.peca->'mapa_codigo'\) \|\| '(\{[^']*\})'/g)].map(m => [m[1], JSON.parse(m[2])])); assert.equal(Object.keys(mapas).length, 2)
const troca = JSON.parse(sql28.match(/\|\| '(\{"grupo"[^']*)'::jsonb/)[1])
const novas = receita.pecas.map(p => { if (mapas[p.grupo]) return { ...p, mapa_codigo: { ...p.mapa_codigo, ...mapas[p.grupo] } }; if (p.codigo !== 'SU280') return p; const { codigo, ...r } = p; return { ...r, ...troca } })
const cortar = (pecas, op) => calcularFormulasCorte({ tipologia_id: 'pc4', variaveis: [], pecas, folgas: { largura_mm: 4, altura_mm: 4 } }, 3500, 2200, op).map(p => [p.codigo, p.tamanho, p.quantidade])
for (const lateral of [undefined, 'comum_sem_reforco', 'largo_sem_reforco', 'largo_reforco_aba', 'largo_reforco_tubular']) { const op = lateral ? { montante_lateral_movel: lateral } : {}; assert.deepEqual(cortar(novas, op), cortar(receita.pecas, op), 'sem aba dupla nada muda') }
const dupla = cortar(novas, { montante_lateral_movel: 'largo_reforco_aba_dupla' })
assert.deepEqual(dupla, cortar(receita.pecas, {}).map(([c, ...r]) => [c === 'SU280' ? 'SU280D' : c, ...r]))
assert.deepEqual(dupla.find(p => p[0] === 'SU280D'), ['SU280D', 2166, 2], 'altura 2200: 2 peças de 2166, como no W.Vetro')
// Trilho: só embutir, mesmo que o item antigo tenha convencional.
assert.equal(ajustarRespostas(regras, opcoes, 'sem', { ...v, trilho: 'convencional' }).trilho, 'embutir'); assert.deepEqual(estadosDasPerguntas(regras, 'sem', v).trilho.permitidas, ['embutir'])
// Mão-de-amigo comum: o reforço troca só o perfil; corte e quantidade são os do comum sem reforço.
for (const [op, interna, externa] of [['comum_sem_reforco', 'SU040', 'SU041'], ['comum_reforco_externo', 'SU040', 'SU049'], ['comum_reforco_interno', 'SU047', 'SU041'], ['comum_reforco_interno_externo', 'SU047', 'SU049']])
  assert.deepEqual(cortar(novas, { montante_mao_amigo: op }), cortar(receita.pecas, { montante_mao_amigo: 'comum_sem_reforco' }).map(([c, ...r]) => [c === 'SU040' ? interna : c === 'SU041' ? externa : c, ...r]), op)
// Acessórios medidos pelo montante lateral: mesma quantidade com aba interna e com aba dupla.
const { calcularAcessoriosTecnicos } = require('../lib/formulasAcessoriosEngine.ts')
const folgas = { largura_mm: 4, altura_mm: 4 }, acNovos = receita.acessorios.map(x => ({ ...x, ...(['FRA820', 'CON409'].includes(x.codigo) ? { condicao_inativa: { fechadura: ['nao'] } } : {}), formula_quantidade: x.formula_quantidade?.replace(/\bSU280\b/g, 'montante_lateral') }))
assert.ok(acNovos.some(x => /montante_lateral/.test(x.formula_quantidade || '')))
const acess = (pecas, itens, op) => { const perfis = calcularFormulasCorte({ tipologia_id: 'pc4', variaveis: [], pecas, folgas }, 3500, 2200, op); return calcularAcessoriosTecnicos(itens, 3500, 2200, 4, perfis, op, folgas).map((x, i) => [itens[i].codigo, x.ativo, x.valor, x.erro]) }
for (const cm of ['sem_contramarco', 'cm200']) for (const lateral of ['largo_reforco_aba', 'largo_reforco_aba_dupla']) { const op = { perfil_contramarco: cm, montagem_contramarco: 'conector_plastico' }; assert.deepEqual(acess(novas, acNovos, { ...op, montante_lateral_movel: lateral }), acess(receita.pecas, receita.acessorios, op), 'acessórios iguais: ' + lateral) }
// Sem a pergunta do contramarco, o cálculo é o mesmo de responder 'sem contramarco'.
assert.deepEqual(cortar(novas, {}), cortar(novas, { perfil_contramarco: 'sem_contramarco' })); assert.deepEqual(acess(novas, acNovos, {}), acess(novas, acNovos, { perfil_contramarco: 'sem_contramarco' }))
// Fechadura: sem ela, a bico de papagaio e o contrafecho saem do custo; o resto não muda.
assert.match(sql28, /in \('FRA820', 'CON409'\) then a\.item \|\| '\{"condicao_inativa":\{"fechadura":\["nao"\]\}\}'/)
const ligados = op => acess(novas, acNovos, op).filter(x => x[1] !== false).map(x => x[0]), comTrava = ligados({ perfil_contramarco: 'sem_contramarco', fechadura: 'sim' })
assert.ok(comTrava.includes('FRA820') && comTrava.includes('CON409')); assert.deepEqual(ligados({ perfil_contramarco: 'sem_contramarco' }), comTrava, 'orçamento antigo, sem a resposta, não muda')
assert.deepEqual(ligados({ perfil_contramarco: 'sem_contramarco', fechadura: 'nao' }), comTrava.filter(c => c !== 'FRA820' && c !== 'CON409'))
// Puxador com medida, roldana de 80 ou 100 kg e uma pergunta só sobre fechadura.
opcoes.modo_fechamento = ['fechadura']; opcoes.puxador = ['sim', 'nao', '600', '800', '1000', '1200']; opcoes.roldana = ['80kg', '100kg', '200kg']
regras.push({ tipo: 'ocultar', quando: {}, variavel_chave: 'modo_fechamento', opcoes: [], ordem: 39 }, { tipo: 'permitir', quando: {}, variavel_chave: 'puxador', opcoes: ['nao', '600', '800', '1000', '1200'], valor_padrao: 'nao', ordem: 40 }, { tipo: 'permitir', quando: {}, variavel_chave: 'roldana', opcoes: ['80kg', '100kg'], valor_padrao: '100kg', ordem: 41 })
const fim = respostasIniciais({ ...base, contramarco: 'sem', padroes: { modo_fechamento: 'fechadura', roldana: '200kg' } })
assert.deepEqual([fim.modo_fechamento, fim.puxador, fim.roldana], [undefined, 'nao', '100kg']); assert.equal(ajustarRespostas(regras, opcoes, 'sem', { ...fim, puxador: '800', roldana: '80kg' }).puxador, '800')
// Folhas por lado: só aparece no canto.
opcoes.folhas_lado_esquerdo = ['1', '2', '3', '4', '5', '6', '7']
regras.push({ tipo: 'ocultar', quando: { montagem: ['todas_moveis', 'fixa_movel_esquerda', 'fixa_movel_direita', 'abertura_central_fixas', 'abertura_central_lateral'] }, variavel_chave: 'folhas_lado_esquerdo', opcoes: [], ordem: 42 }, { tipo: 'permitir', quando: { montagem: ['canto_fixas', 'canto_lateral'] }, variavel_chave: 'folhas_lado_esquerdo', opcoes: ['1', '2', '3'], valor_padrao: '2', ordem: 43 })
opcoes.montagem.push('fixa_movel_esquerda', 'fixa_movel_direita', 'abertura_central_fixas', 'abertura_central_lateral', 'canto_fixas', 'canto_lateral')
assert.ok(!('folhas_lado_esquerdo' in ajustarRespostas(regras, opcoes, 'sem', { ...fim, montagem: 'todas_moveis' }))); assert.equal(ajustarRespostas(regras, opcoes, 'sem', { ...fim, montagem: 'canto_lateral' }).folhas_lado_esquerdo, '2'); assert.equal(ajustarRespostas(regras, opcoes, 'sem', { ...fim, montagem: 'canto_lateral', folhas_lado_esquerdo: '3' }).folhas_lado_esquerdo, '3')
// Cor: a lista vem do cadastro e o preço por quilo é o natural mais o adicional da cor.
const { opcoesDeCor, adicionalDaCor, corDoPerfil, corDoAcessorio } = require('../lib/orcamentoCor.ts')
const cores = [{ nome: 'NATURAL', adicional_kg: 0 }, { nome: 'PRETO', adicional_kg: 3 }, { nome: 'AÇO CORTEN', adicional_kg: 18 }]
assert.deepEqual(opcoesDeCor(cores, 'preto').map(o => o.label), ['NATURAL', 'PRETO', 'AÇO CORTEN'])
assert.ok(opcoesDeCor(cores, 'preto').some(o => o.chave === 'preto'), 'pedido salvo como "preto" continua marcado')
assert.match(opcoesDeCor(cores, 'madeirado', [{ chave: 'madeirado', label: 'Amadeirado' }]).at(-1).label, /^Amadeirado \(escolha/)
assert.equal(opcoesDeCor([], 'preto', [{ chave: 'preto', label: 'Preto' }]).length, 1, 'sem cadastro carregado, fica a lista antiga')
const comCor = wvetro_cor_aluminio => ({ variaveis: { wvetro_cor_aluminio } })
assert.deepEqual(['preto', 'aco corten', 'natural', 'outro'].map(c => adicionalDaCor(cores, comCor(c))), [3, 18, 0, null])
assert.equal(adicionalDaCor(cores, { cor: 'PRETO' }), null, 'item importado, sem a escolha nas variáveis, não muda de preço')
assert.deepEqual([corDoPerfil({ cor: 'BRANCO', ...comCor('preto') }), corDoPerfil(comCor('preto')), corDoAcessorio({ variaveis: { wvetro_cor_aluminio: 'natural', wvetro_cor_acessorios: 'preto' } }), corDoAcessorio({ variaveis: { wvetro_cor_aluminio: 'natural', wvetro_cor_acessorios: 'mesma_cor_perfil' } })], ['BRANCO', 'preto', 'preto', 'natural'])
const { quiloDaCor } = require('../lib/orcamentoCor.ts')
assert.deepEqual([quiloDaCor(cores, 'preto', 36), quiloDaCor(cores, 'Aço Corten', 36), quiloDaCor(cores, 'outro', 36)], [39, 54, null])
assert.deepEqual([quiloDaCor(cores, 'preto', 36, { preto: { valor: 41.5 } }), quiloDaCor(cores, 'aco corten', 36, { preto: { valor: 41.5 } })], [41.5, 54], 'o ajuste vale só para a cor dele')
// Vidro: só o liberado para a linha e com preço; a lista da tipologia vale no lugar da lista da linha.
const { opcoesDeVidro, vidroPadrao, rotuloVidro } = require('../lib/orcamentoVidro.ts')
const vidros = { comPreco: ['INCOLOR 06MM - TEMPERADO', 'INCOLOR 04MM - COMUM', 'INCOLOR 08MM - TEMPERADO', 'MINI-BOREAL 04MM - COMUM'], liberados: [
  { linha_id: 'S', tipologia_id: null, nome: 'INCOLOR 06MM - TEMPERADO', padrao: true }, { linha_id: 'S', tipologia_id: null, nome: 'INCOLOR 04MM - COMUM', padrao: false },
  { linha_id: 'S', tipologia_id: null, nome: 'VERDE 06MM - COMUM', padrao: false }, { linha_id: 'S', tipologia_id: 'maxim', nome: 'MINI-BOREAL 04MM - COMUM', padrao: true }] }
assert.deepEqual(opcoesDeVidro(vidros, 'S', 'pc4').map(o => o.label), ['Incolor 6 mm temperado', 'Incolor 4 mm comum'], '8 mm e vidro sem preço não aparecem')
assert.deepEqual([vidroPadrao(vidros, 'S', 'pc4'), vidroPadrao(vidros, 'S', 'maxim')], ['INCOLOR 06MM - TEMPERADO', 'MINI-BOREAL 04MM - COMUM'])
assert.equal(opcoesDeVidro(vidros, 'outra', 'x').length, 4, 'linha sem lista mostra todos com preço')
assert.match(opcoesDeVidro(vidros, 'S', 'pc4', 'incolor_08mm', [{ chave: 'incolor_08mm', label: 'Incolor 08 mm' }]).at(-1).label, /escolha um da lista/)
assert.equal(opcoesDeVidro(null, 'S', 'pc4', '', [{ chave: 'a', label: 'A' }]).length, 1); assert.equal(rotuloVidro('LAMINADO INCOLOR 3+3 - LAPIDADO'), 'Laminado incolor 3+3 lapidado')
console.log('PASS: variáveis iniciais e croqui de correr')
