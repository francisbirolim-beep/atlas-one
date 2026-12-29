import 'server-only'
import { randomUUID } from 'node:crypto'
import { categoriasParceiro, validarBeneficiario } from '@/lib/cadastroBeneficiarios'
import { cifrarPix, pixConfigurado } from '@/lib/comercialPixServer'
import type { ParceiroPedido } from '@/lib/parceirosPedido'
import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import type { UsuarioTenant } from '@/lib/tenantServer'

const chave = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLowerCase()
type Cadastro = { id: string; nome: string; categoria: string; telefone: string | null; pix_tipo: string | null }
export type SituacaoParceiro = { celular: boolean; pix: boolean }

async function cadastros(empresa: string) {
  const { data, error } = await db.from('comercial_beneficiarios').select('id,nome,categoria,telefone,pix_tipo').eq('empresa_id', empresa).eq('tipo', 'parceiro').eq('ativo', true).order('criado_em').limit(5000)
  if (error) throw error
  return (data || []) as Cadastro[]
}
/** Nome digitado à mão: liga ao cadastro que já existe com esse nome ou cria o cadastro. O que faltar (celular, Pix) aparece como pendente. Não cria regra nem pagamento. */
export async function ligarAoCadastro(u: UsuarioTenant, lista: ParceiroPedido[]) {
  if (lista.every(p => p.beneficiarioId)) return lista
  const todos = await cadastros(u.empresa_id), saida: ParceiroPedido[] = []
  for (const p of lista) {
    if (p.beneficiarioId) { saida.push(p); continue }
    const categoria = (categoriasParceiro as readonly string[]).includes(p.atividade.toLowerCase()) ? p.atividade.toLowerCase() : 'outro'
    const iguais = todos.filter(c => chave(c.nome) === chave(p.nome)), mesma = iguais.filter(c => c.categoria === categoria)
    // Dois cadastros com o mesmo nome: a pessoa escolhe em Buscar cadastro, o Atlas não adivinha.
    if (mesma.length > 1 || (!mesma.length && iguais.length > 1)) { saida.push(p); continue }
    let achado = mesma[0] || iguais[0]
    if (!achado) {
      const d = validarBeneficiario({ tipo: 'parceiro', categoria, nome: p.nome }), id = randomUUID()
      const r = await db.from('comercial_beneficiarios').insert({ id, empresa_id: u.empresa_id, tipo: 'parceiro', categoria, nome: d.nome, criado_por: u.id })
      if (r.error) throw r.error
      achado = { id, nome: d.nome, categoria, telefone: null, pix_tipo: null }; todos.push(achado)
    }
    saida.push({ ...p, beneficiarioId: achado.id })
  }
  return saida
}
export async function situacaoDosParceiros(empresa: string, lista: ParceiroPedido[]) {
  const ids = lista.flatMap(p => p.beneficiarioId ? [p.beneficiarioId] : [])
  if (!ids.length) return {}
  const { data, error } = await db.from('comercial_beneficiarios').select('id,telefone,pix_tipo').eq('empresa_id', empresa).in('id', ids)
  if (error) throw error
  return Object.fromEntries((data || []).map(c => [c.id, { celular: !!c.telefone?.trim(), pix: !!c.pix_tipo } satisfies SituacaoParceiro]))
}
/** Só preenche o que está vazio: celular e Pix já cadastrados não mudam por aqui. Devolve o que foi preenchido, sem o valor. */
export async function completarCadastro(u: UsuarioTenant, id: string, b: { telefone?: unknown; pixTipo?: unknown; pix?: unknown }) {
  const c = await db.from('comercial_beneficiarios').select('id,nome,categoria,telefone,pix_tipo').eq('empresa_id', u.empresa_id).eq('tipo', 'parceiro').eq('ativo', true).eq('id', id).maybeSingle()
  if (c.error) throw c.error
  if (!c.data) throw Error('Parceiro não encontrado.')
  const d = validarBeneficiario({ tipo: 'parceiro', categoria: c.data.categoria, nome: c.data.nome, telefone: b.telefone, pixTipo: b.pixTipo, pix: b.pix }), feito: string[] = []
  if (d.tipo !== 'parceiro') throw Error('Parceiro não encontrado.')
  if (d.telefone && d.telefone.replace(/\D/g, '').length < 10) throw Error('Telefone inválido. Informe com DDD.')
  if (d.telefone && !c.data.telefone?.trim()) {
    const r = await db.from('comercial_beneficiarios').update({ telefone: d.telefone }).eq('empresa_id', u.empresa_id).eq('id', id).is('telefone', null).select('id').maybeSingle()
    if (r.error) throw r.error
    if (r.data) feito.push('celular')
  }
  if (d.pix_chave && !c.data.pix_tipo) {
    if (!pixConfigurado()) throw Error('Pix ainda não pode ser guardado: a proteção não foi configurada.')
    const r = await db.from('comercial_beneficiarios').update({ pix_tipo: d.pix_tipo, pix_cifrado: cifrarPix(d.pix_chave, u.empresa_id, id) }).eq('empresa_id', u.empresa_id).eq('id', id).is('pix_tipo', null).select('id').maybeSingle()
    if (r.error) throw r.error
    if (r.data) feito.push('Pix')
  }
  return { nome: c.data.nome as string, feito }
}
