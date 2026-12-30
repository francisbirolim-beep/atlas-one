import { chaveFila, lerConfigFila, textoAviso, type ConfigFila, type ItemFila } from '@/lib/wvetroFila'
import { supabaseAdmin } from '@/lib/supabaseAdmin'

type Quem = { id: string; nome: string | null }
export async function configFila(empresaId: string): Promise<ConfigFila> {
  const { data, error } = await supabaseAdmin.from('configuracoes_gerais').select('valor').eq('empresa_id', empresaId).eq('chave', chaveFila(empresaId)).maybeSingle()
  if (error) throw error
  return lerConfigFila(data?.valor)
}
const cartoesComNumero = async (empresaId: string, numeros: string[]) => {
  const achados = new Map<string, string>()
  for (let i = 0; i < numeros.length; i += 100) {
    const { data, error } = await supabaseAdmin.from('orcamentos').select('id,modo_entrada,wvetro_fluxo->>numero,wvetro_fluxo->>vinculado_ao_orcamento_id').eq('empresa_id', empresaId).in('wvetro_fluxo->>numero', numeros.slice(i, i + 100)).limit(1000)
    if (error) throw error
    for (const o of (data || []) as any[]) if (o.modo_entrada !== 'wvetro_api_vinculado') achados.set(o.numero, o.id); else if (o.vinculado_ao_orcamento_id && !achados.has(o.numero)) achados.set(o.numero, o.vinculado_ao_orcamento_id)
  }
  return achados
}
/** Quem já puxou o orçamento por dentro do card não precisa dar baixa aqui: a fila percebe e fecha sozinha. */
export async function fecharJaVinculados(empresaId: string) {
  const { data, error } = await supabaseAdmin.from('wvetro_orcamentos_fila').select('numero').eq('empresa_id', empresaId).eq('estado', 'aberto').limit(1000)
  if (error) throw error
  if (!data?.length) return
  const achados = await cartoesComNumero(empresaId, data.map(x => x.numero)), agora = new Date().toISOString()
  for (const [numero, orcamento_id] of Array.from(achados)) {
    const r = await supabaseAdmin.from('wvetro_orcamentos_fila').update({ estado: 'vinculado', orcamento_id, motivo: 'Vinculado pelo card', resolvido_em: agora, updated_at: agora }).eq('empresa_id', empresaId).eq('numero', numero).eq('estado', 'aberto')
    if (r.error) throw r.error
  }
}
export async function guardarNaFila(empresaId: string, novos: ItemFila[]) {
  if (novos.length) {
    const { data, error } = await supabaseAdmin.from('wvetro_orcamentos_fila').select('numero,estado,valor,cliente_nome,itens,situacao_wvetro,fonte').eq('empresa_id', empresaId).in('numero', novos.map(x => x.numero)).limit(1000)
    if (error) throw error
    const antes = new Map((data || []).map(x => [x.numero, x])), agora = new Date().toISOString()
    const inserir = novos.filter(x => !antes.has(x.numero))
    if (inserir.length) {
      const r = await supabaseAdmin.from('wvetro_orcamentos_fila').upsert(inserir.map(x => ({ empresa_id: empresaId, ...x })), { onConflict: 'empresa_id,numero', ignoreDuplicates: true })
      if (r.error) throw r.error
    }
    // O que ainda espera acompanha mudança de valor, cliente e itens. Dispensado continua dispensado.
    for (const x of novos) {
      const a = antes.get(x.numero)
      if (!a || a.estado !== 'aberto' || (Number(a.valor) === Number(x.valor) && a.cliente_nome === x.cliente_nome && a.itens === x.itens && a.situacao_wvetro === x.situacao_wvetro && a.fonte === x.fonte)) continue
      const r = await supabaseAdmin.from('wvetro_orcamentos_fila').update({ ...x, updated_at: agora }).eq('empresa_id', empresaId).eq('numero', x.numero).eq('estado', 'aberto')
      if (r.error) throw r.error
    }
  }
  await fecharJaVinculados(empresaId)
}
/** Notificação do Atlas só quando chega orçamento novo. A repetição na tela é feita pelo aviso, para não tocar o celular de madrugada. */
export async function avisarResponsaveis(empresaId: string, config: ConfigFila) {
  if (!config.responsaveis.length) return
  const limite = new Date(Date.now() - config.aviso_min * 60_000).toISOString()
  const { data, error } = await supabaseAdmin.from('wvetro_orcamentos_fila').select('numero,avisado_em').eq('empresa_id', empresaId).eq('estado', 'aberto').limit(1000)
  if (error) throw error
  const novos = (data || []).filter(x => !x.avisado_em)
  if (!novos.length || (data || []).some(x => x.avisado_em && x.avisado_em > limite)) return
  // Marca antes de avisar: se duas rotinas se cruzarem, só uma avisa.
  const m = await supabaseAdmin.from('wvetro_orcamentos_fila').update({ avisado_em: new Date().toISOString() }).eq('empresa_id', empresaId).eq('estado', 'aberto').is('avisado_em', null).in('numero', novos.map(x => x.numero)).select('numero')
  if (m.error) throw m.error
  if (!m.data?.length) return
  const u = await supabaseAdmin.from('usuarios').select('id').eq('empresa_id', empresaId).in('id', config.responsaveis)
  if (u.error) throw u.error
  if (!u.data?.length) return
  const n = await supabaseAdmin.from('notificacoes').insert(u.data.map(x => ({ empresa_id: empresaId, usuario_id: x.id, categoria: 'operacao', tipo: 'workflow', titulo: textoAviso((data || []).length), mensagem: 'Vincule cada um ao card certo, crie o card ou dispense.', href: '/kanban/comercial/wvetro', origem_tipo: 'wvetro_fila', origem_id: m.data![0].numero })))
  if (n.error) throw n.error
}
/** Dá baixa e deixa registrado quem resolveu. Número que nunca passou pela fila também fica anotado. */
export async function resolverNaFila(empresaId: string, numero: string, quem: Quem, r: { estado: 'vinculado' | 'dispensado'; orcamento_id?: string | null; motivo?: string | null; item?: Partial<ItemFila> }) {
  const agora = new Date().toISOString(), q = await supabaseAdmin.from('wvetro_orcamentos_fila').select('historico').eq('empresa_id', empresaId).eq('numero', numero).maybeSingle()
  if (q.error) throw q.error
  const passo = { em: agora, por: quem.nome, fez: r.estado, motivo: r.motivo || null }
  const d = { estado: r.estado, orcamento_id: r.orcamento_id || null, motivo: r.motivo || null, resolvido_por_id: quem.id, resolvido_por_nome: quem.nome, resolvido_em: agora, updated_at: agora, historico: [...((q.data?.historico as unknown[]) || []), passo].slice(-50) }
  const g = q.data ? await supabaseAdmin.from('wvetro_orcamentos_fila').update(d).eq('empresa_id', empresaId).eq('numero', numero)
    : await supabaseAdmin.from('wvetro_orcamentos_fila').upsert({ empresa_id: empresaId, numero, ...r.item, ...d }, { onConflict: 'empresa_id,numero' })
  if (g.error) throw g.error
}
