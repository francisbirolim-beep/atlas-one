import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import type { UsuarioTenant } from '@/lib/tenantServer'
import { painelMetas, periodoMeta, relatorioGeralMetas, type AtorMetas, type IndicadorMeta } from '@/lib/metasComerciais'
import { consultarDadosMetas, conversaoEmpresa, lerMetaGeral, repositorioMetasSupabase } from '@/lib/metasSupabase'
import { enviarMidiaWhatsApp, iniciarConversaWhatsApp, normalizarTelefone } from '@/lib/whatsappServer'
import { agoraSP, executarAgendaMetas } from '@/lib/metasRelatoriosServer'
import { mesNome, pdfGerencial, pdfIndividual, periodoCurto, type ItemMeta } from '@/lib/metasPdf'

const BUCKET = 'whatsapp-midia'
const fmtData = (d: string) => d.split('-').reverse().join('/')
function dataHoraSP(instante: Date) {
  const f = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(instante)
  const g = (t: string) => f.find(x => x.type === t)!.value
  const dia = g('weekday')
  return `${dia.charAt(0).toUpperCase() + dia.slice(1)}, ${g('day')}/${g('month')}/${g('year')}  •  ${g('hour')}h${g('minute')}`
}

export type PdfMetas = { tipo: 'gerencial' | 'individual'; usuarioId?: string; nome: string; arquivo: string; bytes: Uint8Array }

// Gera os PDFs com dados reais (nada é enviado aqui).
export async function gerarPdfsMetas(empresaId: string, instante = new Date()): Promise<PdfMetas[]> {
  const { data } = agoraSP(instante)
  const master: AtorMetas = { empresaId, usuarioId: 'sistema', papel: 'master' }
  const sem = periodoMeta(data, 'semanal'), mes = periodoMeta(data, 'mensal')
  const dados = await consultarDadosMetas(empresaId, undefined, { inicio: sem.inicio < mes.inicio ? sem.inicio : mes.inicio, fim: data })
  const [membros, configs] = await Promise.all([repositorioMetasSupabase.listarMembros(empresaId), repositorioMetasSupabase.listarConfigs(empresaId)])
  const nomes = new Map(((await db.from('usuarios').select('id,nome').eq('empresa_id', empresaId)).data || []).map(u => [u.id as string, u.nome as string]))
  const ps = painelMetas(master, membros, configs, dados, 'semanal', data), pm = painelMetas(master, membros, configs, dados, 'mensal', data)
  const gs = relatorioGeralMetas(master, membros, configs, dados, 'semanal', data), gm = relatorioGeralMetas(master, membros, configs, dados, 'mensal', data)
  const item = (p: typeof ps, id: string, k: IndicadorMeta, rotulo: string, unidade: string): ItemMeta | undefined => {
    const i = p.linhas.find(l => l.vendedorId === id)?.indicadores.find(x => x.indicador === k)
    return i ? { rotulo, real: i.real, meta: i.meta, dinheiro: k === 'valorVendido', unidade } : undefined
  }
  const [gerSem, gerMes] = await Promise.all([lerMetaGeral(empresaId, 'semanal', data), lerMetaGeral(empresaId, 'mensal', data)])
  let usouSoma = false
  const total = (g: typeof gs, k: IndicadorMeta, rotulo: string, unidade: string, ger: { alvos: Partial<Record<IndicadorMeta, number>> }): ItemMeta => {
    const t = g.totais.find(x => x.indicador === k)!
    const cadastrada = ger.alvos[k]
    if (cadastrada === undefined && t.meta !== null) usouSoma = true
    return { rotulo, real: t.realTotal, meta: cadastrada ?? t.meta, dinheiro: k === 'valorVendido', unidade }
  }
  const dataHora = dataHoraSP(instante), semTxt = periodoCurto(sem.inicio, sem.fim), mesTxt = mesNome(data)
  const comMeta = (id: string) => [ps, pm].some(p => p.linhas.find(l => l.vendedorId === id)?.indicadores.some(i => i.meta !== null))
  const ativos = membros.filter(m => comMeta(m.vendedorId))
  const aValidar = dados.vendas.filter(v => v.vendedorId === null && v.confirmada && v.data >= mes.inicio && v.data <= mes.fim).reduce((s, v) => s + v.centavos, 0)
  const saida: PdfMetas[] = []
  const acoes = ['Priorizar novas visitas e retorno dos orçamentos em aberto.']
  const vendedores = ativos.map(m => ({ nome: nomes.get(m.vendedorId) || 'Vendedor', itens: [item(pm, m.vendedorId, 'valorVendido', 'Vendas do mês', '')!, item(ps, m.vendedorId, 'visitas', 'Visitas da semana', 'visitas')!, item(ps, m.vendedorId, 'orcamentos', 'Orçamentos da semana', 'orçamentos')!].filter(Boolean) }))
  for (const v of vendedores) { const baixo = v.itens.some(i => i.meta && i.real / i.meta < 0.5); if (baixo) acoes.push(`${v.nome}: revisar obstáculos e combinar plano de ação.`) }
  if (aValidar > 0) acoes.push('Validar vendas sem vendedor confirmado antes de contabilizar na meta.')
  const conv = await conversaoEmpresa(empresaId, 'mensal', data)
  const stamp = data.replace(/-/g, '')
  saida.push({ tipo: 'gerencial', nome: 'Relatório gerencial', arquivo: `metas-gerencial-${stamp}.pdf`, bytes: pdfGerencial({
    dataHora, mes: mesTxt, semana: semTxt, vendas: total(gm, 'valorVendido', 'Vendas', '', gerMes), aValidarCentavos: aValidar,
    visitas: total(gs, 'visitas', 'Visitas', 'visitas', gerSem), orcamentos: total(gs, 'orcamentos', 'Orçamentos', 'orçamentos', gerSem), vendedores, acoes,
    conversaoMes: conv.percentual, notaMeta: usouSoma ? 'Onde a meta geral não foi cadastrada, usa a soma das metas individuais.' : '' }) })
  for (const m of ativos) {
    const nome = nomes.get(m.vendedorId) || 'Vendedor'
    saida.push({ tipo: 'individual', usuarioId: m.vendedorId, nome, arquivo: `metas-${nome.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${stamp}.pdf`, bytes: pdfIndividual({
      nome, dataHora, mes: mesTxt, semana: semTxt, vendas: item(pm, m.vendedorId, 'valorVendido', 'Vendas', ''), visitas: item(ps, m.vendedorId, 'visitas', 'Visitas', 'visitas'), orcamentos: item(ps, m.vendedorId, 'orcamentos', 'Orçamentos', 'orçamentos') }) })
  }
  void fmtData
  return saida
}

