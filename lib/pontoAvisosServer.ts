import { supabaseAdmin } from '@/lib/supabaseAdmin'
// eslint-disable-next-line @typescript-eslint/no-require-imports
const webpush = require('web-push') as { generateVAPIDKeys(): { publicKey: string; privateKey: string }; sendNotification(s: unknown, corpo: string, o: unknown): Promise<unknown> }

export type Aparelho = { id: string; empresa_id: string; usuario_id: string; endpoint: string; p256dh: string; auth: string }
type Chave = { publica: string; privada: string }

export async function chaveAviso(): Promise<Chave> {
  const ler = async () => { const r = await supabaseAdmin.from('rh_ponto_chave_aviso').select('publica,privada').eq('id', true).maybeSingle(); if (r.error) throw r.error; return r.data as Chave | null }
  const ja = await ler(); if (ja) return ja
  const k = webpush.generateVAPIDKeys(), i = await supabaseAdmin.from('rh_ponto_chave_aviso').insert({ id: true, publica: k.publicKey, privada: k.privateKey })
  // Duas criações ao mesmo tempo: vale a que entrou primeiro.
  if (i.error && i.error.code !== '23505') throw i.error
  const c = await ler(); if (!c) throw new Error('Chave de aviso ausente'); return c
}

/** Devolve quantos aparelhos receberam. Assinatura que o celular já descartou é desligada. */
export async function enviarAviso(aparelhos: Aparelho[], texto: { title: string; body: string }, chave: Chave, tag: string): Promise<number> {
  const r = await Promise.all(aparelhos.map(async a => {
    try {
      await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, JSON.stringify({ ...texto, tag, href: '/ponto' }), { vapidDetails: { subject: 'https://atlasonesystem.com', publicKey: chave.publica, privateKey: chave.privada }, TTL: 600, urgency: 'high', timeout: 8000 })
      return true
    } catch (e) {
      const s = (e as { statusCode?: number }).statusCode
      if (s === 404 || s === 410) await supabaseAdmin.from('rh_ponto_aparelhos').update({ ativo: false, updated_at: new Date().toISOString() }).eq('id', a.id)
      else console.error('Ponto aviso', s || e)
      return false
    }
  }))
  return r.filter(Boolean).length
}
