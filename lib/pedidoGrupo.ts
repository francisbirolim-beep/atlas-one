// O que ainda falta num pedido vindo do grupo de orçamento. Olha o card como está agora, não o que foi lido no começo.
type Card = { cliente_nome?: string | null; cidade?: string | null; acabamento?: string | null; tipo_esquadria?: string | null; largura_mm?: number | null; altura_mm?: number | null; itens?: any[] | null }
export const semCliente = (nome: unknown) => { const n = String(nome ?? '').trim(); return !n || /^cliente a identificar$/i.test(n) }
export function faltaNoPedido(card: Card): string[] {
  const itens = Array.isArray(card.itens) ? card.itens : [], falta: string[] = []
  if (semCliente(card.cliente_nome)) falta.push('cliente')
  if (!itens.length) falta.push('itens')
  else {
    if (itens.some(i => !i?.tipo_esquadria || (i.tipo_esquadria === 'outro' && !String(i.tipo_outro_texto || i.descricao || '').trim()))) falta.push('tipo da peça')
    if (itens.some(i => !(Number(i?.largura_mm) > 0 && Number(i?.altura_mm) > 0))) falta.push('medidas')
  }
  if (!String(card.acabamento ?? '').trim() && !(itens.length && itens.every(i => String(i?.cor || '').trim()))) falta.push('cor')
  if (!String(card.cidade ?? '').trim()) falta.push('cidade')
  return falta
}
