import { validarItemImportadoWVetro } from '@/lib/wvetroValidacaoItemServer'
import { conferirValorVendaImportadoWVetro } from '@/lib/wvetroValorVendaValidacaoServer'
import { NextRequest, NextResponse } from 'next/server'
import { cardSemCliente } from '@/lib/wvetroFila'
import { resolverNaFila } from '@/lib/wvetroFilaServer'
import { autenticarTenant, type UsuarioTenant } from '@/lib/tenantServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { consultarRecursoOperacionalWVetro } from '@/lib/wvetroOperacionalConsultaServer'
import { transformarPayloadWVetroEmStaging } from '@/lib/wvetroMigracaoOperacionalServer'
import { sincronizar } from '../sincronizar/route'
import { anexosComPdfWVetro } from '@/lib/wvetroPdfAnexo'
import type { UsuarioWVetro } from '@/lib/wvetroAcessoServer'
import { nomesClientesCompativeis } from '@/lib/wvetroClienteIdentidade'
import { materializarPacoteTecnicoWVetro } from '@/lib/wvetroPacoteTecnicoServer'
import { houveConferenciaHumanaWVetro } from '@/lib/wvetroPreservacaoSincronizacao'
import { POST as candidatosClienteWVetro } from '../candidatos-cliente/route'
import { POST as sincronizarPorNumeroWVetro } from '../sincronizar-numero/route'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function txt(...vs: unknown[]) {
  for (const v of vs) {
    const s = String(v ?? '').trim()
    if (s) return s
  }
  return ''
}

function num(v: unknown) {
  if (v === null || v === undefined || v === '') return 0
  if (typeof v === 'number' && Number.isFinite(v)) return v
  let s = String(v).trim().replace(/[^0-9,.-]/g, '')
  if (!s) return 0
  if (s.includes(',') && s.includes('.')) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.')
    else s = s.replace(/,/g, '')
  } else if (s.includes(',')) {
    s = s.replace(/\./g, '').replace(',', '.')
  }
  const n = Number(s)
  return Number.isFinite(n) ? n : 0
}

function norm(v: unknown) {
  return String(v ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
}

function obj(v: unknown): Record<string, any> {
  return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, any> : {}
}

function snapshotAprendizadoWVetro(o: any, numeroWvetro: string) {
  return {
    origem_aprendizado: 'wvetro_importacao',
    numero_wvetro: numeroWvetro || null,
    cliente_nome: o?.cliente_nome || null,
    cliente_whatsapp: o?.cliente_whatsapp || null,
    cidade: o?.cidade || null,
    acabamento: o?.acabamento || null,
    acabamento_outro_texto: o?.acabamento_outro_texto || null,
    contramarco: o?.contramarco || null,
    tipo_medida: o?.tipo_medida || null,
    tipo_esquadria: o?.tipo_esquadria || null,
    largura_mm: o?.largura_mm ?? null,
    altura_mm: o?.altura_mm ?? null,
    quantidade: o?.quantidade ?? null,
    valor_estimado: o?.valor_estimado ?? null,
    itens: Array.isArray(o?.itens) ? o.itens : [],
  }
}

function diferencasAprendizado(original: Record<string, any>, final: Record<string, any>) {
  const out: Record<string, { antes: any; depois: any }> = {}
  for (const chave of Object.keys(final)) {
    if (chave === 'origem_aprendizado' || chave === 'numero_wvetro') continue
    if (JSON.stringify(original?.[chave] ?? null) !== JSON.stringify(final?.[chave] ?? null)) {
      out[chave] = { antes: original?.[chave] ?? null, depois: final?.[chave] ?? null }
    }
  }
  return out
}

function patchCorrecaoWVetro(raw: any) {
  const c = obj(raw)
  const itens = Array.isArray(c.itens) ? c.itens : null
  return {
    cliente_nome: c.cliente_nome ?? null,
    cliente_whatsapp: c.cliente_whatsapp ?? null,
    cidade: c.cidade ?? null,
    acabamento: c.acabamento ?? null,
    acabamento_outro_texto: c.acabamento === 'outro' ? (c.acabamento_outro_texto ?? null) : null,
    contramarco: c.contramarco ?? null,
    tipo_medida: c.tipo_medida ?? null,
    temperatura: c.temperatura ?? null,
    arquiteto_nome: c.arquiteto_nome ?? null,
    arquiteto_contato: c.arquiteto_contato ?? null,
    itens: itens ?? [],
    valor_estimado: c.valor_estimado ?? null,
    tipo_esquadria: itens?.[0]?.tipo_esquadria || c.tipo_esquadria || 'outro',
    largura_mm: itens?.[0]?.largura_mm ?? c.largura_mm ?? null,
    altura_mm: itens?.[0]?.altura_mm ?? c.altura_mm ?? null,
    quantidade: itens?.[0]?.quantidade ?? c.quantidade ?? 1,
  }
}

function nomeCliente(p: Record<string, any>) {
  return txt(p.PessoaNome, p.ClienteNome, p.NomeCliente, p.RazaoSocial, p.Nome)
}

function dataYmd(d: Date) {
  return d.toISOString().slice(0, 10)
}

function juntarAnexos(a: any, b: any) {
  const saida: any[] = []
  const urls = new Set<string>()
  for (const item of [...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])]) {
    const chave = txt(item?.url) || JSON.stringify(item)
    if (!chave || urls.has(chave)) continue
    urls.add(chave)
    saida.push(item)
  }
  return saida
}

async function autenticarWVetroDoTenant(req: NextRequest): Promise<UsuarioTenant | null> {
  const usuario = await autenticarTenant(req)
  if (!usuario) return null
  const { data: empresa } = await supabaseAdmin
    .from('empresas')
    .select('slug,ativo')
    .eq('id', usuario.empresa_id)
    .maybeSingle()
  const slugPermitido = String(process.env.WVETRO_EMPRESA_SLUG || 'esquadrifacio').trim().toLowerCase()
  if (!empresa?.ativo || String(empresa.slug || '').trim().toLowerCase() !== slugPermitido) return null
  return usuario
}

