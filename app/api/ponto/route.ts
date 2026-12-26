import { NextRequest } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { hojeBrasil } from '@/lib/rhJornada'
import { mesValido, textoLocal } from '@/lib/rhPonto'
import { autenticarPonto, BUCKET_FOTOS, COLUNAS_PARTICIPANTE, folhaDaPessoa, podeAprovarPonto, type Participante } from '@/lib/rhPontoServer'
import { erroRH, okRH, uuidRH } from '@/lib/rhRotaServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Sempre o ponto de quem está logado. Não existe parâmetro para ver o de outra pessoa.
export async function GET(req: NextRequest) {
  const a = await autenticarPonto(req); if (a.negado) return a.negado
  const mes = req.nextUrl.searchParams.get('mes') || hojeBrasil().slice(0, 7)
  if (!mesValido(mes)) return erroRH('Mês inválido.')
  try {
    const { data, error } = await supabaseAdmin.from('rh_ponto_participantes').select(COLUNAS_PARTICIPANTE).eq('empresa_id', a.u.empresa_id).eq('usuario_id', a.u.id).eq('ativo', true).maybeSingle()
    if (error) throw error
    const podeAprovar = await podeAprovarPonto(a.u).catch(() => false)
    const comum = { agora: new Date().toISOString(), hoje: hojeBrasil(), mes, nome: a.u.nome, podeAprovar, soPonto: a.u.soPonto === true }
    if (!data) return okRH({ ...comum, participa: false, folha: null })
    const pessoa = (data as Participante).rh_pessoa_id
    const parados = await supabaseAdmin.from('rh_afastamentos').select('tipo,inicio,fim').eq('empresa_id', a.u.empresa_id).eq('rh_pessoa_id', pessoa).is('cancelado_em', null).gte('fim', hojeBrasil()).order('inicio').limit(5)
    if (parados.error) throw parados.error
    return okRH({ ...comum, participa: true, parados: parados.data || [], avisoLido: Boolean((data as Participante).aviso_foto_local_em), folha: await folhaDaPessoa(a.u.empresa_id, data as Participante, mes) })
  } catch (e) { console.error('Ponto GET', e); return erroRH('Não foi possível carregar o seu ponto.', 500) }
}

// A hora é a do banco. Fora do local, sem GPS ou sem foto a batida é gravada e fica pendente: bloquear faria o registro deixar de ser fiel.
export async function POST(req: NextRequest) {
  const a = await autenticarPonto(req, true); if (a.negado) return a.negado
  if (Number(req.headers.get('content-length') || 0) > 2_000_000) return erroRH('Foto grande demais.', 413)
  const f = await req.formData().catch(() => null), chave = f?.get('chave')
  if (!f || !uuidRH(chave)) return erroRH('Batida inválida. Atualize a tela e tente de novo.')
  const numero = (k: string) => { const v = f.get(k); return typeof v === 'string' && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null }
  const precisao = numero('precisao')
  const { data, error } = await supabaseAdmin.rpc('rh_ponto_registrar', { p_empresa_id: a.u.empresa_id, p_usuario_id: a.u.id, p_chave: chave, p_lat: numero('lat'), p_lng: numero('lng'), p_precisao: precisao === null ? null : Math.min(1_000_000, Math.max(0, Math.round(precisao))) })
  if (error) {
    if (String(error.message).includes('PONTO_SEM_PARTICIPANTE')) return erroRH('Você ainda não participa do teste do ponto. Fale com o Master.', 403)
    console.error('Ponto POST', error); return erroRH('A batida não foi gravada. Tente de novo.', 500)
  }
  const m = Array.isArray(data) ? data[0] : data
  // A hora já está garantida. Se a foto falhar daqui em diante, a batida continua valendo como pendente.
  let foto = false
  try { foto = await guardarFoto(a.u.empresa_id, m.id, m.rh_pessoa_id, f.get('foto')) } catch (e) { console.error('Ponto foto', e) }
  return okRH({ marcacao: { id: m.id, nsr: m.nsr, marcado_em: m.marcado_em, foto, local: textoLocal(m) } }, 201)
}

async function guardarFoto(empresa: string, marcacao: string, pessoa: string, v: FormDataEntryValue | null) {
  const ja = await supabaseAdmin.from('rh_ponto_evidencias').select('foto_recebida_em').eq('empresa_id', empresa).eq('marcacao_id', marcacao).maybeSingle()
  if (ja.error) throw ja.error
  if (ja.data?.foto_recebida_em) return true // A foto da batida não pode ser trocada depois.
  if (!v || typeof v === 'string' || v.size < 1000 || v.size > 1_500_000) return false
  const bytes = Buffer.from(await v.arrayBuffer())
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return false
  const path = `${empresa}/${pessoa}/${marcacao}.jpg`
  const up = await supabaseAdmin.storage.from(BUCKET_FOTOS).upload(path, bytes, { contentType: 'image/jpeg', upsert: false })
  if (up.error && !/exists|duplicate/i.test(up.error.message)) throw up.error
  const g = await supabaseAdmin.from('rh_ponto_evidencias').update({ foto_path: path, foto_recebida_em: new Date().toISOString() }).eq('empresa_id', empresa).eq('marcacao_id', marcacao).is('foto_recebida_em', null)
  if (g.error) throw g.error
  return true
}