// Envio real, somente quando chamado pelo Master (com confirmação na tela) e só para o WhatsApp do próprio Master.
export async function enviarPdfsParaMaster(u: UsuarioTenant) {
  if (u.role !== 'master') throw Error('Acesso negado')
  const me = await db.from('usuarios').select('whatsapp,nome').eq('id', u.id).eq('empresa_id', u.empresa_id).maybeSingle()
  const telefone = normalizarTelefone(me.data?.whatsapp)
  if (me.error || telefone.length < 12) throw Error('Cadastre seu WhatsApp (com DDD) no seu usuário antes de enviar.')
  const canal = await db.from('atendimento_whatsapp_canais').select('id,numero_declarado').eq('empresa_id', u.empresa_id).eq('ativo', true).eq('gateway_status', 'connected').limit(2)
  if (canal.error || (canal.data || []).length !== 1) throw Error('É preciso exatamente um número WhatsApp conectado.')
  if (normalizarTelefone(canal.data![0].numero_declarado as string) === telefone) throw Error('O número conectado do Atlas é o mesmo do seu WhatsApp; não dá para enviar para si mesmo.')
  const pdfs = await gerarPdfsMetas(u.empresa_id)
  const conversa = await iniciarConversaWhatsApp(u, { canalId: canal.data![0].id as string, tipo: 'contato', jid: `${telefone}@s.whatsapp.net`, telefone, nome: me.data?.nome || u.nome })
  let enviados = 0
  for (const p of pdfs) {
    const caminho = `${u.empresa_id}/saida/${new Date().toISOString().slice(0, 7)}/metas/${crypto.randomUUID()}-${p.arquivo}`
    const up = await db.storage.from(BUCKET).upload(caminho, p.bytes, { contentType: 'application/pdf', upsert: false })
    if (up.error) throw Error('Não foi possível preparar o PDF.')
    await enviarMidiaWhatsApp((conversa as { id: string }).id, { mediaPath: caminho, mimeType: 'application/pdf', fileName: p.arquivo, tamanho: p.bytes.length, legenda: p.tipo === 'gerencial' ? 'Relatório gerencial de metas' : `Metas · ${p.nome}` }, u)
    enviados++
  }
  return { enviados }
}

