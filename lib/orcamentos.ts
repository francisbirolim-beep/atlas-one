import { consolidarParceiros, type ParceiroPedido } from './parceirosPedido'
import { descricaoMedidaPadrao } from './orcamentoRapidoProdutoLivre'
import { coordenadasEmTexto, decomporEnderecoObra, registrarFeedbackLocalizacao } from '@/lib/enderecoObra'
import { supabase } from './supabase'
import { obterOuCriarCliente } from './clientes'
import { primeiraColunaId } from './kanban'
import { uploadFoto, uploadArquivo } from './upload'
import { usuarioAtual, tokenAtual } from './auth'
import { registrarHistorico } from './historico'
import { executarAutomacoesColuna } from './automacoes'
import { registrarConfiguracaoTecnicaAtlas, registrarEventoAprendizadoAtlas } from './ai/aprendizadoAtlas'
import { resolverMargemOrcamentoCliente } from './orcamentoMargensCidade'
import { v4 as uuidv4 } from 'uuid'
import { TipoEsquadria, Acabamento, OrigemCliente, Contramarco, ItemEsquadria, TemperaturaLead, Anexo } from './tipos'

export interface ItemOrcamentoForm {
  id: string
  itemTipo?: 'sob_medida' | 'medida_padrao' | 'kit_porta_pronta' | 'material_avulso'
  materialCategoria?: 'perfil' | 'acessorio' | 'vidro' | 'outros' | null
  materialUnidade?: string | null
  produtoNome?: string | null
  contramarcoOverride?: Contramarco | null
  ambiente?: string
  tipo: TipoEsquadria | ''
  tipoOutroTexto: string
  folhas: string
  largura: string
  altura: string
  quantidade: string
  larguraBatenteMm?: string
  larguraGuarnicaoMm?: string
  // Compatibilidade com pedidos pendentes salvos no iPhone antes da mudança.
  larguraBatenteCm?: string
  larguraGuarnicaoCm?: string
  descricao: string
  observacaoTempera?: string
  observacaoGeral?: string
  observacaoCliente?: string
  observacaoProducao?: string
  cor: string
  fotos: File[]
  tipoMedida?: 'comum' | 'final'
  larguraBaixo: string
  larguraMeio: string
  larguraCima: string
  alturaDireita: string
  alturaMeio: string
  alturaEsquerda: string
  modoLargura?: 'digitar' | 'foto'
  modoAltura?: 'digitar' | 'foto'
  fotoLargura?: File | null
  fotoAltura?: File | null
  modoOrigem?: 'manual' | 'produto'
  produtoId?: string | null
  precoUnit?: number | null
  linhaId?: string | null
  linhaNome?: string | null
  tipologiaId?: string | null
  configuracaoPresetId?: string | null
  configuracaoNome?: string | null
  configuracaoValidada?: boolean
  modoConfiguracao?: 'rapido' | 'assistido'
  configuracaoStatus?: 'pendente' | 'preenchida' | 'validada'
  variaveis?: Record<string, string>
}

export interface DadosOrcamentoForm {
  clienteId?: string | null
  obraId?: string | null
  orcamentoIdDestino?: string | null
  itens: ItemOrcamentoForm[]
  clienteNome: string
  clienteWhatsapp: string
  clienteApelido?: string
  obraNome?: string
  obraEndereco?: string
  obraBairro?: string
  obraCidade?: string
  obraLocalizacao?: string
  obraGpsRejeitado?: string
  cidade: string
  origem: OrigemCliente
  temperatura: TemperaturaLead | ''
  acabamento: Acabamento | ''
  acabamentoOutroTexto: string
  contramarco: Contramarco | ''
  tipoMedida: 'comum' | 'final' | ''
  arquitetoNome: string
  arquitetoContato: string
  parceirosObra?: ParceiroPedido[]
  fotos: File[]
  arquivos: File[]
}

type ReferenciaVariavelSnapshot = {
  id: string
  chave: string
  valor: string
  valorRaw?: string | null
  origemTipo?: string | null
  evidencia?: string | null
}

