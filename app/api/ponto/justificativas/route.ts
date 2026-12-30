import { NextRequest } from 'next/server'
import { ehMaster } from '@/lib/perfilAcesso'
import { hojeBrasil } from '@/lib/rhJornada'
import { erroJustificativa, EXTENSAO_ARQUIVO } from '@/lib/rhJustificativa'
import { autenticarPonto, autorizarAprovador, podeAprovarPonto, type UsuarioPonto } from '@/lib/rhPontoServer'
import { BUCKET_RH, erroRH, okRH, textoRH, uuidRH } from '@/lib/rhRotaServer'
import { avisarDecisaoPonto } from '@/lib/pontoDecisaoAviso'
import { supabaseAdmin } from '@/lib/supabaseAdmin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const buscar = async (u: UsuarioPonto, id: string) => {
  const r = await supabaseAdmin.from('rh_justificativas').select('id,usuario_id,situacao,arquivo_path').eq('empresa_id', u.empresa_id).eq('id', id).maybeSingle()
  if (r.error) throw r.error
  return r.data as { id: string; usuario_id: string; situacao: string; arquivo_path: string | null } | null
}

// Abre o arquivo: só quem enviou e quem valida o ponto. O link vence em 60 segundos.
export async function GET(req: NextRequest) {
  const a = await autenticarPonto(req); if (a.negado) return a.negado
  const id = req.nextUrl.searchParams.get('arquivo')
  if (!uuidRH(id)) return erroRH('Arquivo inválido.')
  try {
    const j = await buscar(a.u, id)
    if (!j?.arquivo_path || (j.usuario_id !== a.u.id && !(await podeAprovarPonto(a.u)))) return erroRH('Arquivo não encontrado.', 404)
    const s = await supabaseAdmin.storage.from(BUCKET_RH).createSignedUrl(j.arquivo_path, 60)
    if (s.error) throw s.error
    return okRH({ url: s.data.signedUrl })
  } catch (e) { console.error('Justificativa arquivo', e); return erroRH('Não foi possível abrir o arquivo.', 500) }
}

// A pessoa: 'preparar' libera o envio do arquivo, 'enviar' grava, 'cancelar' desiste enquanto ninguém validou.
export async function POST(req: NextRequest) {
  const a = await autenticarPonto(req, true); if (a.negado) return a.negado
  try {
    const b = await req.json().catch(() => ({}))
    const p = await supabaseAdmin.from('rh_ponto_participantes').select('rh_pessoa_id').eq('empresa_id', a.u.empresa_id).eq('usuario_id', a.u.id).eq('ativo', true).maybeSingle()
    if (p.error) throw p.error
    if (!p.data) return erroRH('Você ainda não participa do ponto. Fale com o RH.', 403)
    const pessoa = p.data.rh_pessoa_id as string, pasta = `${a.u.empresa_id}/${pessoa}`
    if (!uuidRH(b?.id)) return erroRH('Justificativa inválida. Atualize a tela.')
    if (b.acao === 'cancelar') {
      const c = await supabaseAdmin.from('rh_justificativas').update({ situacao: 'cancelada' }).eq('empresa_id', a.u.empresa_id).eq('id', b.id).eq('usuario_id', a.u.id).eq('situacao', 'pendente').select('id').maybeSingle()
      if (c.error) throw c.error
      return c.data ? okRH({}) : erroRH('O RH já respondeu esta justificativa. Atualize a tela.', 409)
    }
    if (b.acao === 'preparar') {
      const ext = EXTENSAO_ARQUIVO[String(b.mime)]
      if (!ext) return erroRH('Envie uma foto ou um PDF.')
      const s = await supabaseAdmin.storage.from(BUCKET_RH).createSignedUploadUrl(`${pasta}/${crypto.randomUUID()}.${ext}`)
      if (s.error) throw s.error
      return okRH({ path: s.data.path, token: s.data.token })
    }
    if (b.acao !== 'enviar') return erroRH('Ação inválida.')
    const path = String(b.path ?? ''), arquivo = path.slice(pasta.length + 1)
    if (path) {
      if (!path.startsWith(pasta + '/') || !/^[0-9a-f-]{36}\.(pdf|jpg|png|webp)$/.test(arquivo)) return erroRH('Arquivo inválido.')
      const l = await supabaseAdmin.storage.from(BUCKET_RH).list(pasta, { search: arquivo, limit: 1 })
      if (l.error) throw l.error
      if (!l.data?.some(f => f.name === arquivo)) return erroRH('O arquivo não chegou. Envie de novo.', 409)
      // Um arquivo que já é documento do RH não pode ser reaproveitado aqui.
      const d = await supabaseAdmin.from('rh_documentos').select('id').eq('empresa_id', a.u.empresa_id).eq('arquivo_path', path).maybeSingle()
      if (d.error) throw d.error
      if (d.data) return erroRH('Arquivo inválido.')
    }
    const v = { motivo: b.motivo, inicio: textoRH(b.inicio, 10), fim: textoRH(b.fim, 10), hora_de: textoRH(b.hora_de, 5), hora_ate: textoRH(b.hora_ate, 5), detalhe: textoRH(b.detalhe, 300) }
    const erro = erroJustificativa({ ...v, temArquivo: Boolean(path) }, hojeBrasil()); if (erro) return erroRH(erro)
    const { error } = await supabaseAdmin.from('rh_justificativas').insert({ id: b.id, empresa_id: a.u.empresa_id, rh_pessoa_id: pessoa, usuario_id: a.u.id, ...v, hora_de: v.hora_de || null, hora_ate: v.hora_ate || null, detalhe: v.detalhe || null, arquivo_path: path || null, arquivo_nome: textoRH(b.arquivo_nome, 200) || null })
    // Reenvio depois de queda de sinal: a mesma justificativa já está gravada.
    if (error && !(error.code === '23505' && (await buscar(a.u, b.id))?.usuario_id === a.u.id)) throw error
    return okRH({}, 201)
  } catch (e) { console.error('Justificativa POST', e); return erroRH('A justificativa não foi enviada. Tente de novo.', 500) }
}

