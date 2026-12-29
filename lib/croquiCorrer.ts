// Geometria do croqui de portas e janelas de correr, na proporção da medida (testado em scripts/test-orcamento-variaveis-padrao.cjs).
export type FolhaCroqui = { x: number; largura: number; movimento: 'dois' | 'esquerda' | 'direita' | 'fixa' | null }
export type Croqui = { x: number; y: number; largura: number; altura: number; folhas: FolhaCroqui[]; canto: number | null; fechaduras: number[]; travessa: { y: number; cota: string | null } | null; bandeira: { parte: number; cota: string | null } | null; cotas: { largura: string; altura: string } | null }

const numero = (v: unknown) => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : 0 }

/** Área de desenho de 240 x 180. Sem medida, usa uma proporção neutra e não mostra cotas. */
export function croquiCorrer(folhas: number, larguraMm: unknown, alturaMm: unknown, montagem?: string | null, travessaMm?: unknown, bandeiraMm?: unknown, folhasEsquerda?: unknown, paredes?: [unknown, unknown]): Croqui {
  const l = numero(larguraMm), a = numero(alturaMm), temMedida = l > 0 && a > 0
  // Medida muito fora do comum continua legível: a proporção é limitada.
  const proporcao = Math.min(4, Math.max(0.4, temMedida ? l / a : 1.5)), maxL = 184, maxA = 134
  const largura = Math.min(maxL, maxA * proporcao), altura = largura / proporcao, x = 36 + (maxL - largura) / 2, y = 10 + (maxA - altura) / 2
  const n = Math.min(8, Math.max(1, Math.round(folhas) || 1)), w = largura / n
  // Porta de canto: pode ter mais folhas de um lado que do outro (5 folhas: 3 e 2). O encontro das paredes fica entre elas.
  const pedido = Math.round(numero(folhasEsquerda)), lado = montagem?.startsWith('canto') && n > 1 ? (pedido >= 1 && pedido < n ? pedido : Math.ceil(n / 2)) : null
  // Com a largura das duas paredes, cada lado do canto fica na sua proporção.
  const pe = numero(paredes?.[0]), pd = numero(paredes?.[1]), ladoL = lado === null ? 0 : pe && pd ? largura * Math.min(0.85, Math.max(0.15, pe / (pe + pd))) : w * lado
  const xDe = (i: number) => lado === null ? x + w * i : i < lado ? x + ladoL * i / lado : x + ladoL + (largura - ladoL) * (i - lado) / (n - lado)
  const movimento = (i: number): FolhaCroqui['movimento'] => {
    if (montagem === 'todas_moveis' || montagem === 'sequencial') return 'dois'
    // Uma fixa e uma móvel, alternadas, começando pela fixa no lado escolhido.
    if (montagem === 'fixa_movel_esquerda') return i % 2 === 0 ? 'fixa' : 'dois'
    if (montagem === 'fixa_movel_direita') return (n - 1 - i) % 2 === 0 ? 'fixa' : 'dois'
    if (lado !== null) {
      if (i === lado - 1) return 'esquerda'
      if (i === lado) return 'direita'
      return montagem === 'canto_fixas' && (i === 0 || i === n - 1) ? 'fixa' : 'dois'
    }
    if (n % 2) return null
    // Abre no meio e também nas laterais: as quatro correm.
    if (montagem === 'abertura_central_lateral') return i === n / 2 - 1 ? 'esquerda' : i === n / 2 ? 'direita' : 'dois'
    // Só a primeira e a última são fixas; as do meio correm (6 folhas: 2 fixas e 4 móveis).
    if (montagem === 'abertura_central_fixas' && n >= 4) return i === 0 || i === n - 1 ? 'fixa' : i === n / 2 - 1 ? 'esquerda' : i === n / 2 ? 'direita' : 'dois'
    if (montagem === 'abertura_central') return i < n / 2 ? 'esquerda' : 'direita'
    return null
  }
  // Abrindo no meio, a fechadura fica no encontro central; se as laterais também abrem, vai uma em cada ponta.
  const lateral = montagem === 'abertura_central_lateral' || montagem === 'canto_lateral', central = lateral || montagem === 'abertura_central_fixas' || montagem === 'canto_fixas'
  // Com todas móveis, uma em cada ponta: são as duas da receita.
  const encontro = lado === null ? x + largura / 2 : x + ladoL
  const fechaduras = montagem === 'todas_moveis' ? [x, x + largura] : !central || (n % 2 && lado === null) ? [] : lateral ? [x, encontro, x + largura] : [encontro]
  // Bandeira fixa: parte de cima da altura total, separada das folhas por um tubo.
  const b = numero(bandeiraMm), bandeiraCerta = temMedida && b > 0 && b < a
  const bandeira = bandeiraMm === undefined ? null : { parte: bandeiraCerta ? Math.min(0.6, Math.max(0.1, b / a)) : 0.2, cota: bandeiraCerta ? b.toLocaleString('pt-BR') : null }
  // Travessa medida do piso. Sem altura informada (ou maior que a porta), aparece sem cota.
  const t = numero(travessaMm), certa = temMedida && t > 0 && t < a - (bandeiraCerta ? b : 0)
  const travessa = travessaMm === undefined ? null : { y: y + altura * (1 - (certa ? t / a : 0.4)), cota: certa ? t.toLocaleString('pt-BR') : null }
  return { x, y, largura, altura, travessa, bandeira, folhas: Array.from({ length: n }, (_, i) => ({ x: xDe(i), largura: xDe(i + 1) - xDe(i), movimento: movimento(i) })), canto: lado === null ? null : x + ladoL, fechaduras, cotas: temMedida ? { largura: l.toLocaleString('pt-BR'), altura: a.toLocaleString('pt-BR') } : null }
}
