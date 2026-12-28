// Padrões técnicos que o Atlas entrega prontos para a fila "Validar tipologias" (Engenharia).
// Novas famílias (giro, pivotante, linha 30, linha 42...) entram aqui com o mesmo formato.
import type { RegraTipologia } from '@/lib/engenhariaRegrasTipologia'
import type { AmostraWvetro, MetaFila, ReceitaFila } from '@/lib/validacaoTipologias'
import { CENTRAIS, receitaPortaCorrer, type LinhaCorrer } from './portasCorrer'
import referencias from './portasCorrerReferencias.json'

export type PerguntaPadrao = { chave: string; ordem: number; obrigatorio: boolean }
export type PadraoTipologia = { chaveTipologia: string; label: string; irma: string; categoria: 'porta' | 'janela'; revisao: number; configuracaoChave: string; receita: ReceitaFila | null; perguntas: { variaveis: PerguntaPadrao[]; regras: RegraTipologia[] }; fila: MetaFila }
type Referencias = Record<string, { comparados: number; total: number; referencias: AmostraWvetro[] } | undefined>

const CANTO = ['canto_fixas', 'canto_lateral'], CORRIDA = ['todas_moveis', 'fixa_movel_esquerda', 'fixa_movel_direita']
const ORDEM = ['perfil_contramarco', 'montagem_contramarco', 'arremate', 'fechadura', 'reforco_aba', 'montante_lateral_movel', 'montante_mao_amigo', 'trilho', 'arremate_piso', 'montagem', 'folhas_lado_esquerdo', 'largura_parede_esquerda_mm', 'largura_parede_direita_mm', 'largura_inferior_folha', 'perfil_superior_folha', 'usa_travessa', 'altura_travessa_mm', 'usa_bandeira', 'altura_bandeira_mm', 'baguete', 'puxador', 'roldana', 'folga_largura_mm', 'folga_altura_mm', 'folhas']

