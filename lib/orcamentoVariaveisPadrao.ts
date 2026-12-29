// Respostas iniciais das variáveis de uma tipologia no orçamento (testado em scripts/test-orcamento-variaveis-padrao.cjs).
import { aplicarRegrasNasRespostas, avaliarRegrasTipologia, CHAVE_CONTRAMARCO, type RegraTipologia } from './engenhariaRegrasTipologia'

// Chaves gravadas pela própria escolha da tipologia. Sozinhas, não contam como resposta do usuário.
const AUTOMATICAS = new Set(['folhas', 'numero_folhas', 'atlas_medida_layout', 'largura_esquerda_mm', 'largura_direita_mm'])
type Respostas = Record<string, string>
type Entrada = { regras: RegraTipologia[]; opcoes: Record<string, string[]>; contramarco?: string | null; padroes: Respostas; referencia: Respostas; atuais: Respostas }

export const semRespostas = (v: Respostas | null | undefined) => !Object.entries(v || {}).some(([k, x]) => !AUTOMATICAS.has(k) && String(x || '').trim())

const comContexto = (r: Respostas, contramarco?: string | null): Respostas => contramarco === 'com' || contramarco === 'sem' ? { ...r, [CHAVE_CONTRAMARCO]: contramarco } : r
const semContexto = ({ [CHAVE_CONTRAMARCO]: _, ...r }: Respostas) => r

/** Ordem: o que já foi respondido, as regras do cadastro, a referência histórica e, por último, o padrão geral. */
export function respostasIniciais({ regras, opcoes, contramarco, padroes, referencia, atuais }: Entrada): Respostas {
  const preenchidas = (r: Respostas) => Object.fromEntries(Object.entries(r).filter(([, v]) => String(v || '').trim()))
  // Regra de padrão sem valor: a pessoa precisa escolher, então nenhum valor histórico ou geral entra no lugar dela.
  const escolher = new Set(regras.filter(r => r.ativo !== false && r.tipo === 'padrao' && !r.valor_padrao).map(r => r.variavel_chave))
  const sugeridas = Object.fromEntries(Object.entries({ ...padroes, ...preenchidas(referencia) }).filter(([k]) => !escolher.has(k)))
  const porRegra = regras.length ? aplicarRegrasNasRespostas(regras, comContexto(preenchidas(atuais), contramarco), opcoes).respostas : preenchidas(atuais)
  return ajustarRespostas(regras, opcoes, contramarco, { ...sugeridas, ...semContexto(porRegra) })
}

/** Reaplica as regras depois de cada mudança. Sem regras cadastradas, nada muda. */
export function ajustarRespostas(regras: RegraTipologia[], opcoes: Record<string, string[]>, contramarco: string | null | undefined, respostas: Respostas): Respostas {
  if (!regras.length) return respostas
  const r = aplicarRegrasNasRespostas(regras, comContexto(respostas, contramarco), opcoes)
  // Medida digitada de uma pergunta que ficou oculta também sai.
  return semContexto(Object.fromEntries(Object.entries(r.respostas).filter(([k]) => !r.estados[k]?.oculta)))
}

export const estadosDasPerguntas = (regras: RegraTipologia[], contramarco: string | null | undefined, respostas: Respostas) => avaliarRegrasTipologia(regras, comContexto(respostas, contramarco))
