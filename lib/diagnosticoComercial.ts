import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { painelMetas, periodoMeta, type AtorMetas } from '@/lib/metasComerciais'
import { consultarDadosMetas, repositorioMetasSupabase } from '@/lib/metasSupabase'
import { gerarPdfsMetas } from '@/lib/metasPdfEnvio'
import { agoraSP } from '@/lib/metasRelatoriosServer'
import { relatorioPeriodo } from '@/lib/metasPeriodo'

export type ItemDiagnostico = { severidade: 'alta' | 'media' | 'info'; titulo: string; evidencia: string; causas: string; acao: string }
const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const diasEntre = (a: string, b: string) => Math.floor((Date.parse(b) - Date.parse(a)) / 86400_000)

// Diagnóstico comercial por regras sobre dados reais (sem valores de meta fixos no código).
export async function diagnosticoComercial(empresaId: string, data = agoraSP().data): Promise<ItemDiagnostico[]> {
  const itens: ItemDiagnostico[] = []
  const master: AtorMetas = { empresaId, usuarioId: 'sistema', papel: 'master' }
  const sem = periodoMeta(data, 'semanal'), mes = periodoMeta(data, 'mensal')
  const [membros, configs, usuarios] = await Promise.all([repositorioMetasSupabase.listarMembros(empresaId), repositorioMetasSupabase.listarConfigs(empresaId), db.from('usuarios').select('id,nome').eq('empresa_id', empresaId)])
  const nome = (id: string) => (usuarios.data || []).find(u => u.id === id)?.nome as string || 'Vendedor'
  const dados = await consultarDadosMetas(empresaId, undefined, { inicio: sem.inicio < mes.inicio ? sem.inicio : mes.inicio, fim: data })
  const ps = painelMetas(master, membros, configs, dados, 'semanal', data), pm = painelMetas(master, membros, configs, dados, 'mensal', data)
  const fSem = Math.min(1, (diasEntre(sem.inicio, data) + 1) / 7), fMes = Math.min(1, (diasEntre(mes.inicio, data) + 1) / (diasEntre(mes.inicio, mes.fim) + 1))
  if (!membros.length) itens.push({ severidade: 'media', titulo: 'Nenhum vendedor com meta', evidencia: 'A lista de vendedores com meta está vazia.', causas: 'Vendedores ainda não adicionados em Metas › Meta individual.', acao: 'Adicionar os vendedores e cadastrar as metas.' })
  for (const l of ps.linhas) {
    for (const [k, rot] of [['visitas', 'Visitas insuficientes'], ['orcamentos', 'Baixa geração de orçamentos']] as const) {
      const i = l.indicadores.find(x => x.indicador === k)
      if (i && i.meta && i.meta > 0 && i.real / i.meta < fSem * 0.5) itens.push({ severidade: 'media', titulo: `${rot}: ${nome(l.vendedorId)}`, evidencia: `${i.real} de ${i.meta} na semana (ritmo esperado hoje: ${Math.round(i.meta * fSem)}).`, causas: 'Agenda de visitas curta, falta de prospecção em campo ou orçamentos sem envio.', acao: 'Combinar plano de visitas dos próximos dias e revisar propostas em preparação.' })
    }
  }
  for (const l of pm.linhas) {
    const i = l.indicadores.find(x => x.indicador === 'valorVendido')
    if (i && i.meta && i.meta > 0 && i.real / i.meta < fMes * 0.5) itens.push({ severidade: 'alta', titulo: `Meta de vendas do mês abaixo do esperado: ${nome(l.vendedorId)}`, evidencia: `${brl(i.real)} de ${brl(i.meta)} (ritmo esperado: ${brl(Math.round(i.meta * fMes))}).`, causas: 'Poucas negociações avançando, vendas sem validação do Master ou orçamentos parados.', acao: 'Priorizar negociações em aberto e validar as vendas pendentes.' })
  }
  const rel = await relatorioPeriodo(empresaId, mes.inicio, data)
  if (rel.total && rel.total.valorOrcado > 0 && (rel.total.conversaoFinanceira ?? 0) < 20) itens.push({ severidade: 'media', titulo: 'Baixa conversão financeira no mês', evidencia: `Conversão de ${(rel.total.conversaoFinanceira ?? 0).toFixed(1)}% sobre ${brl(rel.total.valorOrcado)} orçados (referência de alerta: 20%).`, causas: 'Preço, prazo, falta de follow-up ou orçamentos fora do perfil.', acao: 'Revisar orçamentos enviados, fazer retorno e registrar motivos de perda.' })
  const limite = new Date(Date.parse(data) - 15 * 86400_000).toISOString()
  const par = await db.from('orcamentos').select('id,valor_estimado,coluna_atualizada_em,created_at').eq('empresa_id', empresaId).eq('status', 'enviado').gt('valor_estimado', 0).or('eh_assistencia.is.null,eh_assistencia.eq.false').limit(2000)
  const parados = (par.data || []).filter(o => String(o.coluna_atualizada_em || o.created_at) < limite)
  if (parados.length) itens.push({ severidade: 'media', titulo: 'Orçamentos parados há mais de 15 dias', evidencia: `${parados.length} orçamento(s) enviados sem movimentação, somando ${brl(Math.round(parados.reduce((s, o) => s + Number(o.valor_estimado) * 100, 0)))}.`, causas: 'Sem retorno ao cliente ou negociação esquecida no Kanban.', acao: 'Fazer follow-up, atualizar o Kanban e marcar perdidos o que não avança.' })
  const desde = new Date(Date.parse(data) - 120 * 86400_000).toISOString().slice(0, 10)
  const vs = await db.from('vendas_obras_data_comercial').select('id,valor_venda').eq('empresa_id', empresaId).is('excluida_em', null).not('confirmado_em', 'is', null).eq('status', 'ativa').gte('data_comercial', desde).limit(2000)
  const ids = (vs.data || []).map(v => v.id as string)
  const val = new Set<string>()
  for (let i = 0; i < ids.length; i += 100) for (const x of (await db.from('metas_vendas_validacao').select('venda_id').eq('empresa_id', empresaId).in('venda_id', ids.slice(i, i + 100))).data || []) val.add(x.venda_id as string)
  const pend = (vs.data || []).filter(v => !val.has(v.id as string))
  if (pend.length) itens.push({ severidade: 'media', titulo: 'Vendas aguardando validação do Master', evidencia: `${pend.length} venda(s) dos últimos 120 dias, somando ${brl(Math.round(pend.reduce((s, v) => s + Number(v.valor_venda) * 100, 0)))}.`, causas: 'Vendas confirmadas sem conferência de valor final e vendedor.', acao: 'Validar em Metas › Meta individual › Vendas aguardando validação.' })
  const semVend = dados.vendas.filter(v => v.vendedorId === null && v.data >= mes.inicio)
  if (semVend.length) itens.push({ severidade: 'media', titulo: 'Divergência: vendas do mês sem vendedor', evidencia: `${semVend.length} venda(s), ${brl(semVend.reduce((s, v) => s + v.centavos, 0))}, não entram em nenhuma meta individual.`, causas: 'Obra sem vendedor cadastrado e venda ainda não validada.', acao: 'Validar a venda ou cadastrar o vendedor da obra.' })
  const semVendO = dados.orcamentos.filter(o => o.vendedorId === null && o.valido && o.data >= mes.inicio)
  if (semVendO.length) itens.push({ severidade: 'info', titulo: 'Orçamentos do mês sem vendedor', evidencia: `${semVendO.length} orçamento(s) não entram na meta de nenhum vendedor.`, causas: 'Obra sem vendedor e orçamento aberto por quem não é vendedor com meta.', acao: 'Escolher o vendedor em Metas › Meta individual › Vendedor dos orçamentos.' })
  const falhas = await db.from('metas_relatorios_envios').select('chave', { count: 'exact', head: true }).eq('empresa_id', empresaId).eq('estado', 'falha').eq('teste', false).gte('data', new Date(Date.parse(data) - 7 * 86400_000).toISOString().slice(0, 10))
  if ((falhas.count || 0) > 0) itens.push({ severidade: 'alta', titulo: 'Falhas nos envios automáticos', evidencia: `${falhas.count} envio(s) com falha nos últimos 7 dias.`, causas: 'Canal WhatsApp desconectado, número do destinatário inválido ou erro ao gerar o PDF.', acao: 'Conferir o canal e usar "Reenviar" na lista de mensagens (só falhas de hoje).' })
  if (!itens.length) itens.push({ severidade: 'info', titulo: 'Nenhum problema identificado', evidencia: 'As regras de diagnóstico não encontraram desvios com os dados atuais.', causas: '—', acao: 'Manter o acompanhamento.' })
  return itens
}

