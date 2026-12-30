// Trocar, tirar, incluir e mudar tamanho de material no orçamento, e o padrão que a empresa deixa para cada tipologia.
// Regras sem banco e sem tela (testado em scripts/test-orcamento-ajustes.cjs).
export type TipoAjuste = 'perfil' | 'acessorio' | 'vidro' | 'outro'
export type DadosAjuste = { chave?: string; seq?: number; alvo?: string; alvo_descricao?: string; anula?: string; vidro?: string; largura_mm?: number; altura_mm?: number; pecas?: number; /** com vários cortes do mesmo perfil, qual deles */ alvo_corte_mm?: number }
export type Ajuste = {
  id: string; item_ref: string; componente_tipo: TipoAjuste; acao: 'adicionar' | 'remover' | 'substituir'; codigo_origem?: string | null; codigo_destino?: string | null
  produto_destino_id?: string | null; descricao_destino?: string | null; quantidade_override?: number | null; comprimento_override_mm?: number | null; justificativa?: string | null; created_at?: string | null; dados?: DadosAjuste | null
}
export type PadraoTipologia = Omit<Ajuste, 'item_ref'> & { tipologia_id: string; ativo?: boolean }
export type MaterialAjustavel = { id: string; item_ref?: string | null; categoria: string; codigo?: string | null; descricao: string; unidade?: string | null; cor_ref?: string | null; produto_id?: string | null; quantidade_ajustada?: number | null; comprimento_corte_mm?: number | null; comprimento_barra_mm?: number | null; excluido?: boolean | null; wvetro_dados?: any }
type Produto = { id: string; codigo?: string | null; nome?: string | null; unidade?: string | null; unidade_origem?: string | null }

const num = (v: unknown, f = 0) => { const n = Number(v); return Number.isFinite(n) ? n : f }
const cod = (v?: string | null) => (v || '').trim().toUpperCase()
export const chaveDoAjuste = (a: Pick<Ajuste, 'id' | 'dados'>) => a.dados?.chave || a.id
export const textoMedidaVidro = (pecas: number, l: number, a: number) => `${pecas} vidro(s) ${Math.round(l)} × ${Math.round(a)} mm`
export function lerMedidaVidro(descricao: string): { pecas: number; largura_mm: number; altura_mm: number } | null {
  const m = /^(\d+) vidro\(s\) (\d+) × (\d+) mm/.exec(descricao || '')
  return m ? { pecas: Number(m[1]), largura_mm: Number(m[2]), altura_mm: Number(m[3]) } : null
}
const areaVidro = (d: DadosAjuste) => num(d.largura_mm) / 1000 * (num(d.altura_mm) / 1000) * num(d.pecas, 1)
const temMedida = (d?: DadosAjuste | null) => !!d && num(d.largura_mm) > 0 && num(d.altura_mm) > 0

/** O padrão da tipologia vira um ajuste em cada esquadria dela. Quantidade incluída no padrão é por esquadria. */
export function padroesDosItens(itens: any[], padroes: PadraoTipologia[], refDe: (i: any, n: number) => string): Ajuste[] {
  return itens.flatMap((i, n) => padroes.filter(p => p.ativo !== false && p.tipologia_id === i?.tipologia_id).map(p => {
    const ref = refDe(i, n), qtd = Math.max(1, num(i?.quantidade, 1))
    return { ...p, id: `p:${p.id}:${ref}`, item_ref: ref, dados: { ...(p.dados || {}), chave: `p:${p.id}:${ref}` }, quantidade_override: p.acao === 'adicionar' ? num(p.quantidade_override, 1) * qtd : p.quantidade_override }
  }))
}
/** Na ordem em que foram feitos, sem os que alguém desfez. */
export function ajustesValendo(ajustes: Ajuste[]): Ajuste[] {
  const desfeitos = new Set(ajustes.map(a => a.dados?.anula).filter(Boolean) as string[])
  return ajustes.filter(a => !a.dados?.anula && !desfeitos.has(chaveDoAjuste(a)))
    .sort((a, b) => (a.dados?.seq || Date.parse(a.created_at || '') || 0) - (b.dados?.seq || Date.parse(b.created_at || '') || 0))
}

