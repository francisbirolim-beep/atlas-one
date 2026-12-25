// Lembrete de bater o ponto: qual aviso cabe neste minuto. Só contas, sem banco e sem envio.
import type { DiaJornada } from './rhJornada'

export type ConfigLembretes = { ativo: boolean; antes: number; depois: number }
export type Lembrete = { indice: number; etapa: 'antes' | 'depois'; tipo: string; hora: number }
export const LEMBRETES_PADRAO: ConfigLembretes = { ativo: true, antes: 2, depois: 5 }
const inteiro = (v: unknown, min: number, max: number) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max
export const configValida = (v: any): v is ConfigLembretes => typeof v?.ativo === 'boolean' && inteiro(v.antes, 0, 30) && inteiro(v.depois, 0, 60)
export function lerConfigLembretes(valor: unknown): ConfigLembretes {
  try { const v = typeof valor === 'string' ? JSON.parse(valor) : valor; return configValida(v) ? { ativo: v.ativo, antes: v.antes, depois: v.depois } : LEMBRETES_PADRAO } catch { return LEMBRETES_PADRAO }
}
export const chaveLembretes = (empresaId: string) => `ponto_lembretes:${empresaId}`

const min = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5))
/** Horários em que se espera batida hoje. A volta do almoço conta a partir da saída real, igual à folha. */
export function horariosEsperados(d: DiaJornada, batidas: number[]): (Omit<Lembrete, 'etapa' | 'hora'> & { hora: number | null })[] {
  if (!d.trabalha || !d.entrada || !d.saida || d.saida < d.entrada) return [] // Turno que vira o dia ainda não é calculado na folha.
  if (!d.intervalo_min) return [{ indice: 0, tipo: 'Entrada', hora: min(d.entrada) }, { indice: 1, tipo: 'Saída', hora: min(d.saida) }]
  const almoco = d.intervalo_inicio ? min(d.intervalo_inicio) : null, saiu = batidas[1] ?? almoco
  return [{ indice: 0, tipo: 'Entrada', hora: min(d.entrada) }, { indice: 1, tipo: 'Saída para o almoço', hora: almoco }, { indice: 2, tipo: 'Volta do almoço', hora: saiu === null ? null : saiu + d.intervalo_min }, { indice: 3, tipo: 'Saída', hora: min(d.saida) }]
}
const JANELA = 3 // A rotina roda a cada minuto; a folga cobre um atraso. Quem repete é barrado no banco.
export function lembretesAgora(agora: number, d: DiaJornada, batidas: number[], c: ConfigLembretes): Lembrete[] {
  if (!c.ativo) return []
  const r: Lembrete[] = [], cabe = (t: number) => agora >= t && agora < t + JANELA
  for (const e of horariosEsperados(d, batidas)) {
    if (e.hora === null || batidas.length > e.indice) continue
    if (cabe(e.hora - c.antes)) r.push({ indice: e.indice, etapa: 'antes', tipo: e.tipo, hora: e.hora })
    else if (c.depois > 0 && cabe(e.hora + c.depois)) r.push({ indice: e.indice, etapa: 'depois', tipo: e.tipo, hora: e.hora })
  }
  return r.slice(-1)
}
const relogio = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
export const textoLembrete = (l: Lembrete) => l.etapa === 'antes'
  ? { title: 'Hora de bater o ponto', body: `${l.tipo} às ${relogio(l.hora)}. Toque para abrir.` }
  : { title: 'Você ainda não bateu o ponto', body: `${l.tipo} era às ${relogio(l.hora)}. Toque para abrir.` }

// Só os serviços de aviso dos navegadores: o servidor nunca chama um endereço qualquer enviado pela tela.
export function endpointValido(v: unknown): v is string {
  if (typeof v !== 'string' || v.length > 1000) return false
  try { const u = new URL(v); return u.protocol === 'https:' && !u.port && !u.username && (u.hostname === 'fcm.googleapis.com' || ['.push.apple.com', '.push.services.mozilla.com', '.notify.windows.com'].some(h => u.hostname.endsWith(h))) } catch { return false }
}