// Diagnóstico técnico das rotinas do módulo (somente leitura; nada é enviado).
export async function diagnosticoTecnico(empresaId: string, data = agoraSP().data): Promise<ItemDiagnostico[]> {
  const itens: ItemDiagnostico[] = []
  const t0 = Date.now()
  const ping = await db.from('metas_relatorios_config').select('ativo,hora').eq('empresa_id', empresaId).maybeSingle()
  const ms = Date.now() - t0
  if (ping.error) itens.push({ severidade: 'alta', titulo: 'Banco de dados indisponível', evidencia: 'A consulta de teste falhou.', causas: 'Instabilidade do banco ou credenciais.', acao: 'Verificar o painel do Supabase.' })
  else itens.push({ severidade: ms > 1500 ? 'media' : 'info', titulo: 'Banco de dados', evidencia: `Consulta de teste em ${ms} ms.`, causas: ms > 1500 ? 'Latência alta.' : '—', acao: ms > 1500 ? 'Acompanhar a performance.' : 'Nenhuma.' })
  const bk = await db.from('backups').select('created_at').order('created_at', { ascending: false }).limit(1).maybeSingle()
  const dias = bk.data?.created_at ? diasEntre(String(bk.data.created_at).slice(0, 10), data) : null
  itens.push(dias === null || dias > 2
    ? { severidade: 'alta', titulo: 'Backup automático desatualizado', evidencia: dias === null ? 'Nenhum backup registrado.' : `Último backup registrado há ${dias} dias.`, causas: 'O cron diário de backup pode não estar gravando o registro ou estar falhando.', acao: 'Conferir o cron /api/backup e rodar um backup manual.' }
    : { severidade: 'info', titulo: 'Backup', evidencia: `Último backup há ${dias} dia(s).`, causas: '—', acao: 'Nenhuma.' })
  const canal = await db.from('atendimento_whatsapp_canais').select('id').eq('empresa_id', empresaId).eq('ativo', true).eq('gateway_status', 'connected')
  const nCanal = (canal.data || []).length
  itens.push(nCanal === 1 ? { severidade: 'info', titulo: 'Canal WhatsApp', evidencia: '1 canal conectado.', causas: '—', acao: 'Nenhuma.' } : { severidade: 'alta', titulo: 'Canal WhatsApp', evidencia: `${nCanal} canais conectados (o envio exige exatamente 1).`, causas: nCanal === 0 ? 'Canal desconectado.' : 'Mais de um canal ativo.', acao: 'Reconectar ou ajustar o canal.' })
  try { const t1 = Date.now(); const pdfs = await gerarPdfsMetas(empresaId); itens.push({ severidade: 'info', titulo: 'Geração dos PDFs e cálculo das metas', evidencia: `${pdfs.length} PDF(s) gerado(s) em ${Date.now() - t1} ms.`, causas: '—', acao: 'Nenhuma.' }) }
  catch { itens.push({ severidade: 'alta', titulo: 'Geração dos PDFs e cálculo das metas', evidencia: 'Falhou ao gerar os PDFs.', causas: 'Erro de dados ou de programação.', acao: 'Ver os logs da função na Vercel.' }) }
  const [vend, us] = await Promise.all([db.from('metas_comerciais_vendedores').select('usuario_id').eq('empresa_id', empresaId).eq('ativo', true), db.from('usuarios').select('id,nome,whatsapp,role').eq('empresa_id', empresaId)])
  const ativos = new Set((vend.data || []).map(v => v.usuario_id as string))
  const semZap = (us.data || []).filter(u => ativos.has(u.id as string) && !String(u.whatsapp || '').replace(/\D/g, ''))
  if (semZap.length) itens.push({ severidade: 'media', titulo: 'Vendedores sem WhatsApp cadastrado', evidencia: semZap.map(u => u.nome).join(', '), causas: 'Cadastro do usuário sem telefone.', acao: 'Preencher o WhatsApp no cadastro do usuário; sem isso o PDF individual falha.' })
  if (!(us.data || []).some(u => u.role === 'master')) itens.push({ severidade: 'alta', titulo: 'Permissões', evidencia: 'Nenhum usuário Master encontrado.', causas: 'Cadastro incompleto.', acao: 'Revisar usuários.' })
  const sv = await db.from('vendas_obras_data_comercial').select('id', { count: 'exact', head: true }).eq('empresa_id', empresaId).is('excluida_em', null).not('confirmado_em', 'is', null).eq('status', 'ativa').lte('valor_venda', 0)
  if ((sv.count || 0) > 0) itens.push({ severidade: 'media', titulo: 'Integridade: vendas confirmadas com valor zerado', evidencia: `${sv.count} venda(s).`, causas: 'Valor não preenchido na confirmação.', acao: 'Corrigir o valor ou validar com o valor final em Metas.' })
  if (!ping.data?.ativo) itens.push({ severidade: 'info', titulo: 'Programação dos relatórios', evidencia: 'Desligada: nada é enviado automaticamente.', causas: 'Aguardando o Master ativar.', acao: 'Ativar em Metas › Meta geral depois de testar o envio.' })
  itens.push({ severidade: 'info', titulo: 'Integração WVetro e Kanban', evidencia: 'Não monitorados por este diagnóstico (rotinas próprias do Atlas).', causas: '—', acao: 'Fora do escopo desta versão.' })
  return itens
}

export async function rodarDiagnosticos(empresaId: string, data = agoraSP().data) {
  const [c, t] = await Promise.all([diagnosticoComercial(empresaId, data).catch(() => [{ severidade: 'alta', titulo: 'Diagnóstico comercial falhou', evidencia: 'Erro ao calcular.', causas: 'Erro de dados ou de programação.', acao: 'Ver logs.' } as ItemDiagnostico]), diagnosticoTecnico(empresaId, data).catch(() => [{ severidade: 'alta', titulo: 'Diagnóstico técnico falhou', evidencia: 'Erro ao calcular.', causas: 'Erro de dados ou de programação.', acao: 'Ver logs.' } as ItemDiagnostico])])
  for (const [tipo, itens] of [['comercial', c], ['tecnico', t]] as const) {
    const w = await db.from('metas_diagnosticos').upsert({ empresa_id: empresaId, data, tipo, itens, criado_em: new Date().toISOString() })
    if (w.error) throw Error('Não foi possível gravar o diagnóstico')
  }
  return { comercial: c, tecnico: t }
}
