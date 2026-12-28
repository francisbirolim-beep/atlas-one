import { croquiCorrer } from '@/lib/croquiCorrer'

const LEGENDA = { dois: 'Folhas móveis', esquerda: 'Folhas móveis', direita: 'Folhas móveis', fixa: 'F = folha fixa' }

/** Croqui de correr na proporção da medida, com o movimento das folhas quando a montagem já foi definida. */
export default function CroquiCorrer({ nome, folhas, largura, altura, variaveis }: { nome: string; folhas: number; largura?: string; altura?: string; variaveis?: Record<string, string> }) {
  const c = croquiCorrer(folhas, largura, altura, variaveis?.montagem, variaveis?.usa_travessa === 'sim' ? variaveis.altura_travessa_mm || '' : undefined), base = c.y + c.altura, meio = c.y + c.altura / 2, seta = c.travessa && Math.abs(c.travessa.y - meio) < 12 ? c.travessa.y - 16 : meio
  // No canto, o encontro das paredes fica no centro e mais perto de quem olha.
  const centro = c.x + c.largura / 2, recuo = (x: number) => c.canto ? 16 * Math.abs(x - centro) / (c.largura / 2) : 0
  const quadro = (e: number, d: number, m: number) => `M${e} ${c.y + m + recuo(e)}L${d} ${c.y + m + recuo(d)}V${base - m - recuo(d)}L${e} ${base - m - recuo(e)}Z`
  const fixas = c.folhas.some(f => f.movimento === 'fixa'), move = c.folhas.find(f => f.movimento && f.movimento !== 'fixa')
  return <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-50 to-blue-50">
    <svg viewBox="0 0 240 180" className="h-full w-full" role="img" aria-label={`${nome}, ${c.folhas.length} folhas${c.cotas ? `, ${c.cotas.largura} por ${c.cotas.altura} milímetros` : ''}`}>
      <path d={c.canto ? quadro(c.x, centro, 0) + quadro(centro, c.x + c.largura, 0) : quadro(c.x, c.x + c.largura, 0)} fill="#eff6ff" stroke="#334155" strokeWidth="4" strokeLinejoin="round" />
      {c.folhas.map((f, i) => { const m = f.x + f.largura / 2, s = Math.min(13, f.largura / 2 - 5), e = f.x + 3, d = f.x + f.largura - 3
        return <g key={i}>
          <path d={quadro(e, d, 4)} fill="#dbeafe" stroke="#475569" strokeWidth="2" />
          {c.travessa && <line x1={e} x2={d} y1={c.travessa.y} y2={c.travessa.y} stroke="#334155" strokeWidth="4" />}
          {f.movimento === 'fixa' ? <text x={m} y={seta + 4} textAnchor="middle" fontSize="12" fontWeight="700" fill="#475569">F</text>
            : f.movimento && s > 3 && <path d={`M${m - s} ${seta}H${m + s}${f.movimento !== 'direita' ? `M${m - s + 4} ${seta - 4}L${m - s} ${seta}l4 4` : ''}${f.movimento !== 'esquerda' ? `M${m + s - 4} ${seta - 4}L${m + s} ${seta}l-4 4` : ''}`} fill="none" stroke="#1d4ed8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />}
        </g> })}
      {variaveis?.fechadura !== 'nao' && c.fechaduras.map(x => <rect key={x} x={x - 3} y={meio + 8} width="6" height="14" rx="2" fill="#b45309" stroke="#fff" strokeWidth="1" />)}
      {c.cotas && <g fill="#334155" fontSize="11" fontWeight="600">
        <path d={`M${c.x} ${base + 9}H${c.x + c.largura}M${c.x} ${base + 5}v8M${c.x + c.largura} ${base + 5}v8M${c.x - 9} ${c.y}V${base}M${c.x - 13} ${c.y}h8M${c.x - 13} ${base}h8`} stroke="#64748b" strokeWidth="1" />
        {c.travessa?.cota && <><path d={`M${c.x + c.largura + 7} ${c.travessa.y}V${base}M${c.x + c.largura + 3} ${c.travessa.y}h8M${c.x + c.largura + 3} ${base}h8`} stroke="#64748b" strokeWidth="1" /><text x={c.x + c.largura + 17} y={(c.travessa.y + base) / 2} textAnchor="middle" fontSize="9" transform={`rotate(-90 ${c.x + c.largura + 17} ${(c.travessa.y + base) / 2})`}>{c.travessa.cota}</text></>}
        <text x={c.x + c.largura / 2} y={base + 21} textAnchor="middle">{c.cotas.largura}</text>
        <text x={c.x - 14} y={meio} textAnchor="middle" transform={`rotate(-90 ${c.x - 14} ${meio})`}>{c.cotas.altura}</text>
      </g>}
      {(move || fixas) && <text x="120" y="176" textAnchor="middle" fontSize="9" fill="#475569">{[move?.movimento && LEGENDA[move.movimento], fixas && LEGENDA.fixa, c.canto && 'canto no centro', variaveis?.fechadura !== 'nao' && c.fechaduras.length > 0 && 'laranja = fechadura'].filter(Boolean).join(' · ')}</text>}
    </svg>
  </div>
}
