import { NextRequest } from 'next/server'
import { enderecoDoGps } from '@/lib/enderecoGps'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { hojeBrasil } from '@/lib/rhJornada'
import { mesValido, textoLocal } from '@/lib/rhPonto'
import { autenticarPonto, BUCKET_FOTOS, COLUNAS_AJUSTE, COLUNAS_FOLHA, COLUNAS_JUSTIFICATIVA, COLUNAS_PARTICIPANTE, folhaDaPessoa, folhaDaTela, justificativaDaTela, podeAprovarPonto, type Participante } from '@/lib/rhPontoServer'
import { erroRH, okRH, textoRH, uuidRH } from '@/lib/rhRotaServer'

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
    const comum = { agora: new Date().toISOString(), hoje: hojeBrasil(), mes, usuario_id: a.u.id, nome: a.u.nome, podeAprovar, soPonto: a.u.soPonto === true }
    if (!data) return okRH({ ...comum, participa: false, folha: null })
    const pessoa = (data as Participante).rh_pessoa_id
    const parados = await supabaseAdmin.from('rh_afastamentos').select('tipo,inicio,fim').eq('empresa_id', a.u.empresa_id).eq('rh_pessoa_id', pessoa).is('cancelado_em', null).gte('fim', hojeBrasil()).order('inicio').limit(5)
    if (parados.error) throw parados.error
    // Para o celular avisar o que está fora do horário mesmo sem internet.
    const jornadas = await supabaseAdmin.from('rh_jornadas').select('vigente_desde,dias,tolerancia_min').eq('empresa_id', a.u.empresa_id).eq('rh_pessoa_id', pessoa).is('cancelada_em', null).order('vigente_desde', { ascending: false }).limit(5)
    if (jornadas.error) throw jornadas.error
    const js = await supabaseAdmin.from('rh_justificativas').select(COLUNAS_JUSTIFICATIVA).eq('empresa_id', a.u.empresa_id).eq('usuario_id', a.u.id).in('situacao', ['pendente', 'aceita', 'recusada']).order('created_at', { ascending: false }).limit(20)
    if (js.error) throw js.error
    const [aj, fs] = await Promise.all([
      supabaseAdmin.from('rh_ponto_ajustes').select(COLUNAS_AJUSTE).eq('empresa_id', a.u.empresa_id).eq('rh_pessoa_id', pessoa).neq('situacao', 'cancelada').order('created_at', { ascending: false }).limit(20),
      supabaseAdmin.from('rh_ponto_folhas').select(COLUNAS_FOLHA).eq('empresa_id', a.u.empresa_id).eq('usuario_id', a.u.id).eq('situacao', 'fechada').order('mes', { ascending: false }).limit(24),
    ])
    if (aj.error || fs.error) throw aj.error || fs.error
    return okRH({ ...comum, participa: true, ajustes: aj.data || [], folhas: (fs.data || []).map(folhaDaTela), justificativas: (js.data || []).map(j => justificativaDaTela(j, a.u.id)), parados: parados.data || [], jornadas: jornadas.data || [], avisoLido: Boolean((data as Participante).aviso_foto_local_em), folha: await folhaDaPessoa(a.u.empresa_id, data as Participante, mes) })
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
  // Sem internet: o celular diz há quanto tempo a batida está guardada, nunca a hora final. Quem calcula a hora é o banco.
  const feita = numero('feita_em'), envio = numero('enviada_em'), offline = f.get('offline') === '1'
  if (offline && (feita === null || envio === null || envio < feita - 1000)) return erroRH('O relógio deste celular mudou depois da batida. Fale com o RH para lançar este horário.', 422)
  const guardada = offline ? { p_guardada_seg: Math.max(0, Math.round((envio! - feita!) / 1000)) } : {}, teste = f.get('teste') === '1'
  const comum = { p_empresa_id: a.u.empresa_id, p_usuario_id: a.u.id, p_chave: chave, p_lat: numero('lat'), p_lng: numero('lng'), p_precisao: precisao === null ? null : Math.min(1_000_000, Math.max(0, Math.round(precisao))), ...guardada }
  const { data, error } = teste ? await supabaseAdmin.rpc('rh_ponto_testar', comum)
    : await supabaseAdmin.rpc('rh_ponto_registrar', { ...comum, p_justificativa: textoRH(f.get('justificativa'), 300) || null, ...(offline ? { p_relogio_dif_seg: Math.max(-2_000_000_000, Math.min(2_000_000_000, Math.round((envio! - Date.now()) / 1000))) } : {}) })
  if (error) {
    if (String(error.message).includes('PONTO_SEM_PARTICIPANTE')) return erroRH('Você ainda não participa do teste do ponto. Fale com o Master.', 403)
    if (String(error.message).includes('PONTO_PRAZO')) return erroRH('Esta batida ficou mais de 15 dias guardada. Fale com o RH para lançar este horário.', 422)
    console.error('Ponto POST', error); return erroRH('A batida não foi gravada. Tente de novo.', 500)
  }
  const m = Array.isArray(data) ? data[0] : data
  if (teste) {
    let foto = Boolean(m.foto_path)
    const [, endereco] = await Promise.all([(async () => { try { if (!foto) foto = await guardarFotoTeste(a.u.empresa_id, m.rh_pessoa_id, f.get('foto')) } catch (e) { console.error('Ponto foto de teste', e) } })(), enderecoDoGps(comum.p_lat, comum.p_lng)])
    if (endereco) { const g = await supabaseAdmin.from('rh_ponto_testes').update({ endereco }).eq('empresa_id', a.u.empresa_id).eq('rh_pessoa_id', m.rh_pessoa_id); if (g.error) console.error('Ponto endereço de teste', g.error) }
    return okRH({ teste: { marcado_em: m.marcado_em, foto, local: textoLocal(m), endereco } }, 201)
  }
  // A hora já está garantida. Se a foto falhar daqui em diante, a batida continua valendo como pendente.
  let foto = false
  const [, endereco] = await Promise.all([(async () => { try { foto = await guardarFoto(a.u.empresa_id, m.id, m.rh_pessoa_id, f.get('foto')) } catch (e) { console.error('Ponto foto', e) } })(), enderecoDoGps(comum.p_lat, comum.p_lng)])
  if (endereco) { const g = await supabaseAdmin.from('rh_ponto_evidencias').update({ endereco }).eq('empresa_id', a.u.empresa_id).eq('marcacao_id', m.id); if (g.error) console.error('Ponto endereço', g.error) }
  return okRH({ marcacao: { id: m.id, nsr: m.nsr, marcado_em: m.marcado_em, foto, local: textoLocal(m), endereco } }, 201)
}

