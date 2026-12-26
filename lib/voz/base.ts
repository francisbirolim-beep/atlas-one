// Voz natural para os relatórios. Sem banco e sem rede: serve para o servidor e os testes.
import { Mp3Encoder } from '@breezystack/lamejs'

export type ModeloVoz = { nome: string; formato: 'mp3' | 'wav'; instrucoes: boolean; idioma: boolean; custo: (letras: number) => number }
// Preços da Vercel AI Gateway em dólar, conferidos em 26/12/2026. Modelo fora da lista não é chamado.
export const MODELOS_VOZ: Record<string, ModeloVoz> = {
  // US$ 0,5 e US$ 9 por milhão de tokens. Conta folgada: 12 letras por segundo e 32 tokens de áudio por segundo.
  'google/gemini-3.8-flash-tts': { nome: 'Google', formato: 'wav', instrucoes: true, idioma: false, custo: n => n * 0.5e-6 + (n / 12) * 32 * 9e-6 },
  'elevenlabs/eleven-v4': { nome: 'ElevenLabs', formato: 'mp3', instrucoes: false, idioma: true, custo: n => n * 8e-5 },
}
export const LIMITE_MAXIMO_USD = 50
export const chaveVoz = (empresa: string) => `voz_relatorios:${empresa}`
export type ConfigVoz = { ativo: boolean; limiteUsd: number; usuarioId: string | null; metas: boolean; leis: boolean; modelo: string; voz: string }
export const VOZ_PADRAO = { modelo: 'elevenlabs/eleven-v4', voz: 'EXAVITQu4vr4xnSDxMaL' }
/** Empresa sem configuração, ou com configuração ilegível, fica desligada e não gasta nada. */
export function lerConfigVoz(valor: unknown): ConfigVoz {
  let v: any = null; try { v = typeof valor === 'string' ? JSON.parse(valor) : valor } catch { /* desligada */ }
  const n = Number(v?.limiteUsd), escolhida = MODELOS_VOZ[v?.modelo] && typeof v?.voz === 'string' && v.voz
  return { ativo: v?.ativo === true, limiteUsd: Number.isFinite(n) && n > 0 ? Math.min(n, LIMITE_MAXIMO_USD) : 0, usuarioId: typeof v?.usuarioId === 'string' ? v.usuarioId : null, metas: v?.metas === true, leis: v?.leis === true, modelo: escolhida ? v.modelo : VOZ_PADRAO.modelo, voz: escolhida ? v.voz : VOZ_PADRAO.voz }
}
/** Teto de gasto do mês em dólar. */
export const lerLimiteVoz = (valor: unknown): number => { const c = lerConfigVoz(valor); return c.ativo ? c.limiteUsd : 0 }
export const cabeNoLimite = (limite: number, gasto: number, custo: number) => limite > 0 && gasto + custo <= limite + 1e-9
/** Começo do mês no horário de Brasília. */
export const inicioDoMes = (agora: Date) => new Date(`${new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(agora).slice(0, 8)}01T00:00:00-03:00`).toISOString()

/** WAV PCM de 16 bits, um canal, para MP3: o WhatsApp não toca WAV como áudio. */
export function wavParaMp3(wav: Buffer): { mp3: Buffer; segundos: number } {
  if (wav.length < 44 || wav.toString('latin1', 0, 4) !== 'RIFF' || wav.toString('latin1', 8, 12) !== 'WAVE') throw Error('Áudio em formato inesperado.')
  let taxa = 0, inicio = 0, fim = 0
  for (let p = 12; p + 8 <= wav.length;) {
    const id = wav.toString('latin1', p, p + 4), tam = wav.readUInt32LE(p + 4), c = p + 8
    if (id === 'fmt ') {
      if (wav.readUInt16LE(c + 2) !== 1 || wav.readUInt16LE(c + 14) !== 16) throw Error('Áudio em formato inesperado.')
      taxa = wav.readUInt32LE(c + 4)
    }
    // Quem gera em fluxo pode declarar um tamanho maior que o arquivo.
    if (id === 'data') { inicio = c; fim = Math.min(c + tam, wav.length); break }
    p = c + tam + (tam % 2)
  }
  const n = Math.floor((fim - inicio) / 2)
  if (!taxa || n <= 0) throw Error('Áudio vazio.')
  const pcm = new Int16Array(n); for (let i = 0; i < n; i++) pcm[i] = wav.readInt16LE(inicio + i * 2)
  const enc = new Mp3Encoder(1, taxa, 64), partes: Uint8Array[] = []
  for (let i = 0; i < n; i += 1152) { const b = enc.encodeBuffer(pcm.subarray(i, i + 1152)); if (b.length) partes.push(new Uint8Array(b)) }
  const f = enc.flush(); if (f.length) partes.push(new Uint8Array(f))
  return { mp3: Buffer.concat(partes), segundos: Math.round(n / taxa * 10) / 10 }
}
