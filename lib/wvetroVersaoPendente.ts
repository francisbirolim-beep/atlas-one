// Nova versão de um orçamento W.Vetro que chegou DEPOIS da conferência humana.
// A sincronização nunca sobrescreve o que a equipe conferiu: a versão nova fica
// guardada em wvetro_fluxo.versao_pendente até alguém aceitar ou descartar.
// Ao aceitar, esquadrias que não mudaram no W.Vetro continuam como estavam
// (inclusive correções manuais e conferência); só as que mudaram voltam a pendente.
// Funciona para qualquer empresa (tudo por empresa_id, nada fixo).
import { diferencasItemWVetro, statusItemWVetro } from '@/lib/wvetroValidacaoItem'

type Obj = Record<string, any>
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {})
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : [])
const num = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}

export type VersaoPendenteWVetro = {
  recebida_em: string
  payload_hash: string
  fonte_registro: string
  situacao: string | null
  valor: number | null
  itens: any[]
  fluxo: Obj
}

// JSON estável (chaves ordenadas) para comparar o item cru do W.Vetro.
export function canonicoJson(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(canonicoJson).join(',') + ']'
  if (v && typeof v === 'object') {
    const o = v as Obj
    return '{' + Object.keys(o).sort().map(k => JSON.stringify(k) + ':' + canonicoJson(o[k])).join(',') + '}'
  }
  return JSON.stringify(v ?? null)
}

function chaveWVetro(item: Obj, indice: number) {
  const bruto = obj(item.wvetro_item)
  const id = String(bruto.Id ?? bruto.ItemId ?? '').trim()
  return id ? 'id:' + id : 'pos:' + String(obj(item.variaveis).wvetro_ordem || indice + 1)
}

function mesmoItemWVetro(a: Obj, b: Obj) {
  return canonicoJson(a.wvetro_item ?? null) === canonicoJson(b.wvetro_item ?? null)
    && canonicoJson(a.wvetro_composicao ?? null) === canonicoJson(b.wvetro_composicao ?? null)
}

// Junta a versão nova com a atual. Item igual no W.Vetro: mantém o atual inteiro.
// Item mudado: entra o novo com o MESMO id (a conferência antiga deixa de bater e
// ele volta a pendente sozinho). Item novo: entra pendente. Item removido: sai.
export function mesclarItensVersao(atuais: any[], novos: any[]) {
  const porChave = new Map<string, Obj>()
  atuais.forEach((it, i) => porChave.set(chaveWVetro(obj(it), i), obj(it)))
  const usados = new Set<string>()
  const itens = novos.map((novo, i) => {
    const chave = chaveWVetro(obj(novo), i)
    const atual = porChave.get(chave)
    if (!atual) return { item: novo, situacao: 'novo' as const }
    usados.add(chave)
    if (mesmoItemWVetro(atual, obj(novo))) return { item: atual, situacao: 'igual' as const }
    return { item: { ...obj(novo), id: atual.id }, situacao: 'alterado' as const, antes: atual }
  })
  const removidos = Array.from(porChave.entries()).filter(([k]) => !usados.has(k)).map(([, v]) => v)
  return { itens, removidos }
}

function rotuloItem(it: Obj) {
  const partes = [it.ambiente, it.descricao || it.configuracao_nome || it.tipo_outro_texto,
    it.largura_mm && it.altura_mm ? `${it.largura_mm} x ${it.altura_mm} mm` : null,
    it.quantidade ? `${it.quantidade} un.` : null].filter(Boolean)
  return partes.join(' · ') || 'Esquadria'
}

function contarComposicao(it: Obj) {
  const c = obj(it.wvetro_composicao)
  return { perfis: arr(c.perfis).length, acessorios: arr(c.acessorios).length, vidros: arr(c.vidros).length }
}

// Resumo legível para a tela: o que muda se a versão for aceita.
export function resumoVersaoPendente(orcamento: { itens?: unknown; valor_estimado?: unknown; wvetro_fluxo?: unknown }) {
  const fluxo = obj(orcamento.wvetro_fluxo)
  const pendente = obj(fluxo.versao_pendente) as Partial<VersaoPendenteWVetro>
  if (!pendente.payload_hash) return null
  const atuais = arr(orcamento.itens)
  const { itens, removidos } = mesclarItensVersao(atuais, arr(pendente.itens))
  const barrasAntes = arr(obj(fluxo.payload_bruto).Barras).length
  const barrasDepois = arr(obj(obj(pendente.fluxo).payload_bruto).Barras).length
  return {
    recebidaEm: pendente.recebida_em || null,
    situacaoAntes: fluxo.situacao || null,
    situacaoDepois: pendente.situacao || null,
    virouVenda: String(pendente.situacao || '').toUpperCase() === 'V' && String(fluxo.situacao || '').toUpperCase() !== 'V',
    valorAntes: num(orcamento.valor_estimado) || null,
    valorDepois: pendente.valor ?? null,
    barrasAntes,
    barrasDepois,
    iguais: itens.filter(i => i.situacao === 'igual').length,
    alterados: itens.filter(i => i.situacao === 'alterado').map(i => ({
      item: rotuloItem(obj(i.item)),
      campos: diferencasItemWVetro(obj(i.antes), obj(i.item)),
      valorAntes: num(obj(i.antes).preco_total) || null,
      valorDepois: num(obj(i.item).preco_total) || null,
      composicaoAntes: contarComposicao(obj(i.antes)),
      composicaoDepois: contarComposicao(obj(i.item)),
    })),
    novos: itens.filter(i => i.situacao === 'novo').map(i => rotuloItem(obj(i.item))),
    removidos: removidos.map(rotuloItem),
  }
}