type ReferenciaTipologiaSnapshot = {
  referenciaId: string
  tipologiaId: string
  linha: string
  modelo: string
  imagemUrl?: string | null
  ocorrencias?: number
  variaveis?: ReferenciaVariavelSnapshot[]
}

async function carregarReferenciasWvetroSnapshot(): Promise<Record<string, ReferenciaTipologiaSnapshot>> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) return {}
  try {
    const resposta = await fetch('/api/orcamento/wvetro-referencias', {
      method: 'GET',
      cache: 'no-store',
      headers: { Authorization: `Bearer ${session.access_token}` },
    })
    if (!resposta.ok) return {}
    const json = await resposta.json().catch(() => ({}))
    return (json?.referencias || {}) as Record<string, ReferenciaTipologiaSnapshot>
  } catch {
    return {}
  }
}

function numeroOpcional(valor: string): number | null {
  const n = parseFloat((valor || '').replace(',', '.'))
  return Number.isFinite(n) && n > 0 ? n : null
}

function numeroVariavel(variaveis: Record<string, unknown>, chaves: string[]): number | null {
  for (const chave of chaves) {
    const valor = variaveis[chave]
    if (valor == null || valor === '') continue
    const n = Number(String(valor).replace(',', '.').replace(/[^0-9.-]/g, ''))
    if (Number.isFinite(n)) return n
  }
  return null
}

async function lerTrena(url: string, eixo: 'largura' | 'altura'): Promise<number[]> {
  try {
    const token = await tokenAtual()
    if (!token) return []
    const resposta = await fetch('/api/medicao-final/ler-trena', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ imageUrl: url, eixo }),
    })
    const json = await resposta.json().catch(() => ({}))
    if (!resposta.ok || !Array.isArray(json?.medidas_mm)) return []
    return json.medidas_mm.map((valor: unknown) => Number(valor)).filter((valor: number) => Number.isFinite(valor) && valor > 0).slice(0, 3)
  } catch (erro) {
    console.error('Erro ao ler foto da trena no orçamento:', erro)
    return []
  }
}

