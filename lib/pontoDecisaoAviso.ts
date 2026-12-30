import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { chaveAviso, enviarAviso, type Aparelho } from '@/lib/pontoAvisosServer'

/** Avisa no celular do ponto que o RH respondeu. Sem o motivo nem dado de saúde: isso só aparece dentro do aplicativo. */
export async function avisarDecisaoPonto(empresa: string, usuarios: (string | null | undefined)[], quemDecidiu: string, texto: { title: string; body: string }) {
  try {
    const ids = [...new Set(usuarios.filter((x): x is string => !!x && x !== quemDecidiu))]
    if (!ids.length) return 0
    const r = await supabaseAdmin.from('rh_ponto_aparelhos').select('id,empresa_id,usuario_id,endpoint,p256dh,auth').eq('empresa_id', empresa).in('usuario_id', ids).eq('ativo', true).limit(20)
    if (r.error) throw r.error
    return r.data?.length ? await enviarAviso(r.data as Aparelho[], texto, await chaveAviso(), 'ponto-decisao') : 0
  } catch (e) { console.error('Ponto: aviso da decisão', e); return 0 } // a decisão já está gravada; o aviso é um extra
}
export const diaCurto = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`
