// Carrega os módulos TypeScript do Atlas no Node e descobre as respostas de um orçamento pelos perfis usados.
const fs = require('node:fs'), path = require('node:path'), ts = require('typescript'), Module = require('node:module')
const raiz = path.join(__dirname, '../..'), original = Module._resolveFilename
Module._resolveFilename = function (r, ...a) { return original.call(this, r.startsWith('@/') ? path.join(raiz, r.slice(2)) : r, ...a) }
require.extensions['.ts'] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true } }).outputText, f)
const lib = require(path.join(raiz, 'lib/validacaoTipologias.ts'))

function opcoesDaAmostra(a, linha, n) {
  const c = new Set(a.perfis.map(p => p[0].replace('LG-', 'LG'))), tem = (...x) => x.some(v => c.has(v)), suprema = linha === 'suprema'
  const o = { fechadura: a.acessorios.FRA820 || a.acessorios.FRA823 ? 'sim' : 'nao', trilho: 'embutir', usa_travessa: 'nao', usa_bandeira: 'nao', puxador: 'nao', baguete: 'quadrado', arremate_piso: 'nao' }
  if (suprema) o.largura_inferior_folha = tem('SU246') ? 'perfil_su246' : 'perfil_su225'
  o.perfil_contramarco = tem('CM200') ? 'cm200' : tem('CM060') ? 'cm060' : 'sem_contramarco'
  if (o.perfil_contramarco !== 'sem_contramarco') o.montagem_contramarco = a.acessorios['NYL-10005'] || a.acessorios['NYL-10002'] ? 'conector_plastico' : 'corte_90_90'
  o.arremate = tem('MP347') ? 'face_interna' : 'sem'
  o.montante_lateral_movel = tem('SU280', 'LG017') ? 'largo_reforco_aba' : tem('SU280D', 'LG201') ? 'largo_reforco_aba_dupla' : tem('SU039') ? 'comum_sem_reforco' : 'largo_sem_reforco'
  o.reforco_aba = o.montante_lateral_movel.includes('aba') ? 'sim' : 'nao'
  const largo = tem('SU243', 'SU289'), int = tem('SU047', 'SU289', 'LG021', 'LG018'), ext = tem('SU049', 'SU290', 'LG052')
  o.montante_mao_amigo = `${largo ? 'largo' : 'comum'}_${int && ext ? 'reforco_interno_externo' : int ? 'reforco_interno' : ext ? 'reforco_externo' : 'sem_reforco'}`
  o.roldana = a.acessorios.RPCS200 || a.acessorios.RPCG200 ? '200kg' : '100kg'
  const central = tem('LG020') || (suprema && tem('SU291') && !c.has('SU018'))
  o.montagem = !central ? 'todas_moveis' : a.acessorios.SUP622 || (suprema && n === 6) ? 'abertura_central_fixas' : 'abertura_central_lateral'
  return o
}
module.exports = { ...lib, opcoesDaAmostra, raiz }
