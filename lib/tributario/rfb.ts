// Cliente da calculadora oficial da Receita Federal (ReceitaFederal/calculadora-rtc-regime-regular, MIT).
// Cobre SOMENTE CBS/IBS/IS. IRPJ, CSLL, INSS e Lucro Real são calculados pelas tabelas próprias do Atlas.
import type { Retorno } from './motor'
export const RFB_URL = (process.env.TRIBUTARIO_RFB_URL || 'https://piloto-cbs.tributos.gov.br/servico/calculadora-consumo/api/calculadora').replace(/\/$/, '')
const num = (v: unknown) => Number(v) || 0
async function chamar(base: number, ano: number, uf: string, municipio: number, cbs: number, ibs: number, ncm: string): Promise<{ cbs: number; ibs: number }> {
  const corpo = {
    id: 'atlas-' + Date.now().toString(16), versao: '1.0.0', dhFatoGerador: ano + '-06-15T10:00:00-03:00', municipio, uf,
    itens: [{ numero: 1, ncm, cst: '000', cClassTrib: '000001', baseCalculo: base, quantidade: 1, unidade: 'UN',
      ...(ano >= 2027 ? { aliquotasNominais: { cbs, ibsEstadual: ibs / 2, ibsMunicipal: ibs / 2 } } : {}) }]
  }
  const r = await fetch(RFB_URL + '/observabilidade/regime-geral', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(15000) })
  if (!r.ok) throw new Error('RFB HTTP ' + r.status)
  const j = await r.json()
  const o = j?.objetos?.[0]
  if (!o || o.estadoItem === 'INCONSISTENCIA_ENTRADA' || o.estadoItem === 'FALHA_TECNICA') throw new Error('RFB item ' + (o?.estadoItem || 'vazio'))
  const t = j?.total?.tribCalc?.IBSCBSTot
  return { cbs: num(t?.gCBS?.vCBS), ibs: num(t?.gIBS?.vIBS) }
}
// Débito sobre a receita e crédito sobre as compras (mesma NCM de referência, cClassTrib 000001 = tributação integral).
export async function calcularCbsIbsRfb(p: { ano: number; uf: string; municipio: number; receita: number; compras: number; cbsPct: number; ibsPct: number; ncm?: string }): Promise<Retorno> {
  const ncm = p.ncm || '76101000' // esquadrias de alumínio (NCM 7610.10.00)
  const deb = await chamar(p.receita, p.ano, p.uf, p.municipio, p.cbsPct, p.ibsPct, ncm)
  const cred = p.compras > 0 ? await chamar(p.compras, p.ano, p.uf, p.municipio, p.cbsPct, p.ibsPct, ncm) : { cbs: 0, ibs: 0 }
  return { cbs: deb.cbs, ibs: deb.ibs, creditoCbs: cred.cbs, creditoIbs: cred.ibs, fonte: 'RFB' }
}
