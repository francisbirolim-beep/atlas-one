// Fila de orçamentos do W.Vetro para vincular: regras sem banco e sem tela.
import { nomesClientesCompativeis, normalizarNomeClienteWVetro } from './wvetroClienteIdentidade'

export type ConfigFila = { criar_sozinho: boolean; responsaveis: string[]; aviso_min: number }
export type ItemFila = { numero: string; cliente_nome: string | null; cliente_telefone: string | null; cidade: string | null; valor: number | null; itens: number; data_referencia: string | null; vendedor: string | null; situacao_wvetro: string | null; fonte: 'orcamento' | 'pedido' }
export type CardFila = { id: string; numero: number | null; cliente_nome: string | null; cliente_whatsapp?: string | null; cidade: string | null; valor_estimado: number | null; coluna: string | null; created_at: string; criado_por_nome: string | null }

export const chaveFila = (empresaId: string) => `wvetro_fila:${empresaId}`
export function lerConfigFila(v: unknown): ConfigFila {
  let x: any = v
  if (typeof x === 'string') { try { x = JSON.parse(x) } catch { x = null } }
  const min = Number(x?.aviso_min)
  return { criar_sozinho: x?.criar_sozinho === true, responsaveis: Array.isArray(x?.responsaveis) ? x.responsaveis.filter((i: unknown) => typeof i === 'string').slice(0, 20) : [], aviso_min: Number.isInteger(min) && min >= 10 && min <= 480 ? min : 30 }
}
const fone = (v: unknown) => { const d = String(v ?? '').replace(/\D/g, ''); return d.length >= 10 ? d.slice(-8) : '' }
/** Card que nasceu sem dizer de quem é, como os que vêm do grupo do WhatsApp. */
export const cardSemCliente = (nome: unknown) => { const n = normalizarNomeClienteWVetro(nome); return !n || /\bIDENTIFICAR\b/.test(n) || n === 'CLIENTE W VETRO' }

/** Sugestões, da mais provável para a menos. Só ajuda a achar: quem decide é a pessoa. */
export function sugerirCards(item: Pick<ItemFila, 'cliente_nome' | 'cliente_telefone'>, cards: CardFila[]) {
  const nome = normalizarNomeClienteWVetro(item.cliente_nome), primeiro = nome.split(' ')[0], tel = fone(item.cliente_telefone)
  return cards.map(c => {
    const n = normalizarNomeClienteWVetro(c.cliente_nome)
    const [nota, motivo] = nome && (n === nome || nomesClientesCompativeis(nome, n)) ? [4, 'Mesmo nome'] : tel && fone(c.cliente_whatsapp) === tel ? [3, 'Mesmo telefone'] : primeiro.length > 2 && n.split(' ')[0] === primeiro ? [2, 'Primeiro nome igual'] : cardSemCliente(c.cliente_nome) ? [1, 'Card sem cliente'] : [0, '']
    return { ...c, nota: nota as number, motivo: motivo as string }
  }).filter(c => c.nota > 0).sort((a, b) => b.nota - a.nota || b.created_at.localeCompare(a.created_at)).slice(0, 6)
}
export const textoAviso = (n: number) => n === 1 ? '1 orçamento do W.Vetro para vincular' : `${n} orçamentos do W.Vetro para vincular`
