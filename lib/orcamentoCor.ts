// Cor escolhida no orçamento e preço do alumínio por quilo: natural + adicional da cor (testado em scripts/test-orcamento-variaveis-padrao.cjs).
export type CorCadastro = { nome: string; adicional_kg?: number | null }
export type OpcaoCor = { chave: string; label: string }

const texto = (v: unknown) => String(v ?? '').trim()
export const chaveCor = (nome: unknown) => texto(nome).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[\s_]+/g, ' ')

export const acharCor = <T extends CorCadastro>(cores: T[], resposta: unknown): T | null => {
  const chave = chaveCor(resposta)
  return chave ? cores.find(c => chaveCor(c.nome) === chave) || null : null
}

/** Lista das cores cadastradas. Uma resposta antiga que saiu do cadastro continua visível, para não sumir do pedido. */
export function opcoesDeCor(cores: CorCadastro[], atual?: string, antigas: OpcaoCor[] = []): OpcaoCor[] {
  const vistas = new Set<string>()
  const lista = cores.map(c => ({ chave: chaveCor(c.nome), label: texto(c.nome) })).filter(o => o.chave && !vistas.has(o.chave) && !!vistas.add(o.chave))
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

/** Adicional por quilo da cor escolhida nas variáveis. Nulo: item sem essa escolha ou cor fora do cadastro, o cálculo segue como antes. */
export function adicionalDaCor(cores: CorCadastro[], item: ItemComCor): number | null {
  if (!texto(item?.variaveis?.wvetro_cor_aluminio)) return null
  const cor = acharCor(cores, corDoPerfil(item))
  return cor ? Math.max(0, Number(cor.adicional_kg) || 0) : null
}