// Consulta e aprovação por número exato reaproveitam o mesmo fluxo seguro
// do Cliente 360. Esta função não modifica o sincronizador por período.
async function solicitarConferenciaNumeroKanban(
  req: NextRequest,
  clienteId: string,
  parametros: Record<string, unknown>,
) {
  const interna = new NextRequest(
    new URL('/api/integracoes/wvetro/orcamentos/sincronizar-numero', req.nextUrl.origin),
    {
      method: 'POST',
      headers: {
        authorization: req.headers.get('authorization') || '',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ ...parametros, clienteId, criarNovo: false }),
    },
  )
  const resposta = await sincronizarPorNumeroWVetro(interna)
  const dados = await resposta.json().catch(() => ({}))
  return { ok: resposta.ok, status: resposta.status, dados }
}

// O vínculo já foi gravado: falha ao dar baixa não pode virar erro. A rotina seguinte fecha a fila sozinha.
async function baixarDaFila(usuario: UsuarioTenant, numero: string, orcamentoId: string) {
  try { await resolverNaFila(usuario.empresa_id, numero, usuario, { estado: 'vinculado', orcamento_id: orcamentoId, motivo: 'Vinculado ao card' }) } catch (e) { console.error('Baixa na fila W.Vetro:', e) }
}

async function listarRecentes(clienteNome: string, desde?: string | null) {
  const fim = new Date()
  const inicio = new Date()
  inicio.setDate(inicio.getDate() - 6)
  // Orçamento mais antigo que a janela recente: consulta só o dia dele.
  const antigo = desde && desde < dataYmd(inicio) ? desde : null
  const inicioYmd = antigo || dataYmd(inicio)
  const fimYmd = antigo || dataYmd(fim)

  const [payloadOrcamentos, payloadPedidos] = await Promise.all([
    consultarRecursoOperacionalWVetro('orcamentos', { inicio: inicioYmd, fim: fimYmd }),
    consultarRecursoOperacionalWVetro('pedidos', { inicio: inicioYmd, fim: fimYmd }),
  ])
  const stagingOrcamentos = transformarPayloadWVetroEmStaging('orcamentos', payloadOrcamentos)
  const stagingPedidos = transformarPayloadWVetroEmStaging('pedidos', payloadPedidos)

  const porNumero = new Map<string, { payload: Record<string, any>; fonte: 'orcamento' | 'pedido'; dataReferencia: string | null }>()
  for (const registro of stagingOrcamentos.registros) {
    const p = obj(registro.payload)
    const numero = txt(p.Nro, p.OrcamentoId, p.Orcamentoid)
    if (numero) porNumero.set(numero, { payload: p, fonte: 'orcamento', dataReferencia: registro.dataReferencia })
  }
  for (const registro of stagingPedidos.registros) {
    const p = obj(registro.payload)
    const numero = txt(p.Nro, p.OrcamentoId, p.Orcamentoid)
    if (numero) porNumero.set(numero, { payload: p, fonte: 'pedido', dataReferencia: registro.dataReferencia })
  }

  const todos = Array.from(porNumero.entries()).map(([numero, x]) => ({
    numero,
    cliente: nomeCliente(x.payload) || 'Cliente sem nome',
    valor: num(x.payload.ValorTotal ?? x.payload.Total ?? x.payload.ValorBruto ?? x.payload.Valor),
    situacao: txt(x.payload.Situacao, x.payload.Status) || null,
    data: txt(x.payload.DtEmissao, x.payload.Data, x.dataReferencia) || null,
    fonte: x.fonte,
  })).sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')))

  const nome = norm(clienteNome)
  const exatos = todos.filter(o => nome && norm(o.cliente) === nome)
  return { inicio: inicioYmd, fim: fimYmd, todos, exatos }
}

async function consultarCandidatosHistoricos(
  req: NextRequest,
  clienteId: string,
  acao: 'buscar' | 'aprovar' = 'buscar',
  historicoId?: string,
) {
  if (!clienteId) return { candidatos: [] as any[] }
  const authorization = req.headers.get('authorization') || ''
  const subReq = new NextRequest(
    new URL('/api/integracoes/wvetro/orcamentos/candidatos-cliente', req.nextUrl.origin),
    {
      method: 'POST',
      headers: {
        authorization,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ acao, clienteId, historicoId }),
    },
  )
  const resp = await candidatosClienteWVetro(subReq)
  const json = await resp.json().catch(() => ({}))
  if (!resp.ok) {
    throw new Error(json?.error || 'Falha ao consultar o histórico W.Vetro deste cliente.')
  }
  return json as Record<string, any>
}

function candidatoHistoricoParaKanban(c: any) {
  return {
    numero: txt(c?.numeroWvetro),
    cliente: txt(c?.clienteNomeWvetro) || 'Cliente sem nome',
    valor: num(c?.valor),
    situacao: txt(c?.situacao) || null,
    data: txt(c?.data) || null,
    fonte: 'historico' as const,
    nome_exato: c?.tipoCorrespondencia === 'nome_exato',
    atlas_id: c?.orcamentoAtlasId || null,
    atlas_numero: null,
    historico_id: txt(c?.historicoId) || null,
    quantidade_itens: Number(c?.quantidadeItens || 0),
    tipo_correspondencia: txt(c?.tipoCorrespondencia) || null,
    status_validacao: txt(c?.statusValidacao) || 'pendente',
  }
}

function valorPreenchido(v: any) {
  return !(v === null || v === undefined || v === '')
}

