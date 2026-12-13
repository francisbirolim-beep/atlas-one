import { NextRequest } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { atenderMetas } from '@/lib/metasComerciais'
import { consultarDadosMetas, listarVinculosMetas, repositorioMetasSupabase } from '@/lib/metasSupabase'

export const dynamic = 'force-dynamic'

// Rota real de metas: sessão confirmada no servidor, escopo por empresa; agenda/WhatsApp ficam desativados.
async function tratar(req: NextRequest) {
  return atenderMetas(req, {
    async confirmarSessao(token) {
      const a = await supabaseAdmin.auth.getUser(token)
      if (a.error || !a.data?.user) return null
      const u = await supabaseAdmin.from('usuarios').select('id,role,empresa_id').eq('id', a.data.user.id).maybeSingle()
      if (u.error || !u.data?.empresa_id) return null
      return { usuarioId: u.data.id, empresaId: u.data.empresa_id, role: u.data.role, ativo: true }
    },
    listarVinculos: listarVinculosMetas,
    repositorio: repositorioMetasSupabase,
    consultarDados: consultarDadosMetas,
  })
}
export const GET = tratar
export const POST = tratar
