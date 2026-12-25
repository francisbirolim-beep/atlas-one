import { NextRequest } from 'next/server'
import { ehMaster } from '@/lib/perfilAcesso'
import { chaveLembretes, configValida, endpointValido, lerConfigLembretes } from '@/lib/pontoLembretes'
import { chaveAviso, enviarAviso, type Aparelho } from '@/lib/pontoAvisosServer'
import { autenticarPonto } from '@/lib/rhPontoServer'
import { erroRH, okRH, textoRH } from '@/lib/rhRotaServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const a = await autenticarPonto(req); if (a.negado) return a.negado
  try {
    const c = await supabaseAdmin.from('configuracoes_gerais').select('valor').eq('empresa_id', a.u.empresa_id).eq('chave', chaveLembretes(a.u.empresa_id)).maybeSingle()
    if (c.error) throw c.error
    return okRH({ publicKey: (await chaveAviso()).publica, config: lerConfigLembretes(c.data?.valor) })
  } catch (e) { console.error('Ponto avisos GET', e); return erroRH('Não foi possível carregar os lembretes.', 500) }
}

// Cada um só mexe no próprio aparelho. O texto do aviso nunca vem da tela.
export async function POST(req: NextRequest) {
  const a = await autenticarPonto(req, true); if (a.negado) return a.negado
  try {
    const b = await req.json().catch(() => ({})), agora = new Date().toISOString(), meu = { empresa_id: a.u.empresa_id, usuario_id: a.u.id }
    if (b?.acao === 'config') {
      if (!ehMaster(a.u.role)) return erroRH('Somente o Master muda os lembretes.', 403)
      if (!configValida(b.config)) return erroRH('Use de 0 a 30 minutos antes e de 0 a 60 depois.')
      const { ativo, antes, depois } = b.config
      const r = await supabaseAdmin.from('configuracoes_gerais').upsert({ chave: chaveLembretes(a.u.empresa_id), valor: JSON.stringify({ ativo, antes, depois }), empresa_id: a.u.empresa_id, updated_at: agora }, { onConflict: 'chave' })
      if (r.error) throw r.error
      return okRH({ config: { ativo, antes, depois } })
    }
    const endpoint = b?.assinatura?.endpoint ?? b?.endpoint
    if (!endpointValido(endpoint)) return erroRH('Este navegador não oferece avisos compatíveis.')
    if (b.acao === 'assinar') {
      const p256dh = textoRH(b.assinatura?.keys?.p256dh, 200), auth = textoRH(b.assinatura?.keys?.auth, 100)
      if (!p256dh || !auth) return erroRH('Assinatura inválida. Tente de novo.')
      const r = await supabaseAdmin.from('rh_ponto_aparelhos').upsert({ ...meu, endpoint, p256dh, auth, ativo: true, updated_at: agora }, { onConflict: 'endpoint' })
      if (r.error) throw r.error
      return okRH({}, 201)
    }
    if (b.acao === 'remover') {
      const r = await supabaseAdmin.from('rh_ponto_aparelhos').update({ ativo: false, updated_at: agora }).match(meu).eq('endpoint', endpoint)
      if (r.error) throw r.error
      return okRH({})
    }
    const r = await supabaseAdmin.from('rh_ponto_aparelhos').select('id,empresa_id,usuario_id,endpoint,p256dh,auth').match(meu).eq('endpoint', endpoint).eq('ativo', true).maybeSingle()
    if (r.error) throw r.error
    if (b.acao === 'status') return okRH({ ligado: Boolean(r.data) })
    if (b.acao !== 'teste') return erroRH('Pedido inválido.')
    if (!r.data) return erroRH('Ligue o lembrete neste aparelho primeiro.', 409)
    const n = await enviarAviso([r.data as Aparelho], { title: 'Lembrete do ponto ligado', body: 'É assim que o aviso vai chegar na hora de bater o ponto.' }, await chaveAviso(), 'ponto-teste')
    return n ? okRH({}) : erroRH('O aviso não foi entregue. Desligue e ligue o lembrete de novo.', 502)
  } catch (e) { console.error('Ponto avisos POST', e); return erroRH('Não foi possível concluir.', 500) }
}
