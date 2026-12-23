import { supabaseAdmin } from '@/lib/supabaseAdmin'
import {
  aprender, calcularItem, comparar, linhasWvetro, opcoesDoItem, num,
  type Amostra, type ComponenteRegra, type ComposicaoWvetro, type LinhaComparacao, type Regra,
} from '@/lib/cloneWvetro'

// Servidor do clone W.Vetro. Lê os orçamentos W.Vetro importados (somente leitura) e grava as
// regras aprendidas como rascunho. Nunca altera orçamento, pacote técnico, produto ou preço em uso.

export type TipologiaClone = {
  id: string; wvetro_codigo: string; nome: string; linha: string; amostras: number
  acerto_perfis: number | null; acerto_vidros: number | null; acerto_acessorios: number | null
  status: 'rascunho' | 'validada'; aprendido_em: string | null
}
export type ComponenteClone = {
  id: string; tipologia_id: string; categoria: 'perfil' | 'vidro' | 'acessorio'; chave: string
  codigo: string; nome: string; posicao: string; corte: string; regra: Regra; presenca: number
  amostras: number; acertos: number; preco_sugerido: number | null; preco_unidade: string
  preco_validado: number | null; preco_status: 'pendente' | 'validado'; ordem: number
}
export type Disponivel = { codigo: string; nome: string; linha: string; itens: number }

export const MIN_AMOSTRAS = 3

export async function listarDisponiveis(empresaId: string): Promise<Disponivel[]> {
  const { data, error } = await supabaseAdmin.rpc('clone_wvetro_disponiveis', { p_empresa: empresaId })
  if (error) throw error
  return (data || []).map((d: any) => ({ codigo: String(d.codigo), nome: String(d.nome || ''), linha: String(d.linha || ''), itens: Number(d.itens) || 0 }))
}

export async function listarTipologias(empresaId: string): Promise<TipologiaClone[]> {
  const { data, error } = await supabaseAdmin.from('clone_wvetro_tipologias')
    .select('id,wvetro_codigo,nome,linha,amostras,acerto_perfis,acerto_vidros,acerto_acessorios,status,aprendido_em')
    .eq('empresa_id', empresaId).order('amostras', { ascending: false })
  if (error) throw error
  return (data || []) as TipologiaClone[]
}

export async function carregarAmostras(empresaId: string, codigo: string): Promise<(Amostra & { nome: string; linha: string })[]> {
  const { data, error } = await supabaseAdmin.rpc('clone_wvetro_amostras', { p_empresa: empresaId, p_codigo: codigo })
  if (error) throw error
  return (data || []).map((r: any) => ({
    itemId: String(r.item_id), orcamentoId: r.orcamento_id || null,
    largura: num(r.largura), altura: num(r.altura), quantidade: num(r.quantidade) > 0 ? num(r.quantidade) : 1,
    composicao: (r.composicao || {}) as ComposicaoWvetro, nome: String(r.nome || ''), linha: String(r.linha || ''),
  }))
}

// Aprende (ou reaprende) uma tipologia. Tipologia já validada não é alterada.
// Preço validado pelo Master é preservado; só o preço sugerido é atualizado.
// prontas: amostras já carregadas por quem chama (evita buscar duas vezes na revisão diária).
export async function aprenderTipologia(empresaId: string, codigo: string, prontas?: Awaited<ReturnType<typeof carregarAmostras>>) {
  const { data: atual, error: e0 } = await supabaseAdmin.from('clone_wvetro_tipologias')
    .select('id,status').eq('empresa_id', empresaId).eq('wvetro_codigo', codigo).maybeSingle()
  if (e0) throw e0
  if (atual?.status === 'validada') return { id: atual.id as string, ignorada: 'validada' as const }
  const amostras = prontas ?? await carregarAmostras(empresaId, codigo)
  if (amostras.length < MIN_AMOSTRAS) return { id: atual?.id as string | undefined, ignorada: 'poucas_amostras' as const }
  const r = aprender(amostras)
  const { data: tip, error: e1 } = await supabaseAdmin.from('clone_wvetro_tipologias').upsert({
    empresa_id: empresaId, wvetro_codigo: codigo, nome: amostras[0].nome.slice(0, 400), linha: amostras[0].linha.slice(0, 160),
    amostras: r.amostras, acerto_perfis: r.acerto.perfil, acerto_vidros: r.acerto.vidro, acerto_acessorios: r.acerto.acessorio,
    aprendido_em: new Date().toISOString(), updated_at: new Date().toISOString(),
  }, { onConflict: 'empresa_id,wvetro_codigo' }).select('id').single()
  if (e1) throw e1
  const tipologiaId = tip.id as string
  const linhas = r.componentes.map(c => ({
    empresa_id: empresaId, tipologia_id: tipologiaId, categoria: c.categoria, chave: c.chave.slice(0, 400),
    codigo: c.codigo, nome: c.nome, posicao: c.posicao, corte: c.corte, regra: c.regra, presenca: c.presenca,
    amostras: c.amostras, acertos: c.acertos, preco_sugerido: c.precoSugerido, preco_unidade: c.precoUnidade,
    ordem: c.ordem, updated_at: new Date().toISOString(),
  }))
  for (let i = 0; i < linhas.length; i += 200) {
    const { error } = await supabaseAdmin.from('clone_wvetro_componentes').upsert(linhas.slice(i, i + 200), { onConflict: 'tipologia_id,chave' })
    if (error) throw error
  }
  // Remove apenas peças que deixaram de aparecer e que não têm preço validado.
  const chaves = new Set(linhas.map(l => l.chave))
  const { data: existentes } = await supabaseAdmin.from('clone_wvetro_componentes').select('id,chave,preco_status').eq('tipologia_id', tipologiaId)
  const sobras = (existentes || []).filter((c: any) => !chaves.has(c.chave) && c.preco_status !== 'validado').map((c: any) => c.id)
  if (sobras.length) await supabaseAdmin.from('clone_wvetro_componentes').delete().in('id', sobras)
  return { id: tipologiaId, amostras: r.amostras, acerto: r.acerto }
}