// Envio de um PDF a um usuário pelo canal conectado, em nome do Master que ativou a programação.
async function enviarPdfParaUsuario(ator: UsuarioTenant, canalId: string, destinoId: string, p: PdfMetas) {
  let d = await db.from('usuarios').select('whatsapp,nome').eq('id', destinoId).eq('empresa_id', ator.empresa_id).maybeSingle()
  if (!d.error && !d.data) {
    const c = await db.from('metas_relatorios_contatos').select('telefone,nome').eq('id', destinoId).eq('empresa_id', ator.empresa_id).eq('ativo', true).maybeSingle()
    d = { ...c, data: c.data ? { whatsapp: c.data.telefone, nome: c.data.nome } : null } as typeof d
  }
  const telefone = normalizarTelefone(d.data?.whatsapp)
  if (d.error || telefone.length < 12) throw Error('Destinatário sem WhatsApp cadastrado')
  const conversa = await iniciarConversaWhatsApp(ator, { canalId, tipo: 'contato', jid: `${telefone}@s.whatsapp.net`, telefone, nome: d.data?.nome || undefined })
  const caminho = `${ator.empresa_id}/saida/${new Date().toISOString().slice(0, 7)}/metas/${crypto.randomUUID()}-${p.arquivo}`
  const up = await db.storage.from(BUCKET).upload(caminho, p.bytes, { contentType: 'application/pdf', upsert: false })
  if (up.error) throw Error('Falha ao preparar o PDF')
  await enviarMidiaWhatsApp((conversa as { id: string }).id, { mediaPath: caminho, mimeType: 'application/pdf', fileName: p.arquivo, tamanho: p.bytes.length, legenda: p.tipo === 'gerencial' ? 'Relatório gerencial de metas' : `Suas metas · ${p.nome}` }, ator)
}

// Teste: envia o relatório gerencial a um destinatário avulso, pelo canal principal conectado, em nome do Master.
export async function enviarTesteParaContato(u: UsuarioTenant, contatoId: string) {
  if (u.role !== 'master') throw Error('Acesso negado')
  const c = await db.from('metas_relatorios_contatos').select('telefone').eq('id', contatoId).eq('empresa_id', u.empresa_id).eq('ativo', true).maybeSingle()
  if (c.error || !c.data) throw Error('Destinatário não encontrado')
  const canal = await db.from('atendimento_whatsapp_canais').select('id,numero_declarado').eq('empresa_id', u.empresa_id).eq('ativo', true).eq('gateway_status', 'connected').limit(2)
  if (canal.error || (canal.data || []).length !== 1) throw Error('É preciso exatamente um número WhatsApp conectado.')
  if (normalizarTelefone(canal.data![0].numero_declarado as string) === normalizarTelefone(c.data.telefone as string)) throw Error('Esse número é o próprio número conectado do Atlas; não dá para enviar para ele.')
  const pdf = (await gerarPdfsMetas(u.empresa_id)).find(x => x.tipo === 'gerencial')
  if (!pdf) throw Error('Relatório gerencial indisponível')
  await enviarPdfParaUsuario(u, canal.data![0].id as string, contatoId, pdf)
  return { enviados: 1 }
}

