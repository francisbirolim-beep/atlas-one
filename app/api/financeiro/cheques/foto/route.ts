import { NextRequest, NextResponse } from 'next/server'
import { autenticarCompras } from '@/lib/comprasServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { BUCKET_CHEQUES, podeRegistrarCheques } from '@/lib/financeiroChequesServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const tipos = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
const erro = (m: string, s = 400) => NextResponse.json({ error: m }, { status: s, headers: { 'Cache-Control': 'private, no-store' } })

// Envia a foto (frente ou verso) para o bucket privado e devolve o caminho.
// O caminho começa pela empresa do usuário; a RPC confere esse prefixo ao gravar.
export async function POST(req: NextRequest) {
  const u = await autenticarCompras(req)
  if (!u) return erro('Sessão expirada ou inválida.', 401)
  if (!(await podeRegistrarCheques(u))) return erro('Sem permissão para registrar cheques.', 403)
  try {
    const form = await req.formData()
    const arq = form.get('arquivo')
    if (!(arq instanceof File) || arq.size === 0) return erro('Escolha a foto ou o arquivo.')
    if (arq.size > 10 * 1024 * 1024) return erro('Arquivo maior que 10 MB.')
    if (!tipos.includes(arq.type)) return erro('Envie foto (JPG, PNG, WEBP) ou PDF.')
    const lado = form.get('lado') === 'verso' ? 'verso' : form.get('lado') === 'boleto' ? 'boleto' : 'frente'
    const mes = new Date().toISOString().slice(0, 7)
    const ext = arq.type === 'image/jpeg' ? 'jpg' : arq.type === 'application/pdf' ? 'pdf' : arq.type.split('/')[1]
    const path = `${u.empresa_id}/${mes}/${crypto.randomUUID()}-${lado}.${ext}`
    const { error } = await supabaseAdmin.storage.from(BUCKET_CHEQUES).upload(path, Buffer.from(await arq.arrayBuffer()), { contentType: arq.type, upsert: false })
    if (error) { console.error('foto cheque upload', error); return erro('Não foi possível enviar a foto. Tente de novo.', 500) }
    return NextResponse.json({ ok: true, path }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (e) {
    console.error('foto cheque', e)
    return erro('Não foi possível enviar a foto.', 500)
  }
}