// Aplica a versão aceita: devolve os campos a gravar no orçamento.
export function aplicarVersaoPendente(
  orcamento: { itens?: unknown; valor_estimado?: unknown; wvetro_fluxo?: unknown },
  usuario: { id: string; nome?: string | null },
  agora = new Date().toISOString(),
) {
  const fluxoAntigo = obj(orcamento.wvetro_fluxo)
  const pendente = obj(fluxoAntigo.versao_pendente) as Partial<VersaoPendenteWVetro>
  if (!pendente.payload_hash) throw new Error('Não há versão nova do W.Vetro para aceitar.')
  const { itens: mescla } = mesclarItensVersao(arr(orcamento.itens), arr(pendente.itens))
  const itens = mescla.map(m => m.item)
  const validacoes = obj(fluxoAntigo.validacoes_itens)
  const porItem = Object.keys(validacoes).length > 0 || fluxoAntigo.validacao_por_item === true
  const todos = porItem
    ? itens.length > 0 && itens.every(i => statusItemWVetro(i, { validacoes_itens: validacoes }) !== 'pendente')
    : false
  const valorNovo = pendente.valor ?? null
  const mesmoValor = valorNovo != null && Math.abs(num(orcamento.valor_estimado) - valorNovo) < 0.01
  const { versao_pendente: _descartada, ...restoAntigo } = fluxoAntigo
  void _descartada
  const historico = arr(fluxoAntigo.versoes_aceitas).slice(-19)
  const fluxo: Obj = {
    ...obj(pendente.fluxo),
    ...(porItem ? { validacoes_itens: validacoes, validacao_por_item: true } : {}),
    ...(mesmoValor && restoAntigo.valor_venda_conferencia ? { valor_venda_conferencia: restoAntigo.valor_venda_conferencia } : {}),
    validacao_status: todos ? 'validado' : 'aguardando',
    validado_em: todos ? restoAntigo.validado_em || null : null,
    validado_por_id: todos ? restoAntigo.validado_por_id || null : null,
    validado_por_nome: todos ? restoAntigo.validado_por_nome || null : null,
    validacao_resultado: todos ? restoAntigo.validacao_resultado || null : null,
    versoes_aceitas: [...historico, {
      aceita_em: agora, aceita_por_id: usuario.id, aceita_por_nome: usuario.nome || null,
      hash_anterior: restoAntigo.payload_hash || null, hash_novo: pendente.payload_hash,
      situacao_anterior: restoAntigo.situacao || null, situacao_nova: pendente.situacao || null,
      valor_anterior: num(orcamento.valor_estimado) || null, valor_novo: valorNovo,
    }],
  }
  return { itens, wvetro_fluxo: fluxo, valor_estimado: valorNovo != null && valorNovo > 0 ? valorNovo : orcamento.valor_estimado ?? null }
}

export function descartarVersaoPendente(fluxoAtual: unknown, usuario: { id: string; nome?: string | null }, agora = new Date().toISOString()) {
  const fluxo = obj(fluxoAtual)
  const pendente = obj(fluxo.versao_pendente)
  if (!pendente.payload_hash) throw new Error('Não há versão nova do W.Vetro para descartar.')
  const { versao_pendente: _x, ...resto } = fluxo
  void _x
  return {
    ...resto,
    versao_pendente_descartada: { payload_hash: pendente.payload_hash, descartada_em: agora, descartada_por_id: usuario.id, descartada_por_nome: usuario.nome || null },
  }
}

// Chamado pela sincronização quando a versão nova esbarra numa conferência.
// Grava SOMENTE wvetro_fluxo.versao_pendente; não toca itens, valor nem colunas.
export async function guardarVersaoPendenteWVetro(
  db: any,
  empresaId: string,
  existente: { id: string; updated_at?: string | null; wvetro_fluxo?: unknown },
  versao: Omit<VersaoPendenteWVetro, 'recebida_em'>,
): Promise<'guardada' | 'ja_guardada' | 'descartada_antes' | 'alterado_durante_sincronizacao'> {
  const fluxo = obj(existente.wvetro_fluxo)
  if (String(obj(fluxo.versao_pendente).payload_hash || '') === versao.payload_hash) return 'ja_guardada'
  if (String(obj(fluxo.versao_pendente_descartada).payload_hash || '') === versao.payload_hash) return 'descartada_antes'
  const novo = { ...fluxo, versao_pendente: { ...versao, recebida_em: new Date().toISOString() } }
  let escrita = db.from('orcamentos').update({ wvetro_fluxo: novo, updated_at: new Date().toISOString() })
    .eq('id', existente.id).eq('empresa_id', empresaId)
  escrita = existente.updated_at ? escrita.eq('updated_at', existente.updated_at) : escrita.is('updated_at', null)
  const { data, error } = await escrita.select('id').maybeSingle()
  if (error) throw error
  return data ? 'guardada' : 'alterado_durante_sincronizacao'
}
