import { supabase } from './supabase'
import { temAcessoTotal } from './perfilAcesso'
import type { NivelPermissao, Usuario } from './tipos'

// Atlas Academy: trilhas de aprendizado por setor. A visibilidade real é
// garantida pelo RLS do banco (academy_*); aqui o filtro é só de apresentação.

export type AcademyPasso = {
  titulo: string
  descricao: string
  responsavel: string
  decisao?: string
  sim?: string
  nao?: string
}

export type AcademySetor = {
  id: string
  empresa_id: string
  nome: string
  descricao: string
  setores_atlas: string[]
  ordem: number
  ativo: boolean
}

export type AcademyStatus = 'rascunho' | 'publicado'

export type AcademyProcesso = {
  id: string
  empresa_id: string
  setor_id: string
  titulo: string
  resumo: string
  passos: AcademyPasso[]
  video_url: string | null
  restrito: boolean
  status: AcademyStatus
  ordem: number
  versao: number
  updated_at?: string
}

export type AcademyProgresso = { usuario_id: string; processo_id: string; concluido_em: string }

export const LIMITE_PASSOS = 80

export function podeEditarAcademy(usuario: Pick<Usuario, 'role'> | null) {
  return temAcessoTotal(usuario?.role)
}

export function podeExcluirAcademy(usuario: Pick<Usuario, 'role'> | null) {
  return usuario?.role === 'master'
}

/** O usuário faz parte da trilha? (setor principal ou permissão em um setor do Atlas ligado a ela) */
export function usuarioNaTrilha(
  usuario: Pick<Usuario, 'setor_principal_id'> | null,
  permissoes: Record<string, NivelPermissao>,
  setor: Pick<AcademySetor, 'setores_atlas'>,
) {
  if (!usuario) return false
  return setor.setores_atlas.some(id =>
    id === usuario.setor_principal_id || (permissoes[id] && permissoes[id] !== 'oculto'),
  )
}

function textoLimpo(v: unknown, max: number) {
  return typeof v === 'string' ? v.slice(0, max) : ''
}

export function normalizarPassos(valor: unknown): AcademyPasso[] {
  if (!Array.isArray(valor)) return []
  return valor.slice(0, LIMITE_PASSOS).map(item => {
    const p = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>
    const passo: AcademyPasso = {
      titulo: textoLimpo(p.titulo, 200),
      descricao: textoLimpo(p.descricao, 4000),
      responsavel: textoLimpo(p.responsavel, 120),
    }
    const decisao = textoLimpo(p.decisao, 300).trim()
    if (decisao) {
      passo.decisao = decisao
      passo.sim = textoLimpo(p.sim, 1000)
      passo.nao = textoLimpo(p.nao, 1000)
    }
    return passo
  })
}

export function videoValido(url: string) {
  return !url.trim() || /^https:\/\/\S{4,590}$/.test(url.trim())
}

export async function carregarAcademy() {
  const [setores, processos, progresso] = await Promise.all([
    supabase.from('academy_setores').select('*').order('ordem').order('nome'),
    supabase.from('academy_processos').select('*').order('ordem').order('titulo'),
    supabase.from('academy_progresso').select('usuario_id, processo_id, concluido_em'),
  ])
  const erro = setores.error || processos.error || progresso.error
  if (erro) {
    if (['42P01', 'PGRST205'].includes(erro.code || '')) throw new Error('A Atlas Academy ainda não foi ativada no banco.')
    throw new Error('Não foi possível carregar a Atlas Academy. Atualize para tentar novamente.')
  }
  return {
    setores: (setores.data || []) as AcademySetor[],
    processos: ((processos.data || []) as AcademyProcesso[]).map(p => ({ ...p, passos: normalizarPassos(p.passos) })),
    progresso: (progresso.data || []) as AcademyProgresso[],
  }
}

export async function salvarSetorAcademy(setor: Partial<AcademySetor> & { empresa_id: string; nome: string }) {
  const dados = {
    empresa_id: setor.empresa_id,
    nome: setor.nome.trim().slice(0, 80),
    descricao: (setor.descricao || '').slice(0, 2000),
    setores_atlas: (setor.setores_atlas || []).slice(0, 40),
    ordem: setor.ordem ?? 0,
    ativo: setor.ativo ?? true,
    updated_at: new Date().toISOString(),
  }
  const q = setor.id
    ? supabase.from('academy_setores').update(dados).eq('id', setor.id).select().single()
    : supabase.from('academy_setores').insert(dados).select().single()
  const { data, error } = await q
  if (error) throw new Error('Não foi possível salvar o setor.')
  return data as AcademySetor
}

