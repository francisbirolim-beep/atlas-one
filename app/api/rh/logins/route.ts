import { NextRequest } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { autorizarRH, erroRH, okRH, pessoaDaEmpresa, uuidRH } from '@/lib/rhRotaServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Logins do Atlas que ainda não foram ligados a ninguém do RH.
export async function GET(req: NextRequest) {
  const a = await autorizarRH(req, true); if (a.negado) return a.negado
  const e = a.u.empresa_id
  const [u, p, i] = await Promise.all([
    supabaseAdmin.from('usuarios').select('id,nome,cargo,email').eq('empresa_id', e).order('nome').limit(1000),
    supabaseAdmin.from('rh_pessoas').select('usuario_id').eq('empresa_id', e).not('usuario_id', 'is', null).limit(1000),
    supabaseAdmin.from('rh_logins_ignorados').select('usuario_id').eq('empresa_id', e).limit(1000),
  ])
  if (u.error || p.error || i.error) { console.error('RH logins GET', u.error || p.error || i.error); return erroRH('Não foi possível conferir os logins.', 500) }
  const fora = new Set([...p.data!, ...i.data!].map(x => x.usuario_id))
  return okRH({ logins: u.data!.filter(x => !fora.has(x.id)).map(x => ({ id: x.id, nome: x.nome, cargo: x.cargo, email: x.email?.endsWith('@atlasone.local') ? null : x.email })) })
}

// Liga o login a uma pessoa do RH ou marca que não é funcionário. Não muda o acesso de ninguém.
export async function POST(req: NextRequest) {
  const a = await autorizarRH(req, true); if (a.negado) return a.negado
  const e = a.u.empresa_id
  try {
    const b = await req.json().catch(() => ({}))
    if (!uuidRH(b?.usuario_id)) return erroRH('Login inválido.')
    const u = await supabaseAdmin.from('usuarios').select('id').eq('empresa_id', e).eq('id', b.usuario_id).maybeSingle()
    if (u.error) throw u.error
    if (!u.data) return erroRH('Login não encontrado.', 404)
    if (b.ignorar === true) {
      const r = await supabaseAdmin.from('rh_logins_ignorados').upsert({ usuario_id: b.usuario_id, empresa_id: e, criado_por_nome: a.u.nome }, { onConflict: 'usuario_id' })
      if (r.error) throw r.error
      return okRH({})
    }
    if (!uuidRH(b.rh_pessoa_id) || !(await pessoaDaEmpresa(b.rh_pessoa_id, e))) return erroRH('Colaborador não encontrado.', 404)
    const r = await supabaseAdmin.from('rh_pessoas').update({ usuario_id: b.usuario_id, updated_at: new Date().toISOString() }).eq('empresa_id', e).eq('id', b.rh_pessoa_id).is('usuario_id', null).select('id').maybeSingle()
    if (r.error) { if (r.error.code === '23505') return erroRH('Esse login já está ligado a outra pessoa.', 409); throw r.error }
    return r.data ? okRH({}) : erroRH('Essa pessoa já tem um login ligado.', 409)
  } catch (x) { console.error('RH logins POST', x); return erroRH('Não foi possível ligar o login.', 500) }
}
