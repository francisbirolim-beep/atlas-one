// Regras entre as perguntas de uma tipologia (cadastro engenharia_tipologia_regras).
// Função pura: recebe as regras e as respostas já dadas (chave da variável -> chave da opção)
// e devolve, para cada pergunta, o que pode ser escolhido, o padrão, se fica oculta e os avisos.
// Nada aqui é específico de empresa: as regras vêm do cadastro técnico.

export type TipoRegraTipologia = 'permitir' | 'validadas' | 'padrao' | 'ocultar' | 'pergunta'

export type RegraTipologia = {
  id?: string
  tipo: TipoRegraTipologia
  // chave da variável -> opções que ativam a regra. "_contramarco" = com/sem do orçamento.
  quando: Record<string, string[]>
  variavel_chave: string
  opcoes: string[]
  valor_padrao?: string | null
  mensagem?: string | null
  ordem?: number
  ativo?: boolean
}

export type EstadoPergunta = {
  // null = sem restrição (todas as opções do cadastro)
  permitidas: string[] | null
  oculta: boolean
  padrao: string | null
  mensagens: string[]
  // texto que substitui o nome da pergunta (ex.: "Quer manter o arremate?")
  rotulo: string | null
  // null = não há lista de validadas cadastrada
  validadas: string[] | null
}

export const CHAVE_CONTRAMARCO = '_contramarco'
export const AVISO_NAO_VALIDADO = 'ainda não validado com o W.Vetro'

function estadoVazio(): EstadoPergunta {
  return { permitidas: null, oculta: false, padrao: null, mensagens: [], rotulo: null, validadas: null }
}

export function regraSeAplica(regra: RegraTipologia, respostas: Record<string, string>): boolean {
  if (regra.ativo === false) return false
  const quando = regra.quando || {}
  return Object.entries(quando).every(([chave, valores]) => {
    if (!Array.isArray(valores) || !valores.length) return true
    const atual = respostas[chave]
    return !!atual && valores.includes(atual)
  })
}

export function avaliarRegrasTipologia(
  regras: RegraTipologia[],
  respostas: Record<string, string>,
): Record<string, EstadoPergunta> {
  const estados: Record<string, EstadoPergunta> = {}
  const ordenadas = [...(regras || [])].sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0))
  for (const regra of ordenadas) {
    if (!regra?.variavel_chave || !regraSeAplica(regra, respostas)) continue
    const e = (estados[regra.variavel_chave] ||= estadoVazio())
    const opcoes = Array.isArray(regra.opcoes) ? regra.opcoes : []
    if (regra.tipo === 'permitir') {
      // Várias regras de "permitir" ativas ao mesmo tempo: vale o que todas aceitam.
      e.permitidas = e.permitidas === null ? [...opcoes] : e.permitidas.filter(o => opcoes.includes(o))
      if (regra.valor_padrao) e.padrao = regra.valor_padrao
    } else if (regra.tipo === 'validadas') {
      e.validadas = e.validadas === null ? [...opcoes] : Array.from(new Set([...e.validadas, ...opcoes]))
    } else if (regra.tipo === 'padrao') {
      if (regra.valor_padrao && !e.padrao) e.padrao = regra.valor_padrao
    } else if (regra.tipo === 'ocultar') {
      e.oculta = true
    } else if (regra.tipo === 'pergunta') {
      if (regra.mensagem) e.rotulo = regra.mensagem
      continue
    }
    if (regra.mensagem && !e.mensagens.includes(regra.mensagem)) e.mensagens.push(regra.mensagem)
  }
  // O padrão só vale se estiver entre as permitidas.
  for (const e of Object.values(estados)) {
    if (e.permitidas && e.padrao && !e.permitidas.includes(e.padrao)) e.padrao = e.permitidas[0] || null
    if (e.permitidas && e.permitidas.length === 0)
      e.mensagens.push('Nenhuma opção atende às escolhas anteriores. Revise as respostas acima.')
  }
  return estados
}

export function opcaoPermitida(estado: EstadoPergunta | undefined, opcao: string): boolean {
  return !estado?.permitidas || estado.permitidas.includes(opcao)
}

export function opcaoNaoValidada(estado: EstadoPergunta | undefined, opcao: string): boolean {
  return !!opcao && !!estado?.validadas && !estado.validadas.includes(opcao)
}

// Aplica as regras em sequência até estabilizar: corrige respostas que ficaram proibidas
// e preenche padrões das perguntas ainda vazias. Respostas permitidas nunca são trocadas.
export function aplicarRegrasNasRespostas(
  regras: RegraTipologia[],
  respostas: Record<string, string>,
  opcoesPorChave: Record<string, string[]>,
): { respostas: Record<string, string>; estados: Record<string, EstadoPergunta> } {
  let atual = { ...respostas }
  let estados = avaliarRegrasTipologia(regras, atual)
  for (let i = 0; i < 6; i++) {
    let mudou = false
    for (const [chave, opcoes] of Object.entries(opcoesPorChave)) {
      const e = estados[chave]
      if (!e) continue
      if (e.oculta) { if (atual[chave]) { delete atual[chave]; mudou = true } continue }
      const valor = atual[chave] || ''
      const validas = opcoes.filter(o => opcaoPermitida(e, o))
      if (valor && !validas.includes(valor)) {
        const novo = e.padrao && validas.includes(e.padrao) ? e.padrao : (validas.length === 1 ? validas[0] : '')
        if (novo) atual[chave] = novo; else delete atual[chave]
        mudou = true
      } else if (!valor) {
        const novo = e.padrao && validas.includes(e.padrao) ? e.padrao : (validas.length === 1 ? validas[0] : '')
        if (novo) { atual[chave] = novo; mudou = true }
      }
    }
    if (!mudou) break
    estados = avaliarRegrasTipologia(regras, atual)
  }
  return { respostas: atual, estados }
}