export async function excluirSetorAcademy(id: string) {
  const { error } = await supabase.from('academy_setores').delete().eq('id', id)
  if (error) {
    if (error.code === '23503') throw new Error('Mova ou exclua os processos deste setor antes.')
    throw new Error('Não foi possível excluir o setor.')
  }
}

export async function salvarProcessoAcademy(p: Omit<AcademyProcesso, 'id' | 'versao'> & { id?: string; versao?: number }, usuarioId: string) {
  const dados = {
    empresa_id: p.empresa_id,
    setor_id: p.setor_id,
    titulo: p.titulo.trim().slice(0, 160),
    resumo: p.resumo.slice(0, 4000),
    passos: normalizarPassos(p.passos),
    video_url: p.video_url?.trim() || null,
    restrito: p.restrito,
    status: p.status,
    ordem: p.ordem,
    versao: p.id ? (p.versao || 1) + 1 : 1,
    atualizado_por: usuarioId,
    updated_at: new Date().toISOString(),
  }
  const q = p.id
    ? supabase.from('academy_processos').update(dados).eq('id', p.id).select().single()
    : supabase.from('academy_processos').insert({ ...dados, criado_por: usuarioId }).select().single()
  const { data, error } = await q
  if (error) throw new Error('Não foi possível salvar o processo.')
  return { ...(data as AcademyProcesso), passos: normalizarPassos((data as AcademyProcesso).passos) }
}

export async function excluirProcessoAcademy(id: string) {
  const { error } = await supabase.from('academy_processos').delete().eq('id', id)
  if (error) throw new Error('Não foi possível excluir o processo.')
}

export async function marcarAprendido(processoId: string, usuario: Pick<Usuario, 'id' | 'empresa_id'>, aprendido: boolean) {
  const { error } = aprendido
    ? await supabase.from('academy_progresso').insert({ processo_id: processoId, usuario_id: usuario.id, empresa_id: usuario.empresa_id })
    : await supabase.from('academy_progresso').delete().eq('processo_id', processoId).eq('usuario_id', usuario.id)
  if (error && error.code !== '23505') throw new Error('Não foi possível registrar o progresso.')
}

/** Gera o PDF de passo a passo de um processo (sem enviar nada ao servidor). */
export async function baixarPdfProcesso(processo: AcademyProcesso, setorNome: string) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const larg = 210, margem = 15, util = larg - margem * 2
  let y = 18
  const quebra = (altura: number) => { if (y + altura > 282) { doc.addPage(); y = 18 } }
  const escrever = (texto: string, tamanho: number, estilo: 'normal' | 'bold' = 'normal', recuo = 0, cor: [number, number, number] = [30, 41, 59]) => {
    if (!texto.trim()) return
    doc.setFont('helvetica', estilo); doc.setFontSize(tamanho); doc.setTextColor(...cor)
    const linhas = doc.splitTextToSize(texto, util - recuo) as string[]
    linhas.forEach(l => { quebra(tamanho * 0.5); doc.text(l, margem + recuo, y); y += tamanho * 0.45 })
  }
  escrever('ATLAS ACADEMY • ' + setorNome.toUpperCase(), 9, 'bold', 0, [37, 99, 235]); y += 2
  escrever(processo.titulo, 17, 'bold'); y += 1
  escrever(processo.resumo, 10.5, 'normal', 0, [71, 85, 105]); y += 4
  processo.passos.forEach((p, i) => {
    quebra(16)
    doc.setFillColor(37, 99, 235); doc.circle(margem + 4, y - 1.5, 4, 'F')
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(255, 255, 255)
    doc.text(String(i + 1), margem + 4, y - 0.2, { align: 'center' })
    escrever(p.titulo || 'Passo ' + (i + 1), 12, 'bold', 11)
    if (p.responsavel) escrever('Responsável: ' + p.responsavel, 9, 'normal', 11, [100, 116, 139])
    escrever(p.descricao, 10.5, 'normal', 11)
    if (p.decisao) {
      y += 1
      escrever('Decisão: ' + p.decisao, 10.5, 'bold', 11, [180, 83, 9])
      if (p.sim) escrever('Se SIM: ' + p.sim, 10.5, 'normal', 15, [21, 128, 61])
      if (p.nao) escrever('Se NÃO: ' + p.nao, 10.5, 'normal', 15, [190, 18, 60])
    }
    y += 5
  })
  if (processo.video_url) { y += 2; escrever('Vídeo: ' + processo.video_url, 9.5, 'normal', 0, [37, 99, 235]) }
  const total = doc.getNumberOfPages()
  for (let i = 1; i <= total; i++) {
    doc.setPage(i); doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(148, 163, 184)
    doc.text(`Versão ${processo.versao} • Página ${i} de ${total}`, larg - margem, 290, { align: 'right' })
  }
  const nome = processo.titulo.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase()
  doc.save(`academy-${nome || 'processo'}.pdf`)
}