function mesclarItensPreservandoMedicao(alvoItensRaw: any, fonteItensRaw: any) {
  const alvoItens = Array.isArray(alvoItensRaw) ? alvoItensRaw : []
  const fonteItens = Array.isArray(fonteItensRaw) ? fonteItensRaw : []

  if (!alvoItens.length) return { itens: fonteItens, divergencia: false }
  if (!fonteItens.length) return { itens: alvoItens, divergencia: false }
  if (alvoItens.length !== fonteItens.length) {
    return { itens: alvoItens, divergencia: true }
  }

  const camposSempreDoCampo = [
    'id',
    'foto_url',
    'foto_larguras_url',
    'foto_alturas_url',
    'largura_baixo_mm',
    'largura_meio_mm',
    'largura_cima_mm',
    'altura_direita_mm',
    'altura_meio_mm',
    'altura_esquerda_mm',
    'tipo_medida',
  ]

  const camposManuaisQuandoPreenchidos = [
    'ambiente',
    'descricao',
    'observacao_producao',
    'observacao_tempera',
    'contramarco',
    'cor',
  ]

  const itens = fonteItens.map((fonte: any, indice: number) => {
    const alvo = alvoItens[indice] || {}
    const merged: Record<string, any> = { ...(fonte || {}) }

    for (const campo of camposSempreDoCampo) {
      if (valorPreenchido(alvo?.[campo])) merged[campo] = alvo[campo]
    }
    for (const campo of camposManuaisQuandoPreenchidos) {
      if (valorPreenchido(alvo?.[campo])) merged[campo] = alvo[campo]
    }

    const fotos = [
      ...(Array.isArray(fonte?.foto_urls) ? fonte.foto_urls : []),
      ...(Array.isArray(alvo?.foto_urls) ? alvo.foto_urls : []),
      alvo?.foto_url,
      alvo?.foto_larguras_url,
      alvo?.foto_alturas_url,
    ].filter(Boolean)
    merged.foto_urls = Array.from(new Set(fotos))
    if (alvo?.foto_url) merged.foto_url = alvo.foto_url

    // Medida final coletada em campo sempre tem precedência sobre largura/altura
    // comerciais do orçamento de origem.
    if (String(alvo?.tipo_medida || '').toLowerCase() === 'final') {
      if (valorPreenchido(alvo?.largura_mm)) merged.largura_mm = alvo.largura_mm
      if (valorPreenchido(alvo?.altura_mm)) merged.altura_mm = alvo.altura_mm
      merged.tipo_medida = 'final'
    }

    return merged
  })

  return { itens, divergencia: false }
}

async function inserirHistorico(orcamentoId: string, usuario: UsuarioTenant, acao: string, detalhes: string) {
  await supabaseAdmin.from('historico').insert({
    orcamento_id: orcamentoId,
    usuario_id: usuario.id,
    usuario_nome: usuario.nome || 'Sistema',
    acao,
    detalhes,
  })
}

// Recupera o PDF original SOMENTE se o detalhe da API W.Vetro trouxer uma URL de PDF.
// Não inventa um PDF nem modifica itens, medidas, validações ou outros dados do card.
async function completarPdfOriginalWVetro(empresaId: string, card: any, numeroWvetro: string) {
  const anexosAtuais = Array.isArray(card.anexos) ? card.anexos : []
  const pdfJaAnexado = anexosAtuais.some((anexo: any) =>
    /pdf original w\.?vetro/i.test(String(anexo?.titulo || '')) && !anexo?.excluido_em
  )
  if (pdfJaAnexado) {
    return { orcamento: card, mensagem: 'O PDF original W.Vetro já consta nos anexos.' }
  }

  let detalhe: unknown
  try {
    // /vendas/pedidoByKey é a consulta por número documentada para detalhes.
    // O endpoint de listagem frequentemente não inclui o link do arquivo.
    detalhe = await consultarRecursoOperacionalWVetro('pedido', { id: numeroWvetro })
  } catch (error) {
    console.warn('W.Vetro não disponibilizou o detalhe necessário ao PDF:', error)
    return { orcamento: card, mensagem: 'O PDF original não pôde ser consultado no W.Vetro; os anexos anteriores foram preservados.' }
  }

  if (anexosComPdfWVetro(anexosAtuais, detalhe, numeroWvetro).length === anexosAtuais.length) {
    return {
      orcamento: card,
      mensagem: 'A API W.Vetro não forneceu um link para o PDF original. O orçamento foi vinculado; para ter o PDF original, anexe-o manualmente.',
    }
  }

  // Releitura + controle de versão impedem sobrescrever anexos enviados
  // enquanto a consulta externa estava em andamento.
  const { data: atual, error: erroLeitura } = await supabaseAdmin
    .from('orcamentos')
    .select('id,anexos,updated_at')
    .eq('empresa_id', empresaId)
    .eq('id', card.id)
    .maybeSingle()
  if (erroLeitura || !atual) {
    return { orcamento: card, mensagem: 'O PDF foi localizado, mas não foi possível confirmar o anexo no Atlas. Tente novamente.' }
  }
  const anexosMesclados = anexosComPdfWVetro(atual.anexos, detalhe, numeroWvetro)
  if (anexosMesclados.length === (Array.isArray(atual.anexos) ? atual.anexos.length : 0)) {
    const { data: recarregado } = await supabaseAdmin.from('orcamentos').select('*')
      .eq('empresa_id', empresaId).eq('id', card.id).maybeSingle()
    return { orcamento: recarregado || card, mensagem: 'O PDF original W.Vetro já consta nos anexos.' }
  }
  const { data: gravado, error: erroGravacao } = await supabaseAdmin
    .from('orcamentos')
    .update({ anexos: anexosMesclados, updated_at: new Date().toISOString() })
    .eq('empresa_id', empresaId)
    .eq('id', card.id)
    .eq('updated_at', atual.updated_at)
    .select('*')
    .maybeSingle()
  if (erroGravacao || !gravado) {
    return {
      orcamento: card,
      mensagem: 'O PDF foi localizado, mas outro salvamento ocorreu durante a sincronização. Nenhum anexo foi substituído; sincronize novamente.',
    }
  }
  return { orcamento: gravado, mensagem: 'Link do PDF original W.Vetro vinculado aos anexos do orçamento.' }
}

