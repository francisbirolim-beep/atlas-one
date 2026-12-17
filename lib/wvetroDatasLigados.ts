// Datas em que um orçamento W.Vetro já ligado ao Atlas deve ser reconsultado
// (emissão e venda), para que um orçamento antigo que virou venda seja atualizado.
function dataIso(v: unknown) {
  const s = String(v ?? '').trim()
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/)
  return m ? m[1] : null
}

export function datasOrcamentosLigados(orcamentos: Array<{ wvetro_fluxo?: any }>) {
  const saida: Array<{ numero: string; data: string }> = []
  const vistos = new Set<string>()
  for (const o of orcamentos) {
    const f = o?.wvetro_fluxo && typeof o.wvetro_fluxo === 'object' ? o.wvetro_fluxo : {}
    const numero = String(f.numero || '').trim()
    if (!numero) continue
    const p = f.payload_bruto && typeof f.payload_bruto === 'object' ? f.payload_bruto : {}
    for (const bruta of [p.DtEmissao, p.DtVenda, f.data_referencia]) {
      const data = dataIso(bruta)
      if (!data || data.startsWith('0000')) continue
      const chave = numero + '|' + data
      if (vistos.has(chave)) continue
      vistos.add(chave)
      saida.push({ numero, data })
    }
  }
  return saida
}