export async function criarOrcamentoNoServidor(dados: DadosOrcamentoForm): Promise<{ ok: boolean; id?: string; error?: string }> {
  const {
    clienteId: clienteIdInformado,
    itens, clienteNome, clienteWhatsapp, cidade, origem,
    clienteApelido, obraNome, obraEndereco, obraBairro, obraCidade, obraLocalizacao, obraGpsRejeitado,
    temperatura, acabamento, acabamentoOutroTexto, contramarco, tipoMedida,
    arquitetoNome, arquitetoContato, fotos, arquivos = [],
  } = dados
  const parceiros = consolidarParceiros(dados.parceirosObra)
  if (parceiros.length > 50) return { ok: false, error: 'Limite de 50 parceiros por pedido.' }
  const obraId = dados.obraId || (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('obra') : null)
  const gpsConfirmado = coordenadasEmTexto(obraLocalizacao)
  const gpsRejeitado = coordenadasEmTexto(obraGpsRejeitado)
  // O sincronizador offline usa este mesmo caminho: nunca aceitar pedido sem local.
  if (!obraNome?.trim()) return { ok: false, error: 'Informe o nome da obra.' }
  if (!obraEndereco?.trim() && !gpsConfirmado) return { ok: false, error: 'Informe endereço ou localização confirmada da obra.' }

  const [clienteId, colunaId, usuario, referenciasWvetro] = await Promise.all([
    clienteIdInformado ? Promise.resolve(clienteIdInformado) : obterOuCriarCliente({ nome: clienteNome, apelido: clienteApelido, whatsapp: clienteWhatsapp, cidade: obraCidade || cidade, origem }),
    primeiraColunaId(), usuarioAtual(), carregarReferenciasWvetroSnapshot(),
  ])

  if (clienteIdInformado && clienteApelido?.trim()) {
    await supabase.from('clientes').update({ apelido: clienteApelido.trim() }).eq('id', clienteIdInformado)
  }

  let obraIdEfetiva = obraId
  if (obraIdEfetiva) {
    // Confere cliente + obra antes de reaproveitar. Nunca vincular obra de outro cliente.
    const { data: obraExistente, error: erroBuscaObra } = await supabase.from('obras')
      .select('id,endereco,numero_endereco,cep,bairro,cidade,observacoes').eq('id', obraIdEfetiva)
      .eq('cliente_id', clienteId).maybeSingle()
    if (erroBuscaObra || !obraExistente) return { ok: false, error: 'A obra escolhida não pertence ao cliente ou está indisponível.' }
    const atualizacoes: Record<string, string | null> = {}
    if (obraEndereco?.trim()) {
      // Obras antigas podem ter número/CEP em colunas separadas. Evita duplicar
      // "Rua, 123, 123" ao editar localização em um pedido novo.
      const partes = decomporEnderecoObra(obraEndereco)
      const enderecoNormalizado = obraExistente.numero_endereco?.trim() ? partes.rua : obraEndereco.trim()
      if (enderecoNormalizado !== (obraExistente.endereco || '')) atualizacoes.endereco = enderecoNormalizado
      if (obraExistente.numero_endereco?.trim() && partes.numero && partes.numero !== obraExistente.numero_endereco)
        atualizacoes.numero_endereco = partes.numero
      if (obraExistente.cep?.trim() && partes.cep && partes.cep !== obraExistente.cep)
        atualizacoes.cep = partes.cep
    }
    if (obraBairro?.trim() && obraBairro.trim() !== (obraExistente.bairro || '')) atualizacoes.bairro = obraBairro.trim()
    if ((obraCidade || cidade).trim() && (obraCidade || cidade).trim() !== (obraExistente.cidade || '')) atualizacoes.cidade = (obraCidade || cidade).trim()
    const observacoes = registrarFeedbackLocalizacao(obraExistente.observacoes, gpsConfirmado, gpsRejeitado)
    if (observacoes !== (obraExistente.observacoes || null)) atualizacoes.observacoes = observacoes
    if (Object.keys(atualizacoes).length) {
      const { error: erroAtualizacao } = await supabase.from('obras').update(atualizacoes)
        .eq('id', obraIdEfetiva).eq('cliente_id', clienteId)
      if (erroAtualizacao) return { ok: false, error: erroAtualizacao.message }
    }
  }
  if (!obraIdEfetiva && obraNome?.trim()) {
    const { data: obraCriada, error: erroObra } = await supabase.from('obras').insert({
      cliente_id: clienteId,
      nome: obraNome.trim(),
      status: 'planejamento',
      endereco: obraEndereco?.trim() || null,
      bairro: obraBairro?.trim() || null,
      cidade: (obraCidade || cidade).trim() || null,
      observacoes: obraLocalizacao?.trim()
        ? registrarFeedbackLocalizacao(null, gpsConfirmado, gpsRejeitado)
        : registrarFeedbackLocalizacao(null, null, gpsRejeitado),
      criado_por_id: usuario?.id || null,
      criado_por_nome: usuario?.nome || null,
    }).select('id').single()
    if (erroObra) return { ok: false, error: erroObra.message }
    obraIdEfetiva = obraCriada?.id || null
  }

  const itensSalvos: ItemEsquadria[] = []
  const fotosUrls: string[] = []
  for (const foto of fotos) {
    const url = await uploadFoto(foto)
    if (!url) return { ok: false, error: `Não foi possível enviar a foto geral “${foto.name}”. O pedido não foi concluído; as imagens precisam ser reenviadas.` }
    fotosUrls.push(url)
  }

  const anexosSalvos: Anexo[] = []
  for (const arquivo of arquivos) {
    const url = await uploadArquivo(arquivo)
    if (!url) return { ok: false, error: `Não foi possível enviar o arquivo “${arquivo.name}”. O pedido não foi concluído; tente novamente.` }
    anexosSalvos.push({ titulo: arquivo.name, nome: arquivo.name, url })
  }

  for (const it of itens) {
    const itemFotoUrls: string[] = []
    for (const f of it.fotos) {
      const url = await uploadFoto(f)
      if (!url) return { ok: false, error: `Não foi possível enviar a foto “${f.name}” do ambiente “${it.ambiente || 'sem nome'}”. O pedido não foi concluído; tente novamente.` }
      itemFotoUrls.push(url)
    }

    const produto_id = it.modoOrigem === 'produto' ? (it.produtoId || null) : null
    const preco_unit = it.modoOrigem === 'produto' && it.precoUnit != null ? it.precoUnit : null
    const quantidadeNum = parseInt(it.quantidade) || 1
    const preco_total = preco_unit != null ? preco_unit * quantidadeNum : null
    const tipoMedidaItem = it.tipoMedida || tipoMedida || 'comum'
    const itemTipo = it.itemTipo || 'sob_medida'
    const nomeProdutoItem = itemTipo === 'kit_porta_pronta'
      ? (it.produtoNome || it.tipoOutroTexto?.trim() || (it.descricao?.trim() ? 'Kit porta pronta' : null))
      : itemTipo === 'medida_padrao'
        ? (descricaoMedidaPadrao(it) || null)
        : it.produtoNome || null
    // Sem cadastro: preservar nome legível e não inventar valor de venda/custo.
    const descricaoItem = it.descricao?.trim() || (itemTipo === 'medida_padrao' && !produto_id ? (nomeProdutoItem || undefined) : undefined)
    const camposKit = itemTipo === 'kit_porta_pronta' ? {
      // Os números antigos são preservados, sem multiplicar por 10.
      largura_batente_mm: numeroOpcional(it.larguraBatenteMm || it.larguraBatenteCm || ''),
      largura_guarnicao_mm: numeroOpcional(it.larguraGuarnicaoMm || it.larguraGuarnicaoCm || ''),
    } : {}

    const referencia = it.tipologiaId ? referenciasWvetro[it.tipologiaId] || null : null
    const variaveisUsadasWvetro = !it.configuracaoValidada && referencia
      ? (referencia.variaveis || []).filter(ref => {
          const valorSelecionado = it.variaveis?.[ref.chave]
          if (valorSelecionado) return valorSelecionado === ref.valor
          return ref.chave === 'folhas' && Boolean(it.folhas) && it.folhas === ref.valor
        })
      : []

    const referenciaWvetroSnapshot = referencia ? {
      referencia_id: referencia.referenciaId,
      tipologia_id: referencia.tipologiaId,
      linha: referencia.linha,
      modelo: referencia.modelo,
      imagem_url: referencia.imagemUrl || null,
      ocorrencias: Number(referencia.ocorrencias || 0),
      utilizada_como_base: !it.configuracaoValidada && variaveisUsadasWvetro.length > 0,
      variaveis_usadas: variaveisUsadasWvetro.map(ref => ({
        referencia_variavel_id: ref.id,
        chave: ref.chave,
        valor: ref.valor,
        valor_raw: ref.valorRaw || null,
        origem_tipo: ref.origemTipo || 'explicita_wvetro',
        evidencia: ref.evidencia || null,
      })),
    } : null

    const snapshotConfiguracao = {
      linha_id: it.linhaId || null,
      linha_nome: it.linhaNome || null,
      tipologia_id: it.tipologiaId || null,
      configuracao_preset_id: it.configuracaoPresetId || null,
      configuracao_nome: it.configuracaoNome || null,
      configuracao_validada: Boolean(it.configuracaoValidada),
      modo_configuracao: it.modoConfiguracao || 'rapido',
      configuracao_status: it.configuracaoStatus || (it.configuracaoValidada ? 'validada' : 'pendente'),
      variaveis: it.variaveis || {},
      referencia_wvetro: referenciaWvetroSnapshot,
    }

    if (tipoMedidaItem === 'final') {
      const usaFotoLargura = it.modoLargura === 'foto'
      const usaFotoAltura = it.modoAltura === 'foto'
      const foto_larguras_url = usaFotoLargura && it.fotoLargura ? await uploadFoto(it.fotoLargura) : null
      const foto_alturas_url = usaFotoAltura && it.fotoAltura ? await uploadFoto(it.fotoAltura) : null
      if (usaFotoLargura && it.fotoLargura && !foto_larguras_url) return { ok: false, error: `A foto da trena de largura de “${it.ambiente || 'sem nome'}” não foi enviada. O pedido permanece pendente.` }
      if (usaFotoAltura && it.fotoAltura && !foto_alturas_url) return { ok: false, error: `A foto da trena de altura de “${it.ambiente || 'sem nome'}” não foi enviada. O pedido permanece pendente.` }

      const [medidasLidasLargura, medidasLidasAltura] = await Promise.all([
        foto_larguras_url ? lerTrena(foto_larguras_url, 'largura') : Promise.resolve([]),
        foto_alturas_url ? lerTrena(foto_alturas_url, 'altura') : Promise.resolve([]),
      ])

      const lb = medidasLidasLargura[0] ?? numeroOpcional(it.larguraBaixo)
      const lm = medidasLidasLargura[1] ?? numeroOpcional(it.larguraMeio)
      const lc = medidasLidasLargura[2] ?? numeroOpcional(it.larguraCima)
      const ad = medidasLidasAltura[0] ?? numeroOpcional(it.alturaDireita)
      const am = medidasLidasAltura[1] ?? numeroOpcional(it.alturaMeio)
      const ae = medidasLidasAltura[2] ?? numeroOpcional(it.alturaEsquerda)
      const todasFotosItem = [...itemFotoUrls, ...(foto_larguras_url ? [foto_larguras_url] : []), ...(foto_alturas_url ? [foto_alturas_url] : [])]

      itensSalvos.push({
        id: it.id, item_tipo: itemTipo, material_categoria: it.materialCategoria || null, material_unidade: it.materialUnidade || null, produto_nome: nomeProdutoItem, contramarco: it.contramarcoOverride || contramarco || null, ambiente: it.ambiente?.trim() || null, tipo_esquadria: it.tipo as TipoEsquadria,
        tipo_outro_texto: it.tipo === 'outro' ? it.tipoOutroTexto || null : null, folhas: it.folhas || null,
        tipo_medida: tipoMedidaItem,
        largura_mm: lm, altura_mm: am,
        largura_baixo_mm: lb, largura_meio_mm: lm, largura_cima_mm: lc,
        altura_direita_mm: ad, altura_meio_mm: am, altura_esquerda_mm: ae,
        foto_larguras_url, foto_alturas_url, quantidade: quantidadeNum,
        foto_url: itemFotoUrls[0] || foto_larguras_url || foto_alturas_url || null,
        foto_urls: todasFotosItem.length ? todasFotosItem : null,
        descricao: descricaoItem, observacao_geral: it.observacaoGeral?.trim() || null, observacao_cliente: it.observacaoCliente?.trim() || null, observacao_tempera: it.observacaoTempera || null, observacao_producao: it.observacaoProducao || null, cor: it.cor || null, produto_id, preco_unit, preco_total,
        ...snapshotConfiguracao, ...camposKit,
      })
    } else {
      itensSalvos.push({
        id: it.id, item_tipo: itemTipo, material_categoria: it.materialCategoria || null, material_unidade: it.materialUnidade || null, produto_nome: nomeProdutoItem, contramarco: it.contramarcoOverride || contramarco || null, ambiente: it.ambiente?.trim() || null, tipo_esquadria: it.tipo as TipoEsquadria,
        tipo_outro_texto: it.tipo === 'outro' ? it.tipoOutroTexto || null : null, folhas: it.folhas || null,
        tipo_medida: tipoMedidaItem,
        largura_mm: numeroOpcional(it.largura) || 0, altura_mm: numeroOpcional(it.altura) || 0, quantidade: quantidadeNum,
        foto_url: itemFotoUrls[0] || null, foto_urls: itemFotoUrls.length ? itemFotoUrls : null,
        descricao: descricaoItem, observacao_geral: it.observacaoGeral?.trim() || null, observacao_cliente: it.observacaoCliente?.trim() || null, observacao_tempera: it.observacaoTempera || null, observacao_producao: it.observacaoProducao || null, cor: it.cor || null, produto_id, preco_unit, preco_total,
        ...snapshotConfiguracao, ...camposKit,
      })
    }
  }

  const primeiro = itensSalvos[0]
  const novoId = uuidv4()
  const tipoMedidaOrcamento = itensSalvos.length > 0 && itensSalvos.every(item => item.tipo_medida === 'final') ? 'final' : 'comum'

  const orcamentoIdDestino = dados.orcamentoIdDestino || (typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('adicionarAo') : null)
  let error: any = null
  let idResultado = novoId

  if (orcamentoIdDestino) {
    const consulta = supabase.from('orcamentos')
    const { data: existente, error: erroLeitura } = await (parceiros.length
      ? consulta.select('id,itens,fotos_urls,anexos,parceiros_obra').eq('id', orcamentoIdDestino).maybeSingle()
      : consulta.select('id,itens,fotos_urls,anexos').eq('id', orcamentoIdDestino).maybeSingle())
    if (erroLeitura || !existente) return { ok: false, error: erroLeitura?.message || 'Orçamento original não encontrado' }

    const itensExistentes = Array.isArray(existente.itens) ? existente.itens : []
    const fotosExistentes = Array.isArray(existente.fotos_urls) ? existente.fotos_urls : []
    const anexosExistentes = Array.isArray(existente.anexos) ? existente.anexos : []
    const anteriores = (existente as any).parceiros_obra
    const listaParceiros = consolidarParceiros(anteriores, parceiros)
    if (parceiros.length && listaParceiros.length > 50) return { ok: false, error: 'Limite de 50 parceiros por pedido.' }
    let atualizar = supabase.from('orcamentos').update({
      ...(parceiros.length?{parceiros_obra:listaParceiros}:{}),
      itens: [...itensExistentes, ...itensSalvos],
      fotos_urls: [...fotosExistentes, ...fotosUrls],
      anexos: [...anexosExistentes, ...anexosSalvos],
      tipo_medida: [...itensExistentes, ...itensSalvos].every((item: any) => item?.tipo_medida === 'final') ? 'final' : 'comum',
    }).eq('id', orcamentoIdDestino)
    if (parceiros.length) {
      atualizar = anteriores === null ? atualizar.is('parceiros_obra', null) : atualizar.eq('parceiros_obra', JSON.stringify(anteriores))
      const atualizado = await atualizar.select('id').maybeSingle()
      if (!atualizado.error && !atualizado.data) return { ok: false, error: 'Parceiros alterados em outra sessão. Atualize o pedido antes de reenviar.' }
      error = atualizado.error
    } else {
      error = (await atualizar).error
    }
    idResultado = orcamentoIdDestino
  } else {
    const margemInicial = await resolverMargemOrcamentoCliente(obraCidade || cidade)
    const inserido = await supabase.from('orcamentos').insert({
    ...(parceiros.length?{parceiros_obra:parceiros}:{}),
    id: novoId, cliente_id: clienteId, obra_id: obraIdEfetiva || null, cliente_nome: clienteNome,
    cliente_whatsapp: clienteWhatsapp, cidade, origem,
    tipo_esquadria: primeiro?.tipo_esquadria || 'outro', largura_mm: primeiro?.largura_mm || null,
    altura_mm: primeiro?.altura_mm || null, quantidade: primeiro?.quantidade || 1,
    acabamento, acabamento_outro_texto: acabamento === 'outro' ? acabamentoOutroTexto : null,
    temperatura, contramarco, itens: itensSalvos, fotos_urls: fotosUrls, anexos: anexosSalvos,
    tipo_medida: tipoMedidaOrcamento,
    revisao_grupo_id: novoId,
    descricao_livre: null, valor_estimado: null, status: 'rascunho', modo_entrada: 'formulario',
    margem_padrao_pct: margemInicial.margem, margem_padrao_origem: margemInicial.origem, margem_regra_cidade_id: margemInicial.regraId,
    coluna_id: colunaId, coluna_atualizada_em: new Date().toISOString(),
    arquiteto_nome: arquitetoNome || null, arquiteto_contato: arquitetoContato || null,
    criado_por_nome: usuario?.nome || null, criado_por_id: usuario?.id || null,
    })
    error = inserido.error
  }

  if (error) return { ok: false, error: error.message }

  for (const item of itensSalvos) {
    const tecnico = item as any
    const variaveis = (tecnico.variaveis || {}) as Record<string, unknown>
    registrarConfiguracaoTecnicaAtlas({
      tipo: 'configuracao_usada_no_orcamento',
      entidade_tipo: 'orcamento_item',
      entidade_id: item.id,
      evidencia: tecnico.configuracao_validada ? 'validado' : 'observado',
      configuracao: {
        linha_id: tecnico.linha_id || null,
        linha_nome: tecnico.linha_nome || null,
        tipologia_id: tecnico.tipologia_id || null,
        tipologia_nome: tecnico.configuracao_nome || tecnico.tipo_esquadria || null,
        largura_mm: tecnico.largura_mm ?? null,
        altura_mm: tecnico.altura_mm ?? null,
        quantidade: tecnico.quantidade ?? null,
        folhas: tecnico.folhas ?? null,
        cor: tecnico.cor || null,
        contramarco: tecnico.contramarco || contramarco || null,
        trilho: String(variaveis.trilho || variaveis.tipo_trilho || '') || null,
        puxador: String(variaveis.puxador || '') || null,
        fechadura: String(variaveis.fechadura || '') || null,
        roldana: String(variaveis.roldana || variaveis.roldanas || '') || null,
        reforco: String(variaveis.reforco || variaveis.reforco_aba || '') || null,
        mao_de_amigo: String(variaveis.mao_de_amigo || '') || null,
        vidro: String(variaveis.vidro || variaveis.tipo_vidro || '') || null,
        folga_largura_mm: numeroVariavel(variaveis, ['folga_largura_mm', 'folga_largura', 'folga_l']),
        folga_altura_mm: numeroVariavel(variaveis, ['folga_altura_mm', 'folga_altura', 'folga_a']),
        variaveis,
      },
    }).catch(() => {})

    registrarEventoAprendizadoAtlas({
      dominio: 'medidas',
      tipo: tecnico.tipo_medida === 'final' ? 'medida_final_usada' : 'medida_orcamento_usada',
      entidade_tipo: 'orcamento_item',
      entidade_id: item.id,
      contexto: {
        linha_id: tecnico.linha_id || null,
        tipologia_id: tecnico.tipologia_id || null,
        folhas: tecnico.folhas || null,
      },
      dados: {
        largura_mm: tecnico.largura_mm ?? null,
        altura_mm: tecnico.altura_mm ?? null,
        largura_baixo_mm: tecnico.largura_baixo_mm ?? null,
        largura_meio_mm: tecnico.largura_meio_mm ?? null,
        largura_cima_mm: tecnico.largura_cima_mm ?? null,
        altura_direita_mm: tecnico.altura_direita_mm ?? null,
        altura_meio_mm: tecnico.altura_meio_mm ?? null,
        altura_esquerda_mm: tecnico.altura_esquerda_mm ?? null,
      },
      evidencia: tecnico.configuracao_validada ? 'validado' : 'observado',
    }).catch(() => {})
  }

  if (colunaId) executarAutomacoesColuna(colunaId, { cliente_nome: clienteNome, criado_por_id: usuario?.id || null }).catch(() => {})
  await registrarHistorico(novoId, usuario, 'Criou o orcamento')
  return { ok: true, id: idResultado }
}