async function mesclarFonteNoCard(empresaId: string, alvo: any, fonte: any, usuario: UsuarioTenant) {
  const fluxoAlvo = obj(alvo.wvetro_fluxo)
  if (houveConferenciaHumanaWVetro(fluxoAlvo)) {
    throw new Error('O orçamento já possui conferências humanas. Reimportação bloqueada para não apagar validações; revise a origem antes.')
  }
  const fluxoFonte = obj(fonte.wvetro_fluxo)
  const anexos = juntarAnexos(alvo.anexos, fonte.anexos)
  const mesclaItens = mesclarItensPreservandoMedicao(alvo.itens, fonte.itens)
  const patch: Record<string, any> = {
    // Traz a base técnica do W.Vetro sem apagar fotos e medidas coletadas em campo.
    itens: mesclaItens.itens,
    tipo_esquadria: fonte.tipo_esquadria,
    largura_mm: fonte.largura_mm,
    altura_mm: fonte.altura_mm,
    quantidade: fonte.quantidade,
    valor_estimado: fonte.valor_estimado,
    margem_padrao_pct: fonte.margem_padrao_pct,
    margem_padrao_origem: fonte.margem_padrao_origem,
    margem_regra_cidade_id: fonte.margem_regra_cidade_id,
    wvetro_fluxo: {
      ...fluxoFonte,
      vinculado_manualmente_em: new Date().toISOString(),
      vinculado_manualmente_por_id: usuario.id,
      vinculado_manualmente_por_nome: usuario.nome,
      itens_preservados_por_divergencia: mesclaItens.divergencia || undefined,
    },

    // REGRA DE PRESERVAÇÃO: dados já informados no card não são apagados.
    cliente_id: alvo.cliente_id || fonte.cliente_id || null,
    cliente_nome: alvo.cliente_nome || fonte.cliente_nome,
    cliente_whatsapp: alvo.cliente_whatsapp || fonte.cliente_whatsapp || null,
    cidade: alvo.cidade || fonte.cidade || null,
    acabamento: alvo.acabamento || fonte.acabamento || null,
    anexos,
    updated_at: new Date().toISOString(),
  }

  const { data: atualizado, error } = await supabaseAdmin
    .from('orcamentos')
    .update(patch)
    .eq('empresa_id', empresaId)
    .eq('id', alvo.id)
    .select('*')
    .single()
  if (error) throw error

  if (fonte.id !== alvo.id) {
    const fluxoOculto = {
      ...fluxoFonte,
      vinculado_ao_orcamento_id: alvo.id,
      oculto_por_vinculo: true,
      ocultado_em: new Date().toISOString(),
    }
    const { error: esconderErro } = await supabaseAdmin
      .from('orcamentos')
      .update({
        modo_entrada: 'wvetro_api_vinculado',
        wvetro_fluxo: fluxoOculto,
        updated_at: new Date().toISOString(),
      })
      .eq('empresa_id', empresaId)
      .eq('id', fonte.id)
    if (esconderErro) throw esconderErro
  }

  return { atualizado, divergenciaItens: mesclaItens.divergencia }
}