const ERROS: [string, string, number][] = [['JUSTIFICATIVA_NAO_ENCONTRADA', 'Justificativa não encontrada.', 404], ['JUSTIFICATIVA_CANCELADA', 'A pessoa cancelou esta justificativa.', 409], ['JUSTIFICATIVA_CONFLITO', 'Já existe outro lançamento nesses dias, como férias ou folga. Ajuste no cadastro da pessoa, no RH, e valide de novo.', 409]]
// O RH: aceitar, recusar ou marcar que recebeu o papel. Ninguém valida a própria, a não ser o Master.
export async function PATCH(req: NextRequest) {
  const a = await autorizarAprovador(req, true); if (a.negado) return a.negado
  try {
    const b = await req.json().catch(() => ({}))
    if (!uuidRH(b?.id)) return erroRH('Justificativa inválida.')
    const j = await buscar(a.u, b.id)
    if (!j) return erroRH('Justificativa não encontrada.', 404)
    if (j.usuario_id === a.u.id && !ehMaster(a.u.role)) return erroRH('Esta justificativa é sua. Outra pessoa precisa validar.', 403)
    if (b.acao === 'original') {
      const r = await supabaseAdmin.from('rh_justificativas').update(b.recebido === false ? { original_em: null, original_por_nome: null } : { original_em: new Date().toISOString(), original_por_nome: a.u.nome }).eq('empresa_id', a.u.empresa_id).eq('id', j.id)
      if (r.error) throw r.error
      return okRH({})
    }
    const resposta = textoRH(b.resposta, 300)
    if (b.decisao !== 'aceita' && b.decisao !== 'recusada') return erroRH('Escolha aceitar ou recusar.')
    if (b.decisao === 'recusada' && resposta.length < 5) return erroRH('Escreva o motivo da recusa.')
    const { error } = await supabaseAdmin.rpc('rh_justificativa_decidir', { p_empresa_id: a.u.empresa_id, p_id: j.id, p_decisao: b.decisao, p_resposta: resposta || null, p_usuario_id: a.u.id, p_nome: a.u.nome })
    if (error) { const e = ERROS.find(x => String(error.message).includes(x[0])); if (e) return erroRH(e[1], e[2]); throw error }
    await avisarDecisaoPonto(a.u.empresa_id, [j.usuario_id], a.u.id, { title: 'Justificativa respondida', body: 'O RH respondeu a sua justificativa. Abra o ponto para ver.' })
    return okRH({})
  } catch (e) { console.error('Justificativa PATCH', e); return erroRH('Não foi possível gravar.', 500) }
}