function perguntasPortaCorrer(linha: LinhaCorrer, n: number, refs: AmostraWvetro[]) {
  const suprema = linha === 'suprema', receita = receitaPortaCorrer(linha, n)
  const calculadas = receita?.variaveis[0].opcoes || [], permiteCentral = n === 4 || n === 6 || n === 8
  const montagens = [...CORRIDA, ...(permiteCentral ? CENTRAIS : []), ...(n >= 3 ? CANTO : [])]
  const regras: RegraTipologia[] = []
  const regra = (tipo: RegraTipologia['tipo'], variavel_chave: string, opcoes: string[] = [], valor_padrao: string | null = null, mensagem: string | null = null, quando: Record<string, string[]> = {}) => regras.push({ tipo, quando, variavel_chave, opcoes, valor_padrao, mensagem, ordem: 10 + regras.length })
  const sem = { _contramarco: ['sem'] }, com = { _contramarco: ['com'] }
  regra('permitir', 'perfil_contramarco', ['sem_contramarco', 'cm200', 'cm060'])
  regra('permitir', 'perfil_contramarco', ['sem_contramarco'], 'sem_contramarco', null, sem)
  regra('ocultar', 'perfil_contramarco', [], null, null, sem)
  regra('ocultar', 'montagem_contramarco', [], null, null, sem)
  regra('permitir', 'perfil_contramarco', ['cm200', 'cm060'], 'cm200', null, com)
  regra('padrao', 'montagem_contramarco', [], 'conector_plastico')
  regra('permitir', 'arremate', ['face_interna'], 'face_interna', 'Com contramarco o arremate é sempre na face interna.', com)
  regra('pergunta', 'arremate', [], null, 'Sem contramarco: quer manter o arremate?', sem)
  regra('padrao', 'arremate', [], null, 'Sem contramarco, escolha se vai ter arremate.', sem)
  regra('padrao', 'fechadura', [], 'sim')
  regra('padrao', 'reforco_aba', [], 'sim')
  const largos = ['largo_sem_reforco', 'largo_reforco_aba', 'largo_reforco_aba_dupla']
  regra('permitir', 'montante_lateral_movel', suprema ? ['comum_sem_reforco', ...largos] : largos)
  regra('permitir', 'montante_lateral_movel', largos, 'largo_reforco_aba', suprema ? 'Com fechadura o perfil lateral tem que ser largo.' : null, { fechadura: ['sim'] })
  regra('permitir', 'montante_lateral_movel', ['largo_reforco_aba', 'largo_reforco_aba_dupla'], 'largo_reforco_aba', 'Com reforço de aba, escolha só aba interna ou aba dupla.', { reforco_aba: ['sim'] })
  regra('permitir', 'montante_lateral_movel', suprema ? ['comum_sem_reforco', 'largo_sem_reforco'] : ['largo_sem_reforco'], null, null, { reforco_aba: ['nao'] })
  if (!suprema) regra('permitir', 'montante_mao_amigo', ['comum_sem_reforco', 'comum_reforco_interno', 'comum_reforco_externo', 'comum_reforco_interno_externo'])
  regra('padrao', 'montante_mao_amigo', [], null, suprema ? 'Escolha conforme a obra. O comum é o mais usado e o largo é para porta muito grande. O reforço depende da pressão do vento.' : 'Escolha conforme a obra. O reforço depende da pressão do vento.')
  regra('permitir', 'trilho', ['embutir'], 'embutir')
  regra('padrao', 'arremate_piso', [], 'nao')
  regra('ocultar', 'arremate_piso')
  regra('permitir', 'montagem', montagens, calculadas[0] || 'todas_moveis')
  regra('ocultar', 'folhas_lado_esquerdo', [], null, null, { montagem: montagens.filter(m => !CANTO.includes(m)) })
  if (n >= 3) {
    regra('permitir', 'folhas_lado_esquerdo', Array.from({ length: n - 1 }, (_, i) => String(i + 1)), String(Math.ceil(n / 2)), 'As outras folhas ficam do lado direito.', { montagem: CANTO })
  }
  for (const lado of ['esquerda', 'direita']) regra('ocultar', `largura_parede_${lado}_mm`, [], null, null, { montagem: montagens.filter(m => !CANTO.includes(m)) })
  if (suprema) regra('padrao', 'largura_inferior_folha', [], 'perfil_su225')
  regra('ocultar', 'altura_travessa_mm', [], null, null, { usa_travessa: ['nao'] })
  regra('padrao', 'usa_travessa', [], 'nao')
  regra('padrao', 'usa_bandeira', [], 'nao')
  regra('ocultar', 'altura_bandeira_mm', [], null, null, { usa_bandeira: ['nao'] })
  regra('permitir', 'puxador', ['nao', '600', '800', '1000', '1200'], 'nao')
  regra('permitir', 'roldana', suprema ? ['80kg', '100kg', '200kg'] : ['100kg', '200kg'], '100kg', 'Porta muito larga usa a roldana de 200 kg.')
  // O que já apareceu igual em orçamento do W.Vetro. O resto fica com o aviso até alguém validar.
  const provadas: Record<string, Set<string>> = {}
  for (const chave of ['perfil_contramarco', 'arremate', 'fechadura', 'reforco_aba', 'montante_lateral_movel', 'montante_mao_amigo', 'trilho', 'montagem', 'usa_travessa', 'baguete', 'puxador', 'usa_bandeira', 'roldana', ...(suprema ? ['largura_inferior_folha'] : [])])
    provadas[chave] = new Set(refs.map(r => r.opcoes[chave]).filter(Boolean))
  for (const [chave, v] of Object.entries(provadas)) regra('validadas', chave, Array.from(v))
  const variaveis = ORDEM.filter(c => suprema || !['largura_inferior_folha', 'perfil_superior_folha'].includes(c)).map((chave, i) => ({ chave, ordem: i + 1, obrigatorio: chave !== 'largura_inferior_folha' }))
  return { variaveis, regras }
}

