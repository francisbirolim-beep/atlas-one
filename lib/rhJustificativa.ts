// Justificar falta: a pessoa envia, o RH valida. Enquanto ninguém valida, o dia fica "a validar".
import { contarDias, somarDias } from './rhAfastamento'

export type MotivoJustificativa = 'atestado' | 'comparecimento' | 'legal' | 'outro'
export type Justificativa = { id: string; rh_pessoa_id: string; nome?: string; proprio?: boolean; motivo: MotivoJustificativa; inicio: string; fim: string; hora_de: string | null; hora_ate: string | null; detalhe: string | null; tem_arquivo: boolean; situacao: 'pendente' | 'aceita' | 'recusada' | 'cancelada'; resposta: string | null; decidido_por_nome: string | null; original_em: string | null; created_at: string }
export const MOTIVOS: Record<MotivoJustificativa, string> = { atestado: 'Atestado médico', comparecimento: 'Consulta ou exame', legal: 'Direito previsto em lei', outro: 'Outro motivo' }
export const EXPLICA_MOTIVO: Record<MotivoJustificativa, string> = {
  atestado: 'Envie a foto ou o PDF do atestado. Não escreva a doença.', comparecimento: 'Envie a declaração de comparecimento. Se foi só parte do dia, informe as horas.',
  legal: 'Exemplos: casamento, falecimento na família, nascimento de filho, doação de sangue, convocação da Justiça. Envie o comprovante.', outro: 'Conte o que aconteceu. A empresa decide se aceita.',
}
export const TEXTO_JUSTIFICATIVA: Record<Justificativa['situacao'], string> = { pendente: 'A validar', aceita: 'Aceita', recusada: 'Não aceita', cancelada: 'Cancelada' }
export const EXTENSAO_ARQUIVO: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
export const ehMotivo = (v: unknown): v is MotivoJustificativa => typeof v === 'string' && Object.prototype.hasOwnProperty.call(MOTIVOS, v)
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/, min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))
export const minutosJustificados = (j: { hora_de: string | null; hora_ate: string | null }) => j.hora_de && j.hora_ate ? Math.max(0, min(j.hora_ate) - min(j.hora_de)) : 0

export function erroJustificativa(j: { motivo: unknown; inicio: string; fim: string; hora_de: string; hora_ate: string; detalhe: string; temArquivo: boolean }, hoje: string): string {
  if (!ehMotivo(j.motivo)) return 'Escolha o motivo.'
  const n = contarDias(j.inicio, j.fim)
  if (!n) return 'Confira o primeiro e o último dia.'
  if (n > 180) return 'O período passa de 180 dias. Fale com o RH.'
  if (j.inicio < somarDias(hoje, -90)) return 'Este dia passou há mais de 90 dias. Fale com o RH.'
  if (j.inicio > somarDias(hoje, 60)) return 'O primeiro dia está longe demais. Confira a data.'
  if (j.hora_de || j.hora_ate) {
    if (j.inicio !== j.fim) return 'Parte do dia vale para um dia só.'
    if (!HORA.test(j.hora_de) || !HORA.test(j.hora_ate) || j.hora_ate <= j.hora_de) return 'Confira as horas de início e fim.'
  }
  // Atestado pode vir depois em papel; os outros precisam ao menos de uma explicação.
  return !j.temArquivo && j.detalhe.trim().length < 5 ? 'Envie o documento ou escreva o que aconteceu.' : ''
}
