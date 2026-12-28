import { croquiCorrer } from '@/lib/croquiCorrer'

const LEGENDA = { dois: 'Setas = móveis', esquerda: 'Setas = móveis', direita: 'Setas = móveis', fixa: 'F = fixa' }

/** Croqui de correr na proporção da medida, com o movimento das folhas quando a montagem já foi definida. */
export default function CroquiCorrer({ nome, folhas, largura, altura, variaveis }: { nome: string; folhas: number; largura?: string; altura?: string; variaveis?: Record<string, string> }) {
  const c = croquiCorrer(folhas, largura, altura, variaveis?.montagem, variaveis?.usa_travessa === 'sim' ? variaveis.altura_travessa_mm || '' : undefined, variaveis?.usa_bandeira === 'sim' ? variaveis.altura_bandeira_mm || '' : undefined, variaveis?.folhas_lado_esquerdo, [variaveis?.largura_parede_esquerda_mm, variaveis?.largura_parede_direita_mm]), base = c.y + c.altura, topo = c.bandeira?.parte || 0, meio = c.y + c.altura * (1 + topo) / 2, seta = c.travessa && Math.abs(c.travessa.y - meio) < 12 ? c.travessa.y - 16 : meio
  // No canto, o encontro das paredes fica mais perto de quem olha.
  const centro = c.canto ?? c.x + c.largura / 2, recuo = (x: number) => c.canto !== null ? 16 * Math.abs(x - centro) / Math.max(centro - c.x, c.x + c.largura - centro) : 0
  const puxador = !!variaveis?.puxador && variaveis.puxador !== 'nao'
  const yEm = (x: number, parte: number) => c.y + c.altura * parte + recuo(x) * (1 - 2 * parte)
  const quadro = (e: number, d: number, m: number, de = 0, ate = 1) => `M${e} ${yEm(e, de) + m}L${d} ${yEm(d, de) + m}V${yEm(d, ate) - m}L${e} ${yEm(e, ate) - m}Z`
  const paredes = c.canto !== null ? [[c.x, centro], [centro, c.x + c.largura]] : [[c.x, c.x + c.largura]]
  const fixas = c.folhas.some(f => f.movimento === 'fixa'), move = c.folhas.find(f => f.movimento && f.movimento !== 'fixa')
  return <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-50 to-blue-50">
    <svg viewBox="0 0 240 180" className="h-full w-full" role="img" aria-label={`${nome}, ${c.folhas.length} folhas${c.cotas ? `, ${c.cotas.largura} por ${c.cotas.altura} milímetros` : ''}`}>
      <path d={c.canto !== null ? quadro(c.x, centro, 0) + quadro(centro, c.x + c.largura, 0) : quadro(c.x, c.x + c.largura, 0)} fill="#eff6ff" stroke="#334155" strokeWidth="4" strokeLinejoin="round" />
      {c.folhas.map((f, i) => { const m = f.x + f.largura / 2, s = Math.min(13, f.largura / 2 - 5), e = f.x + 3, d = f.x + f.largura - 3
        return <g key={i}>
          <path d={quadro(e, d, 4, topo)} fill="#dbeafe" stroke="#475569" strokeWidth="2" />
          {c.travessa && <line x1={e} x2={d} y1={c.travessa.y} y2={c.travessa.y} stroke="#334155" strokeWidth="4" />}
          {f.movimento === 'fixa' ? <text x={m} y={seta + 4} textAnchor="middle" fontSize="12" fontWeight="700" fill="#475569">F</text>
            : f.movimento && s > 3 && <path d={`M${m - s} ${seta}H${m + s}${f.movimento !== 'direita' ? `M${m - s + 4} ${seta - 4}L${m - s} ${seta}l4 4` : ''}${f.movimento !== 'esquerda' ? `M${m + s - 4} ${seta - 4}L${m + s} ${seta}l-4 4` : ''}`} fill="none" stroke="#1d4ed8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />}
        </g> })}
      {topo > 0 && paredes.map(([e, d]) => <g key={e}>
        <path d={quadro(e + 3, d - 3, 4, 0, topo)} fill="#e0f2fe" stroke="#475569" strokeWidth="2" />
        <path d={`M${e} ${yEm(e, topo)}L${d} ${yEm(d, topo)}`} stroke="#334155" strokeWidth="5" />
        <text x={(e + d) / 2} y={(yEm((e + d) / 2, 0) + yEm((e + d) / 2, topo)) / 2 + 4} textAnchor="middle" fontSize="12" fontWeight="700" fill="#475569">F</text>
      </g>)}
      {variaveis?.fechadura !== 'nao' && c.fechaduras.map(x => <rect key={x} x={x - 3} y={meio + 8} width="6" height="14" rx="2" fill="#b45309" stroke="#fff" strokeWidth="1" />)}
      {/* O puxador vai onde tem fechadura, na folha que abre. */}
      {puxador && variaveis?.fechadura !== 'nao' && c.fechaduras.map(x => <path key={x} d={`M${x + (x >= c.x + c.largura ? -8 : 8)} ${meio + 5}v20`} stroke="#0f172a" strokeWidth="3" strokeLinecap="round" />)}
      {c.cotas && <g fill="#334155" fontSize="11" fontWeight="600">
        <path d={`M${c.x} ${base + 9}H${c.x + c.largura}M${c.x} ${base + 5}v8M${c.x + c.largura} ${base + 5}v8M${c.x - 9} ${c.y}V${base}M${c.x - 13} ${c.y}h8M${c.x - 13} ${base}h8`} stroke="#64748b" strokeWidth="1" />
        {c.bandeira?.cota && <><path d={`M${c.x + c.largura + 7} ${c.y}V${c.y + c.altura * topo}M${c.x + c.largura + 3} ${c.y}h8M${c.x + c.largura + 3} ${c.y + c.altura * topo}h8`} stroke="#64748b" strokeWidth="1" /><text x={c.x + c.largura + 17} y={c.y + c.altura * topo / 2} textAnchor="middle" fontSize="9" transform={`rotate(-90 ${c.x + c.largura + 17} ${c.y + c.altura * topo / 2})`}>{c.bandeira.cota}</text></>}
        {c.travessa?.cota && <><path d={`M${c.x + c.largura + 7} ${c.travessa.y}V${base}M${c.x + c.largura + 3} ${c.travessa.y}h8M${c.x + c.largura + 3} ${base}h8`} stroke="#64748b" strokeWidth="1" /><text x={c.x + c.largura + 17} y={(c.travessa.y + base) / 2} textAnchor="middle" fontSize="9" transform={`rotate(-90 ${c.x + c.largura + 17} ${(c.travessa.y + base) / 2})`}>{c.travessa.cota}</text></>}
        <text x={c.x + c.largura / 2} y={base + 21} textAnchor="middle">{c.cotas.largura}</text>
        <text x={c.x - 14} y={meio} textAnchor="middle" transform={`rotate(-90 ${c.x - 14} ${meio})`}>{c.cotas.altura}</text>
      </g>}
      {(move || fixas || topo > 0) && <text x="120" y="176" textAnchor="middle" fontSize="9" fill="#475569">{[move?.movimento && !(puxador && (fixas || topo > 0)) && LEGENDA[move.movimento], (fixas || topo > 0) && LEGENDA.fixa, variaveis?.fechadura !== 'nao' && c.fechaduras.length > 0 && (puxador ? 'laranja = fechadura, preto = puxador' : 'laranja = fechadura')].filter(Boolean).join(' · ')}</text>}
    </svg>
  </div>
}
