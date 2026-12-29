import { NextRequest, NextResponse } from 'next/server'
import { usuarioPodeAcaoServer } from '@/lib/acessoUsuarioServer'
import { ehMaster } from '@/lib/perfilAcesso'
import { erroRH } from '@/lib/rhRotaServer'
import { hojeBrasil, type Jornada } from '@/lib/rhJornada'
import type { Afastamento } from '@/lib/rhAfastamento'
import type { Justificativa } from '@/lib/rhJustificativa'
import { apurarMes, limitesMes, type Decisao, type Marcacao } from '@/lib/rhPonto'
import { supabaseAdmin, usuarioDoTokenPara } from '@/lib/supabaseAdmin'
import { MARCA_TESTE, type AppTeste } from '@/lib/testeLogin'

export type UsuarioPonto = { id: string; nome: string; role: string; empresa_id: string; soPonto?: boolean; teste?: boolean }
export const PAPEL_PONTO = 'atlas_ponto'
export type Participante = { id: string; rh_pessoa_id: string; usuario_id: string; desde: string; ativo: boolean; encerrado_em: string | null; aviso_foto_local_em?: string | null }
type Negado = { negado: NextResponse; u?: undefined }

// Bater ponto não depende de setor liberado: basta ter login. O que cada um vê é filtrado pelo próprio usuário.
export async function autenticarPonto(req: NextRequest, gravar = false, apps: AppTeste[] = ['ponto']): Promise<{ u: UsuarioPonto; negado?: undefined } | Negado> {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim()
  if (!token) return { negado: erroRH('Sessão inválida.', 401) }
  const { data, error } = await usuarioDoTokenPara(token, apps)
  if (error || !data?.user) return { negado: erroRH('Sessão inválida.', 401) }
  const { data: u } = await supabaseAdmin.from('usuarios').select('id,nome,role,empresa_id').eq('id', data.user.id).maybeSingle()
  if (!u?.empresa_id) {
    // Login exclusivo do ponto: não tem cadastro de usuário do Atlas e só passa por esta função.
    const l = data.user.role === PAPEL_PONTO ? await supabaseAdmin.from('atlas_ponto_logins').select('empresa_id,rh_pessoas(nome)').eq('usuario_id', data.user.id).eq('ativo', true).maybeSingle() : null
    if (!l || l.error || !l.data) return { negado: erroRH('Sessão inválida.', 401) }
    if (gravar && process.env.VERCEL_ENV === 'preview') return { negado: erroRH('Homologação somente leitura: nada foi gravado.', 423) }
    const pessoa = l.data.rh_pessoas as unknown as { nome: string } | null
    return { u: { id: data.user.id, nome: pessoa?.nome || 'Colaborador', role: 'ponto', empresa_id: l.data.empresa_id, soPonto: true } }
  }
  if (gravar && process.env.VERCEL_ENV === 'preview') return { negado: erroRH('Homologação somente leitura: nada foi gravado.', 423) }
  return { u: data.user.app_metadata?.[MARCA_TESTE] ? { ...(u as UsuarioPonto), teste: true } : u as UsuarioPonto }
}

export const podeAprovarPonto = async (u: UsuarioPonto) => !u.soPonto && usuarioPodeAcaoServer({ usuarioId: u.id, empresaId: u.empresa_id, role: u.role, setorId: 'rh', acaoId: 'rh.ponto.aprovar', minimo: 'edicao' })

export async function autorizarAprovador(req: NextRequest, gravar = false): Promise<{ u: UsuarioPonto; negado?: undefined } | Negado> {
  const a = await autenticarPonto(req, gravar); if (a.negado) return a
  try { return await podeAprovarPonto(a.u) ? a : { negado: erroRH('Sem autorização para aprovar pontos.', 403) } }
  catch (e) { console.error('Permissão ponto', e); return { negado: erroRH('Não foi possível conferir o acesso.', 503) } }
}
export async function autorizarMaster(req: NextRequest, gravar = false): Promise<{ u: UsuarioPonto; negado?: undefined } | Negado> {
  const a = await autenticarPonto(req, gravar); if (a.negado) return a
  return ehMaster(a.u.role) ? a : { negado: erroRH('Somente o Master define quem participa do teste.', 403) }
}

