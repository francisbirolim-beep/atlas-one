import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant } from '@/lib/tenantServer'
import { canalEnvio, configAvisos, destinoAvisos, salvarAvisos } from '@/lib/vigia/avisosServidor'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const json = (d: unknown, status = 200) => NextResponse.json(d, { status, headers: { 'Cache-Control': 'private, no-store' } })
async function entrar(req: NextRequest) {
  const u = await autenticarTenant(req)
  return !u ? { r: json({ error: 'Sessão inválida.' }, 401) } : u.role !== 'master' ? { r: json({ error: 'Acesso reservado ao Master.' }, 403) } : { u }
}
export async function GET(req: NextRequest) {
  const { u, r } = await entrar(req); if (!u) return r!
  try {
    const c = await configAvisos(u.empresa_id), meu = c.usuarioId === u.id
    return json({ ok: true, ativo: c.ativo && meu, outro: c.ativo && !meu, hora: c.hora, dia: c.dia, confirmado: !!(await destinoAvisos(u.empresa_id, u.id)), numero: !!(await canalEnvio(u.empresa_id)) })
  } catch (e) { console.error('vigia avisos', e); return json({ error: 'Não foi possível carregar os avisos.' }, 500) }
}
export async function POST(req: NextRequest) {
  const { u, r } = await entrar(req); if (!u) return r!
  const b = await req.json().catch(() => ({})), hora = Number(b?.hora), dia = Number(b?.dia ?? 5)
  if (typeof b?.ativo !== 'boolean' || !Number.isInteger(hora) || hora < 7 || hora > 20 || !Number.isInteger(dia) || dia < 0 || dia > 6) return json({ error: 'Dados inválidos.' }, 400)
  try {
    if (b.ativo && !await destinoAvisos(u.empresa_id, u.id)) return json({ error: 'Confirme primeiro o seu número em Chat, WhatsApp particular.' }, 409)
    const c = await configAvisos(u.empresa_id)
    await salvarAvisos(u.empresa_id, { ativo: b.ativo, hora, dia, usuarioId: u.id, desde: b.ativo ? (c.ativo && c.usuarioId === u.id ? c.desde : new Date().toISOString()) : null })
    return json({ ok: true })
  } catch (e) { console.error('vigia avisos', e); return json({ error: 'Não foi possível salvar.' }, 500) }
}
