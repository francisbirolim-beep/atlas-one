// IA geral do Atlas: descobre de qual setor é a pergunta e encaminha para a IA daquele setor.
// Só palavras-chave (sem custo de IA). Se nada bater, usa o primeiro especialista liberado para o usuário.
import type { AIModulo } from './types'

const PALAVRAS: Array<[AIModulo, RegExp]> = [
  ['financeiro', /\b(financeir|receber|recebiment|pagament|pagar|boleto|cheque|caixa|fluxo de caixa|parcela|inadimpl|cobran|vencid|dre|saldo)/],
  ['compras', /\b(compra|comprar|cotac|fornecedor|pedido de compra|nota fiscal|\bnf\b|entrada de nota|vidro.{0,20}pedid)/],
  ['estoque', /\b(estoque|saldo de estoque|almoxarif|inventario|contagem|sobra|retalho|recebimento de mercadoria)/],
  ['producao', /\b(produc|corte|cortar|montagem|ordem de produc|fabrica|usinagem|plano de corte)/],
  ['instalacao', /\b(instala|instalador|agendamento|montar na obra|checklist de obra|assistenc|pos.venda)/],
  ['medicao_final', /\b(medic|medida final|medir|trena|vao|vaos)/],
  ['engenharia', /\b(engenharia|tipologia|formula|folga|perfil tecnico|projeto tecnico|desenho)/],
  ['orcamento', /\b(orcament|orcar|w\.?vetro|preco de venda|margem)/],
  ['comercial', /\b(cliente|lead|visita|prospec|follow|vendedor|venda|crm|meta|comiss)/],
  ['rh', /\b(rh|funcionari|colaborador|ferias|ponto|folha|salari|contrat(ar|acao)|demiss)/],
  ['marketing', /\b(marketing|campanha|instagram|post|anuncio|propaganda|conteudo)/],
  ['qualidade', /\b(qualidade|nao conformidade|retrabalho|defeito|reclamac)/],
  ['gestao', /\b(indicador|gargalo|resultado da empresa|faturamento|lucro|gestao|prioridade)/],
]

const normalizar = (t: string) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Escolhe o setor da pergunta entre os especialistas que o usuário pode usar. */
export function classificarModulo(pergunta: string, disponiveis: AIModulo[]): AIModulo | null {
  if (!disponiveis.length) return null
  const t = normalizar(pergunta)
  let melhor: AIModulo | null = null
  let pontos = 0
  for (const [modulo, re] of PALAVRAS) {
    if (!disponiveis.includes(modulo)) continue
    const n = (t.match(new RegExp(re.source, 'g')) || []).length
    if (n > pontos) { pontos = n; melhor = modulo }
  }
  return melhor || (disponiveis.includes('gestao') ? 'gestao' : disponiveis[0])
}

/** Grupo do menu lateral → especialista daquele setor. */
export const MODULO_DO_GRUPO_MENU: Record<string, AIModulo> = {
  Comercial: 'comercial',
  Compras: 'compras',
  Engenharia: 'engenharia',
  Financeiro: 'financeiro',
  'Produção': 'producao',
  RH: 'rh',
  'Assistência': 'instalacao',
}

const ARTIGO_DO_GRUPO: Record<string, string> = { Compras: 'de', Engenharia: 'da', 'Produção': 'da', 'Assistência': 'da' }

/** Item de IA no fim de cada setor. O mesmo no menu do computador e no do celular. */
export function itemIADoGrupo(grupo: string): { href: string; label: string; modulo: AIModulo } | null {
  const modulo = MODULO_DO_GRUPO_MENU[grupo]
  if (!modulo) return null
  return { modulo, href: `/atlas-ia/especialistas?modulo=${modulo}`, label: `IA ${ARTIGO_DO_GRUPO[grupo] || 'do'} ${grupo}` }
}