export async function carregarTipologia(empresaId: string, id: string) {
  const { data: tip, error } = await supabaseAdmin.from('clone_wvetro_tipologias')
    .select('id,wvetro_codigo,nome,linha,amostras,acerto_perfis,acerto_vidros,acerto_acessorios,status,aprendido_em')
    .eq('empresa_id', empresaId).eq('id', id).maybeSingle()
  if (error) throw error
  if (!tip) return null
  const { data: comps, error: e2 } = await supabaseAdmin.from('clone_wvetro_componentes')
    .select('id,tipologia_id,categoria,chave,codigo,nome,posicao,corte,regra,presenca,amostras,acertos,preco_sugerido,preco_unidade,preco_validado,preco_status,ordem')
    .eq('tipologia_id', id).order('ordem')
  if (e2) throw e2
  const componentes = (comps || []) as ComponenteClone[]
  // Imagem: produto do cadastro por código exato, na mesma empresa (regra de imagens de perfis/acessórios).
  const codigos = [...new Set(componentes.map(c => c.codigo).filter(c => c && c !== 'VIDRO'))]
  const produtos: Record<string, { id: string; foto_url: string | null; nome: string; tamanho_barra_mm: number | null }> = {}
  for (let i = 0; i < codigos.length; i += 150) {
    const { data } = await supabaseAdmin.from('produtos').select('id,codigo,foto_url,nome,tamanho_barra_mm')
      .eq('empresa_id', empresaId).in('codigo', codigos.slice(i, i + 150))
    for (const p of data || []) if (!produtos[p.codigo] || (!produtos[p.codigo].foto_url && p.foto_url)) produtos[p.codigo] = { id: p.id, foto_url: p.foto_url, nome: p.nome, tamanho_barra_mm: p.tamanho_barra_mm ? Number(p.tamanho_barra_mm) : null }
  }
  return { tipologia: tip as TipologiaClone, componentes, produtos }
}

export type ResultadoComparacao = {
  item: { itemId: string; orcamentoId: string | null; largura: number; altura: number; quantidade: number }
  opcoes: string[]
  linhas: LinhaComparacao[]
  resumo: { igual: number; diferente: number; so_wvetro: number; so_atlas: number }
}

// Calcula um item já orçado no W.Vetro pelo clone e compara peça por peça.
export function compararAmostra(componentes: ComponenteRegra[], a: Amostra): ResultadoComparacao {
  const opcoes = opcoesDoItem(componentes, a.composicao, a.quantidade, a.largura, a.altura)
  const linhas = comparar(calcularItem(componentes, a.largura, a.altura, opcoes), linhasWvetro(a.composicao, a.quantidade))
  const resumo = { igual: 0, diferente: 0, so_wvetro: 0, so_atlas: 0 }
  for (const l of linhas) resumo[l.situacao]++
  return { item: { itemId: a.itemId, orcamentoId: a.orcamentoId || null, largura: a.largura, altura: a.altura, quantidade: a.quantidade }, opcoes: [...opcoes], linhas, resumo }
}