type Linha = MaterialAjustavel & { _ajuste?: string; _novo?: boolean }
/** Aplica em sequência sobre a lista calculada. Devolve o que mudar e o que incluir; não toca na lista recebida. */
export function aplicarAjustes(materiais: MaterialAjustavel[], ajustes: Ajuste[], achar: (id?: string | null, codigo?: string | null) => Produto | undefined, barraDe: (p: any) => number) {
  const lista: Linha[] = materiais.map(m => ({ ...m, _ajuste: m.wvetro_dados?.ajuste })), alterar = new Map<string, Record<string, unknown>>()
  const mudar = (m: Linha, patch: Record<string, unknown>, a: Ajuste) => { const p = { ...patch, status_calculo: 'manual', justificativa_ajuste: a.justificativa || null }; Object.assign(m, p); if (!m._novo) alterar.set(m.id, { ...(alterar.get(m.id) || {}), ...p }) }
  for (const a of ajustes) {
    const tipos = a.componente_tipo === 'perfil' ? ['perfil', 'contramarco'] : [a.componente_tipo], d = a.dados || {}
    if (a.acao === 'adicionar') {
      const p = achar(a.produto_destino_id, a.codigo_destino), vidro = a.componente_tipo === 'vidro' && temMedida(d)
      lista.push({
        id: '', _novo: true, _ajuste: chaveDoAjuste(a), item_ref: a.item_ref, categoria: a.componente_tipo, produto_id: p?.id || a.produto_destino_id || null, codigo: a.codigo_destino || p?.codigo || (vidro ? 'VIDRO' : null),
        descricao: vidro ? textoMedidaVidro(num(d.pecas, 1), num(d.largura_mm), num(d.altura_mm)) : a.descricao_destino || p?.nome || a.codigo_destino || 'Componente adicional', unidade: vidro ? 'M2' : p?.unidade_origem || p?.unidade || 'UN', cor_ref: vidro ? d.vidro || null : null,
        quantidade_ajustada: vidro ? areaVidro(d) : Math.max(0, num(a.quantidade_override, 1)), comprimento_corte_mm: a.comprimento_override_mm == null ? null : Math.max(0, num(a.comprimento_override_mm)), comprimento_barra_mm: barraDe(p) || null,
        excluido: false, wvetro_dados: { ajuste: chaveDoAjuste(a) }, ...({ status_calculo: 'manual', justificativa_ajuste: a.justificativa || null } as object),
      })
      continue
    }
    const alvo = lista.filter(m => !m.excluido && m.item_ref === a.item_ref && tipos.includes(m.categoria) && (d.alvo ? m._ajuste === d.alvo : !m._ajuste && (!a.codigo_origem || cod(m.codigo) === cod(a.codigo_origem)) && (!d.alvo_descricao || m.descricao === d.alvo_descricao)) && (!d.alvo_corte_mm || Math.abs(num(m.comprimento_corte_mm) - d.alvo_corte_mm) < 0.5))
    if (a.acao === 'remover') { for (const m of alvo) mudar(m, { excluido: true }, a); continue }
    if (a.componente_tipo === 'vidro') {
      for (const m of alvo) mudar(m, { ...(d.vidro ? { cor_ref: d.vidro, wvetro_dados: { ...(m.wvetro_dados || {}), vidro_trocado: true } } : {}), ...(temMedida(d) ? { quantidade_ajustada: areaVidro(d), unidade: 'M2', descricao: textoMedidaVidro(num(d.pecas, 1), num(d.largura_mm), num(d.altura_mm)) } : {}) }, a)
      continue
    }
    const p = achar(a.produto_destino_id, a.codigo_destino)
    for (const m of alvo) mudar(m, {
      produto_id: p?.id || a.produto_destino_id || null, codigo: a.codigo_destino || p?.codigo || m.codigo, descricao: a.descricao_destino || p?.nome || m.descricao,
      quantidade_ajustada: a.quantidade_override == null ? m.quantidade_ajustada : Math.max(0, num(a.quantidade_override)), comprimento_corte_mm: a.comprimento_override_mm == null ? m.comprimento_corte_mm : Math.max(0, num(a.comprimento_override_mm)), comprimento_barra_mm: barraDe(p) || m.comprimento_barra_mm,
    }, a)
  }
  // Incluído e depois tirado não chega a entrar.
  return { alterar: [...alterar].map(([id, patch]) => ({ id, patch })), incluir: lista.filter(m => m._novo && !m.excluido).map(({ id: _i, _novo: _n, _ajuste: _a, ...m }) => m) }
}

export function erroDoAjuste(a: { tipo: TipoAjuste; acao: string; quantidade?: number; comprimento?: number | null; dados?: DadosAjuste; temDestino?: boolean }): string {
  const d = a.dados || {}
  if (a.tipo === 'vidro' && (a.acao === 'adicionar' || d.largura_mm != null)) {
    if (!(num(d.largura_mm) >= 50 && num(d.largura_mm) <= 6000 && num(d.altura_mm) >= 50 && num(d.altura_mm) <= 6000)) return 'Confira a largura e a altura do vidro, em milímetros.'
    if (!(Number.isInteger(num(d.pecas, 0)) && num(d.pecas, 0) >= 1 && num(d.pecas) <= 500)) return 'Informe quantas peças de vidro.'
  }
  if (a.tipo === 'vidro' && a.acao === 'adicionar' && !d.vidro) return 'Escolha o vidro.'
  if (a.tipo !== 'vidro' && a.acao !== 'remover' && !a.temDestino) return 'Escolha o item na lista.'
  if (a.tipo !== 'vidro' && a.acao === 'adicionar' && !(num(a.quantidade) > 0)) return 'Informe a quantidade.'
  if (a.tipo === 'perfil' && a.acao === 'adicionar' && !(num(a.comprimento) > 0 && num(a.comprimento) <= 12000)) return 'Informe o tamanho do corte, em milímetros.'
  return ''
}
