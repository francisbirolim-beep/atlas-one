import { NextRequest } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { dataValida } from '@/lib/rhJornada'
import { autorizarRH, BUCKET_RH, erroRH, okRH, pessoaDaEmpresa, textoRH, uuidRH } from '@/lib/rhRotaServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const TIPOS = ['contrato', 'aditivo', 'atestado', 'folha_ponto', 'outro']
const EXTENSOES: Record<string, string> = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }

// ?pessoa= lista; ?contratos=1 diz quem já tem contrato guardado; ?abrir= devolve um link que vale 5 minutos.
export async function GET(req: NextRequest) {
  const a = await autorizarRH(req, false); if (a.negado) return a.negado
  const abrir = req.nextUrl.searchParams.get('abrir'), pessoa = req.nextUrl.searchParams.get('pessoa')
  try {
    if (abrir) {
      if (!uuidRH(abrir)) return erroRH('Documento inválido.')
      const d = await supabaseAdmin.from('rh_documentos').select('arquivo_path').eq('empresa_id', a.u.empresa_id).eq('id', abrir).is('removido_em', null).maybeSingle()
      if (d.error) throw d.error
      if (!d.data) return erroRH('Documento não encontrado.', 404)
      const s = await supabaseAdmin.storage.from(BUCKET_RH).createSignedUrl(d.data.arquivo_path, 300)
      if (s.error) throw s.error
      return okRH({ url: s.data.signedUrl })
    }
    if (req.nextUrl.searchParams.get('contratos') === '1') {
      const c = await supabaseAdmin.from('rh_documentos').select('rh_pessoa_id').eq('empresa_id', a.u.empresa_id).eq('tipo', 'contrato').is('removido_em', null).limit(1000)
      if (c.error) throw c.error
      return okRH({ pessoas: [...new Set((c.data || []).map(d => d.rh_pessoa_id))] })
    }
    if (!uuidRH(pessoa)) return erroRH('Colaborador inválido.')
    const { data, error } = await supabaseAdmin.from('rh_documentos').select('id,tipo,titulo,data_documento,observacoes,arquivo_nome,criado_por_nome,created_at')
      .eq('empresa_id', a.u.empresa_id).eq('rh_pessoa_id', pessoa).is('removido_em', null).order('created_at', { ascending: false }).limit(200)
    if (error) throw error
    return okRH({ documentos: data || [] })
  } catch (e) { console.error('RH documentos GET', e); return erroRH('Não foi possível carregar os documentos.', 500) }
}

// Duas etapas: 'preparar' libera o envio direto ao armazenamento; 'registrar' grava depois que o arquivo chegou.
export async function POST(req: NextRequest) {
  const a = await autorizarRH(req, true); if (a.negado) return a.negado
  try {
    const b = await req.json()
    if (!uuidRH(b.rh_pessoa_id)) return erroRH('Colaborador inválido.')
    if (!(await pessoaDaEmpresa(b.rh_pessoa_id, a.u.empresa_id))) return erroRH('Colaborador não encontrado.', 404)
    const pasta = `${a.u.empresa_id}/${b.rh_pessoa_id}`
    if (b.acao === 'preparar') {
      const ext = EXTENSOES[String(b.mime)]
      if (!ext) return erroRH('Envie PDF ou foto (JPG, PNG, WEBP).')
      const s = await supabaseAdmin.storage.from(BUCKET_RH).createSignedUploadUrl(`${pasta}/${crypto.randomUUID()}.${ext}`)
      if (s.error) throw s.error
      return okRH({ path: s.data.path, token: s.data.token })
    }
    if (b.acao !== 'registrar') return erroRH('Ação inválida.')
    const path = String(b.path ?? ''), arquivo = path.slice(pasta.length + 1), titulo = textoRH(b.titulo, 160), data = textoRH(b.data_documento, 10)
    if (!path.startsWith(pasta + '/') || !/^[0-9a-f-]{36}\.(pdf|jpg|png|webp)$/.test(arquivo)) return erroRH('Arquivo inválido.')
    if (!TIPOS.includes(b.tipo)) return erroRH('Escolha contrato, aditivo, atestado ou outro.')
    if (titulo.length < 2) return erroRH('Dê um nome ao documento.')
    if (data && !dataValida(data)) return erroRH('Data do documento inválida.')
    const l = await supabaseAdmin.storage.from(BUCKET_RH).list(pasta, { search: arquivo, limit: 1 })
    if (l.error) throw l.error
    if (!l.data?.some(f => f.name === arquivo)) return erroRH('O arquivo não chegou. Envie de novo.', 409)
    const { error } = await supabaseAdmin.from('rh_documentos').insert({
      empresa_id: a.u.empresa_id, rh_pessoa_id: b.rh_pessoa_id, tipo: b.tipo, titulo, data_documento: data || null, observacoes: textoRH(b.observacoes, 1000) || null,
      arquivo_path: path, arquivo_nome: textoRH(b.arquivo_nome, 200) || null, criado_por_id: a.u.id, criado_por_nome: a.u.nome,
    })
    if (error) { if (error.code === '23505') return erroRH('Esse arquivo já foi registrado.', 409); throw error }
    return okRH({}, 201)
  } catch (e) { console.error('RH documentos POST', e); return erroRH('Não foi possível guardar o documento.', 500) }
}

// Tira da lista, mas mantém o arquivo e quem removeu.
export async function DELETE(req: NextRequest) {
  const a = await autorizarRH(req, true); if (a.negado) return a.negado
  const id = req.nextUrl.searchParams.get('id')
  if (!uuidRH(id)) return erroRH('Documento inválido.')
  const { data, error } = await supabaseAdmin.from('rh_documentos')
    .update({ removido_em: new Date().toISOString(), removido_por_id: a.u.id, removido_por_nome: a.u.nome })
    .eq('empresa_id', a.u.empresa_id).eq('id', id).is('removido_em', null).select('id').maybeSingle()
  if (error) { console.error('RH documentos DELETE', error); return erroRH('Não foi possível remover o documento.', 500) }
  return data ? okRH({}) : erroRH('Documento não encontrado.', 404)
}
