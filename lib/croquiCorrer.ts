// Geometria do croqui de portas e janelas de correr, na proporção da medida (testado em scripts/test-orcamento-variaveis-padrao.cjs).
export type FolhaCroqui = { x: number; largura: number; movimento: 'dois' | 'esquerda' | 'direita' | 'fixa' | null }
export type Croqui = { x: number; y: number; largura: number; altura: number; folhas: FolhaCroqui[]; canto: boolean; cotas: { largura: string; altura: string } | null }

const numero = (v: unknown) => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : 0 }

/** Área de desenho de 240 x 180. Sem medida, usa uma proporção neutra e não mostra cotas. */
export function croquiCorrer(folhas: number, larguraMm: unknown, alturaMm: unknown, montagem?: string | null): Croqui {
  const l = numero(larguraMm), a = numero(alturaMm), temMedida = l > 0 && a > 0
  // Medida muito fora do comum continua legível: a proporção é limitada.
  const proporcao = Math.min(4, Math.max(0.4, temMedida ? l / a : 1.5)), maxL = 184, maxA = 134
  const largura = Math.min(maxL, maxA * proporcao), altura = largura / proporcao, x = 36 + (maxL - largura) / 2, y = 10 + (maxA - altura) / 2
  const n = Math.min(8, Math.max(1, Math.round(folhas) || 1)), w = largura / n
  const movimento = (i: number): FolhaCroqui['movimento'] => {
    if (montagem === 'todas_moveis' || montagem === 'sequencial') return 'dois'
    // Abertura central abre do meio para os lados; no canto, abre do encontro das duas paredes.
    if ((montagem === 'abertura_central' || montagem === 'canto') && n % 2 === 0) return i < n / 2 ? 'esquerda' : 'direita'
    // Só com 4 folhas a posição das fixas é conhecida: pontas fixas e centro móvel.
    if (montagem === 'fixa_movel' && n === 4) return i === 0 || i === 3 ? 'fixa' : i === 1 ? 'esquerda' : 'direita'
    return null
  }
  return { x, y, largura, altura, folhas: Array.from({ length: n }, (_, i) => ({ x: x + w * i, largura: w, movimento: movimento(i) })), canto: montagem === 'canto' && n % 2 === 0, cotas: temMedida ? { largura: l.toLocaleString('pt-BR'), altura: a.toLocaleString('pt-BR') } : null }
}