const jpeg = async (v: FormDataEntryValue | null) => {
  if (!v || typeof v === 'string' || v.size < 1000 || v.size > 1_500_000) return null
  const b = Buffer.from(await v.arrayBuffer())
  return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? b : null
}
// Um teste por pessoa: a foto nova substitui a anterior.
async function guardarFotoTeste(empresa: string, pessoa: string, v: FormDataEntryValue | null) {
  const bytes = await jpeg(v); if (!bytes) return false
  const path = `${empresa}/${pessoa}/teste.jpg`, up = await supabaseAdmin.storage.from(BUCKET_FOTOS).upload(path, bytes, { contentType: 'image/jpeg', upsert: true })
  if (up.error) throw up.error
  const g = await supabaseAdmin.from('rh_ponto_testes').update({ foto_path: path }).eq('empresa_id', empresa).eq('rh_pessoa_id', pessoa)
  if (g.error) throw g.error
  return true
}

async function guardarFoto(empresa: string, marcacao: string, pessoa: string, v: FormDataEntryValue | null) {
  const ja = await supabaseAdmin.from('rh_ponto_evidencias').select('foto_recebida_em').eq('empresa_id', empresa).eq('marcacao_id', marcacao).maybeSingle()
  if (ja.error) throw ja.error
  if (ja.data?.foto_recebida_em) return true // A foto da batida não pode ser trocada depois.
  const bytes = await jpeg(v); if (!bytes) return false
  const path = `${empresa}/${pessoa}/${marcacao}.jpg`
  const up = await supabaseAdmin.storage.from(BUCKET_FOTOS).upload(path, bytes, { contentType: 'image/jpeg', upsert: false })
  if (up.error && !/exists|duplicate/i.test(up.error.message)) throw up.error
  const g = await supabaseAdmin.from('rh_ponto_evidencias').update({ foto_path: path, foto_recebida_em: new Date().toISOString() }).eq('empresa_id', empresa).eq('marcacao_id', marcacao).is('foto_recebida_em', null)
  if (g.error) throw g.error
  return true
}