// Reenvio de uma entrega que falhou hoje. Só reenvia linhas em 'falha' (nunca as já enviadas), então não duplica.
export async function reenviarFalhaMetas(u: UsuarioTenant, chave: string) {
  if (u.role !== 'master') throw Error('Acesso negado')
  const e = await db.from('metas_relatorios_envios').select('chave,usuario_id,tipo,data,teste,estado').eq('chave', chave).eq('empresa_id', u.empresa_id).maybeSingle()
  if (e.error || !e.data) throw Error('Envio não encontrado')
  if (e.data.estado !== 'falha' || e.data.teste) throw Error('Só é possível reenviar envios que falharam.')
  if (e.data.data !== agoraSP().data) throw Error('Só é possível reenviar falhas de hoje; o PDF usa os números de agora.')
  const canal = await db.from('atendimento_whatsapp_canais').select('id').eq('empresa_id', u.empresa_id).eq('ativo', true).eq('gateway_status', 'connected').limit(2)
  if (canal.error || (canal.data || []).length !== 1) throw Error('É preciso exatamente um número WhatsApp conectado.')
  const pdfs = await gerarPdfsMetas(u.empresa_id)
  const pdf = e.data.tipo === 'gerencial' ? pdfs.find(x => x.tipo === 'gerencial') : pdfs.find(x => x.tipo === 'individual' && x.usuarioId === e.data!.usuario_id)
  if (!pdf) throw Error('PDF indisponível')
  const claim = await db.from('metas_relatorios_envios').update({ estado: 'pendente_canal' }).eq('chave', chave).eq('estado', 'falha').select('chave')
  if (claim.error || (claim.data || []).length !== 1) throw Error('Outro envio já está em andamento.')
  try { await enviarPdfParaUsuario(u, canal.data![0].id as string, e.data.usuario_id as string, pdf) }
  catch (err) { await db.from('metas_relatorios_envios').update({ estado: 'falha' }).eq('chave', chave); throw err }
  await db.from('metas_relatorios_envios').update({ estado: 'enviado' }).eq('chave', chave)
  return { enviados: 1 }
}

// Cron (seg/qua/sex): gera a fila do dia e entrega os PDFs. Só roda para empresas com a programação ativada pelo Master.
export async function executarEntregaAutomaticaMetas(instante = new Date()) {
  const geradas = await executarAgendaMetas(instante)
  const { data } = agoraSP(instante)
  const resumo: Record<string, { enviados: number; falhas: number } | string> = {}
  for (const empresaId of Object.keys(geradas)) {
    try {
      const cfg = await db.from('metas_relatorios_config').select('updated_by').eq('empresa_id', empresaId).eq('ativo', true).maybeSingle()
      const ator = cfg.data?.updated_by ? (await db.from('usuarios').select('id,nome,role,empresa_id').eq('id', cfg.data.updated_by).eq('empresa_id', empresaId).maybeSingle()).data as UsuarioTenant | null : null
      if (!ator || ator.role !== 'master') { resumo[empresaId] = 'sem Master responsável'; continue }
      const canal = await db.from('atendimento_whatsapp_canais').select('id').eq('empresa_id', empresaId).eq('ativo', true).eq('gateway_status', 'connected').limit(2)
      if (canal.error || (canal.data || []).length !== 1) { resumo[empresaId] = 'canal WhatsApp indisponível'; continue }
      const pend = await db.from('metas_relatorios_envios').select('chave,usuario_id,tipo').eq('empresa_id', empresaId).eq('data', data).eq('teste', false).eq('estado', 'pendente_canal')
      if (pend.error) throw Error()
      const pdfs = await gerarPdfsMetas(empresaId, instante)
      let enviados = 0, falhas = 0
      for (const r of pend.data || []) {
        const pdf = r.tipo === 'gerencial' ? pdfs.find(x => x.tipo === 'gerencial') : pdfs.find(x => x.tipo === 'individual' && x.usuarioId === r.usuario_id)
        let estado = 'enviado'
        try { if (!pdf) throw Error('PDF indisponível'); await enviarPdfParaUsuario(ator, canal.data![0].id as string, r.usuario_id as string, pdf) } catch { estado = 'falha' }
        await db.from('metas_relatorios_envios').update({ estado }).eq('chave', r.chave)
        if (estado === 'enviado') enviados++; else falhas++
      }
      resumo[empresaId] = { enviados, falhas }
    } catch { resumo[empresaId] = 'falha' }
  }
  return resumo
}
