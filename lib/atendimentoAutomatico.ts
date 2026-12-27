// Rodízio, encerramento, avaliação e regras do atendimento. Sem banco: serve para a tela, o servidor e os testes.
import { ehPrioridade, ehUuid } from '@/lib/atendimentoCentral'

export const MENSAGEM_AVALIACAO = 'De 1 a 5, como foi o nosso atendimento? Responda só com o número: 1 é ruim e 5 é ótimo.'
export type Automatico = { rodizio_ativo: boolean; rodizio_usuarios: string[]; encerrar_ativo: boolean; encerrar_horas: number; encerrar_mensagem: string; avaliacao_ativa: boolean; avaliacao_mensagem: string }
export const AUTOMATICO_PADRAO: Automatico = { rodizio_ativo: false, rodizio_usuarios: [], encerrar_ativo: false, encerrar_horas: 48, encerrar_mensagem: '', avaliacao_ativa: false, avaliacao_mensagem: MENSAGEM_AVALIACAO }
export function validarAutomatico(b: any): { valor?: Automatico; erro?: string } {
  const txt = (v: unknown) => String(v ?? '').trim(), usuarios = [...new Set(Array.isArray(b?.rodizio_usuarios) ? b.rodizio_usuarios : [])].filter(ehUuid)
  const v: Automatico = { rodizio_ativo: b?.rodizio_ativo === true, rodizio_usuarios: usuarios, encerrar_ativo: b?.encerrar_ativo === true, encerrar_horas: Number(b?.encerrar_horas), encerrar_mensagem: txt(b?.encerrar_mensagem), avaliacao_ativa: b?.avaliacao_ativa === true, avaliacao_mensagem: txt(b?.avaliacao_mensagem) || MENSAGEM_AVALIACAO }
  if (v.rodizio_ativo && usuarios.length < 2) return { erro: 'Escolha pelo menos duas pessoas para o rodízio.' }
  if (usuarios.length > 50) return { erro: 'O rodízio aceita até 50 pessoas.' }
  if (!Number.isInteger(v.encerrar_horas) || v.encerrar_horas < 4 || v.encerrar_horas > 720) return { erro: 'O encerramento precisa ficar entre 4 horas e 30 dias.' }
  if (v.encerrar_mensagem.length > 1000 || v.avaliacao_mensagem.length > 1000) return { erro: 'As mensagens têm limite de 1.000 letras.' }
  return { valor: v }
}
/** Próximo da fila. Quem saiu do rodízio não trava a vez. */
export const proximoRodizio = (l: string[], ultimo: string | null) => l.length ? l[(l.indexOf(ultimo || '') + 1) % l.length] : null
/** Só o número sozinho vale como nota: "5" e "nota 5" sim, "5 janelas" não. */
export function lerNota(t: unknown): number | null { const m = /^(?:nota\s*)?([1-5])\s*[.!]*$/i.exec(String(t ?? '').trim()); return m ? Number(m[1]) : null }

export type TipoAcaoRegra = 'mensagem' | 'etiqueta_mais' | 'equipe' | 'prioridade' | 'atribuir'
export const ACOES_REGRA: Record<TipoAcaoRegra, string> = { mensagem: 'Responder ao cliente', etiqueta_mais: 'Colocar etiqueta', equipe: 'Colocar na equipe', prioridade: 'Mudar prioridade', atribuir: 'Passar para' }
export type AcaoRegra = { tipo: TipoAcaoRegra; valor: string }
export type CondicoesRegra = { palavras: string[]; quando: 'sempre' | 'aberto' | 'fechado'; contato: 'todos' | 'novo' }
export type Regra = { id: string; nome: string; ativo: boolean; condicoes: CondicoesRegra; acoes: AcaoRegra[] }
const limpo = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export function validarRegra(b: any): { regra?: Omit<Regra, 'id'>; erro?: string } {
  const nome = String(b?.nome ?? '').trim(), c = b?.condicoes || {}, l = Array.isArray(b?.acoes) ? b.acoes : []
  if (nome.length < 2 || nome.length > 80) return { erro: 'Dê um nome para a regra.' }
  const palavras = [...new Set((Array.isArray(c.palavras) ? c.palavras : String(c.palavras ?? '').split(',')).map((x: unknown) => String(x).trim().slice(0, 60)).filter(Boolean))].slice(0, 30) as string[]
  if (!l.length || l.length > 6) return { erro: 'Coloque de 1 a 6 ações.' }
  const acoes: AcaoRegra[] = []
  for (const a of l) {
    const tipo = a?.tipo as TipoAcaoRegra, valor = String(a?.valor ?? '').trim()
    if (!Object.prototype.hasOwnProperty.call(ACOES_REGRA, tipo)) return { erro: 'Há uma ação desconhecida.' }
    if (!(tipo === 'mensagem' ? valor.length > 0 && valor.length <= 2000 : tipo === 'prioridade' ? ehPrioridade(valor) : ehUuid(valor))) return { erro: `Complete a ação "${ACOES_REGRA[tipo]}".` }
    if (acoes.some(x => x.tipo === tipo && tipo !== 'etiqueta_mais')) return { erro: `"${ACOES_REGRA[tipo]}" só pode aparecer uma vez.` }
    acoes.push({ tipo, valor })
  }
  return { regra: { nome, ativo: b?.ativo === true, condicoes: { palavras, quando: ['aberto', 'fechado'].includes(c.quando) ? c.quando : 'sempre', contato: c.contato === 'novo' ? 'novo' : 'todos' }, acoes } }
}
/** Palavra inteira ou frase, sem ligar para acento e maiúscula: "porta" não casa com "portanto". */
export function regraCombina(c: CondicoesRegra, m: { texto: string; aberto: boolean; novo: boolean }) {
  if (c.quando === 'aberto' && !m.aberto || c.quando === 'fechado' && m.aberto || c.contato === 'novo' && !m.novo) return false
  if (!c.palavras.length) return true
  const t = ` ${limpo(m.texto).replace(/[^a-z0-9]+/g, ' ').trim()} `
  return c.palavras.some(p => { const x = limpo(p).replace(/[^a-z0-9]+/g, ' ').trim(); return !!x && t.includes(` ${x} `) })
}