const NOMES: Record<string, string> = { todas_moveis: 'todas móveis', fixa_movel_esquerda: 'uma fixa e uma móvel', abertura_central_lateral: 'abertura no meio e nas laterais', abertura_central_fixas: 'abertura no meio com laterais fixas' }

function pendenciasPortaCorrer(linha: LinhaCorrer, n: number, receita: ReceitaFila | null, refs: AmostraWvetro[], comparados: number, iguais: number) {
  const lista: string[] = []
  if (!receita) return ['Falta um orçamento desta porta no W.Vetro para tirar o desconto das folhas e os perfis do marco. A partir de 7 folhas o trilho é adaptado: confirmar quais perfis usa.']
  const tem = (f: (o: Record<string, string>) => boolean) => refs.some(r => f(r.opcoes))
  const semProva = receita.variaveis[0].opcoes.filter(m => m !== 'fixa_movel_direita' && !tem(o => o.montagem === m)).map(m => NOMES[m])
  if (semProva.length) lista.push(`Sem orçamento igual no W.Vetro, calculado pela sequência das outras portas: ${semProva.join('; ')}.`)
  if (!receita.variaveis[0].opcoes.includes('todas_moveis')) lista.push('Todas correndo para o mesmo lado (8 planos) ainda não calcula: falta o trilho adaptado.')
  if (!tem(o => o.perfil_contramarco === 'cm200')) lista.push('Com contramarco, segue o desconto conferido na porta de 4 folhas Suprema: contramarco 48 mm menor que o vão na largura e 24 mm na altura.')
  if (linha === 'suprema' && n !== 4) lista.push('Mão de amigo larga usa o desconto medido na porta de 4 folhas.')
  if (n === 5 || n === 6) lista.push('Os orçamentos do W.Vetro com todas correndo não trazem a vedação superior. Conferir se precisa.')
  if (linha === 'gold') lista.push('Com vidro de 6 mm o W.Vetro troca a guarnição GUA259 pela GUA256, no mesmo comprimento.')
  if (n >= 3) lista.push('Porta de canto ainda não calcula: falta um orçamento no W.Vetro com a largura de cada parede anotada.')
  lista.push('Bandeira, travessa e puxador aparecem no desenho, mas ainda não entram no material.')
  if (comparados > iguais) lista.push(`${comparados - iguais} orçamentos antigos dão diferença porque o W.Vetro usava outro desconto, em geral 1 a 3 mm por folha, ou tinham peça trocada na mão.`)
  return lista
}

function portasDeCorrer(): PadraoTipologia[] {
  return (['suprema', 'gold'] as const).flatMap(linha => [2, 3, 4, 5, 6, 7, 8].map(n => {
    const nome = linha === 'suprema' ? 'Suprema' : 'Gold', r = (referencias as unknown as Referencias)[linha + n], refs = r?.referencias || [], receita = receitaPortaCorrer(linha, n)
    const chave = (k: number) => `l_${linha}_porta_de_correr_0${k}_folhas`
    return {
      chaveTipologia: chave(n), label: `Porta De Correr 0${n} Folhas (L. ${nome})`, irma: chave(4), categoria: 'porta' as const, revisao: 1, configuracaoChave: 'padrao_porta_correr_v1', receita,
      perguntas: perguntasPortaCorrer(linha, n, refs),
      fila: { linha: nome, grupo: 'Porta de correr', folhas: n, situacao: receita ? 'a_validar' as const : 'falta_dado' as const, iguais: r?.total || 0, comparados: r?.comparados || 0, pendencias: pendenciasPortaCorrer(linha, n, receita, refs, r?.comparados || 0, r?.total || 0), referencias: refs },
    }
  }))
}

export const PADROES_TIPOLOGIA: PadraoTipologia[] = portasDeCorrer()
