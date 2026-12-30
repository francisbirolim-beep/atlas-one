// Cor escolhida no orçamento e preço do alumínio por quilo: natural + adicional da cor (testado em scripts/test-orcamento-variaveis-padrao.cjs).
export type CorCadastro = { nome: string; adicional_kg?: number | null }
export type OpcaoCor = { chave: string; label: string }

const texto = (v: unknown) => String(v ?? '').trim()
/** Nomes diferentes da mesma cor. */
const MESMA_COR: Record<string, string> = { 'pintura preto': 'preto', 'pintura preta': 'preto', preta: 'preto', 'pintura branco': 'branco', 'pintura branca': 'branco', branca: 'branco' }
export const chaveCor = (nome: unknown) => { const c = texto(nome).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\s_]+/g, ' '); return MESMA_COR[c] || c }
/** Nome para mostrar: o apelido antigo aparece com o nome que ficou. */
export const nomeDaCor = (nome: unknown) => { const t = texto(nome), k = chaveCor(t); return Object.values(MESMA_COR).includes(k) && t.toLowerCase() !== k ? k.toUpperCase() : t }

/** Branco e preto, com ou sem "pintura" na frente. Duas cores na mesma peça não contam como comum. */
export const corComum = (cor: unknown) => { const c = chaveCor(cor); return /^(pintura )?(branco|preto)\b/.test(c) && !/ e |\/|amadeir|madeira/.test(c) }
export const acharCor = <T extends CorCadastro>(cores: T[], resposta: unknown): T | null => {
  const chave = chaveCor(resposta)
  if (!chave) return null
  const iguais = cores.filter(c => chaveCor(c.nome) === chave)
  return iguais.find(c => texto(c.nome).toLowerCase() === chave) || iguais[0] || null
}

/** Lista das cores cadastradas. Uma resposta antiga que saiu do cadastro continua visível, para não sumir do pedido. */
export function opcoesDeCor(cores: CorCadastro[], atual?: string, antigas: OpcaoCor[] = []): OpcaoCor[] {
  const vistas = new Set<string>()
  const lista = cores.map(c => ({ chave: chaveCor(c.nome), label: nomeDaCor(c.nome) })).filter(o => o.chave && !vistas.has(o.chave) && !!vistas.add(o.chave))
  if (!lista.length) return antigas
  const chave = chaveCor(atual)
  if (!chave || vistas.has(chave)) return lista.map(o => o.chave === chave ? { ...o, chave: texto(atual) } : o)
  return [...lista, { chave: texto(atual), label: `${antigas.find(o => o.chave === atual)?.label || texto(atual)} (escolha a cor cadastrada)` }]
}

type ItemComCor = { cor?: string | null; variaveis?: Record<string, string> | null } | null | undefined
/** A cor já gravada no item (importado) vale primeiro; depois a escolhida nas variáveis. */
export const corDoPerfil = (item: ItemComCor) => texto(item?.cor) || texto(item?.variaveis?.wvetro_cor_aluminio) || null
export const corDoAcessorio = (item: ItemComCor) => {
  const cor = texto(item?.variaveis?.wvetro_cor_acessorios)
  return cor && cor !== 'mesma_cor_perfil' ? cor : corDoPerfil(item)
}

/** Quilo ajustado só neste orçamento, por cor (orcamentos.precos_kg). */
export type PrecosKg = Record<string, { valor: number; por?: string | null }>
export const quiloAjustado = (precos: PrecosKg | null | undefined, cor: unknown): number | null => {
  const v = Number(precos?.[chaveCor(cor)]?.valor)
  return v > 0 ? v : null
}
/** Preço do quilo da cor: o ajuste do orçamento vale primeiro; depois o natural mais o adicional. Nulo: cor fora do cadastro. */
export function quiloDaCor(cores: CorCadastro[], cor: unknown, natural: number, precos?: PrecosKg | null): number | null {
  const ajuste = quiloAjustado(precos, cor), c = acharCor(cores, cor)
  return ajuste ?? (c && natural > 0 ? Math.max(0, natural + (Number(c.adicional_kg) || 0)) : null)
}

/** Adicional por quilo da cor escolhida nas variáveis. Nulo: item sem essa escolha ou cor fora do cadastro, o cálculo segue como antes. */
export function adicionalDaCor(cores: CorCadastro[], item: ItemComCor): number | null {
  if (!texto(item?.variaveis?.wvetro_cor_aluminio)) return null
  const cor = acharCor(cores, corDoPerfil(item))
  return cor ? Number(cor.adicional_kg) || 0 : null
}