export async function POST(req: NextRequest) {
  try {
    const usuario = await autenticarWVetroDoTenant(req)
    if (!usuario) return NextResponse.json({ error: 'Sem acesso à integração W.Vetro.' }, { status: 401 })
    const body = await req.json().catch(() => ({})) as Record<string, any>
    const acao = txt(body.acao)
    const cardId = txt(body.cardId)
    if (['validar_item_importacao','corrigir_item_importacao','sugerir_item_importacao'].includes(acao)) return await validarItemImportadoWVetro(req,usuario,body)
    if (acao === 'conferir_valor_venda_importacao') return await conferirValorVendaImportadoWVetro(usuario, body)

    if (!cardId) return NextResponse.json({ error: 'Orçamento do Kanban não informado.' }, { status: 400 })

    const { data: alvo, error: alvoErro } = await supabaseAdmin
      .from('orcamentos')
      .select('*')
      .eq('empresa_id', usuario.empresa_id)
      .eq('id', cardId)
      .maybeSingle()
    if (alvoErro) throw alvoErro
    if (!alvo) return NextResponse.json({ error: 'Orçamento do Kanban não encontrado.' }, { status: 404 })

    // Consulta por número exato: usa o histórico do W.Vetro ou pedidoByKey.
    // Só associa a este card quando o usuário valida nome, número e destino.
    if (acao === 'consultar_numero' || acao === 'vincular_numero') {
      const numeroWvetro = txt(body.numeroWvetro)
      if (!/^[1-9][0-9]{0,9}$/.test(numeroWvetro)) {
        return NextResponse.json({ error: 'Digite o número exato do orçamento W.Vetro.' }, { status: 400 })
      }
      if (!alvo.cliente_id) {
        return NextResponse.json({
          error: 'Este card ainda não tem um Cliente 360 vinculado. Vincule o cliente correto antes de sincronizar por número, para impedir associação com outro cadastro.',
        }, { status: 409 })
      }
      const { data: clienteDestino, error: erroCliente } = await supabaseAdmin
        .from('clientes').select('id,nome')
        .eq('empresa_id', usuario.empresa_id).eq('id', alvo.cliente_id).maybeSingle()
      if (erroCliente) throw erroCliente
      if (!clienteDestino || !nomesClientesCompativeis(clienteDestino.nome, alvo.cliente_nome)) {
        return NextResponse.json({
          error: 'O cliente vinculado ao card não corresponde ao nome do card. Confira os cadastros antes de sincronizar.',
        }, { status: 409 })
      }
      const numeroAtual = txt(obj(alvo.wvetro_fluxo).numero, obj(alvo.wvetro_fluxo).numero_wvetro)
      if (numeroAtual && numeroAtual !== numeroWvetro) {
        return NextResponse.json({
          error: `Este card já está vinculado ao W.Vetro #${numeroAtual}. Não é seguro substituí-lo pelo #${numeroWvetro}.`,
        }, { status: 409 })
      }

      if (acao === 'consultar_numero') {
        const consulta = await solicitarConferenciaNumeroKanban(req, alvo.cliente_id, {
          acao: 'consultar', numero: numeroWvetro,
        })
        if (!consulta.ok) return NextResponse.json({ error: consulta.dados.error || 'Falha na consulta por número.' }, { status: consulta.status })
        return NextResponse.json({
          ...consulta.dados, cardId: alvo.id, nomeCard: alvo.cliente_nome,
          cardAtualizadoEm: alvo.updated_at || null,
          mensagem: 'Prévia somente leitura. Confirme o número, o cliente e o card antes de vincular.',
        }, { headers: { 'Cache-Control': 'no-store' } })
      }

      if (String(body.cardAtualizadoEm || '') !== String(alvo.updated_at || '')) {
        return NextResponse.json({
          error: 'Este card foi atualizado depois da consulta. Busque o número novamente para evitar sobrescrever informações recentes.',
        }, { status: 409 })
      }
      if (body.confirmouVinculo !== true ||
          txt(body.confirmaNumero) !== numeroWvetro ||
          !txt(body.confirmaNome)) {
        return NextResponse.json({ error: 'Confirme o número e o nome apresentados na prévia.' }, { status: 400 })
      }
      if (houveConferenciaHumanaWVetro(obj(alvo.wvetro_fluxo))) {
        if (numeroAtual !== numeroWvetro) {
          return NextResponse.json({ error: 'Card com conferências registradas. A mudança de número foi bloqueada.' }, { status: 409 })
        }
        const pdfExistente = await completarPdfOriginalWVetro(usuario.empresa_id, alvo, numeroWvetro)
        return NextResponse.json({
          ok: true, orcamento: pdfExistente.orcamento, ocultadoId: null,
          mensagem: 'W.Vetro já vinculado. As conferências existentes foram preservadas.',
          avisoAnexo: pdfExistente.mensagem,
        })
      }

      // A confirmação reconsulta a origem e valida o token, o cliente e o
      // número no servidor. O cliente nunca é escolhido automaticamente.
      const aprovado = await solicitarConferenciaNumeroKanban(req, alvo.cliente_id, {
        acao: 'confirmar', numero: numeroWvetro,
        tokenConferencia: body.tokenConferencia,
        confirmaNumero: body.confirmaNumero,
        confirmaNome: body.confirmaNome,
        confirmouVinculo: body.confirmouVinculo,
        confirmouDivergencia: body.confirmouDivergencia === true,
      })
      if (!aprovado.ok) return NextResponse.json({
        error: aprovado.dados.error || 'Falha ao confirmar a identidade do W.Vetro.',
      }, { status: aprovado.status })
      const fonteId = txt(aprovado.dados.orcamentoAtlasId)
      if (!fonteId) {
        return NextResponse.json({
          error: 'O histórico foi confirmado, mas não foi possível identificar o orçamento Atlas de origem.',
        }, { status: 409 })
      }
      const { data: fonte, error: fonteErro } = await supabaseAdmin
        .from('orcamentos').select('*')
        .eq('empresa_id', usuario.empresa_id).eq('id', fonteId).maybeSingle()
      if (fonteErro) throw fonteErro
      if (!fonte || fonte.cliente_id !== alvo.cliente_id ||
          txt(obj(fonte.wvetro_fluxo).numero) !== numeroWvetro) {
        return NextResponse.json({
          error: 'O orçamento encontrado não pertence ao cliente e número confirmados. O card não foi modificado.',
        }, { status: 409 })
      }
      const { data: alvoAtual, error: alvoAtualErro } = await supabaseAdmin
        .from('orcamentos').select('*')
        .eq('empresa_id', usuario.empresa_id).eq('id', alvo.id).maybeSingle()
      if (alvoAtualErro) throw alvoAtualErro
      if (!alvoAtual || (fonte.id !== alvo.id && String(alvoAtual.updated_at || '') !== String(alvo.updated_at || ''))) {
        return NextResponse.json({
          error: 'O card foi atualizado durante a sincronização. Seus dados foram preservados; reabra-o para revisar o vínculo.',
        }, { status: 409 })
      }
      const resultado = fonte.id === alvo.id
        ? { atualizado: fonte, divergenciaItens: false }
        : await mesclarFonteNoCard(usuario.empresa_id, alvoAtual, fonte, usuario)
      const pdf = await completarPdfOriginalWVetro(usuario.empresa_id, resultado.atualizado, numeroWvetro)
      await inserirHistorico(
        alvo.id, usuario, 'Sincronizou W.Vetro por número confirmado',
        `W.Vetro #${numeroWvetro} confirmado para ${alvo.cliente_nome}; card preservado e valores sujeitos à conferência normal.`,
      )
      await baixarDaFila(usuario, numeroWvetro, alvo.id)
      return NextResponse.json({
        ok: true, orcamento: pdf.orcamento, ocultadoId: fonte.id !== alvo.id ? fonte.id : null,
        numeroWvetro, divergenciaItens: resultado.divergenciaItens,
        mensagem: resultado.divergenciaItens
          ? `W.Vetro #${numeroWvetro} vinculado. Os itens do card foram preservados devido à diferença de quantidade; confira as esquadrias antes de mover.`
          : `W.Vetro #${numeroWvetro} vinculado ao card correto. Confira as esquadrias antes de avançar.`,
        avisoAnexo: pdf.mensagem,
      }, { headers: { 'Cache-Control': 'no-store' } })
    }

    if (acao === 'buscar') {
      let recentes: Awaited<ReturnType<typeof listarRecentes>> | null = null
      let erroApiRecente = ''
      try {
        recentes = await listarRecentes(alvo.cliente_nome)
      } catch (e) {
        erroApiRecente = e instanceof Error ? e.message : 'API W.Vetro indisponível.'
      }

      const candidatosRecentes = (recentes?.todos || [])
        .filter(c => nomesClientesCompativeis(c.cliente, alvo.cliente_nome))
        .slice(0, 50)

      let candidatosHistoricos: any[] = []
      if (alvo.cliente_id) {
        try {
          const historicoJson = await consultarCandidatosHistoricos(req, alvo.cliente_id, 'buscar')
          candidatosHistoricos = (historicoJson.candidatos || [])
            .filter((x: any) => !['rejeitado', 'outro_cliente'].includes(String(x?.statusValidacao || '')))
            .map(candidatoHistoricoParaKanban)
        } catch (e) {
          console.warn('Falha ao complementar candidatos históricos W.Vetro no Kanban:', e)
        }
      }

      const numerosRecentes = candidatosRecentes.map(c => c.numero)
      const { data: locais } = numerosRecentes.length
        ? await supabaseAdmin
            .from('orcamentos')
            .select('id,numero,wvetro_fluxo,modo_entrada')
            .eq('empresa_id', usuario.empresa_id)
            .in('modo_entrada', ['wvetro_api', 'wvetro_api_vinculado'])
        : { data: [] as any[] }

      const localPorNumero = new Map<string, any>()
      for (const o of locais || []) {
        const n = txt(obj(o.wvetro_fluxo).numero)
        if (n && numerosRecentes.includes(n) && o.modo_entrada !== 'wvetro_api_vinculado') localPorNumero.set(n, o)
      }

      const porNumero = new Map<string, any>()
      for (const c of candidatosHistoricos) {
        if (c.numero) porNumero.set(c.numero, c)
      }
      for (const c of candidatosRecentes) {
        const historico = porNumero.get(c.numero)
        porNumero.set(c.numero, {
          ...historico,
          ...c,
          fonte: c.fonte,
          nome_exato: norm(c.cliente) === norm(alvo.cliente_nome),
          atlas_id: localPorNumero.get(c.numero)?.id || historico?.atlas_id || null,
          atlas_numero: localPorNumero.get(c.numero)?.numero || historico?.atlas_numero || null,
          historico_id: historico?.historico_id || null,
          quantidade_itens: historico?.quantidade_itens || 0,
          status_validacao: historico?.status_validacao || 'pendente',
        })
      }

      const candidatos = Array.from(porNumero.values()).sort((a, b) =>
        String(b.data || '').localeCompare(String(a.data || ''))
      )

      return NextResponse.json({
        ok: true,
        cliente: alvo.cliente_nome,
        inicio: recentes?.inicio || null,
        fim: recentes?.fim || null,
        candidatos,
        autoVincularNumero: null,
        mensagem: candidatos.length
          ? `${candidatos.length} orçamento(s) W.Vetro encontrado(s), incluindo o histórico. Escolha o número correto para vincular.`
          : erroApiRecente
            ? `Nenhum candidato salvo foi encontrado e a consulta recente do W.Vetro falhou: ${erroApiRecente}`
            : 'Nenhum orçamento W.Vetro compatível foi encontrado para este cliente.',
      })
    }

    if (acao === 'vincular') {
      const numeroWvetro = txt(body.numeroWvetro)
      if (!numeroWvetro) return NextResponse.json({ error: 'Escolha o orçamento W.Vetro.' }, { status: 400 })
      const fluxoExistente = obj(alvo.wvetro_fluxo)
      if (houveConferenciaHumanaWVetro(fluxoExistente)) {
        const numeroAtual = txt(fluxoExistente.numero, fluxoExistente.numero_wvetro)
        if (numeroAtual !== numeroWvetro) {
          return NextResponse.json({error: 'Este orçamento possui esquadrias validadas. A vinculação a outro número exige revisão manual para não apagar as conferências.'}, {status:409})
        }
        // Mesmo orçamento já validado: somente anexa o PDF, sem reimportar
        // os itens nem apagar as conferências feitas pela equipe.
        const pdf = await completarPdfOriginalWVetro(usuario.empresa_id, alvo, numeroWvetro)
        return NextResponse.json({
          ok:true, orcamento:pdf.orcamento, numeroWvetro, ocultadoId:null,
          divergenciaItens:false,
          mensagem:'Este W.Vetro já está vinculado. Conferências preservadas. ' + pdf.mensagem,
        }, {headers:{'Cache-Control':'no-store'}})
      }

      const naFila = await supabaseAdmin.from('wvetro_orcamentos_fila').select('data_referencia').eq('empresa_id', usuario.empresa_id).eq('numero', numeroWvetro).maybeSingle()
      if (naFila.error) throw naFila.error
      let recentes: Awaited<ReturnType<typeof listarRecentes>> | null = null
      try {
        recentes = await listarRecentes(alvo.cliente_nome, txt(naFila.data?.data_referencia, body.dataReferencia).match(/^\d{4}-\d{2}-\d{2}$/)?.[0])
      } catch (e) {
        console.warn('Consulta recente W.Vetro indisponível; tentando histórico salvo:', e)
      }
      const candidatoRecente = (recentes?.todos || []).find(c => c.numero === numeroWvetro) || null

      let candidatoHistorico: any = null
      if (alvo.cliente_id) {
        const histJson = await consultarCandidatosHistoricos(req, alvo.cliente_id, 'buscar')
        candidatoHistorico = (histJson.candidatos || []).find((x: any) =>
          txt(x?.numeroWvetro) === numeroWvetro &&
          !['rejeitado', 'outro_cliente'].includes(String(x?.statusValidacao || ''))
        ) || null
      }

      const nomeCandidato = candidatoRecente?.cliente || candidatoHistorico?.clienteNomeWvetro || ''
      if (!candidatoRecente && !candidatoHistorico) {
        return NextResponse.json({
          error: 'O orçamento escolhido não foi encontrado nem na consulta recente nem no histórico W.Vetro salvo no Atlas.',
        }, { status: 404 })
      }
      // Candidatos recentes só entram por nome compatível automático.
      // No histórico, a lista também admite "mesmo primeiro nome" para a Keila
      // validar manualmente; o clique "Usar este" é justamente essa confirmação.
      // Card sem cliente definido recebe o cliente do W.Vetro. Nome diferente só passa com a confirmação da pessoa.
      const semCliente = cardSemCliente(alvo.cliente_nome), nomeDiferente = !nomesClientesCompativeis(nomeCandidato, alvo.cliente_nome)
      const nomeConfirmado = nomeDiferente && (semCliente || body.confirmouNomeDiferente === true)
      if (!candidatoHistorico && nomeDiferente && !nomeConfirmado) {
        return NextResponse.json({
          nomeDiferente: true,
          error: `O W.Vetro #${numeroWvetro} pertence a "${nomeCandidato}" e não pode ser vinculado ao cliente "${alvo.cliente_nome}".`,
        }, { status: 409 })
      }

      // Candidato histórico: o clique "Usar este" é a validação humana do nome+número.
      // Reutiliza a mesma regra segura da Medida Final, inclusive para orçamentos antigos.
      if (candidatoHistorico?.historicoId && alvo.cliente_id) {
        const aprovado = await consultarCandidatosHistoricos(
          req,
          alvo.cliente_id,
          'aprovar',
          String(candidatoHistorico.historicoId),
        )
        const fonteId = txt(aprovado?.orcamentoAtlasId)
        if (!fonteId) throw new Error('O histórico foi validado, mas o orçamento Atlas de apoio não foi criado.')

        // Tenta enriquecer o snapshot histórico com o payload completo da API
        // (perfis, acessórios, vidros e variáveis). Se o W.Vetro antigo não
        // responder, o fallback histórico validado continua disponível.
        const dataHistorica = txt(candidatoHistorico?.data)
        if (/^\d{4}-\d{2}-\d{2}$/.test(dataHistorica)) {
          try {
            const reqSyncHistorico = new NextRequest(
              new URL('/api/integracoes/wvetro/orcamentos/sincronizar', req.nextUrl.origin),
              {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                  inicio: dataHistorica,
                  fim: dataHistorica,
                  forcar: true,
                  numerosWvetro: [numeroWvetro],
                  modo: 'vincular_kanban_historico',
                  clienteAlvoId: alvo.cliente_id,
                  vinculoManualValidado: true,
                }),
              },
            )
            const syncHistorico = await sincronizar(reqSyncHistorico, usuario as UsuarioWVetro, 1)
            if (!syncHistorico.ok) {
              const detalhe = await syncHistorico.json().catch(() => ({}))
              console.warn('W.Vetro histórico validado, mas enriquecimento ao vivo falhou:', detalhe)
            }
          } catch (e) {
            console.warn('Falha não bloqueante ao enriquecer W.Vetro histórico:', e)
          }
        }

        const { data: fonte, error: fonteErro } = await supabaseAdmin
          .from('orcamentos')
          .select('*')
          .eq('empresa_id', usuario.empresa_id)
          .eq('id', fonteId)
          .maybeSingle()
        if (fonteErro) throw fonteErro
        if (!fonte) throw new Error('Orçamento W.Vetro validado não encontrado no Atlas.')

        const resultadoMescla = fonte.id === alvo.id
          ? { atualizado: fonte, divergenciaItens: false }
          : await mesclarFonteNoCard(usuario.empresa_id, alvo, fonte, usuario)

        const pdfHistorico = await completarPdfOriginalWVetro(usuario.empresa_id, resultadoMescla.atualizado, numeroWvetro)

        await inserirHistorico(
          alvo.id,
          usuario,
          'Vinculou orçamento histórico do W.Vetro',
          `W.Vetro #${numeroWvetro} validado manualmente para ${alvo.cliente_nome}. Fotos e medidas de campo do Atlas foram preservadas.`,
        )
        await baixarDaFila(usuario, numeroWvetro, alvo.id)

        return NextResponse.json({
          ok: true,
          orcamento: pdfHistorico.orcamento,
          numeroWvetro,
          ocultadoId: fonte.id !== alvo.id ? fonte.id : null,
          divergenciaItens: resultadoMescla.divergenciaItens,
          mensagem: resultadoMescla.divergenciaItens
            ? `W.Vetro #${numeroWvetro} vinculado. Como a quantidade de itens é diferente, as tipologias atuais do Atlas foram preservadas para conferência.`
            : `W.Vetro #${numeroWvetro} vinculado. Dados técnicos foram atualizados sem apagar fotos nem medidas de campo.`,
          avisoAnexo: pdfHistorico.mensagem,
        })
      }

      if (!recentes || !candidatoRecente) {
        return NextResponse.json({ error: 'Não foi possível recuperar o orçamento escolhido na API W.Vetro.' }, { status: 502 })
      }

      const { data: existentes } = await supabaseAdmin
        .from('orcamentos')
        .select('*')
        .eq('empresa_id', usuario.empresa_id)
        .contains('wvetro_fluxo', { numero: numeroWvetro })

      const ativoExistente = (existentes || []).find((o: any) => o.id !== alvo.id && o.modo_entrada !== 'wvetro_api_vinculado') || null

      // Sem card de apoio, a sincronização abaixo cria um só para este número e ele é juntado ao card escolhido logo em seguida.
      // Assim fotos, medidas, nome e itens do card passam pela mesma mescla que preserva o que já foi preenchido.
      const reqSync = new NextRequest(new URL('/api/integracoes/wvetro/orcamentos/sincronizar', req.nextUrl.origin), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          inicio: recentes.inicio,
          fim: recentes.fim,
          forcar: true,
          numerosWvetro: [numeroWvetro],
          modo: 'vincular_kanban',
          clienteAlvoId: alvo.cliente_id || null,
          ...(nomeConfirmado ? { vinculoManualValidado: true } : {}),
        }),
      })
      const syncResp = await sincronizar(reqSync, usuario as UsuarioWVetro, 7)
      const syncJson = await syncResp.json().catch(() => ({}))
      if (!syncResp.ok) return NextResponse.json({ error: syncJson?.error || 'Falha ao sincronizar o orçamento W.Vetro.' }, { status: syncResp.status })

      const { data: aposSync, error: buscaErro } = await supabaseAdmin
        .from('orcamentos')
        .select('*')
        .eq('empresa_id', usuario.empresa_id)
        .contains('wvetro_fluxo', { numero: numeroWvetro })
      if (buscaErro) throw buscaErro

      const alvoAtual = (aposSync || []).find((o: any) => o.id === alvo.id) || alvo
      const fonteAtual = (aposSync || []).find((o: any) => o.id !== alvo.id && o.revisao_atual !== false && o.modo_entrada !== 'wvetro_api_vinculado') || null
      if (!fonteAtual && txt(obj(alvoAtual.wvetro_fluxo).numero) !== numeroWvetro) {
        return NextResponse.json({ error: `O W.Vetro #${numeroWvetro} já está vinculado a outro card, ou o W.Vetro não devolveu os itens dele agora. Nada foi mudado neste card.` }, { status: 409 })
      }
      const resultadoMescla = fonteAtual
        ? await mesclarFonteNoCard(usuario.empresa_id, semCliente ? { ...alvoAtual, cliente_nome: null } : alvoAtual, fonteAtual, usuario)
        : { atualizado: alvoAtual, divergenciaItens: false }

      const pdfRecente = await completarPdfOriginalWVetro(usuario.empresa_id, resultadoMescla.atualizado, numeroWvetro)

      await inserirHistorico(
        alvo.id,
        usuario,
        'Sincronizou orçamento do W.Vetro',
        `W.Vetro #${numeroWvetro} vinculado ao card. Fotos, medidas e anexos existentes foram preservados.`,
      )
      await baixarDaFila(usuario, numeroWvetro, alvo.id)

      return NextResponse.json({
        ok: true,
        orcamento: pdfRecente.orcamento,
        numeroWvetro,
        ocultadoId: fonteAtual?.id || null,
        divergenciaItens: resultadoMescla.divergenciaItens,
        mensagem: resultadoMescla.divergenciaItens
          ? `W.Vetro #${numeroWvetro} vinculado, mas os itens têm quantidades diferentes. O Atlas preservou as tipologias atuais para conferência.`
          : `Orçamento W.Vetro #${numeroWvetro} sincronizado sem apagar fotos nem medidas de campo.`,
        avisoAnexo: pdfRecente.mensagem,
      })
    }

    if (acao === 'validar_importacao' || acao === 'corrigir_importacao') {
      const fluxoAtual = obj(alvo.wvetro_fluxo)
      const numeroWvetro = txt(fluxoAtual.numero, fluxoAtual.numero_wvetro)
      const origemWvetro = txt(fluxoAtual.origem).toLowerCase().includes('wvetro')
      if (!numeroWvetro || !origemWvetro) {
        return NextResponse.json({ error: 'Este card não é um orçamento importado do W.Vetro.' }, { status: 409 })
      }

      const original = snapshotAprendizadoWVetro(alvo, numeroWvetro)
      const corrigindo = acao === 'corrigir_importacao'
      const patchCorrecao = corrigindo ? patchCorrecaoWVetro(body.correcao) : {}
      const candidatoFinal = corrigindo ? { ...alvo, ...patchCorrecao } : alvo
      const final = snapshotAprendizadoWVetro(candidatoFinal, numeroWvetro)
      const diffs = diferencasAprendizado(original, final)

      if (corrigindo && Object.keys(diffs).length === 0) {
        return NextResponse.json({
          error: 'Faça ao menos uma correção no orçamento antes de usar “Corrigir e ensinar”.',
        }, { status: 400 })
      }

      const agora = new Date().toISOString()
      const fluxoValidado = {
        ...fluxoAtual,
        validacao_status: 'validado',
        validacao_resultado: corrigindo ? 'corrigido' : 'correto',
        aprendizado_feedback_em: agora,
        validado_em: agora,
        validado_por_id: usuario.id,
        validado_por_nome: usuario.nome || 'Usuário',
      }

      const { data: atualizado, error: validarErro } = await supabaseAdmin
        .from('orcamentos')
        .update({
          ...(corrigindo ? patchCorrecao : {}),
          wvetro_fluxo: fluxoValidado,
          updated_at: agora,
        })
        .eq('empresa_id', usuario.empresa_id)
        .eq('id', alvo.id)
        .select('*')
        .single()
      if (validarErro) throw validarErro

      const { error: feedbackErro } = await supabaseAdmin
        .from('ai_orcamento_feedback')
        .insert({
          empresa_id: usuario.empresa_id,
          orcamento_id: alvo.id,
          intake_id: null,
          avaliacao: corrigindo ? 'corrigido' : 'validado',
          resultado_original: original,
          resultado_final: snapshotAprendizadoWVetro(atualizado, numeroWvetro),
          diferencas: corrigindo ? diffs : {},
          usuario_id: usuario.id,
          usuario_nome: usuario.nome || null,
        })
      if (feedbackErro) throw feedbackErro

      const pacoteTecnico = await materializarPacoteTecnicoWVetro(alvo.id, usuario)
        .catch((erro) => ({
          ok: false as const,
          error: erro instanceof Error ? erro.message : 'Falha ao gerar pacote técnico W.Vetro.',
        }))

      await inserirHistorico(
        alvo.id,
        usuario,
        corrigindo
          ? 'Corrigiu orçamento W.Vetro e ensinou a IA'
          : 'Validou orçamento importado do W.Vetro',
        pacoteTecnico.ok
          ? (corrigindo
              ? `W.Vetro #${numeroWvetro} corrigido, aprendizado supervisionado registrado e pacote técnico gerado.`
              : `W.Vetro #${numeroWvetro} conferido, aprendizado validado e pacote técnico de materiais gerado.`)
          : (corrigindo
              ? `W.Vetro #${numeroWvetro} corrigido e aprendizado registrado. Pacote técnico pendente: ${pacoteTecnico.error}`
              : `W.Vetro #${numeroWvetro} conferido e aprendizado validado. Pacote técnico pendente: ${pacoteTecnico.error}`),
      )

      return NextResponse.json({
        ok: true,
        orcamento: atualizado,
        numeroWvetro,
        pacoteTecnico,
        aprendizado: {
          registrado: true,
          resultado: corrigindo ? 'corrigido' : 'correto',
          diferencas: diffs,
        },
        mensagem: pacoteTecnico.ok
          ? (corrigindo
              ? `Orçamento W.Vetro #${numeroWvetro} corrigido, validado e usado como aprendizado da IA.`
              : `Orçamento W.Vetro #${numeroWvetro} está correto, foi validado e registrado como exemplo para a IA.`)
          : (corrigindo
              ? `Correção do W.Vetro #${numeroWvetro} aprendida pela IA. Materiais ainda precisam ser sincronizados: ${pacoteTecnico.error}`
              : `W.Vetro #${numeroWvetro} validado e registrado para aprendizado. Materiais ainda precisam ser sincronizados: ${pacoteTecnico.error}`),
      })
    }

    return NextResponse.json({ error: 'Ação inválida.' }, { status: 400 })
  } catch (e) {
    console.error('Erro na sincronização W.Vetro pelo Kanban:', e)
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Falha ao sincronizar W.Vetro no Kanban.' }, { status: 500 })
  }
}