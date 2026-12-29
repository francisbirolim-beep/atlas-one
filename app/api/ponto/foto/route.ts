import { NextRequest } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { autenticarPonto, BUCKET_FOTOS, podeAprovarPonto } from '@/lib/rhPontoServer'
import { erroRH, okRH, uuidRH } from '@/lib/rhRotaServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Só a própria pessoa e quem aprova. O link vence em 60 segundos.
export async function GET(req: NextRequest) {
  const a = await autenticarPonto(req); if (a.negado) return a.negado
  const pessoa = req.nextUrl.searchParams.get('teste')
  if (uuidRH(pessoa)) try {
    const t = await supabaseAdmin.from('rh_ponto_testes').select('usuario_id,foto_path').eq('empresa_id', a.u.empresa_id).eq('rh_pessoa_id', pessoa).maybeSingle()
    if (t.error) throw t.error
    if (!t.data?.foto_path || (t.data.usuario_id !== a.u.id && !(await podeAprovarPonto(a.u)))) return erroRH('Foto não encontrada.', 404)
    const s = await supabaseAdmin.storage.from(BUCKET_FOTOS).createSignedUrl(t.data.foto_path, 60)
    if (s.error) throw s.error
    return okRH({ url: s.data.signedUrl })
  } catch (e) { console.error('Ponto foto de teste GET', e); return erroRH('Não foi possível abrir a foto.', 500) }
  const id = req.nextUrl.searchParams.get('marcacao')
  if (!uuidRH(id)) return erroRH('Batida inválida.')
  try {
    const m = await supabaseAdmin.from('rh_ponto_marcacoes').select('id,usuario_id').eq('empresa_id', a.u.empresa_id).eq('id', id).maybeSingle()
    if (m.error) throw m.error
    if (!m.data || (m.data.usuario_id !== a.u.id && !(await podeAprovarPonto(a.u)))) return erroRH('Foto não encontrada.', 404)
    const e = await supabaseAdmin.from('rh_ponto_evidencias').select('foto_path').eq('empresa_id', a.u.empresa_id).eq('marcacao_id', id).maybeSingle()
    if (e.error) throw e.error
    if (!e.data?.foto_path) return erroRH('Foto não encontrada.', 404)
    const s = await supabaseAdmin.storage.from(BUCKET_FOTOS).createSignedUrl(e.data.foto_path, 60)
    if (s.error) throw s.error
    return okRH({ url: s.data.signedUrl })
  } catch (e) { console.error('Ponto foto GET', e); return erroRH('Não foi possível abrir a foto.', 500) }
}