// Testa o clone em todos os itens já orçados da tipologia.
export function testarTodas(componentes: ComponenteRegra[], amostras: Amostra[]) {
  const total = { igual: 0, diferente: 0, so_wvetro: 0, so_atlas: 0 }
  let itensPerfeitos = 0
  const itens = amostras.map(a => {
    const r = compararAmostra(componentes, a)
    for (const k of Object.keys(total) as (keyof typeof total)[]) total[k] += r.resumo[k]
    const perfeito = r.resumo.diferente + r.resumo.so_wvetro + r.resumo.so_atlas === 0
    if (perfeito) itensPerfeitos++
    return { itemId: a.itemId, orcamentoId: a.orcamentoId || null, largura: a.largura, altura: a.altura, ...r.resumo, perfeito }
  })
  return { total, itens, itensPerfeitos, itensTotal: amostras.length }
}

export async function numerosWvetro(orcamentoIds: string[]) {
  const ids = [...new Set(orcamentoIds.filter(Boolean))]
  const mapa: Record<string, string> = {}
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await supabaseAdmin.from('orcamentos').select('id,numero,cliente_nome').in('id', ids.slice(i, i + 200))
    for (const o of data || []) mapa[o.id] = [o.numero ? `Orçamento ${o.numero}` : '', o.cliente_nome || ''].filter(Boolean).join(' · ')
  }
  return mapa
}

export async function validarPreco(empresaId: string, usuarioId: string, componenteId: string, preco: number) {
  const { data, error } = await supabaseAdmin.from('clone_wvetro_componentes')
    .update({ preco_validado: preco, preco_status: 'validado', preco_validado_por: usuarioId, preco_validado_em: new Date().toISOString(), updated_at: new Date().toISOString() })
    .eq('empresa_id', empresaId).eq('id', componenteId).select('id').maybeSingle()
  if (error) throw error
  return !!data
}

// Revisão diária ("especialista"): reaprende as tipologias em rascunho com os orçamentos novos,
// testa todas nos itens já orçados no W.Vetro e guarda o histórico para acompanhar a evolução.
// Tipologias validadas não são reaprendidas, só testadas. Limite de tempo para caber no cron.
export async function revisaoDiaria(empresaId: string, origem: 'diaria' | 'manual' = 'diaria', limiteMs = 240_000) {
  const inicio = Date.now()
  const disponiveis = (await listarDisponiveis(empresaId)).filter(d => d.itens >= MIN_AMOSTRAS)
  const detalhes: { codigo: string; itens: number; perfeitos: number; iguais: number; total: number }[] = []
  const soma = { itens: 0, perfeitos: 0, iguais: 0, total: 0 }
  for (const d of disponiveis) {
    if (Date.now() - inicio > limiteMs) break
    const amostras = await carregarAmostras(empresaId, d.codigo)
    const res = await aprenderTipologia(empresaId, d.codigo, amostras)
    if (!res.id) continue
    const t = await carregarTipologia(empresaId, res.id)
    if (!t) continue
    const teste = testarTodas(t.componentes, amostras)
    const total = teste.total.igual + teste.total.diferente + teste.total.so_wvetro + teste.total.so_atlas
    detalhes.push({ codigo: d.codigo, itens: teste.itensTotal, perfeitos: teste.itensPerfeitos, iguais: teste.total.igual, total })
    soma.itens += teste.itensTotal; soma.perfeitos += teste.itensPerfeitos; soma.iguais += teste.total.igual; soma.total += total
  }
  const tipologias = await listarTipologias(empresaId)
  const media = (k: 'acerto_perfis' | 'acerto_vidros' | 'acerto_acessorios') => {
    const v = tipologias.map(t => t[k]).filter((x): x is number => typeof x === 'number')
    return v.length ? Math.round((v.reduce((a, b) => a + Number(b), 0) / v.length) * 10) / 10 : null
  }
  const registro = {
    empresa_id: empresaId, origem, tipologias: detalhes.length, itens: soma.itens, itens_perfeitos: soma.perfeitos,
    pecas_iguais: soma.iguais, pecas_total: soma.total,
    acerto_perfis: media('acerto_perfis'), acerto_vidros: media('acerto_vidros'), acerto_acessorios: media('acerto_acessorios'),
    detalhes: detalhes.sort((a, b) => a.iguais / (a.total || 1) - b.iguais / (b.total || 1)).slice(0, 200),
  }
  const { error } = await supabaseAdmin.from('clone_wvetro_execucoes').insert(registro)
  if (error) throw error
  return { ...registro, detalhes: undefined, disponiveis: disponiveis.length }
}

export async function ultimasExecucoes(empresaId: string, limite = 30) {
  const { data, error } = await supabaseAdmin.from('clone_wvetro_execucoes')
    .select('id,origem,tipologias,itens,itens_perfeitos,pecas_iguais,pecas_total,acerto_perfis,acerto_vidros,acerto_acessorios,created_at')
    .eq('empresa_id', empresaId).order('created_at', { ascending: false }).limit(limite)
  if (error) throw error
  return data || []
}

export { planoDeCorte, BARRA_PADRAO_MM } from '@/lib/cloneWvetroPlano'