export const BUCKET_FOTOS = 'rh-ponto-fotos'
export const COLUNAS_PARTICIPANTE = 'id,rh_pessoa_id,usuario_id,desde,ativo,encerrado_em,aviso_foto_local_em'

export async function folhaDaPessoa(empresaId: string, p: Participante, mes: string) {
  const { inicio, fim } = limitesMes(mes)
  const [m, j, f, q] = await Promise.all([
    supabaseAdmin.from('rh_ponto_marcacoes').select('id,nsr,rh_pessoa_id,marcado_em,data_local,local_situacao,local_nome,distancia_m,justificativa,origem,recebido_em,relogio_dif_seg,rh_ponto_evidencias(foto_recebida_em,endereco)').eq('empresa_id', empresaId).eq('rh_pessoa_id', p.rh_pessoa_id).gte('data_local', inicio).lte('data_local', fim).order('nsr').limit(1000),
    supabaseAdmin.from('rh_jornadas').select('id,rh_pessoa_id,vigente_desde,turno_id,turno_nome,dias,tolerancia_min,motivo').eq('empresa_id', empresaId).eq('rh_pessoa_id', p.rh_pessoa_id).is('cancelada_em', null).limit(500),
    supabaseAdmin.from('rh_afastamentos').select('tipo,inicio,fim').eq('empresa_id', empresaId).eq('rh_pessoa_id', p.rh_pessoa_id).is('cancelado_em', null).lte('inicio', fim).gte('fim', inicio).limit(200),
    supabaseAdmin.from('rh_justificativas').select('situacao,inicio,fim,hora_de,hora_ate').eq('empresa_id', empresaId).eq('rh_pessoa_id', p.rh_pessoa_id).in('situacao', ['pendente', 'aceita']).lte('inicio', fim).gte('fim', inicio).limit(200),
  ])
  if (m.error) throw m.error
  if (j.error) throw j.error
  if (f.error) throw f.error
  if (q.error) throw q.error
  const marcacoes: Marcacao[] = (m.data || []).map((x: any) => { const { rh_ponto_evidencias: e, ...r } = x, prova = Array.isArray(e) ? e[0] : e; return { ...r, tem_foto: Boolean(prova?.foto_recebida_em), endereco: prova?.endereco || null } })
  let decisoes: Decisao[] = []
  // Em blocos: uma lista grande de ids passaria do tamanho máximo da consulta.
  for (let i = 0; i < marcacoes.length; i += 100) {
    const d = await supabaseAdmin.from('rh_ponto_decisoes').select('id,marcacao_id,decisao,motivo,considerado_min,decidido_por_nome,created_at').eq('empresa_id', empresaId).in('marcacao_id', marcacoes.slice(i, i + 100).map(x => x.id)).order('id', { ascending: false }).limit(1000)
    if (d.error) throw d.error
    decisoes = decisoes.concat((d.data || []) as Decisao[])
  }
  const encerrou = p.encerrado_em ? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date(p.encerrado_em)) : null
  return apurarMes(mes, p.desde, encerrou, marcacoes, decisoes, (j.data || []) as Jornada[], hojeBrasil(), (f.data || []) as Afastamento[], q.data || [])
}
export const COLUNAS_JUSTIFICATIVA = 'id,rh_pessoa_id,usuario_id,motivo,inicio,fim,hora_de,hora_ate,detalhe,arquivo_path,situacao,resposta,decidido_por_nome,original_em,created_at'
// O caminho do arquivo não sai do servidor: a tela só sabe que ele existe.
export const justificativaDaTela = ({ arquivo_path, usuario_id, rh_pessoas, ...j }: any, eu: string): Justificativa => ({ ...j, tem_arquivo: Boolean(arquivo_path), proprio: usuario_id === eu, ...(rh_pessoas ? { nome: rh_pessoas.nome } : {}) })
