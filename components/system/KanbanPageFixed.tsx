'use client'

import { fetchAutenticado } from '@/lib/fetchAutenticado'
import { confirmarMovimentoKanban } from '@/lib/kanbanConfirmacao'
import { dataVendaEfetivaYmd, mesComercialAtual, vendaPertenceAoMes } from '@/lib/dataVendaComercial'
import { ehEmAndamento, nomeEtapa } from '@/lib/wvetroEtapaComercial'

import { useState, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { ArrowLeft, Plus, Pencil, Trash2, X, Phone, MapPin, Camera, FileText, User, Building2, Clock, Play, Paperclip, MessageCircle, CheckCircle2, Search, Wrench, RefreshCw, Loader2, ShieldCheck, Share2 } from 'lucide-react'
import Link from 'next/link'
import { ConversasSemCard, EtiquetasPedidoGrupo, PainelPedidoGrupo } from '@/components/system/PedidoGrupo'
import { supabase } from '@/lib/supabase'
import { listarTipologias } from '@/lib/tipologias'
import { KanbanColuna, OrcamentoRapido, ItemEsquadria, TipoEsquadria, HistoricoItem, Usuario, Anexo, Tipologia } from '@/lib/tipos'
import { listarColunas, criarColuna, renomearColuna, excluirColuna, moverCard } from '@/lib/kanban'
import { executarAutomacoesColuna } from '@/lib/automacoes'
import { verificarDuplicatasAutomacaoSetor } from '@/lib/automacoesSetor'
import { tokenAtual, usuarioAtual } from '@/lib/auth'
import { registrarHistorico, listarHistorico } from '@/lib/historico'
import { uploadFoto, uploadArquivo } from '@/lib/upload'
import { corTextoParaFundo } from '@/lib/cor'
import { lerCorAssistencia } from '@/lib/configGeral'
import { bateBusca } from '@/lib/texto'
import { v4 as uuidv4 } from 'uuid'
import { jsPDF } from 'jspdf'
import ConferenciaItemWVetro, { TipoImportadoWVetro, EditorTecnicoWVetro } from './ConferenciaItemWVetro'
import {snapshotItemWVetro,diferencasItemWVetro,statusItemWVetro} from '@/lib/wvetroValidacaoItem'
import {centavosVendaWVetro,valorOrigemVendaWVetro} from '@/lib/wvetroValorVendaValidacao'
import { prepararRascunhoWVetro } from '@/lib/wvetroRascunhoOrcamento'
import LeituraTrenaIA from '@/components/system/LeituraTrenaIA'
import WhatsAppOrcamentoNotas from '@/components/system/WhatsAppOrcamentoNotas'
import VendedorOrcamento from '@/components/orcamento/VendedorOrcamento'
import OutrosWVetroDoCard from '@/components/orcamento/OutrosWVetroDoCard'
import EnderecosDoCard from '@/components/orcamento/EnderecosDoCard'
import ParceirosNegociacao from '@/components/orcamento/ParceirosNegociacao'
import { consultarCep } from '@/lib/consultaCep'
import { decomporEnderecoObra, linkRotaObra, localizacaoRegistradaNaObra, enderecoCompletoObra, mensagemCompartilharLocalizacao } from '@/lib/enderecoObra'

type ClienteTrocaOpcao = {
  id: string
  nome: string
  ativo?: boolean
  cidade?: string | null
  whatsapp?: string | null
  telefone?: string | null
}
type ObraDestinoTroca = {
  id: string
  nome: string
  cliente_id: string
  endereco: string | null
  numero_endereco: string | null
  bairro: string | null
  cidade: string | null
  uf: string | null
  cep: string | null
  observacoes: string | null
}
type PreviaTrocaCliente = {
  cardId: string
  atualizadoEm: string
  clienteAnterior: { id: string; nome: string }
  nomeExibidoNoCard?: string
  clienteNovo: ClienteTrocaOpcao
  obraAnterior: { id: string; nome: string; cliente_id: string } | null
  obrasDestino: ObraDestinoTroca[]
  motivosBloqueio: string[]
  whatsappAtual: string | null
  novoWhatsapp: string | null
}

type ResultadoBuscaHistoricoKanban = {
  id: string
  numero: number | null
  cliente_nome: string
  coluna_id: string | null
  modo_entrada: string | null
  wvetro_fluxo: { numero?: string | number; numero_wvetro?: string | number } | null
}

type ObraKanbanLocal = {
  id: string
  nome: string
  endereco: string | null
  numero_endereco: string | null
  bairro: string | null
  cidade: string | null
  uf: string | null
  cep: string | null
  observacoes: string | null
}

let tipoLabels: Record<string, string> = {}

function novoItemEdit(): ItemEsquadria {
return { id: uuidv4(), tipo_esquadria: 'porta_correr', largura_mm: 0, altura_mm: 0, quantidade: 1 }
}

function fotosGeraisDoItem(item: ItemEsquadria): string[] {
const fotosMedida = new Set(
[item.foto_larguras_url, item.foto_alturas_url].filter(Boolean) as string[]
)
const fotosGerais = [
...(item.foto_urls || []),
item.foto_url,
].filter(Boolean) as string[]
return Array.from(new Set(fotosGerais)).filter(url => !fotosMedida.has(url))
}

function formatarDuracao(inicioIso: string, fimIso: string): string {
const ms = Math.max(0, new Date(fimIso).getTime() - new Date(inicioIso).getTime())
const totalMin = Math.floor(ms / 60000)
const h = Math.floor(totalMin / 60)
const m = totalMin % 60
if (h === 0) return `${m}min`
return `${h}h${m > 0 ? ` ${m}min` : ''}`
}

function mensagemPadraoVendedor(card: OrcamentoRapido): string {
return `Olá! O orçamento de ${card.cliente_nome || 'cliente'} está pronto. Segue em anexo.`
}

function numeroWhatsApp(raw: string): string {
const digitos = raw.replace(/\D/g, '')
if (!digitos) return ''
return digitos.startsWith('55') ? digitos : `55${digitos}`
}

function formatarMoedaBRL(valor: number | null | undefined): string {
const numero = Number(valor || 0)
return `R$ ${numero.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

// Apenas os dois estágios finalizados mudam de visibilidade ao virar o mês.
// Arquivar aqui significa FILTRAR: o orçamento permanece intacto no banco.
function colunaDeHistorico(nome: string): boolean {
  const normalizada = nomeEtapa(nome)
  return normalizada === 'vendido' || (normalizada.includes('enviado') && normalizada.includes('cliente'))
}
function colunaDeVenda(coluna: KanbanColuna): boolean {
  return coluna.gera_medicao_final === true || nomeEtapa(coluna.nome) === 'vendido'
}
function mesLocalAtual(): string {
  return mesComercialAtual()
}
type CardRetiradoKanban = {
  id: string
  cliente_nome: string | null
  kanban_retirado_em: string
  kanban_retirado_motivo: string | null
  usuario_nome?: string
}

function dataLocalYmd(valor: string | null | undefined): string | null {
if (!valor) return null
const data = new Date(valor)
if (Number.isNaN(data.getTime())) return null
return `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, '0')}-${String(data.getDate()).padStart(2, '0')}`
}

function dataVendaCard(card: OrcamentoRapido): string {
  return dataVendaEfetivaYmd(card)
}
function mostrarDataVenda(card: OrcamentoRapido): string {
  const data = dataVendaCard(card)
  return data ? data.split('-').reverse().join('/') : 'Não informada'
}

function formatarDataBR(valor: string | null | undefined): string {
if (!valor) return '-'
const data = new Date(valor)
if (Number.isNaN(data.getTime())) return '-'
return data.toLocaleDateString('pt-BR')
}

function ehPdfOrcamentoAtlas(anexo: Anexo): boolean {
return anexo.titulo === 'Orçamento (PDF)' || /^Orçamento — Versão \d+/i.test(anexo.titulo || '')
}

function normalizarVersoesLegadas(anexos: Anexo[] | null | undefined): Anexo[] {
let versao = 0
return (anexos || []).map(anexo => {
if (!ehPdfOrcamentoAtlas(anexo)) return anexo
versao += 1
if (anexo.titulo !== 'Orçamento (PDF)') return anexo
return { ...anexo, titulo: `Orçamento — Versão ${String(versao).padStart(2, '0')} — data anterior não registrada` }
})
}

type WVetroCandidatoKanban = {
  numero: string
  cliente: string
  valor: number
  situacao?: string | null
  data?: string | null
  fonte: 'orcamento' | 'pedido' | 'historico'
  nome_exato: boolean
  atlas_id?: string | null
  atlas_numero?: number | null
  historico_id?: string | null
  quantidade_itens?: number | null
  tipo_correspondencia?: 'nome_exato' | 'primeiro_nome' | string | null
  status_validacao?: 'pendente' | 'aprovado' | 'rejeitado' | 'outro_cliente' | string | null
}

type WVetroPreviaNumeroKanban = {
  numero: string
  nomeWVetro: string
  valor: number | null
  quantidadeItens: number
  data: string | null
  origem: string
  clienteAtlas: { id: string; nome: string } | null
  compativel: boolean
  conflito: boolean
  existe: { id: string; nome: string; clienteId: string | null } | null
  tokenConferencia: string
  cardAtualizadoEm: string | null
  nomeCard: string
}

function fluxoWVetro(card: OrcamentoRapido | null | undefined): Record<string, any> {
  const fluxo = (card as any)?.wvetro_fluxo
  return fluxo && typeof fluxo === 'object' && !Array.isArray(fluxo) ? fluxo : {}
}

function numeroWVetroCard(card: OrcamentoRapido | null | undefined): string {
  const fluxo = fluxoWVetro(card)
  return String(fluxo.numero || fluxo.numero_wvetro || '').trim()
}

function ehOrcamentoWVetro(card: OrcamentoRapido | null | undefined): boolean {
  const fluxo = fluxoWVetro(card)
  return !!numeroWVetroCard(card) && String(fluxo.origem || '').toLowerCase().includes('wvetro')
}

function wvetroAguardandoValidacao(card: OrcamentoRapido | null | undefined): boolean {
  if (!ehOrcamentoWVetro(card)) return false
  if(fluxoWVetro(card).validacao_por_item)return !(card?.itens||[]).length || (card?.itens||[]).some(i=>statusItemWVetro(i,fluxoWVetro(card))==='pendente')
  return String(fluxoWVetro(card).validacao_status || 'aguardando').toLowerCase() !== 'validado'
}

const acabamentoLabelsPdf: Record<string, string> = {
preto: 'Preto',
branco: 'Branco',
madeirado: 'Amadeirado',
outro: 'Outra cor',
}

function gerarPdfOrcamento(card: OrcamentoRapido): Blob {
const doc = new jsPDF({ unit: 'mm', format: 'a4' })
const margem = 15
const largura = 210 - margem * 2
let y = margem

function linhaNova(altura = 6) {
y += altura
if (y > 280) {
doc.addPage()
y = margem
}
}

doc.setFontSize(16)
doc.setFont('helvetica', 'bold')
doc.text('Esquadrifácio — Orçamento', margem, y)
linhaNova(10)

doc.setFontSize(10)
doc.setFont('helvetica', 'normal')
doc.setTextColor(100)
doc.text(`Gerado em ${new Date().toLocaleString('pt-BR')}`, margem, y)
doc.setTextColor(0)
linhaNova(10)

doc.setFontSize(12)
doc.setFont('helvetica', 'bold')
doc.text('Cliente', margem, y)
linhaNova(6)
doc.setFontSize(10)
doc.setFont('helvetica', 'normal')
doc.text(`Nome: ${card.cliente_nome || '-'}`, margem, y)
linhaNova()
if (card.cliente_whatsapp) { doc.text(`WhatsApp: ${card.cliente_whatsapp}`, margem, y); linhaNova() }
if (card.cidade) { doc.text(`Cidade: ${card.cidade}`, margem, y); linhaNova() }
if (card.arquiteto_nome) { doc.text(`Arquiteto/Engenheiro: ${card.arquiteto_nome}${card.arquiteto_contato ? ' — ' + card.arquiteto_contato : ''}`, margem, y); linhaNova() }
linhaNova(4)

doc.setFontSize(12)
doc.setFont('helvetica', 'bold')
doc.text('Especificações', margem, y)
linhaNova(6)
doc.setFontSize(10)
doc.setFont('helvetica', 'normal')
const acabLabel = card.acabamento === 'outro' ? (card.acabamento_outro_texto || 'Outra cor') : (acabamentoLabelsPdf[card.acabamento || ''] || '-')
doc.text(`Cor/Acabamento: ${acabLabel}`, margem, y)
linhaNova()
if (card.contramarco) { doc.text(`Contramarco: ${card.contramarco === 'com' ? 'Com contramarco' : 'Sem contramarco'}`, margem, y); linhaNova() }
if (card.tipo_medida) { doc.text(`Tipo de medida: ${card.tipo_medida === 'final' ? 'Medida final' : 'Orçamento comum'}`, margem, y); linhaNova() }
linhaNova(4)

doc.setFontSize(12)
doc.setFont('helvetica', 'bold')
doc.text('Esquadrias', margem, y)
linhaNova(7)

const itens = card.itens || []
itens.forEach((item, i) => {
if (y > 260) { doc.addPage(); y = margem }
doc.setFontSize(10)
doc.setFont('helvetica', 'bold')
const tituloTipo = item.tipo_esquadria === 'outro' ? (item.tipo_outro_texto || 'Outro') : (tipoLabels[item.tipo_esquadria] || item.tipo_esquadria)
doc.text(`${i + 1}. ${tituloTipo}${item.quantidade > 1 ? ` (x${item.quantidade})` : ''}`, margem, y)
linhaNova(5.5)
doc.setFont('helvetica', 'normal')
doc.setFontSize(9.5)

if (item.ambiente) { doc.text(`Ambiente: ${item.ambiente}`, margem + 4, y); linhaNova(5) }
if (item.folhas) { doc.text(`Folhas: ${item.folhas}`, margem + 4, y); linhaNova(5) }
if (item.linha_nome) { doc.text(`Linha: ${item.linha_nome}`, margem + 4, y); linhaNova(5) }
if (item.configuracao_nome) { doc.text(`Configuração: ${item.configuracao_nome}${item.configuracao_validada ? ' (validada)' : ''}`, margem + 4, y); linhaNova(5) }
if (item.variaveis && Object.keys(item.variaveis).length > 0) {
const resumoVariaveis = Object.entries(item.variaveis).map(([chave, valor]) => `${chave}: ${valor}`).join(' · ')
const linhasVariaveis = doc.splitTextToSize(`Variáveis: ${resumoVariaveis}`, largura - 4)
doc.text(linhasVariaveis, margem + 4, y); linhaNova(5 * linhasVariaveis.length)
}

if (card.tipo_medida === 'final' && (item.largura_baixo_mm || item.largura_meio_mm || item.largura_cima_mm)) {
doc.text(
`Larguras (mm) — baixo: ${item.largura_baixo_mm ?? '-'} | meio: ${item.largura_meio_mm ?? '-'} | cima: ${item.largura_cima_mm ?? '-'}`,
margem + 4, y
)
linhaNova(5)
doc.text(
`Alturas (mm) — direita: ${item.altura_direita_mm ?? '-'} | meio: ${item.altura_meio_mm ?? '-'} | esquerda: ${item.altura_esquerda_mm ?? '-'}`,
margem + 4, y
)
linhaNova(5)
} else {
doc.text(`Medidas: ${item.largura_mm || '-'}mm x ${item.altura_mm || '-'}mm`, margem + 4, y)
linhaNova(5)
}

if (item.preco_unit != null) {
doc.text(
`Produto cadastrado: preço unitário ${formatarMoedaBRL(item.preco_unit)}${item.preco_total != null ? ` — total ${formatarMoedaBRL(item.preco_total)}` : ''}`,
margem + 4, y
)
linhaNova(5)
}

if (item.cor) { doc.text(`Cor: ${item.cor}`, margem + 4, y); linhaNova(5) }
if (item.descricao) {
const linhas = doc.splitTextToSize(`Observação: ${item.descricao}`, largura - 4)
doc.text(linhas, margem + 4, y)
linhaNova(5 * linhas.length)
}
linhaNova(2)
})

linhaNova(2)
doc.setFontSize(12)
doc.setFont('helvetica', 'bold')
doc.text(`Valor total: ${formatarMoedaBRL(card.valor_estimado)}`, margem, y)

return doc.output('blob')
}

export default function Kanban() {
const router = useRouter()
const [colunas, setColunas] = useState<KanbanColuna[]>([])
const [cards, setCards] = useState<OrcamentoRapido[]>([])
const [obrasPorId, setObrasPorId] = useState<Record<string, ObraKanbanLocal>>({})
const [statusLocais, setStatusLocais] = useState<'carregando' | 'pronto' | 'erro'>('carregando')
const [buscandoBairro, setBuscandoBairro] = useState(false)
const [salvandoBairro, setSalvandoBairro] = useState(false)
const [bairroSugerido, setBairroSugerido] = useState<{obraId: string; bairro: string} | null>(null)
const [avisoBairro, setAvisoBairro] = useState('')
const [avisoCompartilhar, setAvisoCompartilhar] = useState('')
const [avisoSalvo, setAvisoSalvo] = useState(false)
const [carregando, setCarregando] = useState(true)
const [cardSelecionado, setCardSelecionado] = useState<OrcamentoRapido | null>(null)
const [editando, setEditando] = useState<OrcamentoRapido | null>(null)
const [historico, setHistorico] = useState<HistoricoItem[]>([])
const [salvando, setSalvando] = useState(false)
const [validandoIA, setValidandoIA] = useState(false)
const [colunaArrastando, setColunaArrastando] = useState<string | null>(null)
const [cardAlvoMesclagem, setCardAlvoMesclagem] = useState<string | null>(null)
const cardArrastadoId = useRef<string | null>(null)
const [mesclandoCards, setMesclandoCards] = useState(false)
const [usuario, setUsuario] = useState<Usuario | null>(null)
const [agora, setAgora] = useState(Date.now())
const [novoAnexoTitulo, setNovoAnexoTitulo] = useState('')
const [enviandoAnexo, setEnviandoAnexo] = useState(false)
const [sessaoAtiva, setSessaoAtiva] = useState(false)
const [vendedorInfo, setVendedorInfo] = useState<Usuario | null>(null)
const [whatsappVendedor, setWhatsappVendedor] = useState('')
const [mensagemVendedor, setMensagemVendedor] = useState('')
const [busca, setBusca] = useState('')
const [resultadosBuscaHistorico, setResultadosBuscaHistorico] = useState<ResultadoBuscaHistoricoKanban[]>([])
const [cardsBuscaHistorico, setCardsBuscaHistorico] = useState<OrcamentoRapido[]>([])
const [buscandoNoHistorico, setBuscandoNoHistorico] = useState(false)
const [erroBuscaHistorico, setErroBuscaHistorico] = useState('')
const [tipoFiltroData, setTipoFiltroData] = useState<'entrada' | 'movimentacao'>('entrada')
const [filtroDataDe, setFiltroDataDe] = useState('')
const [filtroDataAte, setFiltroDataAte] = useState('')
const [filtroTemperatura, setFiltroTemperatura] = useState('')
const [modoHistorico, setModoHistorico] = useState<'atual' | 'mes' | 'periodo' | 'todos'>('atual')
const [mesHistorico, setMesHistorico] = useState(mesLocalAtual)
const [mesDoSistema, setMesDoSistema] = useState(mesLocalAtual)
const [podeRetirarCard, setPodeRetirarCard] = useState(false)
const [podeMesclarCards, setPodeMesclarCards] = useState(false)
const [podeRestaurarCard, setPodeRestaurarCard] = useState(false)
const [podeCorrigirDataVenda, setPodeCorrigirDataVenda] = useState(false)
const [cardCorrigirVenda, setCardCorrigirVenda] = useState<OrcamentoRapido | null>(null)
const [novaDataVenda, setNovaDataVenda] = useState('')
const [motivoDataVenda, setMotivoDataVenda] = useState('')
const [erroDataVenda, setErroDataVenda] = useState('')
const [salvandoDataVenda, setSalvandoDataVenda] = useState(false)
const [retirados, setRetirados] = useState<CardRetiradoKanban[] | null>(null)
const [erroKanban, setErroKanban] = useState('')
const [salvandoRetirada, setSalvandoRetirada] = useState(false)
const cargaId = useRef(0)
// Só a primeira carga troca a tela por "Carregando...". Depois, filtros e datas
// recarregam por baixo, sem sumir com a busca nem fechar o calendário.
const primeiraCarga = useRef(true)
const [atualizando, setAtualizando] = useState(false)

const [corAssistencia, setCorAssistencia] = useState('#8b5cf6')
const [tiposVersao, setTiposVersao] = useState(0)
const [buscandoWVetro, setBuscandoWVetro] = useState(false)
const [sincronizandoWVetro, setSincronizandoWVetro] = useState(false)
const [validandoWVetro, setValidandoWVetro] = useState(false)
const [candidatosWVetro, setCandidatosWVetro] = useState<WVetroCandidatoKanban[]>([])
const [mensagemWVetro, setMensagemWVetro] = useState('')
const [abrirTrocaCliente, setAbrirTrocaCliente] = useState(false)
const [buscaClienteTroca, setBuscaClienteTroca] = useState('')
const [resultadosClienteTroca, setResultadosClienteTroca] = useState<ClienteTrocaOpcao[]>([])
const [previaTrocaCliente, setPreviaTrocaCliente] = useState<PreviaTrocaCliente | null>(null)
const [obraIdTrocaCliente, setObraIdTrocaCliente] = useState('')
const [motivoTrocaCliente, setMotivoTrocaCliente] = useState('')
const [confirmouTrocaCliente, setConfirmouTrocaCliente] = useState(false)
const [carregandoTrocaCliente, setCarregandoTrocaCliente] = useState(false)
const [mensagemTrocaCliente, setMensagemTrocaCliente] = useState('')
const [abrirBuscaNumeroWVetro, setAbrirBuscaNumeroWVetro] = useState(false)
const [numeroDigitadoWVetro, setNumeroDigitadoWVetro] = useState('')
const [previaNumeroWVetro, setPreviaNumeroWVetro] = useState<WVetroPreviaNumeroKanban | null>(null)
const [confirmouNumeroWVetro, setConfirmouNumeroWVetro] = useState(false)
const [confirmouDivergenciaNumeroWVetro, setConfirmouDivergenciaNumeroWVetro] = useState(false)
const [valorVendaWVetroDraft, setValorVendaWVetroDraft] = useState('')
const [motivoValorVendaWVetro, setMotivoValorVendaWVetro] = useState('')
const [conferindoValorVendaWVetro, setConferindoValorVendaWVetro] = useState(false)

useEffect(() => {
usuarioAtual().then(setUsuario)
lerCorAssistencia().then(setCorAssistencia)
listarTipologias().then(list => {
tipoLabels = Object.fromEntries(list.map(tp => [tp.chave, tp.label]))
setTiposVersao(v => v + 1)
})
const t = setInterval(() => {setAgora(Date.now());setMesDoSistema(mesLocalAtual())}, 60000)
return () => clearInterval(t)
}, [])

// Pesquisa independente do mês exibido: evita que cards vendidos em meses anteriores
// desapareçam da busca por nome. Consulta somente leitura; nenhum vínculo é modificado.
useEffect(() => {
  const termo = busca.trim()
  if (termo.length < 2) {
    setResultadosBuscaHistorico([])
    setCardsBuscaHistorico([])
    setBuscandoNoHistorico(false)
    setErroBuscaHistorico('')
    return
  }
  let cancelado = false
  setResultadosBuscaHistorico([])
  setCardsBuscaHistorico([])
  setBuscandoNoHistorico(true)
  setErroBuscaHistorico('')
  const timer = setTimeout(async () => {
    try {
      const encontrados: ResultadoBuscaHistoricoKanban[] = []
      for (let ini = 0; ini < 15000; ini += 750) {
        const { data, error } = await supabase.from('orcamentos')
          .select('id,numero,cliente_nome,coluna_id,modo_entrada,wvetro_fluxo')
          .or('modo_entrada.is.null,modo_entrada.neq.balcao')
          .is('kanban_retirado_em', null)
          .order('created_at', { ascending: false })
          .range(ini, ini + 749)
        if (error) throw error
        if (cancelado) return
        const lote = (data || []) as ResultadoBuscaHistoricoKanban[]
        for (const card of lote) {
          if (card.modo_entrada === 'wvetro_api_vinculado') continue
          const numeroWVetro = card.wvetro_fluxo?.numero || card.wvetro_fluxo?.numero_wvetro
          if (bateBusca(termo, card.cliente_nome, card.numero, numeroWVetro == null ? '' : String(numeroWVetro))) {
            encontrados.push(card)
          }
        }
        if (lote.length < 750 || encontrados.length >= 200) break
      }
      // Os resultados precisam alimentar as colunas, não apenas a lista auxiliar.
      // Carregamos os cards completos somente dos IDs encontrados, preservando RLS.
      const resultados = encontrados.slice(0, 200)
      let completos: OrcamentoRapido[] = []
      if (resultados.length) {
        const { data: cardsEncontrados, error: erroCards } = await supabase.from('orcamentos')
          .select('*').in('id', resultados.map(card => card.id))
        if (erroCards) throw erroCards
        if (cancelado) return
        completos = ((cardsEncontrados || []) as OrcamentoRapido[])
          .filter(card => (card as any).modo_entrada !== 'wvetro_api_vinculado')
      }
      if (!cancelado) {
        setResultadosBuscaHistorico(resultados)
        setCardsBuscaHistorico(completos)
      }
    } catch {
      if (!cancelado) {
        setCardsBuscaHistorico([])
        setErroBuscaHistorico('Não foi possível consultar todos os períodos. Atualize e tente novamente.')
      }
    } finally {
      if (!cancelado) setBuscandoNoHistorico(false)
    }
  }, 350)
  return () => { cancelado = true; clearTimeout(timer) }
}, [busca])

// Recarrega os estágios finalizados somente quando o período muda.
useEffect(() => {
  // Espera a pessoa terminar de escolher a data antes de recarregar.
  const t = setTimeout(() => { void carregar() }, primeiraCarga.current ? 0 : 450)
  return () => clearTimeout(t)
}, [modoHistorico, mesHistorico, mesDoSistema, filtroDataDe, filtroDataAte])
useEffect(() => {
  let ativo = true
  void (async () => {
    try {
      const token = await tokenAtual()
      if (!token) return
      const r = await fetch('/api/kanban/comercial/cards', {headers:{Authorization:`Bearer ${token}`}, cache:'no-store'})
      if (!r.ok) return
      const d = await r.json()
      if (ativo) {setPodeRetirarCard(d.podeRetirar === true);setPodeRestaurarCard(d.podeRestaurar === true);setPodeCorrigirDataVenda(d.podeCorrigirDataVenda === true);setPodeMesclarCards(d.podeMesclar === true)}
    } catch { /* sem permissão validada, ação fica desabilitada */ }
  })()
  return () => {ativo = false}
}, [])

async function consultarRetirados() {
  try {
    const token = await tokenAtual()
    if (!token) throw Error('Sessão inválida.')
    const r = await fetch('/api/kanban/comercial/cards?retirados=1', {headers:{Authorization:`Bearer ${token}`},cache:'no-store'})
    const d = await r.json()
    if (!r.ok) throw Error(d.erro || 'Não foi possível consultar cards retirados.')
    setRetirados(d.retirados || [])
    setErroKanban('')
  } catch (e) {setErroKanban(e instanceof Error ? e.message : 'Falha ao consultar cards retirados.')}
}

async function operarRetirada(id:string, acao:'retirar'|'restaurar', nome:string) {
  const motivo = window.prompt(`${acao === 'retirar' ? 'Retirar' : 'Restaurar'} card de ${nome}?\n\nInforme o motivo obrigatório (mínimo 8 caracteres):`, acao==='retirar'?'Card duplicado: ':'Correção autorizada: ')
  if (motivo === null) return false
  if (motivo.trim().length < 8) {alert('Informe pelo menos 8 caracteres no motivo.');return false}
  if (!window.confirm(`${acao==='retirar'?'Retirar':'Restaurar'} o card de ${nome}?\n\nMotivo: ${motivo.trim()}\nA ação ficará registrada e poderá ser auditada.`)) return false
  setSalvandoRetirada(true)
  try {
    const token = await tokenAtual()
    if (!token) throw Error('Sessão inválida.')
    const r = await fetch('/api/kanban/comercial/cards',{
      method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
      body:JSON.stringify({id,acao,motivo:motivo.trim()})
    })
    const d = await r.json().catch(()=>({}))
    if (!r.ok) throw Error(d.erro || 'Operação não concluída.')
    setErroKanban('')
    return true
  } catch(e) {
    alert(e instanceof Error ? e.message : 'Não foi possível alterar o card.')
    return false
  } finally {setSalvandoRetirada(false)}
}

async function restaurarCardRetirado(card:CardRetiradoKanban) {
  if(!await operarRetirada(card.id,'restaurar',card.cliente_nome||'cliente não identificado'))return
  setRetirados(prev => prev?.filter(c=>c.id!==card.id)||[])
  void carregar()
}

function abrirCorrecaoDataVenda(card: OrcamentoRapido) {
  setCardCorrigirVenda(card)
  setNovaDataVenda(dataVendaCard(card))
  setMotivoDataVenda('')
  setErroDataVenda('')
}

async function confirmarCorrecaoDataVenda() {
  if (!cardCorrigirVenda || salvandoDataVenda) return
  if (!/^\d{4}-\d{2}-\d{2}$/.test(novaDataVenda) || motivoDataVenda.trim().length < 8) {
    setErroDataVenda('Informe uma data válida e o motivo da correção (mínimo de 8 caracteres).')
    return
  }
  setSalvandoDataVenda(true)
  setErroDataVenda('')
  try {
    const token = await tokenAtual()
    if (!token) throw new Error('Sessão expirada. Entre novamente no Atlas.')
    const r = await fetch('/api/kanban/comercial/data-venda', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: cardCorrigirVenda.id,
        data_venda: novaDataVenda,
        data_anterior: dataVendaCard(cardCorrigirVenda),
        motivo: motivoDataVenda.trim(),
      }),
    })
    const resultado = await r.json().catch(() => ({}))
    if (!r.ok || resultado.ok !== true) throw new Error(resultado.error || 'Não foi possível corrigir a data da venda.')
    setCards(prev => prev.map(c => c.id === cardCorrigirVenda.id ? { ...c, data_venda: resultado.data_venda } : c))
    setCardCorrigirVenda(null)
    void carregar()
  } catch (e) {
    setErroDataVenda(e instanceof Error ? e.message : 'A correção não foi salva. Tente novamente.')
  } finally {
    setSalvandoDataVenda(false)
  }
}

async function carregar() {
const idCarga = ++cargaId.current
if (primeiraCarga.current) setCarregando(true)
else setAtualizando(true)
setErroKanban('')
try {
  const cols = await listarColunas()
  if (idCarga !== cargaId.current) return
  const vendidas = cols.filter(c => colunaDeVenda(c)).map(c=>c.id)
  const enviadas = cols.filter(c => colunaDeHistorico(c.nome) && !colunaDeVenda(c)).map(c=>c.id)
  const abertas = cols.filter(c => !colunaDeHistorico(c.nome) && !colunaDeVenda(c)).map(c=>c.id)
  const base = () => supabase.from('orcamentos').select('*')
    .or('modo_entrada.is.null,modo_entrada.neq.balcao')
    .is('kanban_retirado_em',null)
  // Todos os cards de trabalho continuam acessíveis. As etapas finalizadas
  // consultam somente o mês padrão; o histórico mais antigo é carregado sob demanda.
  const consultar = async (colunaIds:string[], criterio:'abertas'|'nulas'|'historico'|'historico_sem_data'|'vendidos') => {
    if (criterio !== 'nulas' && !colunaIds.length) return [] as OrcamentoRapido[]
    const todos:OrcamentoRapido[]=[]
    for (let ini=0;ini<15000;ini+=750) {
      if (idCarga !== cargaId.current) return [] as OrcamentoRapido[]
      let q = base().order('created_at',{ascending:false}).range(ini,ini+749)
      q = criterio === 'nulas' ? q.is('coluna_id',null) : q.in('coluna_id',colunaIds)
      if ((criterio==='historico' || criterio==='historico_sem_data' || criterio==='vendidos') && modoHistorico!=='todos' && modoHistorico!=='periodo') {
        const mes = modoHistorico==='atual'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(mesHistorico)?mesLocalAtual():mesHistorico
        const [ano,m] = mes.split('-').map(Number)
        const proximo = m===12 ? `${ano+1}-01-01` : `${ano}-${String(m+1).padStart(2,'0')}-01`
        const inicio=`${mes}-01T00:00:00-03:00`
        const fim=`${proximo}T00:00:00-03:00`
        // Vendido usa a data comercial corrigida; cards legados mantêm o fallback da movimentação.
        // Enviado ao cliente conserva a regra anterior, sem interferir no fluxo existente.
        if (criterio==='vendidos') {
          q = q.or(`and(data_venda.gte.${mes}-01,data_venda.lt.${proximo}),and(data_venda.is.null,coluna_atualizada_em.gte.${inicio},coluna_atualizada_em.lt.${fim}),and(data_venda.is.null,coluna_atualizada_em.is.null,created_at.gte.${inicio},created_at.lt.${fim})`)
        } else {
          q = criterio==='historico_sem_data'
            ? q.is('coluna_atualizada_em',null).gte('created_at',inicio).lt('created_at',fim)
            : q.gte('coluna_atualizada_em',inicio).lt('coluna_atualizada_em',fim)
        }
      }
      if ((criterio==='historico' || criterio==='historico_sem_data' || criterio==='vendidos') && modoHistorico==='periodo') {
        if (criterio==='vendidos') {
          if (filtroDataDe || filtroDataAte) {
            const de=filtroDataDe || '1900-01-01'
            const ate=filtroDataAte || '9999-12-31'
            q=q.or(`and(data_venda.gte.${de},data_venda.lte.${ate}),and(data_venda.is.null,coluna_atualizada_em.gte.${de}T00:00:00-03:00,coluna_atualizada_em.lte.${ate}T23:59:59.999-03:00),and(data_venda.is.null,coluna_atualizada_em.is.null,created_at.gte.${de}T00:00:00-03:00,created_at.lte.${ate}T23:59:59.999-03:00)`)
          }
        } else {
          if (criterio==='historico_sem_data') q = q.is('coluna_atualizada_em',null)
          const campo = criterio==='historico_sem_data'?'created_at':'coluna_atualizada_em'
          if (filtroDataDe) q = q.gte(campo,`${filtroDataDe}T00:00:00-03:00`)
          if (filtroDataAte) q = q.lte(campo,`${filtroDataAte}T23:59:59.999-03:00`)
        }
      }
      const {data,error} = await q
      if (idCarga !== cargaId.current) return [] as OrcamentoRapido[]
      if (error) throw error
      todos.push(...((data || []) as OrcamentoRapido[]))
      if ((data || []).length < 750) break
    }
    return todos
  }
  const [ativas,nulas,terminadas,terminadasSemData,vendas] = await Promise.all([
    consultar(abertas,'abertas'),
    consultar([], 'nulas'),
    consultar(enviadas,'historico'),
    modoHistorico==='todos' ? Promise.resolve([] as OrcamentoRapido[]) : consultar(enviadas,'historico_sem_data'),
    consultar(vendidas,'vendidos'),
  ])
  if (idCarga !== cargaId.current) return
  let lista = [...ativas,...nulas,...terminadas,...terminadasSemData,...vendas].filter(c => (c as any).modo_entrada !== 'wvetro_api_vinculado')
  const idAlvo = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('orcamento') : null
  if (idAlvo && !lista.some(c=>c.id===idAlvo)) {
    const {data:direto} = await base().eq('id',idAlvo).maybeSingle()
    if(direto) lista=[direto as OrcamentoRapido,...lista]
  }
  if (idCarga !== cargaId.current) return
  setColunas(cols)
  setCards(lista)
  setStatusLocais('carregando')
  const idsObras = [...new Set(lista.map(c=>c.obra_id).filter((id):id is string=>!!id))]
  if (idsObras.length) {
    void (async () => {
      const mapa:Record<string,ObraKanbanLocal>={}
      for(let ini=0;ini<idsObras.length;ini+=80) {
        const {data,error}=await supabase.from('obras')
          .select('id,nome,endereco,numero_endereco,bairro,cidade,uf,cep,observacoes')
          .in('id',idsObras.slice(ini,ini+80))
        if(error) {if(idCarga===cargaId.current)setStatusLocais('erro');return}
        for(const obra of (data||[]) as ObraKanbanLocal[])mapa[obra.id]=obra
      }
      if(idCarga===cargaId.current){setObrasPorId(mapa);setStatusLocais('pronto')}
    })()
  } else {setObrasPorId({});setStatusLocais('pronto')}
  if(idAlvo){const alvo=lista.find(c=>c.id===idAlvo);if(alvo)abrirCard(alvo)}
} catch(e) {
  if(idCarga===cargaId.current)setErroKanban('Não foi possível carregar os cards. Nada foi alterado. Atualize para tentar novamente.')
  console.error('[kanban mensal carregar]',e)
} finally {if(idCarga===cargaId.current){setCarregando(false);setAtualizando(false);primeiraCarga.current=false}}
}

async function abrirResultadoBuscaHistorico(id: string) {
  try {
    const { data, error } = await supabase.from('orcamentos').select('*').eq('id', id).maybeSingle()
    if (error || !data) throw error || new Error('Orçamento não encontrado.')
    await abrirCard(data as OrcamentoRapido)
  } catch {
    setErroBuscaHistorico('Não foi possível abrir este orçamento. Atualize e tente novamente.')
  }
}

function passaFiltro(c: OrcamentoRapido): boolean {
if (busca.trim()) {
const bate = bateBusca(
  busca,
  c.cliente_nome,
  c.numero,
  (c as any).wvetro_fluxo?.numero,
  (c as any).wvetro_fluxo?.numero_wvetro,
  c.cidade,
  c.arquiteto_nome,
  c.criado_por_nome,
  c.cliente_whatsapp,
  tipoLabels[c.tipo_esquadria] || c.tipo_esquadria || ''
)
if (!bate) return false
}
if (filtroDataDe || filtroDataAte) {
const colunaDoCard = colunas.find(col=>col.id===c.coluna_id)
const referenciarMovimentacao = modoHistorico==='periodo' && !!colunaDoCard && colunaDeHistorico(colunaDoCard.nome)
const referencia = referenciarMovimentacao || tipoFiltroData !== 'entrada'
? (c.coluna_atualizada_em || c.created_at)
: (c.kanban_entrada_em || c.created_at)
const dataCard = referenciarMovimentacao && colunaDoCard && colunaDeVenda(colunaDoCard)
  ? dataVendaCard(c) : dataLocalYmd(referencia)
if (!dataCard) return false
if (filtroDataDe && dataCard < filtroDataDe) return false
if (filtroDataAte && dataCard > filtroDataAte) return false
}
if (filtroTemperatura && c.temperatura !== filtroTemperatura) return false
return true
}

const temperaturaInfo: Record<string, { emoji: string; label: string; texto: string; fundo: string; borda: string }> = {
quente: { emoji: '🔥', label: 'Quente', texto: 'text-red-600', fundo: 'bg-red-50', borda: 'border-red-500' },
morno: { emoji: '🌤️', label: 'Morno', texto: 'text-amber-600', fundo: 'bg-amber-50', borda: 'border-amber-500' },
frio: { emoji: '❄️', label: 'Frio', texto: 'text-blue-600', fundo: 'bg-blue-50', borda: 'border-blue-500' },
}

function cardsDaColuna(colunaId: string, index: number) {
const coluna = colunas.find(c => c.id===colunaId)
const buscaEmTodosOsMeses = busca.trim().length >= 2
// Mantém os cards já carregados e inclui os históricos encontrados, sem duplicá-los.
const cardsExibidos = buscaEmTodosOsMeses
  ? [...cards, ...cardsBuscaHistorico.filter(c => !cards.some(atual => atual.id === c.id))]
  : cards
return cardsExibidos
.filter(c => (c.coluna_id || colunas[0]?.id) === colunaId || (!c.coluna_id && index === 0))
.filter(c => {
  if (buscaEmTodosOsMeses || !coluna || (!colunaDeHistorico(coluna.nome) && !colunaDeVenda(coluna)) || modoHistorico==='todos' || modoHistorico==='periodo') return true
  const referencia = colunaDeVenda(coluna)
    ? dataVendaCard(c) : dataLocalYmd(c.coluna_atualizada_em || c.created_at)
  const mes = modoHistorico==='atual' || !mesHistorico ? mesLocalAtual() : mesHistorico
  return colunaDeVenda(coluna) ? vendaPertenceAoMes(c, mes) : !!referencia && referencia.startsWith(mes)
})
.filter(passaFiltro)
}

function estiloCard(card: OrcamentoRapido, coluna: KanbanColuna | undefined): { fundo: string; texto: string; alerta: boolean } | null {
if (card.eh_assistencia) {
return { fundo: corAssistencia, texto: corTextoParaFundo(corAssistencia), alerta: false }
}
if (!coluna) return null
const base = card.coluna_atualizada_em || card.created_at
if (base) {
const horas = (agora - new Date(base).getTime()) / 3600000
if (coluna.sla_vermelho_horas != null && horas >= coluna.sla_vermelho_horas) {
const cor = coluna.sla_vermelho_cor || '#ef4444'
return { fundo: cor, texto: corTextoParaFundo(cor), alerta: true }
}
if (coluna.sla_amarelo_horas != null && horas >= coluna.sla_amarelo_horas) {
const cor = coluna.sla_amarelo_cor || '#f59e0b'
return { fundo: cor, texto: corTextoParaFundo(cor), alerta: true }
}
}
if (coluna.cor_cards) {
return { fundo: coluna.cor_cards, texto: corTextoParaFundo(coluna.cor_cards), alerta: false }
}
return null
}


const normalizarNomeMesclagem = (valor: string) => valor.normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toUpperCase()

// Unir exige intenção clara: card sobre card na MESMA coluna e do mesmo cliente.
// Para mover a outra etapa, inclusive sobre um card, o drop deve chegar à coluna.
function podeReceberMesclagem(origem: OrcamentoRapido | undefined, destino: OrcamentoRapido): boolean {
  if (!origem || origem.id === destino.id || origem.eh_assistencia || destino.eh_assistencia) return false
  if ((origem.coluna_id || colunas[0]?.id) !== (destino.coluna_id || colunas[0]?.id)) return false
  if (origem.cliente_id && destino.cliente_id) return origem.cliente_id === destino.cliente_id
  const nome = normalizarNomeMesclagem(origem.cliente_nome || '')
  return nome.length >= 3 && nome === normalizarNomeMesclagem(destino.cliente_nome || '')
}

async function handleDropSobreCard(e: React.DragEvent, destino: OrcamentoRapido) {
  e.preventDefault()
  e.stopPropagation()
  setCardAlvoMesclagem(null)
  setColunaArrastando(null)
  const origemId = e.dataTransfer.getData('text/plain')
  if (!origemId || origemId === destino.id || mesclandoCards) return
  const origem = cards.find(card => card.id === origemId)
  if (!origem) return
  if (!podeMesclarCards) {
    window.alert('Seu usuário não possui permissão de edição comercial para unir cards. O card não foi movido.')
    return
  }
  if (origem.eh_assistencia || destino.eh_assistencia) {
    window.alert('Cards de assistência não podem ser incorporados a orçamentos.')
    return
  }
  const mesmoCadastro = Boolean(origem.cliente_id && destino.cliente_id && origem.cliente_id === destino.cliente_id)
  if (!mesmoCadastro && normalizarNomeMesclagem(origem.cliente_nome) !== normalizarNomeMesclagem(destino.cliente_nome)) {
    window.alert('Os cards têm nomes ou cadastros diferentes. Confira o cliente antes de unir. Nada foi alterado.')
    return
  }
  if (origem.cliente_id && destino.cliente_id && origem.cliente_id !== destino.cliente_id) {
    window.alert('Os cards pertencem a cadastros diferentes. Nenhuma informação foi transferida.')
    return
  }
  const confirmar = window.confirm(
    'Deseja copiar todas as informações de "' + origem.cliente_nome +
    '" para o card "' + destino.cliente_nome + '" que está por baixo?\n\n' +
    'Todos os dados, fotos, medidas, mensagens, anexos, observações e histórico serão incorporados, inclusive de cards já reunidos. ' +
    'O card de destino (incluindo seu W.Vetro, valores e etapa atual) será mantido.\n\n' +
    'O card arrastado ficará arquivado, sem ser excluído. Deseja continuar?'
  )
  if (!confirmar) return
  setMesclandoCards(true)
  try {
    const token = await tokenAtual()
    if (!token) throw new Error('Sessão expirada. Entre novamente.')
    const resposta = await fetch('/api/kanban/comercial/mesclar-cards', {
      method: 'POST', headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
      }, body: JSON.stringify({ origemId, destinoId: destino.id, confirmou: true }),
    })
    const dados = await resposta.json().catch(() => ({}))
    if (!resposta.ok) throw new Error(dados.error || 'Não foi possível unir os cards.')
    setCards(atuais => atuais.filter(c => c.id !== origemId).map(c =>
      c.id === destino.id && dados.orcamento ? dados.orcamento as OrcamentoRapido : c))
    setCardsBuscaHistorico(atuais => atuais.filter(c => c.id !== origemId).map(c =>
      c.id === destino.id && dados.orcamento ? dados.orcamento as OrcamentoRapido : c))
    if (cardSelecionado?.id === origemId) {
      setCardSelecionado(null)
      setEditando(null)
    }
    window.alert(dados.aviso || 'Cards reunidos com sucesso. O original foi preservado no histórico.')
  } catch (erro) {
    window.alert(erro instanceof Error ? erro.message : 'A união falhou. Confira os cards antes de tentar novamente.')
  } finally {
    setMesclandoCards(false)
  }
}

async function handleDrop(e: React.DragEvent, colunaId: string) {
e.preventDefault()
setColunaArrastando(null)
const cardId = e.dataTransfer.getData('text/plain')
if (!cardId) return
const card = cards.find(c => c.id === cardId)
if (card?.eh_assistencia) return
const colunaAnterior = colunas.find(c => c.id === (card?.coluna_id || colunas[0]?.id))
const colunaNova = colunas.find(c => c.id === colunaId)
if (!card || !colunaNova || colunaAnterior?.id===colunaNova.id) return
// A posição operacional no Kanban é independente da conferência W.Vetro.
// Cards pendentes podem mudar de coluna; a validação segue pendente no próprio card.
if (!confirmarMovimentoKanban({card:card.cliente_nome||'Orçamento',origem:colunaAnterior?.nome||'Etapa anterior',destino:colunaNova.nome,retrocesso:colunas.findIndex(c=>c.id===colunaNova.id)<colunas.findIndex(c=>c.id===colunaAnterior?.id),aviso:'Automações anteriores precisam de revisão quando retornar de etapa.'})) return
// Vendido tem confirmação e automações próprias. Não simular a venda antes da RPC oficial.
if (colunaDeVenda(colunaNova)) {
  const redirecionou = await moverCard(cardId, colunaId, undefined, undefined, false)
  if (!redirecionou) alert('Não foi possível abrir a confirmação da venda. O card não foi movido.')
  return
}
let motivoAndamento = ''
if (ehEmAndamento(colunaNova.nome)) {
  const resposta = window.prompt('Por que o orçamento está em andamento? Informe o que falta (mínimo 8 caracteres):', card.kanban_motivo_andamento || (ehOrcamentoWVetro(card) ? 'Aguardando validação do W.Vetro.' : ''))
  if (!resposta || resposta.trim().length < 8) {
    alert('O motivo é obrigatório para a coluna Em andamento. O card não foi movido.')
    return
  }
  motivoAndamento = resposta.trim()
}
const agoraIso = new Date().toISOString()
const cardsAntesDoArrasto = cards
setCards(prev => prev.map(c => (c.id === cardId ? {
  ...c, coluna_id: colunaId, coluna_atualizada_em: agoraIso,
  ...(motivoAndamento ? { kanban_motivo_andamento: motivoAndamento } : {})
} : c)))
let decisoesAutomacao: Record<string, 'substituir' | 'duplicar'> | undefined
  const duplicatasSetor = await verificarDuplicatasAutomacaoSetor(colunaId, cardId)
  if (duplicatasSetor.length > 0) {
    decisoesAutomacao = {}
    for (const d of duplicatasSetor) {
      const substituir = window.confirm(`Já existe um card deste orçamento no setor "${d.setorNome}".\n\nOK = substituir o card existente\nCancelar = criar um novo card`)
      decisoesAutomacao[d.setorId] = substituir ? 'substituir' : 'duplicar'
    }
  }
  const movido = await moverCard(cardId, colunaId, decisoesAutomacao, motivoAndamento, false)
  if (!movido) {
    setCards(cardsAntesDoArrasto)
    alert('Não foi possível mover este card. A etapa anterior foi restaurada.')
    return
  }
if (colunaAnterior?.id !== colunaNova?.id) {
registrarHistorico(cardId, usuario, 'Moveu no painel', `${colunaAnterior?.nome || '—'} → ${colunaNova?.nome || '—'}${motivoAndamento ? ' · Motivo: ' + motivoAndamento : ''}`)
}
}

function abrirCardOuAssistencia(card: OrcamentoRapido) {
if (card.eh_assistencia) {
router.push('/assistencias')
return
}
abrirCard(card)
}

async function novaColuna() {
const nome = window.prompt('Nome da nova coluna:')
if (!nome || !nome.trim()) return
const col = await criarColuna(nome.trim())
if (col) setColunas(prev => [...prev, col])
}

async function editarColuna(col: KanbanColuna) {
const novoNome = window.prompt('Renomear coluna:', col.nome)
if (!novoNome || !novoNome.trim() || novoNome === col.nome) return
const ok = await renomearColuna(col.id, novoNome.trim())
if (ok) setColunas(prev => prev.map(c => (c.id === col.id ? { ...c, nome: novoNome.trim() } : c)))
}

async function apagarColuna(col: KanbanColuna) {
if (colunas.length <= 1) {
alert('Precisa ter pelo menos uma coluna.')
return
}
const outras = colunas.filter(c => c.id !== col.id)
const destino = outras[0]
const qtd = cards.filter(c => (c.coluna_id || colunas[0]?.id) === col.id).length
const msg = qtd > 0
? `Essa coluna tem ${qtd} card(s). Eles vão pra coluna "${destino.nome}". Apagar mesmo assim?`
: `Apagar a coluna "${col.nome}"?`
if (!window.confirm(msg)) return

const ok = await excluirColuna(col.id, destino.id)
if (ok) {
setColunas(prev => prev.filter(c => c.id !== col.id))
setCards(prev => prev.map(c => (c.coluna_id === col.id ? { ...c, coluna_id: destino.id } : c)))
}
}

// Envia a rota da obra (ex.: para o instalador). No celular abre o menu de
// compartilhar do aparelho (WhatsApp, SMS...); no computador abre o WhatsApp Web
// e também copia a mensagem. Não altera nenhum dado.
async function compartilharLocalizacaoObra(obra: ObraKanbanLocal, cliente: string) {
  const endereco = obra.endereco ? enderecoCompletoObra(obra) : null
  const link = linkRotaObra({ coordenadas: localizacaoRegistradaNaObra(obra.observacoes), endereco })
  if (!link) return
  const texto = mensagemCompartilharLocalizacao({ obra: obra.nome, cliente, endereco, link })
  await enviarLocalizacao(texto, `Localização da obra ${obra.nome || ''}`.trim())
}

async function enviarLocalizacao(texto: string, titulo: string) {
  setAvisoCompartilhar('')
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: titulo, text: texto })
      return
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') return
    }
  }
  let copiado = false
  try { await navigator.clipboard.writeText(texto); copiado = true } catch {}
  window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, '_blank', 'noopener,noreferrer')
  setAvisoCompartilhar(copiado ? 'Localização copiada. Abrimos o WhatsApp para você escolher o contato.' : 'Abrimos o WhatsApp para você escolher o contato.')
}

const cepDaObra = (o: ObraKanbanLocal) => decomporEnderecoObra(o.endereco, o.numero_endereco, o.cep).cep
// Primeiro o CEP que a pessoa escolheu; o GPS só entra quando o CEP não traz bairro.
// Somente consulta sob demanda; a decisão de salvar o bairro é do usuário.
async function sugerirBairro(obra: ObraKanbanLocal) {
const coordenadas = localizacaoRegistradaNaObra(obra.observacoes)
const cep = cepDaObra(obra)
if ((!coordenadas && !cep) || buscandoBairro || salvandoBairro || obra.bairro?.trim()) return
setBuscandoBairro(true)
setBairroSugerido(null)
setAvisoBairro('')
try {
  const doCep = cep ? (await consultarCep(cep)).bairro.trim() : ''
  if (doCep) { setBairroSugerido({obraId:obra.id,bairro:doCep});return }
  if (!coordenadas) { setAvisoBairro('O CEP desta obra não informa o bairro. Preencha no cadastro da obra.');return }
  const [lat, lon] = coordenadas.split(',')
  const resp = await fetchAutenticado(`/api/geocodificacao/reversa?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`, {cache:'no-store'})
  const dados = await resp.json() as {bairro?:string;error?:string}
  if (!resp.ok) throw new Error(dados.error || 'Falha na busca do bairro.')
  const bairro = dados.bairro?.trim() || ''
  if (!bairro) { setAvisoBairro('Nem o CEP nem o mapa informam o bairro deste ponto. Preencha manualmente no cadastro da obra.');return }
  setBairroSugerido({obraId:obra.id,bairro})
} catch (e) { setAvisoBairro(e instanceof Error ? e.message : 'Não foi possível consultar o mapa.') }
finally { setBuscandoBairro(false) }
}

async function confirmarBairroDaObra(obra: ObraKanbanLocal) {
const bairro = bairroSugerido?.obraId===obra.id ? bairroSugerido.bairro.trim() : ''
if (!bairro || salvandoBairro || !cardSelecionado?.cliente_id) return
setSalvandoBairro(true)
setAvisoBairro('')
try {
  // Compare-and-set: não substitui um bairro salvo por outra pessoa.
  const {data,error}=await supabase.from('obras').update({bairro})
    .eq('id',obra.id).eq('cliente_id',cardSelecionado.cliente_id).is('bairro',null)
    .select('id,bairro').maybeSingle()
  if (error) throw error
  if (!data) {setAvisoBairro('O bairro foi alterado em outra sessão. Reabra o orçamento para conferir.');return}
  setObrasPorId(prev=>({...prev,[obra.id]:{...obra,bairro:data.bairro}}))
  setBairroSugerido(null)
  setAvisoBairro('Bairro salvo na obra. Orçamentos vinculados usarão este cadastro.')
} catch(e) {setAvisoBairro(e instanceof Error ? e.message : 'Não foi possível salvar o bairro.')}
finally {setSalvandoBairro(false)}
}

// Mesmo ajuste de fotos e anexos feito ao abrir: sem isso, um card sem mudança nenhuma pareceria alterado.
function prepararEdicao(card: OrcamentoRapido): OrcamentoRapido {
const itensComFoto = card.itens ? card.itens.map(it => {
const fotosExistentes = [
...(it.foto_urls || []),
it.foto_url,
it.foto_larguras_url,
it.foto_alturas_url,
].filter(Boolean) as string[]
const fotosUnicas = Array.from(new Set(fotosExistentes))
return {
...it,
foto_url: it.foto_url || fotosUnicas[0] || null,
foto_urls: fotosUnicas,
}
}) : []
return { ...card, itens: itensComFoto, anexos: normalizarVersoesLegadas(card.anexos) }
}

async function abrirCard(card: OrcamentoRapido) {
setAvisoSalvo(false)
const agoraIso = new Date().toISOString()
let cardAberto = card
if(ehOrcamentoWVetro(card)){
const {data,error}=await supabase.from('orcamentos').select('*').eq('id',card.id).maybeSingle()
if(error||!data){window.alert('Não foi possível atualizar o status das validações. Reabra o card.');return}
cardAberto=data as OrcamentoRapido
setCards(prev=>prev.map(c=>c.id===card.id?cardAberto:c))
}

if (!cardAberto.orcamento_finalizado_em && !cardAberto.orcamento_iniciado_em) {
const { error } = await supabase
.from('orcamentos')
.update({ orcamento_iniciado_em: agoraIso })
.eq('id', card.id)

if (!error) {
cardAberto = { ...cardAberto, orcamento_iniciado_em: agoraIso }
setCards(prev => prev.map(c => (c.id === card.id ? cardAberto : c)))
}
}

const usuarioSessao = usuario || await usuarioAtual()
if (!usuario && usuarioSessao) setUsuario(usuarioSessao)

setCardSelecionado(cardAberto)
setBairroSugerido(null)
setAvisoBairro('')
setEditando(prepararEdicao(cardAberto))
setValorVendaWVetroDraft(cardAberto.valor_estimado == null ? '' : formatarMoedaBRL(cardAberto.valor_estimado))
setMotivoValorVendaWVetro('')
setNovoAnexoTitulo('')
setSessaoAtiva(!cardAberto.orcamento_finalizado_em)
setVendedorInfo(null)
setWhatsappVendedor('')
setMensagemVendedor(mensagemPadraoVendedor(cardAberto))
setCandidatosWVetro([])
setMensagemWVetro('')
setAbrirTrocaCliente(false)
setBuscaClienteTroca('')
setResultadosClienteTroca([])
setPreviaTrocaCliente(null)
setObraIdTrocaCliente('')
setMotivoTrocaCliente('')
setConfirmouTrocaCliente(false)
setMensagemTrocaCliente('')
setAbrirBuscaNumeroWVetro(false)
setNumeroDigitadoWVetro('')
setPreviaNumeroWVetro(null)
setConfirmouNumeroWVetro(false)
setConfirmouDivergenciaNumeroWVetro(false)

await registrarHistorico(
cardAberto.id,
usuarioSessao,
cardAberto.orcamento_finalizado_em ? 'Abriu o orçamento finalizado' : 'Abriu o orçamento'
)
setHistorico(await listarHistorico(cardAberto.id))

if (cardAberto.criado_por_id) {
supabase
.from('usuarios')
.select('*')
.eq('id', cardAberto.criado_por_id)
.maybeSingle()
.then(({ data }) => {
if (data) {
const v = data as Usuario
setVendedorInfo(v)
setWhatsappVendedor(v.whatsapp || '')
}
})
}
}

function atualizarCampo(campo: keyof OrcamentoRapido, valor: any) {
setEditando(prev => (prev ? { ...prev, [campo]: valor } : prev))
}

function atualizarItemEdit(id: string, campo: keyof ItemEsquadria, valor: any) {
setEditando(prev =>
prev ? { ...prev, itens: (prev.itens || []).map(it => (it.id === id ? { ...it, [campo]: valor } : it)) } : prev
)
}

function adicionarItemEdit() {
setEditando(prev => (prev ? { ...prev, itens: [...(prev.itens || []), novoItemEdit()] } : prev))
}

function removerItemEdit(id: string) {
setEditando(prev => (prev ? { ...prev, itens: (prev.itens || []).filter(it => it.id !== id) } : prev))
}

async function adicionarFotosItem(id: string, files: FileList | null) {
const arquivos = Array.from(files || [])
if (arquivos.length === 0) return
const urls = (await Promise.all(arquivos.map(file => uploadFoto(file)))).filter(Boolean) as string[]
if (urls.length === 0) return
setEditando(prev =>
prev ? {
...prev,
itens: (prev.itens || []).map(it => {
if (it.id !== id) return it
const todas = Array.from(new Set([...fotosGeraisDoItem(it), ...urls]))
return { ...it, foto_url: todas[0] || it.foto_url || null, foto_urls: todas }
}),
} : prev
)
}

async function iniciarOrcamento() {
if (!cardSelecionado) return
const agoraIso = new Date().toISOString()
const { error } = await supabase
.from('orcamentos')
.update({ orcamento_iniciado_em: agoraIso })
.eq('id', cardSelecionado.id)
if (!error) {
setEditando(prev => (prev ? { ...prev, orcamento_iniciado_em: agoraIso } : prev))
setCardSelecionado(prev => (prev ? { ...prev, orcamento_iniciado_em: agoraIso } : prev))
setCards(prev => prev.map(c => (c.id === cardSelecionado.id ? { ...c, orcamento_iniciado_em: agoraIso } : c)))
setSessaoAtiva(true)
await registrarHistorico(cardSelecionado.id, usuario, 'Iniciou o orçamento')
}
}

// Do pedido para o orçamento técnico. Mudança não salva no card não pode se perder no caminho.
async function abrirSobMedida() {
if (!cardSelecionado || !editando) return
// O resumo devolve texto mesmo sem mudança; por isso o aviso aparecia sempre.
const aoAbrir = prepararEdicao(cardSelecionado)
const mudou = resumoMudancas(aoAbrir, editando) !== 'Salvou sem mudanças' || JSON.stringify(aoAbrir.itens) !== JSON.stringify(editando.itens)
if (mudou && !window.confirm('Este card tem mudanças que não foram salvas. Quer sair e perder essas mudanças?')) return
await registrarHistorico(cardSelecionado.id, usuario, 'Abriu o orçamento sob medida').catch(() => {})
window.location.assign(`/orcamento/${cardSelecionado.id}/sob-medida`)
}

async function retornarOrcamento() {
if (!cardSelecionado) return
setSessaoAtiva(true)
await registrarHistorico(cardSelecionado.id, usuario, 'Retomou o orçamento')
listarHistorico(cardSelecionado.id).then(setHistorico)
}

async function apiWVetroKanban(
acao: 'buscar' | 'vincular' | 'validar_importacao' | 'corrigir_importacao' | 'consultar_numero' | 'vincular_numero',
numeroWvetro?: string,
correcao?: OrcamentoRapido | null,
dadosExtras?: Record<string, unknown>,
) {
const token = await tokenAtual()
if (!token) throw new Error('Sessão expirada. Entre novamente no Atlas.')
if (!cardSelecionado) throw new Error('Abra um orçamento antes de sincronizar.')
const resp = await fetch('/api/integracoes/wvetro/orcamentos/kanban', {
method: 'POST',
headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
body: JSON.stringify({ acao, cardId: cardSelecionado.id, numeroWvetro, correcao, ...dadosExtras }),
})
const json = await resp.json().catch(() => ({}))
if (!resp.ok) throw new Error(json?.error || 'Falha ao consultar o W.Vetro.')
return json
}

async function vincularWVetroCard(numeroWvetro: string) {
if (!cardSelecionado || sincronizandoWVetro) return
setSincronizandoWVetro(true)
setMensagemWVetro('')
try {
const json = await apiWVetroKanban('vincular', numeroWvetro)
const atualizado = json.orcamento as OrcamentoRapido
if (atualizado?.id) {
const exibicao = { ...atualizado, anexos: normalizarVersoesLegadas(atualizado.anexos) }
setEditando(exibicao)
setCardSelecionado(exibicao)
setCards(prev => prev.filter(c => c.id !== json.ocultadoId).map(c => c.id === exibicao.id ? exibicao : c))
setHistorico(await listarHistorico(exibicao.id))
}
setCandidatosWVetro([])
setMensagemWVetro([json.mensagem || `Orçamento W.Vetro #${numeroWvetro} sincronizado.`, json.avisoAnexo].filter(Boolean).join(' '))
} catch (e) {
setMensagemWVetro(e instanceof Error ? e.message : 'Falha ao sincronizar o W.Vetro.')
} finally {
setSincronizandoWVetro(false)
}
}

async function conferirItemWVetro(itemId:string,modo:'correto'|'corrigir'):Promise<boolean> {
if(!cardSelecionado||!editando||validandoWVetro)return false
const original=cardSelecionado.itens?.find(i=>i.id===itemId)
const item=editando.itens?.find(i=>i.id===itemId)
if(!original||!item)return false
setValidandoWVetro(true);setMensagemWVetro('')
try {
const token=await tokenAtual()
if(!token)throw new Error('Sessão expirada.')
const diffs=diferencasItemWVetro(original,item)
const r=await fetch('/api/integracoes/wvetro/orcamentos/kanban',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({
acao:modo==='correto'?'validar_item_importacao':'corrigir_item_importacao',
cardId:cardSelecionado.id,itemId,original:snapshotItemWVetro(original),
correcao:modo==='corrigir'?Object.fromEntries(Object.entries(diffs).map(([c,v])=>[c,v.depois])):undefined
})})
const d=await r.json();if(!r.ok)throw new Error(d.error||'Não foi possível conferir a esquadria.')
const atualizado=d.orcamento as OrcamentoRapido
const gravado=atualizado?.itens?.find(i=>i.id===itemId)
if(!gravado||statusItemWVetro(gravado,fluxoWVetro(atualizado))==='pendente')throw new Error('A gravação desta esquadria não foi confirmada no banco.')
setCardSelecionado(atualizado)
setCards(prev=>prev.map(c=>c.id===atualizado.id?atualizado:c))
// Preservar os rascunhos de todas as demais esquadrias e os campos gerais.
setEditando(prev=>prev?{...prev,wvetro_fluxo:fluxoWVetro(atualizado),itens:(prev.itens||[]).map(i=>i.id===itemId?atualizado.itens!.find(s=>s.id===itemId)!:i)}:prev)
setMensagemWVetro(d.mensagem)
setHistorico(await listarHistorico(atualizado.id))
return true
}catch(e){
const motivo=e instanceof Error?e.message:'Não foi possível conferir a esquadria.'
setMensagemWVetro(motivo)
window.alert('A validação desta esquadria NÃO foi salva. Confira o erro antes de continuar: '+motivo)
return false
}
finally{setValidandoWVetro(false)}
}

async function conferirValorVendaWVetro(modo: 'validar'|'corrigir') {
if (!cardSelecionado || conferindoValorVendaWVetro || validandoWVetro || sincronizandoWVetro) return
const digitos = valorVendaWVetroDraft.replace(/\D/g, '')
const valorCorrigido = digitos ? Number(digitos) / 100 : null
const atual = cardSelecionado.valor_estimado == null ? null : Number(cardSelecionado.valor_estimado)
if (modo === 'corrigir' && (valorCorrigido === null || centavosVendaWVetro(valorCorrigido) === null)) {
setMensagemWVetro('Informe um valor de venda válido, maior que zero.')
return
}
if (modo === 'validar' && (centavosVendaWVetro(atual) === null ||
    centavosVendaWVetro(valorCorrigido) !== centavosVendaWVetro(atual))) {
setMensagemWVetro('O campo de valor está diferente do Atlas ou não foi preenchido. Use Corrigir valor de venda.')
return
}
if (modo === 'corrigir' && motivoValorVendaWVetro.trim().length < 5) {
setMensagemWVetro('Explique o motivo da alteração do valor de venda.')
return
}
setConferindoValorVendaWVetro(true);setMensagemWVetro('')
try {
const token = await tokenAtual()
if (!token) throw new Error('Sessão expirada.')
const resp = await fetch('/api/integracoes/wvetro/orcamentos/kanban',{
method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
body:JSON.stringify({
acao:'conferir_valor_venda_importacao',cardId:cardSelecionado.id,modo,
atualizadoEm:(cardSelecionado as any).updated_at??null,valorAnterior:atual,
...(modo==='corrigir'?{valorCorrigido,justificativa:motivoValorVendaWVetro.trim()}:{}),
}),
})
const dados = await resp.json().catch(()=>({}))
if (!resp.ok) throw new Error(dados.error||'Falha ao conferir o valor de venda.')
const atualizado = dados.orcamento as OrcamentoRapido
if (!atualizado?.id || !fluxoWVetro(atualizado).valor_venda_conferencia?.conferido_em) {
throw new Error('A gravação do valor não foi confirmada no banco.')
}
setCardSelecionado(atualizado)
setCards(prev=>prev.map(o=>o.id===atualizado.id?atualizado:o))
setEditando(prev=>prev?{
...prev,valor_estimado:atualizado.valor_estimado,updated_at:(atualizado as any).updated_at,
wvetro_fluxo:fluxoWVetro(atualizado),
}:prev)
setValorVendaWVetroDraft(atualizado.valor_estimado==null?'':formatarMoedaBRL(atualizado.valor_estimado))
setMotivoValorVendaWVetro('')
setMensagemWVetro(dados.mensagem||'Valor conferido.')
setHistorico(await listarHistorico(atualizado.id))
} catch(e) {
setMensagemWVetro(e instanceof Error?e.message:'Falha ao conferir o preço.')
} finally {setConferindoValorVendaWVetro(false)}
}

function restaurarItemWVetro(itemId:string) {
const original=cardSelecionado?.itens?.find(i=>i.id===itemId)
if(!original)return
setEditando(prev=>prev?{...prev,itens:(prev.itens||[]).map(i=>i.id===itemId?{...original}:i)}:prev)
}

function atualizarTipoWVetro(itemId:string,tipo:string,texto:string|null) {
setEditando(prev=>prev?{...prev,itens:(prev.itens||[]).map(i=>i.id===itemId?{...i,tipo_esquadria:tipo as TipoEsquadria,tipo_outro_texto:texto}:i)}:prev)
}

async function validarImportacaoWVetro(modo: 'correto' | 'corrigir') {
if (!cardSelecionado || !editando || validandoWVetro) return
setValidandoWVetro(true)
setMensagemWVetro('')
try {
const json = await apiWVetroKanban(
modo === 'corrigir' ? 'corrigir_importacao' : 'validar_importacao',
undefined,
modo === 'corrigir' ? editando : null,
)
const atualizado = json.orcamento as OrcamentoRapido
if (atualizado?.id) {
const exibicao = { ...atualizado, anexos: normalizarVersoesLegadas(atualizado.anexos) }
setEditando(exibicao)
setCardSelecionado(exibicao)
setCards(prev => prev.map(c => c.id === exibicao.id ? exibicao : c))
setHistorico(await listarHistorico(exibicao.id))
}
setMensagemWVetro(json.mensagem || (
modo === 'corrigir'
? 'Correção registrada e usada como aprendizado da IA.'
: 'Orçamento W.Vetro validado e registrado como exemplo correto.'
))
} catch (e) {
setMensagemWVetro(e instanceof Error ? e.message : 'Falha ao validar o orçamento W.Vetro.')
} finally {
setValidandoWVetro(false)
}
}

async function buscarWVetroCard() {
if (!cardSelecionado || buscandoWVetro || sincronizandoWVetro) return
setBuscandoWVetro(true)
setMensagemWVetro('')
setCandidatosWVetro([])
try {
const json = await apiWVetroKanban('buscar')
const lista = (json.candidatos || []) as WVetroCandidatoKanban[]
setCandidatosWVetro(lista)
if (json.autoVincularNumero && lista.length === 1 && lista[0]?.nome_exato) {
setMensagemWVetro(`Encontrei automaticamente o W.Vetro #${json.autoVincularNumero} para ${json.cliente}. Sincronizando...`)
await vincularWVetroCard(String(json.autoVincularNumero))
return
}
setMensagemWVetro(json.mensagem || 'Confira os orçamentos encontrados no W.Vetro.')
} catch (e) {
setMensagemWVetro(e instanceof Error ? e.message : 'Falha ao buscar orçamentos no W.Vetro.')
} finally {
setBuscandoWVetro(false)
}
}

async function consultarNumeroWVetroCard() {
  if (!cardSelecionado || buscandoWVetro || sincronizandoWVetro) return
  const numero = numeroDigitadoWVetro.trim()
  if (!/^[1-9][0-9]{0,9}$/.test(numero)) {
    setMensagemWVetro('Digite o número exato do orçamento W.Vetro, somente números.')
    return
  }
  setBuscandoWVetro(true)
  setMensagemWVetro('')
  setPreviaNumeroWVetro(null)
  setConfirmouNumeroWVetro(false)
  setConfirmouDivergenciaNumeroWVetro(false)
  try {
    const dados = await apiWVetroKanban('consultar_numero', numero)
    if (!dados?.tokenConferencia || dados.numero !== numero) {
      throw new Error('A conferência não retornou o número solicitado. Nada foi alterado.')
    }
    setPreviaNumeroWVetro(dados as WVetroPreviaNumeroKanban)
    setMensagemWVetro(dados.conflito
      ? 'Este número já possui vínculo com outro cliente. Não é possível sincronizar este card.'
      : 'Confira o nome, o número e o Cliente 360. Esta prévia não alterou o card.')
  } catch (e) {
    setMensagemWVetro(e instanceof Error ? e.message : 'Falha ao consultar o número W.Vetro.')
  } finally {
    setBuscandoWVetro(false)
  }
}

async function confirmarNumeroWVetroCard() {
  const previa = previaNumeroWVetro
  if (!cardSelecionado || !previa || !confirmouNumeroWVetro || previa.conflito || sincronizandoWVetro) return
  if (!previa.compativel && !confirmouDivergenciaNumeroWVetro) {
    setMensagemWVetro('Os nomes são diferentes. Confira o cliente e marque a confirmação da divergência.')
    return
  }
  setSincronizandoWVetro(true)
  setMensagemWVetro('')
  try {
    const dados = await apiWVetroKanban('vincular_numero', previa.numero, null, {
      tokenConferencia: previa.tokenConferencia,
      cardAtualizadoEm: previa.cardAtualizadoEm,
      confirmaNumero: previa.numero,
      confirmaNome: previa.nomeWVetro,
      confirmouVinculo: true,
      confirmouDivergencia: confirmouDivergenciaNumeroWVetro,
    })
    const atualizado = dados.orcamento as OrcamentoRapido
    if (!atualizado?.id || atualizado.id !== cardSelecionado.id) {
      throw new Error('O Atlas não confirmou o vínculo com este card. Reabra e confira antes de mover.')
    }
    const exibicao = { ...atualizado, anexos: normalizarVersoesLegadas(atualizado.anexos) }
    setEditando(exibicao)
    setCardSelecionado(exibicao)
    setCards(prev => prev.filter(c => c.id !== dados.ocultadoId).map(c => c.id === exibicao.id ? exibicao : c))
    setHistorico(await listarHistorico(exibicao.id))
    setPreviaNumeroWVetro(null)
    setAbrirBuscaNumeroWVetro(false)
    setCandidatosWVetro([])
    setMensagemWVetro([dados.mensagem, dados.avisoAnexo].filter(Boolean).join(' '))
  } catch (e) {
    setMensagemWVetro(e instanceof Error ? e.message : 'Falha ao vincular por número.')
  } finally {
    setSincronizandoWVetro(false)
  }
}

async function consultarTrocaCliente(query: string) {
  const token = await tokenAtual()
  if (!token) throw new Error('Sessão expirada. Entre novamente no Atlas.')
  const r = await fetch('/api/kanban/comercial/trocar-cliente?' + query, {
    headers: { Authorization: 'Bearer ' + token }, cache: 'no-store',
  })
  const dados = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(dados.error || 'Não foi possível consultar os clientes.')
  return dados
}

async function buscarClientesParaTroca() {
  if (carregandoTrocaCliente || buscaClienteTroca.trim().length < 2) return
  setCarregandoTrocaCliente(true)
  setMensagemTrocaCliente('')
  setResultadosClienteTroca([])
  setPreviaTrocaCliente(null)
  try {
    const dados = await consultarTrocaCliente('busca=' + encodeURIComponent(buscaClienteTroca.trim()))
    setResultadosClienteTroca((dados.clientes || []) as ClienteTrocaOpcao[])
    if (!dados.clientes?.length) setMensagemTrocaCliente('Nenhum cliente ativo encontrado com esse nome.')
  } catch (e) {
    setMensagemTrocaCliente(e instanceof Error ? e.message : 'Falha na pesquisa de clientes.')
  } finally {
    setCarregandoTrocaCliente(false)
  }
}

async function selecionarClienteParaTroca(id: string) {
  if (!cardSelecionado || carregandoTrocaCliente) return
  setCarregandoTrocaCliente(true)
  setMensagemTrocaCliente('')
  setPreviaTrocaCliente(null)
  setObraIdTrocaCliente('')
  setConfirmouTrocaCliente(false)
  try {
    const dados = await consultarTrocaCliente('cardId=' + encodeURIComponent(cardSelecionado.id) +
      '&clienteId=' + encodeURIComponent(id))
    setPreviaTrocaCliente(dados as PreviaTrocaCliente)
    if (!dados.obraAnterior) setObraIdTrocaCliente('__sem_obra__')
  } catch (e) {
    setMensagemTrocaCliente(e instanceof Error ? e.message : 'Não foi possível conferir o cadastro.')
  } finally {
    setCarregandoTrocaCliente(false)
  }
}

async function confirmarTrocaDeCliente() {
  const p = previaTrocaCliente
  if (!p || !cardSelecionado || carregandoTrocaCliente || !confirmouTrocaCliente ||
    !obraIdTrocaCliente || motivoTrocaCliente.trim().length < 8 || p.motivosBloqueio.length) return
  const nomeNovo = p.clienteNovo.nome
  if (!window.confirm('Confirmar troca de cadastro neste orçamento?\\n\\n' +
    p.clienteAnterior.nome + ' → ' + nomeNovo +
    '\\n\\nOs itens, valores, medidas e anexos serão preservados. A obra antiga não será movida.')) return
  setCarregandoTrocaCliente(true)
  setMensagemTrocaCliente('')
  try {
    const token = await tokenAtual()
    if (!token) throw new Error('Sessão expirada. Entre novamente no Atlas.')
    const r = await fetch('/api/kanban/comercial/trocar-cliente', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        cardId: cardSelecionado.id, clienteOrigemId: p.clienteAnterior.id,
        clienteId: p.clienteNovo.id, atualizadoEm: p.atualizadoEm,
        novaObraId: obraIdTrocaCliente === '__sem_obra__' ? null : obraIdTrocaCliente,
        motivo: motivoTrocaCliente.trim(), confirmou: true,
      }),
    })
    const dados = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(dados.error || 'Não foi possível trocar o cliente.')
    const atualizado = dados.orcamento as OrcamentoRapido
    if (!atualizado?.id || atualizado.id !== cardSelecionado.id || atualizado.cliente_id !== p.clienteNovo.id) {
      throw new Error('O servidor não confirmou a troca no card. Reabra e confira o cadastro.')
    }
    const exibicao = { ...atualizado, anexos: normalizarVersoesLegadas(atualizado.anexos) }
    setCardSelecionado(exibicao)
    setEditando(exibicao)
    setCards(prev => prev.map(c => c.id === exibicao.id ? exibicao : c))
    if (dados.obra?.id) {
      const o = dados.obra as ObraKanbanLocal
      setObrasPorId(prev => ({ ...prev, [o.id]: o }))
    }
    setHistorico(await listarHistorico(exibicao.id))
    setAbrirTrocaCliente(false)
    setPreviaTrocaCliente(null)
    setConfirmouTrocaCliente(false)
    setMensagemTrocaCliente(dados.aviso || 'Cadastro correto vinculado ao orçamento.')
  } catch (e) {
    setMensagemTrocaCliente(e instanceof Error ? e.message : 'A troca não foi concluída.')
  } finally {
    setCarregandoTrocaCliente(false)
  }
}

async function adicionarAnexo(file: File | undefined) {
if (!file || !novoAnexoTitulo.trim() || !editando || !cardSelecionado || enviandoAnexo) return
const cardId = cardSelecionado.id
const titulo = novoAnexoTitulo.trim()
setEnviandoAnexo(true)
try {
const url = await uploadArquivo(file)
if (!url) throw new Error('Não foi possível enviar o arquivo. Confira o tamanho ou tente novamente.')
const novo: Anexo = { titulo, nome: file.name, url }
let anexosPersistidos: Anexo[] | null = null

// Gravar imediatamente, inclusive quando o orçamento ainda está em andamento.
// Ler do banco evita sobrescrever anexos acrescentados pela sincronização W.Vetro.
for (let tentativa = 0; tentativa < 3; tentativa++) {
const { data: atual, error: leituraErro } = await supabase
.from('orcamentos').select('anexos,updated_at').eq('id', cardId).maybeSingle()
if (leituraErro || !atual) throw new Error('Não foi possível consultar os anexos atuais do orçamento.')

const anexosPorUrl = new Map<string, Anexo>()
for (const anexo of [
...(editando.anexos || []),
...(Array.isArray(atual.anexos) ? atual.anexos as Anexo[] : []),
novo,
]) {
if (anexo?.url) anexosPorUrl.set(anexo.url, anexo)
}
const anexosMesclados = Array.from(anexosPorUrl.values())
let gravacao = supabase.from('orcamentos')
.update({ anexos: anexosMesclados, updated_at: new Date().toISOString() })
.eq('id', cardId)
gravacao = atual.updated_at
? gravacao.eq('updated_at', atual.updated_at)
: gravacao.is('updated_at', null)
const { data: gravado, error: gravacaoErro } = await gravacao
.select('anexos').maybeSingle()
if (gravacaoErro) throw gravacaoErro
if (gravado && Array.isArray(gravado.anexos) && gravado.anexos.some((a: Anexo) => a.url === url)) {
anexosPersistidos = gravado.anexos as Anexo[]
break
}
}
if (!anexosPersistidos) throw new Error('O orçamento mudou durante o envio. Reabra o card e tente anexar novamente.')

const exibicao = normalizarVersoesLegadas(anexosPersistidos)
setEditando(prev => prev?.id === cardId ? { ...prev, anexos: exibicao } : prev)
setCardSelecionado(prev => prev?.id === cardId ? { ...prev, anexos: anexosPersistidos } : prev)
setCards(prev => prev.map(c => c.id === cardId ? { ...c, anexos: anexosPersistidos! } : c))
setNovoAnexoTitulo('')
try {
await registrarHistorico(cardId, usuario, 'Anexou arquivo ao orçamento', titulo + ' — ' + file.name)
setHistorico(await listarHistorico(cardId))
} catch (historicoErro) {
console.warn('Anexo salvo; histórico ainda não atualizado:', historicoErro)
}
} catch (erro) {
console.error('Erro ao salvar anexo do orçamento:', erro)
window.alert('O anexo não foi confirmado no orçamento. ' +
(erro instanceof Error ? erro.message : 'Tente novamente.'))
} finally {
setEnviandoAnexo(false)
}
}

async function excluirAnexo(idx: number) {
if (!editando || !cardSelecionado) return
const anexo = (editando.anexos || [])[idx]
if (!anexo || anexo.excluido_em) return

const motivo = window.prompt(
`Por que o anexo "${anexo.titulo}" está sendo excluído? O arquivo continuará no histórico para auditoria.`
)
if (!motivo || !motivo.trim()) {
alert('É obrigatório informar o motivo da exclusão do anexo.')
return
}

const agoraIso = new Date().toISOString()
const anexosAtualizados = (editando.anexos || []).map((item, i) =>
i === idx
? {
...item,
excluido_em: agoraIso,
excluido_por_id: usuario?.id || null,
excluido_por_nome: usuario?.nome || null,
motivo_exclusao: motivo.trim(),
}
: item
)

const { error } = await supabase
.from('orcamentos')
.update({ anexos: anexosAtualizados })
.eq('id', cardSelecionado.id)

if (error) {
console.error('Erro ao excluir anexo logicamente:', error)
alert('Não foi possível registrar a exclusão do anexo. Tente novamente.')
return
}

setEditando(prev => (prev ? { ...prev, anexos: anexosAtualizados } : prev))
setCardSelecionado(prev => (prev ? { ...prev, anexos: anexosAtualizados } : prev))
setCards(prev => prev.map(c => (c.id === cardSelecionado.id ? { ...c, anexos: anexosAtualizados } : c)))
await registrarHistorico(
cardSelecionado.id,
usuario,
'Excluiu anexo do orçamento',
`${anexo.titulo} — motivo: ${motivo.trim()}`
)
listarHistorico(cardSelecionado.id).then(setHistorico)
}

async function enviarAnexoVendedor(anexo: Anexo) {
if (anexo.excluido_em) {
alert('Este anexo está marcado como excluído e não pode ser reenviado. Ele continua disponível apenas para consulta do histórico.')
return
}
const numero = numeroWhatsApp(whatsappVendedor || vendedorInfo?.whatsapp || '')
if (!numero) {
alert('Informe ou cadastre o WhatsApp do vendedor antes de enviar o anexo.')
return
}
const nomeCliente = editando?.cliente_nome || cardSelecionado?.cliente_nome || 'cliente'
const mensagem = mensagemVendedor.trim() || `Olá! Segue o anexo do orçamento de ${nomeCliente}.`
const texto = `${mensagem}\n\n${anexo.titulo}: ${anexo.url}`
window.open(`https://wa.me/${numero}?text=${encodeURIComponent(texto)}`, '_blank')
if (cardSelecionado) {
await registrarHistorico(cardSelecionado.id, usuario, 'Reenviou versão/anexo do orçamento', anexo.titulo)
listarHistorico(cardSelecionado.id).then(setHistorico)
}
}

async function finalizarOrcamento() {
if (!cardSelecionado || !editando) return
if (ehOrcamentoWVetro(cardSelecionado) && wvetroAguardandoValidacao(cardSelecionado)) {
  alert('Valide todas as esquadrias W.Vetro antes de finalizar o orçamento.')
  return
}
if (editando.valor_estimado == null) {
alert('Informe o valor total do orçamento antes de finalizar.')
return
}
const numero = numeroWhatsApp(whatsappVendedor)
if (!numero) {
alert('Informe o WhatsApp do vendedor para enviar o orçamento antes de finalizar.')
return
}

setSalvando(true)
const agoraIso = new Date().toISOString()

const colunaFeito =
colunas.find(c => c.nome.trim().toLowerCase() === 'orçamento feito') ||
colunas.find(c => c.nome.trim().toLowerCase().includes('feito'))
const novaColunaId = colunaFeito ? colunaFeito.id : editando.coluna_id

let anexosFinais = normalizarVersoesLegadas(editando.anexos)
const versoesExistentes = anexosFinais.filter(ehPdfOrcamentoAtlas).length
const numeroVersao = versoesExistentes + 1
const versaoFormatada = String(numeroVersao).padStart(2, '0')
const dataEnvioFormatada = new Date(agoraIso).toLocaleString('pt-BR')
let pdfFile: File | null = null
let pdfUrlAtual: string | null = null
const slugCliente = (editando.cliente_nome || 'cliente').trim().replace(/\s+/g, '-').toLowerCase()
const nomeArquivoPdf = `orcamento-v${versaoFormatada}-${slugCliente}-${agoraIso.slice(0, 10)}.pdf`
try {
const pdfBlob = gerarPdfOrcamento(editando)
pdfFile = new File([pdfBlob], nomeArquivoPdf, { type: 'application/pdf' })
} catch (e) {
console.error('Erro ao gerar PDF do orçamento:', e)
}

const nav = typeof navigator !== 'undefined' ? (navigator as any) : null
const podeCompartilharArquivo = !!(pdfFile && nav?.canShare && nav.canShare({ files: [pdfFile] }))
let compartilhouArquivo = false
if (podeCompartilharArquivo && pdfFile) {
try {
await nav.share({
files: [pdfFile],
title: `Orçamento - ${editando.cliente_nome}`,
text: mensagemVendedor,
})
compartilhouArquivo = true
} catch (e) {
console.log('Compartilhamento do PDF cancelado ou indisponível:', e)
}
}

if (pdfFile) {
try {
const pdfUrl = await uploadArquivo(pdfFile)
if (pdfUrl) {
pdfUrlAtual = pdfUrl
anexosFinais = [...anexosFinais, {
titulo: `Orçamento — Versão ${versaoFormatada} — enviado em ${dataEnvioFormatada}`,
nome: nomeArquivoPdf,
url: pdfUrl,
}]
}
} catch (e) {
console.error('Erro ao salvar PDF do orçamento:', e)
}
}

const { error } = await supabase
.from('orcamentos')
.update({
anexos: anexosFinais,
valor_estimado: editando.valor_estimado,
orcamento_finalizado_em: agoraIso,
enviado_vendedor_em: agoraIso,
coluna_id: novaColunaId,
coluna_atualizada_em: colunaFeito ? agoraIso : editando.coluna_atualizada_em,
status: 'enviado',
})
.eq('id', cardSelecionado.id)
setSalvando(false)
if (!error) {
if (colunaFeito && editando.coluna_id !== colunaFeito.id) {
executarAutomacoesColuna(colunaFeito.id, {
cliente_nome: editando.cliente_nome,
criado_por_id: editando.criado_por_id,
}).catch(() => {})
}
if (!compartilhouArquivo) {
const anexosParaEnvio = anexosFinais.filter(a => !a.excluido_em && (!ehPdfOrcamentoAtlas(a) || a.url === pdfUrlAtual))
const linksAnexos = anexosParaEnvio.map(a => `${a.titulo}: ${a.url}`).join('\n')
const textoCompleto = `${mensagemVendedor}\n\n${linksAnexos}`
window.open(`https://wa.me/${numero}?text=${encodeURIComponent(textoCompleto)}`, '_blank')
}

const duracao = editando.orcamento_iniciado_em ? formatarDuracao(editando.orcamento_iniciado_em, agoraIso) : null
const atualizado = {
...editando,
anexos: anexosFinais,
orcamento_finalizado_em: agoraIso,
enviado_vendedor_em: agoraIso,
coluna_id: novaColunaId,
coluna_atualizada_em: colunaFeito ? agoraIso : editando.coluna_atualizada_em,
status: 'enviado' as const,
}
setCards(prev => prev.map(c => (c.id === cardSelecionado.id ? atualizado : c)))
await registrarHistorico(
cardSelecionado.id,
usuario,
'Enviou o orçamento para o vendedor e finalizou',
`${duracao ? `Levou ${duracao}. ` : ''}Para ${vendedorInfo?.nome || 'vendedor'} — "${mensagemVendedor}"`
)
setCardSelecionado(null)
setEditando(null)
}
}

async function retirarCard() {
if(!cardSelecionado || !podeRetirarCard || salvandoRetirada)return
if(!await operarRetirada(cardSelecionado.id,'retirar',cardSelecionado.cliente_nome||'cliente não identificado'))return
setCards(prev=>prev.filter(c=>c.id!==cardSelecionado.id))
setCardSelecionado(null)
setEditando(null)
}

async function tentarFechar() {
if (editando?.orcamento_iniciado_em && !editando?.orcamento_finalizado_em && sessaoAtiva) {
const motivo = window.prompt(
'Você iniciou esse orçamento e ainda não finalizou. Por que está saindo agora? (fica registrado no histórico)'
)
if (!motivo || !motivo.trim()) {
alert('Precisa informar o motivo pra sair sem finalizar.')
return
}
const duracao = formatarDuracao(editando.orcamento_iniciado_em || '', new Date().toISOString())
if (cardSelecionado) {
await registrarHistorico(cardSelecionado.id, usuario, 'Saiu sem finalizar o orçamento', `${motivo.trim()} — ficou aberto ${duracao}`)
}
}
setCardSelecionado(null)
setEditando(null)
setSessaoAtiva(false)
setVendedorInfo(null)
setWhatsappVendedor('')
setMensagemVendedor('')
}

function valorHistorico(v: unknown): string {
if (v === null || v === undefined || v === '') return '—'
return String(v)
}

function resumoMudancas(original: OrcamentoRapido, novo: OrcamentoRapido): string {
const partes: string[] = []
const campo = (label: string, antes: unknown, depois: unknown) => {
if (JSON.stringify(antes ?? null) !== JSON.stringify(depois ?? null)) {
partes.push(`${label}: ${valorHistorico(antes)} → ${valorHistorico(depois)}`)
}
}

campo('Cliente', original.cliente_nome, novo.cliente_nome)
campo('WhatsApp', original.cliente_whatsapp, novo.cliente_whatsapp)
campo('Cidade', original.cidade, novo.cidade)
campo('Cor/acabamento', original.acabamento, novo.acabamento)
campo('Outra cor', original.acabamento_outro_texto, novo.acabamento_outro_texto)
campo('Contramarco', original.contramarco, novo.contramarco)
campo('Tipo de medida', original.tipo_medida, novo.tipo_medida)
campo('Temperatura', original.temperatura, novo.temperatura)
campo('Arquiteto/engenheiro', original.arquiteto_nome, novo.arquiteto_nome)
campo('Contato arquiteto/engenheiro', original.arquiteto_contato, novo.arquiteto_contato)
campo('Valor estimado', original.valor_estimado, novo.valor_estimado)

if (original.coluna_id !== novo.coluna_id) {
const antes = colunas.find(c => c.id === original.coluna_id)?.nome || '—'
const depois = colunas.find(c => c.id === novo.coluna_id)?.nome || '—'
partes.push(`Coluna: ${antes} → ${depois}`)
}

const itensAntes = original.itens || []
const itensDepois = novo.itens || []
if (itensAntes.length !== itensDepois.length) {
partes.push(`Tipologias/itens: ${itensAntes.length} → ${itensDepois.length}`)
}
const maxItens = Math.max(itensAntes.length, itensDepois.length)
for (let i = 0; i < maxItens; i++) {
const a = itensAntes[i]
const b = itensDepois[i]
if (!a && b) {
partes.push(`Item ${i + 1} adicionado: ${b.ambiente || 'sem ambiente'} · ${tipoLabels[b.tipo_esquadria] || b.tipo_esquadria || 'tipologia'} · ${b.largura_mm || 0}×${b.altura_mm || 0} mm · qtd ${b.quantidade || 1}`)
continue
}
if (a && !b) {
partes.push(`Item ${i + 1} removido: ${a.ambiente || 'sem ambiente'} · ${tipoLabels[a.tipo_esquadria] || a.tipo_esquadria || 'tipologia'}`)
continue
}
if (!a || !b) continue
const mudancasItem: string[] = []
const itemCampo = (label: string, antes: unknown, depois: unknown) => {
if (JSON.stringify(antes ?? null) !== JSON.stringify(depois ?? null)) {
mudancasItem.push(`${label} ${valorHistorico(antes)} → ${valorHistorico(depois)}`)
}
}
itemCampo('ambiente', a.ambiente, b.ambiente)
itemCampo('tipologia', tipoLabels[a.tipo_esquadria] || a.tipo_esquadria, tipoLabels[b.tipo_esquadria] || b.tipo_esquadria)
itemCampo('folhas', a.folhas, b.folhas)
itemCampo('largura', a.largura_mm, b.largura_mm)
itemCampo('altura', a.altura_mm, b.altura_mm)
itemCampo('quantidade', a.quantidade, b.quantidade)
itemCampo('cor', a.cor, b.cor)
itemCampo('contramarco', a.contramarco, b.contramarco)
itemCampo('descrição', a.descricao, b.descricao)
itemCampo('observação geral', a.observacao_geral, b.observacao_geral)
itemCampo('observação produção', a.observacao_producao, b.observacao_producao)
if (mudancasItem.length) partes.push(`Item ${i + 1}: ${mudancasItem.join(', ')}`)
}

return partes.length > 0 ? partes.join('; ') : 'Salvou sem mudanças'
}
async function validarOuCorrigirIA(acao: 'validar' | 'corrigir') {
if (!cardSelecionado || !editando || !cardSelecionado.ia_criado) return
const resumo = resumoMudancas(cardSelecionado, editando)
const mudou = resumo !== 'Salvou sem mudanças'
if (acao === 'validar' && mudou) {
alert('Há alterações nesta ficha. Para a IA aprender essas mudanças, use “Corrigir e ensinar”.')
return
}
if (acao === 'corrigir' && !mudou) {
alert('Faça a correção na ficha antes de clicar em “Corrigir e ensinar”.')
return
}

setValidandoIA(true)
try {
let editadoFinal = editando
if (acao === 'corrigir') {
const primeiro = editando.itens?.[0]
const sincronizado: OrcamentoRapido = {
...editando,
tipo_esquadria: primeiro?.tipo_esquadria || editando.tipo_esquadria,
largura_mm: primeiro?.largura_mm ?? editando.largura_mm,
altura_mm: primeiro?.altura_mm ?? editando.altura_mm,
quantidade: primeiro?.quantidade ?? editando.quantidade,
}
const { error: salvarErro } = await supabase.from('orcamentos').update({
cliente_nome: sincronizado.cliente_nome,
cliente_whatsapp: sincronizado.cliente_whatsapp,
cidade: sincronizado.cidade,
acabamento: sincronizado.acabamento,
acabamento_outro_texto: sincronizado.acabamento === 'outro' ? sincronizado.acabamento_outro_texto : null,
contramarco: sincronizado.contramarco,
tipo_medida: sincronizado.tipo_medida,
temperatura: sincronizado.temperatura,
arquiteto_nome: sincronizado.arquiteto_nome,
arquiteto_contato: sincronizado.arquiteto_contato,
tipo_esquadria: sincronizado.tipo_esquadria,
largura_mm: sincronizado.largura_mm,
altura_mm: sincronizado.altura_mm,
quantidade: sincronizado.quantidade,
itens: sincronizado.itens,
valor_estimado: sincronizado.valor_estimado,
}).eq('id', cardSelecionado.id)
if (salvarErro) throw salvarErro
editadoFinal = sincronizado
}

const { data: sessao } = await supabase.auth.getSession()
const token = sessao.session?.access_token
if (!token) throw new Error('Sessão expirada.')
const resposta = await fetch('/api/ia/orcamento-validacao', {
method: 'POST',
headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
body: JSON.stringify({ orcamentoId: cardSelecionado.id, acao }),
})
const json = await resposta.json().catch(() => ({}))
if (!resposta.ok) throw new Error(json.error || 'Não foi possível registrar a validação da IA.')

const status = acao === 'corrigir' ? 'corrigido' : 'validado'
const atualizado: OrcamentoRapido = {
...editadoFinal,
ia_validacao_status: status,
ia_validado_por_id: usuario?.id || null,
ia_validado_por_nome: usuario?.nome || null,
ia_validado_em: new Date().toISOString(),
}
setEditando(atualizado)
setCardSelecionado(atualizado)
setCards(prev => prev.map(c => c.id === atualizado.id ? atualizado : c))
await registrarHistorico(
atualizado.id,
usuario,
acao === 'corrigir' ? 'Corrigiu dados criados pela IA e ensinou o Atlas' : 'Conferiu e validou os dados criados pela IA',
acao === 'corrigir' ? resumo : 'Dados conferidos sem alteração'
)
setHistorico(await listarHistorico(atualizado.id))
alert(json.mensagem || (acao === 'corrigir' ? 'Correção aprendida pelo Atlas.' : 'Dados validados.'))
} catch (e: any) {
alert(e?.message || 'Não foi possível validar os dados da IA.')
} finally {
setValidandoIA(false)
}
}

async function salvarCard() {
if (!editando || !cardSelecionado) return
if (enviandoAnexo) {
alert('Espere o arquivo terminar de ser salvo antes de fechar o orçamento.')
return
}
// Campos e variáveis incompletos são rascunho, não exigência para salvar.
// Esquadrias sem conferência continuam pendentes, nunca validam por acidente.
setAvisoSalvo(false)
const rascunhoWVetro = ehOrcamentoWVetro(cardSelecionado)
? prepararRascunhoWVetro(cardSelecionado.itens || [], editando.itens || [], fluxoWVetro(cardSelecionado))
: null

const colunaAnterior = cardSelecionado.coluna_id
const mudouColuna = colunaAnterior !== editando.coluna_id
const destinoEditado = colunas.find(c => c.id === editando.coluna_id)
// Trocar de coluna pelo editor também não valida automaticamente o W.Vetro.
// A conclusão técnica do orçamento continua exigindo a conferência própria.
let motivoAndamento = cardSelecionado.kanban_motivo_andamento || ''
if (mudouColuna && ehEmAndamento(destinoEditado?.nome)) {
  const resposta = window.prompt('Qual informação ou validação está pendente? (mínimo 8 caracteres):', motivoAndamento || 'Aguardando validação do orçamento.')
  if (!resposta || resposta.trim().length < 8) {
    alert('Informe o motivo antes de colocar o orçamento em andamento.')
    return
  }
  motivoAndamento = resposta.trim()
}
setSalvando(true)

let gravacao = supabase
.from('orcamentos')
.update({
...(ehOrcamentoWVetro(cardSelecionado) ? { updated_at: new Date().toISOString() } : {}),
cliente_nome: editando.cliente_nome,
cliente_whatsapp: editando.cliente_whatsapp,
cidade: editando.cidade,
acabamento: editando.acabamento,
acabamento_outro_texto: editando.acabamento === 'outro' ? editando.acabamento_outro_texto : null,
contramarco: editando.contramarco,
tipo_medida: editando.tipo_medida,
temperatura: editando.temperatura,
arquiteto_nome: editando.arquiteto_nome,
arquiteto_contato: editando.arquiteto_contato,
itens: rascunhoWVetro?.itens ?? editando.itens,
...(rascunhoWVetro?.fluxo.validacao_por_item ? { wvetro_fluxo: rascunhoWVetro.fluxo } : {}),
// Orçamento importado: preço é corrigido somente pela conferência auditável.
...(ehOrcamentoWVetro(cardSelecionado) ? {} : { valor_estimado: editando.valor_estimado }),
tipo_esquadria: editando.itens?.[0]?.tipo_esquadria || editando.tipo_esquadria,
largura_mm: editando.itens?.[0]?.largura_mm ?? editando.largura_mm,
altura_mm: editando.itens?.[0]?.altura_mm ?? editando.altura_mm,
quantidade: editando.itens?.[0]?.quantidade ?? editando.quantidade,
coluna_id: editando.coluna_id,
...(mudouColuna && ehEmAndamento(destinoEditado?.nome)
  ? { kanban_motivo_andamento: motivoAndamento } : {}),
coluna_atualizada_em: mudouColuna ? new Date().toISOString() : cardSelecionado.coluna_atualizada_em,
})
.eq('id', cardSelecionado.id)
if (ehOrcamentoWVetro(cardSelecionado)) {
  gravacao = (cardSelecionado as any).updated_at
    ? gravacao.eq('updated_at',(cardSelecionado as any).updated_at)
    : gravacao.is('updated_at',null)
}
const { data: salvo, error } = await gravacao.select('id,updated_at').maybeSingle()

setSalvando(false)
if (error || !salvo) {
const aviso = error?.message || 'Este orçamento foi alterado em outra sessão. Reabra o card antes de salvar.'
setMensagemWVetro(aviso)
alert('Não foi possível salvar o orçamento. Suas alterações continuam nesta tela. ' + aviso)
return
}
if (mudouColuna && editando.coluna_id) {
executarAutomacoesColuna(editando.coluna_id, {
cliente_nome: editando.cliente_nome,
criado_por_id: editando.criado_por_id,
}).catch(() => {})
}
const atualizado = {
...editando,
updated_at: salvo.updated_at,
...(mudouColuna && ehEmAndamento(destinoEditado?.nome)
  ? { kanban_motivo_andamento: motivoAndamento } : {}),
...(rascunhoWVetro ? { itens: rascunhoWVetro.itens, wvetro_fluxo: rascunhoWVetro.fluxo } : {}),
coluna_atualizada_em: mudouColuna ? new Date().toISOString() : cardSelecionado.coluna_atualizada_em,
}
setCards(prev => prev.map(c => (c.id === cardSelecionado.id ? atualizado : c)))
const resumo = resumoMudancas(prepararEdicao(cardSelecionado), editando)
await registrarHistorico(cardSelecionado.id, usuario, 'Editou o orçamento', resumo + (mudouColuna && ehEmAndamento(destinoEditado?.nome) ? ' · Motivo: ' + motivoAndamento : ''))
// O card fica aberto: quem salvou normalmente segue para Continuar orçamento.
setCardSelecionado(atualizado)
setEditando(atualizado)
setAvisoSalvo(true)
listarHistorico(atualizado.id).then(setHistorico).catch(() => {})
}

if (carregando) {
return <div className="min-h-screen flex items-center justify-center text-slate-400">Carregando...</div>
}

// Ao abrir o card, a ficha completa já fica disponível. A própria abertura
// inicia/retoma a sessão e fica registrada no histórico com usuário e horário.
const naPrimeiraColuna = !!editando && (editando.coluna_id || colunas[0]?.id) === colunas[0]?.id
const podeEditarSemIniciar = true

return (
<div className="min-h-screen bg-gradient-to-br from-slate-50 to-brand-navyLight">
<header className="bg-white border-b border-slate-200">
<div className="max-w-7xl mx-auto px-4 py-4 flex items-center gap-4">
<Link href="/" className="p-2 hover:bg-slate-100 rounded-lg transition">
<ArrowLeft size={20} />
</Link>
{/* eslint-disable-next-line @next/next/no-img-element */}
<img src="/icons/icon-mark.png" alt="" className="w-8 h-8" />
<div>
<h1 className="text-lg font-bold text-slate-800">Painel de Orçamentos</h1>
<p className="text-sm text-slate-500">Arraste os cards entre as colunas</p>
</div>
</div>
</header>

<main className="max-w-7xl mx-auto px-3 py-4 sm:px-4 sm:py-6">
<ConversasSemCard />
<Link href="/kanban/comercial/wvetro" className="mb-2 flex min-h-11 w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-3 text-center text-sm font-bold text-slate-700 sm:ml-auto sm:w-fit">W.Vetro para vincular</Link>
<div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2 mb-4">
<div className="relative w-full flex-1 min-w-0 sm:min-w-[220px]">
<Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
<input
type="text"
value={busca}
onChange={e => setBusca(e.target.value)}
placeholder="Buscar por cliente, cidade, arquiteto, vendedor, tipo..."
className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-sm bg-white"
/>
{(atualizando || buscandoNoHistorico) && <span role="status" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">{buscandoNoHistorico ? 'Procurando em todos os meses...' : 'Atualizando...'}</span>}
</div>
<select
value={tipoFiltroData}
onChange={e => setTipoFiltroData(e.target.value as 'entrada' | 'movimentacao')}
aria-label="Escolher a data usada no filtro"
className="w-full sm:w-auto border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
>
<option value="entrada">Data: entrada no Kanban</option>
<option value="movimentacao">Data: última movimentação</option>
</select>
<div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">
<label className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2">
<span className="text-xs font-medium text-slate-500">De</span>
<input
type="date"
value={filtroDataDe}
max={filtroDataAte || undefined}
onChange={e => {
const valor = e.target.value
setFiltroDataDe(valor)
if (valor && filtroDataAte && valor > filtroDataAte) setFiltroDataAte(valor)
}}
aria-label="Data inicial do filtro do Kanban"
className="min-w-0 w-full bg-transparent text-sm"
/>
</label>
<label className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-300 bg-white px-3 py-2">
<span className="text-xs font-medium text-slate-500">Até</span>
<input
type="date"
value={filtroDataAte}
min={filtroDataDe || undefined}
onChange={e => {
const valor = e.target.value
setFiltroDataAte(valor)
if (valor && filtroDataDe && valor < filtroDataDe) setFiltroDataDe(valor)
}}
aria-label="Data final do filtro do Kanban"
className="min-w-0 w-full bg-transparent text-sm"
/>
</label>
</div>
<select
value={filtroTemperatura}
onChange={e => setFiltroTemperatura(e.target.value)}
className="border border-slate-300 rounded-xl px-3 py-2 text-sm bg-white"
>
<option value="">Todas temperaturas</option>
<option value="quente">🔥 Quente</option>
<option value="morno">🌤️ Morno</option>
<option value="frio">❄️ Frio</option>
</select>
{(busca || filtroDataDe || filtroDataAte || filtroTemperatura) && (
<button
onClick={() => {
setBusca('')
setTipoFiltroData('entrada')
setFiltroDataDe('')
setFiltroDataAte('')
setFiltroTemperatura('')
}}
className="text-xs text-slate-400 hover:text-slate-600 px-2"
>
Limpar filtros
</button>
)}
</div>

{busca.trim().length >= 2 && (
  <section className="mb-4 rounded-xl border border-blue-200 bg-white p-3" aria-label="Busca no histórico completo do Kanban">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm font-bold text-slate-800">Orçamentos encontrados em todos os meses</p>
      <span className="text-xs text-slate-500">{buscandoNoHistorico ? 'Pesquisando histórico...' : `${resultadosBuscaHistorico.length} resultado(s)`}</span>
    </div>
    <p className="mt-1 text-xs text-slate-500">Ao buscar por nome ou número Atlas/W.Vetro, os resultados também aparecem nas colunas originais, inclusive de meses anteriores. Nenhum cartão é movimentado.</p>
    {erroBuscaHistorico && <p role="alert" className="mt-2 text-xs font-semibold text-red-700">{erroBuscaHistorico}</p>}
    {!buscandoNoHistorico && !erroBuscaHistorico && resultadosBuscaHistorico.length === 0 &&
      <p className="mt-2 text-sm text-slate-500">Nenhum orçamento encontrado com esse nome ou número.</p>}
    {resultadosBuscaHistorico.length > 0 && (
      <div className="mt-3 grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
        {resultadosBuscaHistorico.map(resultado => (
          <button key={resultado.id} type="button" onClick={() => void abrirResultadoBuscaHistorico(resultado.id)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-left transition hover:border-blue-400 hover:bg-blue-50">
            <span className="block truncate text-sm font-semibold text-slate-800">{resultado.cliente_nome || 'Cliente não informado'}</span>
            <span className="mt-1 block text-xs text-slate-600">
              {resultado.numero ? `Atlas #${resultado.numero}` : 'Atlas sem número'}
              {(resultado.wvetro_fluxo?.numero || resultado.wvetro_fluxo?.numero_wvetro) ?
                ` · W.Vetro #${resultado.wvetro_fluxo?.numero || resultado.wvetro_fluxo?.numero_wvetro}` : ''}
            </span>
            <span className="mt-1 block text-xs font-medium text-blue-700">
              {colunas.find(col => col.id === resultado.coluna_id)?.nome || 'Sem coluna'} · Abrir orçamento
            </span>
          </button>
        ))}
      </div>
    )}
  </section>
)}

{usuario?.role === 'master' && (
  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-3">
    <p className="text-xs font-medium text-indigo-900">Master: escolha os funcionários que podem retirar ou restaurar cards duplicados.</p>
    <button type="button"
      onClick={() => window.dispatchEvent(new Event('atlas:permissoes-kanban-comercial'))}
      className="inline-flex items-center gap-2 rounded-lg bg-indigo-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-indigo-800">
      <ShieldCheck size={17} /> Autorizar funcionários a retirar cards
    </button>
  </div>
)}

<div className="mb-4 rounded-xl border border-slate-200 bg-white p-3 space-y-3">
  <div className="flex flex-wrap items-end gap-2">
    <label className="text-xs font-semibold text-slate-600">Histórico: Enviado ao cliente / Vendido
      <select aria-label="Período dos cards enviados e vendidos" value={modoHistorico}
        onChange={e=>setModoHistorico(e.target.value as typeof modoHistorico)}
        className="mt-1 block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm">
        <option value="atual">Mês atual (padrão)</option>
        <option value="mes">Escolher mês anterior</option>
        <option value="periodo">Período personalizado (De / Até)</option>
        <option value="todos">Todo o histórico</option>
      </select>
    </label>
    {modoHistorico==='mes'&&<label className="text-xs font-semibold text-slate-600">Mês / ano
      <input type="month" aria-label="Mês do histórico" value={mesHistorico}
        onChange={e=>setMesHistorico(e.target.value)} className="mt-1 block rounded-lg border border-slate-300 p-2 text-sm"/>
    </label>}
    {podeRestaurarCard&&<button onClick={()=>retirados?setRetirados(null):void consultarRetirados()}
      className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700">
      {retirados?'Ocultar retirados':'Cards retirados (auditoria)'}
    </button>}
  </div>
  <p className="text-xs text-slate-500">Fazer orçamento, Em andamento e Orçamento feito permanecem visíveis mesmo após a virada do mês. Vendido mostra somente as vendas com data do mês selecionado; as anteriores ficam no histórico. Enviado ao cliente segue seu período de movimentação. Ao pesquisar um nome ou número, a busca inclui todos os meses e mostra os cartões nas respectivas colunas.</p>
  {modoHistorico==='periodo'&&!filtroDataDe&&!filtroDataAte&&<p className="text-xs text-amber-700">Selecione as datas De e Até acima. Sem datas, o histórico inteiro fica disponível.</p>}
  {erroKanban&&<p role="alert" className="text-sm font-semibold text-red-700">{erroKanban}</p>}
  {retirados&&<div className="rounded-lg border border-slate-200 p-3 space-y-2">
    <p className="text-sm font-bold text-slate-700">Cards retirados — até 100 mais recentes</p>
    {retirados.length===0&&<p className="text-sm text-slate-500">Nenhum card retirado.</p>}
    {retirados.map(c=><div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 p-2 text-sm">
      <div><strong>{c.cliente_nome||'Sem cliente'}</strong><p className="text-xs text-slate-600">{c.kanban_retirado_motivo||'Sem motivo'} · {new Date(c.kanban_retirado_em).toLocaleString('pt-BR')} · por {c.usuario_nome || 'usuário registrado'}</p></div>
      <button disabled={salvandoRetirada} onClick={()=>void restaurarCardRetirado(c)} className="rounded-lg border border-indigo-200 px-3 py-1.5 text-xs font-semibold text-indigo-700 disabled:opacity-50">Restaurar card</button>
    </div>)}
  </div>}
</div>

<div className="-mx-3 flex snap-x snap-mandatory gap-3 overflow-x-auto px-3 pb-4 sm:mx-0 sm:gap-4 sm:px-0">
{[...colunas].sort((a,b)=>(a.ordem_visual??a.ordem)-(b.ordem_visual??b.ordem)).map((col, index) => {
const cardsColuna = cardsDaColuna(col.id, index)
return (
<div
key={col.id}
onDragOver={e => { e.preventDefault(); setColunaArrastando(col.id) }}
onDragLeave={() => setColunaArrastando(null)}
onDrop={e => handleDrop(e, col.id)}
className={`flex-shrink-0 w-[86vw] max-w-72 snap-start bg-slate-100 rounded-2xl p-3 transition ${
colunaArrastando === col.id ? 'ring-2 ring-brand-navy bg-brand-navyLight' : ''
}`}
>
<div className="flex items-center justify-between mb-3 px-1">
<div className="flex items-center gap-2">
<h3 className="font-medium text-slate-700 text-sm">{col.nome_exibicao||col.nome}</h3>
<span className="text-xs bg-slate-200 text-slate-600 px-1.5 py-0.5 rounded-full">
{cardsColuna.length}
</span>
</div>
<div className="flex items-center gap-1">
<button onClick={() => editarColuna(col)} className="p-1 text-slate-400 hover:text-slate-600">
<Pencil size={13} />
</button>
<button onClick={() => apagarColuna(col)} className="p-1 text-slate-400 hover:text-red-500">
<Trash2 size={13} />
</button>
</div>
</div>

<div className="space-y-2 min-h-[80px]">
{cardsColuna.map(card => {
const est = estiloCard(card, col)
return (
<div
key={card.id}
draggable={!card.eh_assistencia}
onDragStart={e => {
  cardArrastadoId.current = card.id
  e.dataTransfer.effectAllowed = 'copyMove'
  e.dataTransfer.setData('text/plain', card.id)
}}
onDragEnd={() => { cardArrastadoId.current = null; setCardAlvoMesclagem(null); setColunaArrastando(null) }}
onDragOver={e => {
  const origem = cards.find(c => c.id === cardArrastadoId.current)
  if (!podeMesclarCards || !podeReceberMesclagem(origem, card)) return
  e.preventDefault()
  e.stopPropagation()
  e.dataTransfer.dropEffect = 'copy'
  if (cardAlvoMesclagem !== card.id) setCardAlvoMesclagem(card.id)
}}
onDragLeave={() => { if (cardAlvoMesclagem === card.id) setCardAlvoMesclagem(null) }}
onDrop={e => {
  const origem = cards.find(c => c.id === cardArrastadoId.current)
  if (podeMesclarCards && podeReceberMesclagem(origem, card)) void handleDropSobreCard(e, card)
}}
onClick={() => { if (!mesclandoCards) abrirCardOuAssistencia(card) }}
style={est ? { backgroundColor: est.fundo, borderColor: est.fundo } : undefined}
className={`rounded-xl border-2 p-3 cursor-pointer hover:shadow-md transition ${
est ? (est.alerta ? 'shadow-md' : 'shadow-sm') : 'bg-white border-slate-200'
} ${cardAlvoMesclagem === card.id ? 'ring-4 ring-blue-500 ring-offset-2' : ''}`}
>
<div className="flex items-center gap-2 mb-1">
<div
className="p-1 rounded"
style={est ? { backgroundColor: 'rgba(255,255,255,0.3)' } : undefined}
>
{card.eh_assistencia
? <Wrench size={12} style={{ color: est ? est.texto : '#8b5cf6' }} />
: (card as any).modo_entrada === 'detalhado'
? <Camera size={12} style={{ color: est ? est.texto : '#059669' }} />
: <FileText size={12} style={{ color: est ? est.texto : '#2563eb' }} />}
</div>
<p className="font-medium text-sm truncate flex-1" style={{ color: est ? est.texto : '#1e293b' }}>
{card.cliente_nome}
</p>
{card.temperatura && temperaturaInfo[card.temperatura] && (
<span className="text-xs flex-shrink-0" title={temperaturaInfo[card.temperatura].label}>
{temperaturaInfo[card.temperatura].emoji}
</span>
)}
</div>
{!card.eh_assistencia && card.numero && <p className="mb-1 text-xs font-bold" style={{color:est ? est.texto : '#334155'}}>Orçamento nº {card.numero}</p>}
{!card.eh_assistencia && card.obra_id && obrasPorId[card.obra_id] && (
<div className="mb-1 space-y-0.5 text-[11px] leading-4" style={{color:est ? est.texto : '#475569'}}>
  <p className="flex items-start gap-1"><Building2 size={12} className="mt-0.5 shrink-0"/><span className="line-clamp-1">{obrasPorId[card.obra_id].nome}</span></p>
  {enderecoCompletoObra(obrasPorId[card.obra_id]) && <p className="flex items-start gap-1"><MapPin size={12} className="mt-0.5 shrink-0"/><span className="line-clamp-2">{enderecoCompletoObra(obrasPorId[card.obra_id])}</span></p>}
  {!enderecoCompletoObra(obrasPorId[card.obra_id]) && localizacaoRegistradaNaObra(obrasPorId[card.obra_id].observacoes) && <p className="flex items-center gap-1"><MapPin size={12}/> GPS cadastrado</p>}
</div>
)}
{!card.eh_assistencia && !card.obra_id && card.cidade && <p className="mb-1 text-[11px]" style={{color:est ? est.texto : '#64748b'}}><MapPin size={11} className="mr-1 inline"/>{card.cidade}</p>}
{!card.eh_assistencia && (card.modo_entrada === 'whatsapp' || (Array.isArray(card.ia_fontes?.origem_cards) && card.ia_fontes.origem_cards.length > 0)) && (
<div data-whatsapp-resumo-card="true" className="mb-2 rounded-lg border border-white/35 bg-white/15 p-2" style={{ color: est ? est.texto : '#334155' }}>
  <div className="mb-1 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
    <MessageCircle size={13} className="shrink-0" />
    <span>Via WhatsApp · notas do pedido</span>
    {Array.isArray(card.ia_fontes?.anexos) && card.ia_fontes.anexos.length > 0 && (
      <span className="rounded-full bg-white/30 px-1.5 py-0.5 text-[10px]">{card.ia_fontes.anexos.length} anexo(s)</span>
    )}
  </div>
  <p className="line-clamp-3 whitespace-pre-line break-words text-[11px] leading-4" style={{ opacity: 0.92 }}>
    {String(card.ia_fontes?.conteudo_bruto || card.descricao_livre || '').trim() || 'Pedido recebido do WhatsApp. Confira os detalhes.'}
  </p>
  <p className="mt-1.5 text-[10px] font-semibold underline underline-offset-2" style={{ opacity: 0.92 }}>
    Abrir card para ver mensagens, fotos, áudios, vídeos e arquivos
  </p>
</div>
)}
{!card.eh_assistencia && card.modo_entrada === 'whatsapp' && !card.orcamento_finalizado_em && <EtiquetasPedidoGrupo card={card} />}
{card.ia_criado && card.ia_validacao_status === 'aguardando' && !card.eh_assistencia && (
<span
className="inline-block text-[10px] px-1.5 py-0.5 rounded-full font-semibold mb-1 bg-violet-100 text-violet-700"
title="Orçamento montado pela IA e ainda não conferido"
>
IA · validar
</span>
)}
{card.eh_assistencia ? (
<>
<span
className="inline-block text-[10px] px-1.5 py-0.5 rounded-full font-medium mb-1"
style={{ backgroundColor: 'rgba(255,255,255,0.35)', color: est ? est.texto : '#8b5cf6' }}
>
Assistência
</span>
{card.descricao_livre && (
<p className="text-xs line-clamp-2" style={{ color: est ? est.texto : '#94a3b8', opacity: est ? 0.9 : 1 }}>
{card.descricao_livre}
</p>
)}
</>
) : (
<>
<p className="text-xs mb-1" style={{ color: est ? est.texto : '#64748b', opacity: est ? 0.9 : 1 }}>
{(card as any).itens?.length > 1
? `${(card as any).itens.length} esquadrias`
: `${tipoLabels[card.tipo_esquadria] || card.tipo_esquadria}${card.largura_mm ? ` — ${card.largura_mm}×${card.altura_mm}mm` : ''}`}
</p>
{card.descricao_livre && card.modo_entrada !== 'whatsapp' && (
<p className="text-xs line-clamp-2" style={{ color: est ? est.texto : '#94a3b8', opacity: est ? 0.8 : 1 }}>
{card.descricao_livre}
</p>
)}
</>
)}
{!card.eh_assistencia && (
<p
data-kanban-entrada="true"
className="text-xs flex items-center gap-1 mt-1"
style={{ color: est ? est.texto : '#94a3b8', opacity: est ? 0.85 : 1 }}
>
📅 Entrada: {formatarDataBR(card.kanban_entrada_em || card.created_at)}
</p>
)}
{card.criado_por_nome && (
<p className="text-xs flex items-center gap-1 mt-1" style={{ color: est ? est.texto : '#94a3b8', opacity: est ? 0.85 : 1 }}>
<User size={11} /> {card.criado_por_nome}
</p>
)}
{!card.eh_assistencia && card.valor_estimado != null && (
<p className="text-xs font-semibold mt-1" style={{ color: est ? est.texto : '#059669' }}>
{formatarMoedaBRL(card.valor_estimado)}
</p>
)}
{!card.eh_assistencia && colunaDeVenda(col) && (
<div className="mt-2 rounded-lg border border-emerald-200 bg-white/70 px-2 py-1.5" onClick={e => e.stopPropagation()}>
  <p className="text-[11px] font-semibold text-emerald-800">Venda: {mostrarDataVenda(card)}</p>
  {podeCorrigirDataVenda && (
    <button type="button" onClick={e => {e.stopPropagation();abrirCorrecaoDataVenda(card)}}
      className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-blue-700 hover:underline"
      title="Corrigir a data da venda para o Kanban e relatórios">
      <Pencil size={11}/> Corrigir data da venda
    </button>
  )}
</div>
)}
{!card.eh_assistencia && ehEmAndamento(col.nome) && (
<p className="mt-1 rounded-md bg-white/50 px-2 py-1 text-[11px] font-medium" style={{color:est ? est.texto : '#92400e'}} title={card.kanban_motivo_andamento || ''}>
⏳ {card.kanban_motivo_andamento || 'Motivo pendente de registro'}
</p>
)}
{!card.eh_assistencia && ehOrcamentoWVetro(card) && (
<p className="text-xs font-semibold mt-1" style={{ color: est ? est.texto : (wvetroAguardandoValidacao(card) ? '#b45309' : '#047857') }}>
{wvetroAguardandoValidacao(card)
? `W.Vetro #${numeroWVetroCard(card)} · aguardando validação`
: `W.Vetro #${numeroWVetroCard(card)} · validado`}
</p>
)}
{!card.eh_assistencia && !ehOrcamentoWVetro(card) && (card.orcamento_finalizado_em && card.orcamento_iniciado_em ? (
<p className="text-xs flex items-center gap-1 mt-1" style={{ color: est ? est.texto : '#94a3b8', opacity: est ? 0.85 : 1 }}>
<Clock size={11} /> Levou {formatarDuracao(card.orcamento_iniciado_em, card.orcamento_finalizado_em)}
</p>
) : card.orcamento_iniciado_em ? (
<p className="text-xs flex items-center gap-1 mt-1" style={{ color: est ? est.texto : '#6366f1', opacity: est ? 0.9 : 1 }}>
<Play size={11} /> Em andamento
</p>
) : null)}
</div>
)
})}
</div>
</div>
)
})}

<button
onClick={novaColuna}
className="flex-shrink-0 w-[86vw] max-w-72 snap-start h-12 flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 text-slate-400 hover:border-brand-navy hover:text-brand-navy transition"
>
<Plus size={16} /> Nova coluna
</button>
</div>
</main>

{cardCorrigirVenda && (
<div role="dialog" aria-modal="true" aria-label="Corrigir data de venda"
  className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4">
  <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl space-y-4">
    <div className="flex items-start justify-between gap-3">
      <div>
        <h3 className="text-lg font-bold text-slate-900">Corrigir data da venda</h3>
        <p className="mt-1 text-sm text-slate-600">{cardCorrigirVenda.cliente_nome}</p>
      </div>
      <button type="button" disabled={salvandoDataVenda} onClick={() => setCardCorrigirVenda(null)}
        className="rounded-lg p-1 text-slate-500 hover:bg-slate-100" aria-label="Fechar correção"><X size={18}/></button>
    </div>
    <p className="text-sm text-slate-700">Data registrada: <strong>{mostrarDataVenda(cardCorrigirVenda)}</strong></p>
    <label className="block text-sm font-semibold text-slate-700">Data real da venda
      <input type="date" value={novaDataVenda} onChange={e => setNovaDataVenda(e.target.value)}
        max={dataVendaEfetivaYmd({ created_at: new Date().toISOString() }) || undefined}
        className="mt-1 block w-full rounded-lg border border-slate-300 p-2.5 text-sm" />
    </label>
    <label className="block text-sm font-semibold text-slate-700">Motivo da correção (obrigatório)
      <textarea rows={3} maxLength={1000} value={motivoDataVenda}
        onChange={e => setMotivoDataVenda(e.target.value)}
        placeholder="Ex.: venda confirmada no mês anterior; regularização do histórico"
        className="mt-1 block w-full rounded-lg border border-slate-300 p-2.5 text-sm" />
    </label>
    <p className="text-xs text-slate-600">A data do orçamento, a movimentação e o financeiro não serão alterados. O card passa a aparecer no mês correto e os relatórios comerciais usarão essa data. O histórico registra quem corrigiu e por quê.</p>
    {erroDataVenda && <p role="alert" className="rounded-lg bg-red-50 p-2 text-xs font-semibold text-red-700">{erroDataVenda}</p>}
    <div className="flex justify-end gap-2">
      <button type="button" disabled={salvandoDataVenda} onClick={() => setCardCorrigirVenda(null)}
        className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold">Cancelar</button>
      <button type="button" disabled={salvandoDataVenda || motivoDataVenda.trim().length < 8 || !novaDataVenda || novaDataVenda === dataVendaCard(cardCorrigirVenda)}
        onClick={() => void confirmarCorrecaoDataVenda()}
        className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
        {salvandoDataVenda ? 'Salvando...' : 'Salvar data da venda'}
      </button>
    </div>
  </div>
</div>
)}

{cardSelecionado && editando && (
<div className="fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center p-0 sm:p-4 z-50">
<div className={"bg-white rounded-t-2xl sm:rounded-2xl w-full max-h-[92vh] sm:max-h-[85vh] overflow-y-auto pb-28 md:pb-0 " + ((cardSelecionado.modo_entrada === "whatsapp" || (Array.isArray(cardSelecionado.ia_fontes?.origem_cards) && cardSelecionado.ia_fontes.origem_cards.length > 0)) ? "max-w-4xl" : "max-w-md")}>
<div className="flex items-center justify-between p-5 border-b border-slate-100 sticky top-0 bg-white">
<div>
<h3 className="font-bold text-slate-800">Orçamento · detalhes e histórico</h3>
{(cardSelecionado.modo_entrada === "whatsapp" || (Array.isArray(cardSelecionado.ia_fontes?.origem_cards) && cardSelecionado.ia_fontes.origem_cards.length > 0)) && <span className="mt-1 inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">Via WhatsApp · notas e mídias</span>}
<p className="text-[11px] text-slate-400">Abertura, alterações e saídas ficam registradas.</p>
</div>
<button onClick={tentarFechar} className="p-1 text-slate-400 hover:text-slate-600">
<X size={18} />
</button>
</div>

<div className="p-5 space-y-4">
{cardSelecionado.modo_entrada === "whatsapp" && !cardSelecionado.eh_assistencia && <PainelPedidoGrupo key={'g'+cardSelecionado.id} card={cardSelecionado} eu={usuario?.id || null} ehMaster={usuario?.role === 'master'} aoMudar={patch => {
const id = cardSelecionado.id
setCardSelecionado(prev => prev?.id === id ? { ...prev, ...patch } : prev)
setEditando(prev => prev?.id === id ? { ...prev, ...patch } : prev)
setCards(prev => prev.map(c => c.id === id ? { ...c, ...patch } : c))
void listarHistorico(id).then(setHistorico).catch(() => {})
}}/>}
{(cardSelecionado.modo_entrada === "whatsapp" || (Array.isArray(cardSelecionado.ia_fontes?.origem_cards) && cardSelecionado.ia_fontes.origem_cards.length > 0)) && <WhatsAppOrcamentoNotas key={cardSelecionado.id} card={cardSelecionado}/>}
<div id="atlas-campos-orcamento" />
<VendedorOrcamento key={'v'+cardSelecionado.id} orcamentoId={cardSelecionado.id}/>
<ParceirosNegociacao key={cardSelecionado.id} orcamentoId={cardSelecionado.id}/>
<section data-orcamento-localizacao="true" className="rounded-xl border border-blue-100 bg-blue-50/60 p-3 text-sm">
  <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-blue-700">Cliente e local da obra</p>
  <p className="flex items-start gap-2 font-bold text-slate-800"><User size={16} className="mt-0.5 shrink-0"/>{cardSelecionado.cliente_nome}</p>
  {cardSelecionado.numero && <p className="mt-1 text-xs font-bold text-slate-800">Orçamento nº {cardSelecionado.numero}{numeroWVetroCard(cardSelecionado) ? ` · W.Vetro nº ${numeroWVetroCard(cardSelecionado)}` : ''}</p>}
  {cardSelecionado.cliente_whatsapp && <p className="mt-2 flex items-start gap-2 text-xs text-slate-700"><Phone size={14} className="shrink-0"/>{cardSelecionado.cliente_whatsapp}</p>}
  {(cardSelecionado as any).wvetro_fluxo?.numero && <OutrosWVetroDoCard key={'w'+cardSelecionado.id} cardId={cardSelecionado.id} principal={String((cardSelecionado as any).wvetro_fluxo.numero)} />}
  {cardSelecionado.cliente_id && <EnderecosDoCard key={'e'+cardSelecionado.id} clienteId={cardSelecionado.cliente_id} clienteNome={cardSelecionado.cliente_nome} obraId={cardSelecionado.obra_id || null} aoSalvarObra={o=>setObrasPorId(prev=>({...prev,[o.id]:o}))} aoCompartilhar={t=>void enviarLocalizacao(t,'Localização do cliente')}/>}
  {cardSelecionado.obra_id && obrasPorId[cardSelecionado.obra_id] ? (
    <div className="mt-2 space-y-1 border-t border-blue-100 pt-2">
      <p className="flex items-start gap-2 font-semibold text-slate-800"><Building2 size={15} className="mt-0.5 shrink-0"/>{obrasPorId[cardSelecionado.obra_id].nome}</p>
      {obrasPorId[cardSelecionado.obra_id].endereco?.trim() ? (
        <p className="flex items-start gap-2 text-xs text-slate-700"><MapPin size={14} className="mt-0.5 shrink-0"/>{enderecoCompletoObra(obrasPorId[cardSelecionado.obra_id])}</p>
      ) : <p className="text-xs text-amber-700">Endereço da obra ainda não cadastrado.</p>}
      {localizacaoRegistradaNaObra(obrasPorId[cardSelecionado.obra_id].observacoes) && <p className="text-[11px] text-emerald-700">GPS da obra registrado{obrasPorId[cardSelecionado.obra_id].observacoes?.includes('Localização conferida: Sim') ? ' · Confirmado' : ' · Confira o ponto no mapa'}</p>}
      {!obrasPorId[cardSelecionado.obra_id].bairro?.trim() && (localizacaoRegistradaNaObra(obrasPorId[cardSelecionado.obra_id].observacoes) || cepDaObra(obrasPorId[cardSelecionado.obra_id])) && <div className="rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-900">
        <p>Bairro ainda não informado.</p>
        {!bairroSugerido && <button type="button" disabled={buscandoBairro||salvandoBairro} onClick={()=>void sugerirBairro(obrasPorId[cardSelecionado.obra_id!])} className="mt-1 rounded-md border border-amber-300 bg-white px-2 py-1.5 font-semibold disabled:opacity-50">{buscandoBairro?'Consultando...':'Buscar bairro'}</button>}
        {bairroSugerido?.obraId===cardSelecionado.obra_id && <div className="mt-2 space-y-1">
          <p>Bairro encontrado: <strong>{bairroSugerido.bairro}</strong>. Confira antes de salvar.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={salvandoBairro} onClick={()=>void confirmarBairroDaObra(obrasPorId[cardSelecionado.obra_id!])} className="rounded-md bg-amber-700 px-2 py-1.5 font-semibold text-white disabled:opacity-50">{salvandoBairro?'Salvando...':'Confirmar e salvar bairro'}</button>
            <button type="button" onClick={()=>setBairroSugerido(null)} className="rounded-md border bg-white px-2 py-1.5 font-semibold">Descartar</button>
          </div>
        </div>}
        {avisoBairro && <p role="status" className="mt-1">{avisoBairro}</p>}
      </div>}
      {avisoBairro && !!obrasPorId[cardSelecionado.obra_id].bairro?.trim() && <p role="status" className="text-xs text-emerald-700">{avisoBairro}</p>}
      {linkRotaObra({coordenadas:localizacaoRegistradaNaObra(obrasPorId[cardSelecionado.obra_id].observacoes),endereco:obrasPorId[cardSelecionado.obra_id].endereco ? enderecoCompletoObra(obrasPorId[cardSelecionado.obra_id]) : null}) && (
        <a href={linkRotaObra({coordenadas:localizacaoRegistradaNaObra(obrasPorId[cardSelecionado.obra_id].observacoes),endereco:obrasPorId[cardSelecionado.obra_id].endereco ? enderecoCompletoObra(obrasPorId[cardSelecionado.obra_id]) : null})!} target="_blank" rel="noopener noreferrer"
          className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-bold text-blue-700"><MapPin size={14}/> Abrir rota no mapa</a>
      )}
      {linkRotaObra({coordenadas:localizacaoRegistradaNaObra(obrasPorId[cardSelecionado.obra_id].observacoes),endereco:obrasPorId[cardSelecionado.obra_id].endereco ? enderecoCompletoObra(obrasPorId[cardSelecionado.obra_id]) : null}) && (
        <button type="button" data-compartilhar-localizacao="true"
          onClick={()=>void compartilharLocalizacaoObra(obrasPorId[cardSelecionado.obra_id!], cardSelecionado.cliente_nome)}
          className="ml-2 mt-2 inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs font-bold text-blue-700"><Share2 size={14}/> Compartilhar localização</button>
      )}
      {avisoCompartilhar && <p role="status" className="text-xs text-emerald-700">{avisoCompartilhar}</p>}
      <Link href={`/obras/${cardSelecionado.obra_id}`} className="ml-2 inline-flex text-xs font-semibold text-blue-700 underline">Ver obra</Link>
    </div>
  ) : cardSelecionado.obra_id ? <p className="mt-2 text-xs text-slate-500">{statusLocais === 'carregando' ? 'Consultando o endereço da obra...' : statusLocais === 'erro' ? 'Não foi possível consultar o endereço. Você pode abrir a obra pelo Cliente 360.' : 'Obra vinculada indisponível para consulta.'}</p>
    : <p className="mt-2 text-xs text-amber-700">Este orçamento antigo não tem obra vinculada. Confira a obra no Cliente 360.</p>}
  {cardSelecionado.cliente_id && <Link href={`/clientes/${cardSelecionado.cliente_id}`} className="mt-2 inline-flex text-xs font-semibold text-blue-700 underline">Abrir Cliente 360</Link>}
  {usuario?.role === 'master' && !cardSelecionado.eh_assistencia && (
    <button type="button"
      disabled={salvando || sincronizandoWVetro || carregandoTrocaCliente}
      onClick={() => {
        setAbrirTrocaCliente(v => !v)
        setPreviaTrocaCliente(null)
        setResultadosClienteTroca([])
        setObraIdTrocaCliente('')
        setMotivoTrocaCliente('')
        setConfirmouTrocaCliente(false)
        setBuscaClienteTroca(cardSelecionado.cliente_nome.split(' ')[0] || '')
        setMensagemTrocaCliente('')
      }}
      className="ml-3 mt-2 inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-white px-2.5 py-1.5 text-xs font-bold text-blue-800 hover:bg-blue-100 disabled:opacity-50">
      <User size={13}/> Trocar cliente vinculado
    </button>
  )}
  {mensagemTrocaCliente && <p role="status" className="mt-2 rounded-lg border border-blue-200 bg-white px-3 py-2 text-xs text-blue-900">{mensagemTrocaCliente}</p>}
  {abrirTrocaCliente && usuario?.role === 'master' && (
    <div className="mt-3 space-y-3 rounded-xl border border-blue-200 bg-white p-3">
      <div>
        <p className="text-sm font-bold text-slate-900">Corrigir cadastro deste orçamento</p>
        <p className="mt-1 text-xs text-slate-600">Atual: <b>{cardSelecionado.cliente_nome}</b>. O Master pode selecionar outro Cliente 360 ativo. Salve eventuais edições do orçamento antes de realizar a troca.</p>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-[155px] flex-1 text-xs font-semibold text-slate-600">
          Buscar cliente correto
          <input type="search" value={buscaClienteTroca} placeholder="Nome do cliente"
            onChange={e => { setBuscaClienteTroca(e.target.value); setResultadosClienteTroca([]); setPreviaTrocaCliente(null); setConfirmouTrocaCliente(false) }}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void buscarClientesParaTroca() } }}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </label>
        <button type="button" disabled={carregandoTrocaCliente || buscaClienteTroca.trim().length < 2}
          onClick={() => void buscarClientesParaTroca()}
          className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
          {carregandoTrocaCliente ? <Loader2 size={13} className="animate-spin"/> : <Search size={13}/>}
          Procurar
        </button>
      </div>
      {resultadosClienteTroca.length > 0 && (
        <div className="max-h-40 space-y-1 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2">
          {resultadosClienteTroca.map(c => (
            <button type="button" key={c.id} disabled={carregandoTrocaCliente || c.id === cardSelecionado.cliente_id}
              onClick={() => void selecionarClienteParaTroca(c.id)}
              className="block w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs hover:bg-blue-50 disabled:opacity-50">
              <b className="block text-slate-900">{c.nome}</b>
              <span className="text-slate-500">{c.cidade || 'Cidade não informada'}{c.id === cardSelecionado.cliente_id ? ' · cadastro atual' : ''}</span>
            </button>
          ))}
        </div>
      )}
      {previaTrocaCliente && (
        <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
          <p className="text-xs font-bold text-slate-800">Prévia da troca — nada foi alterado</p>
          <dl className="space-y-2 text-xs text-slate-700">
            <div><dt className="font-semibold text-slate-500">Cadastro realmente vinculado (atual)</dt><dd className="font-semibold text-amber-800">{previaTrocaCliente.clienteAnterior.nome}</dd></div>
            {previaTrocaCliente.nomeExibidoNoCard && previaTrocaCliente.nomeExibidoNoCard !== previaTrocaCliente.clienteAnterior.nome && <div><dt className="font-semibold text-slate-500">Nome escrito no orçamento</dt><dd>{previaTrocaCliente.nomeExibidoNoCard}</dd></div>}
            <div><dt className="font-semibold text-slate-500">Cadastro correto</dt><dd className="font-bold text-blue-800">{previaTrocaCliente.clienteNovo.nome}</dd></div>
            <div><dt className="font-semibold text-slate-500">WhatsApp após a troca</dt><dd>{previaTrocaCliente.novoWhatsapp || 'Não informado'}</dd></div>
            <div><dt className="font-semibold text-slate-500">Obra atualmente vinculada</dt><dd>{previaTrocaCliente.obraAnterior?.nome || 'Nenhuma'}</dd></div>
          </dl>
          {previaTrocaCliente.motivosBloqueio.length > 0 ? (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs font-semibold text-red-800">
              {previaTrocaCliente.motivosBloqueio.map((motivo, i) => <p key={i}>{motivo}</p>)}
            </div>
          ) : <>
            <label className="block text-xs font-semibold text-slate-700">
              Obra para vincular ao cadastro correto
              <select value={obraIdTrocaCliente} onChange={e => { setObraIdTrocaCliente(e.target.value); setConfirmouTrocaCliente(false) }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs">
                <option value="">Selecione a obra de destino</option>
                <option value="__sem_obra__">Sem obra vinculada por enquanto</option>
                {previaTrocaCliente.obrasDestino.map(obra => <option key={obra.id} value={obra.id}>{obra.nome}{obra.cidade ? ' · ' + obra.cidade : ''}</option>)}
              </select>
            </label>
            {previaTrocaCliente.obraAnterior && <p className="text-[11px] text-amber-800">
              A obra anterior continuará no cadastro antigo, sem ser apagada. Escolha uma obra do novo cliente para não misturar cadastros.
            </p>}
            <label className="block text-xs font-semibold text-slate-700">
              Motivo da correção
              <textarea rows={2} maxLength={500} value={motivoTrocaCliente}
                onChange={e => setMotivoTrocaCliente(e.target.value)}
                placeholder="Ex.: Dois cadastros da mesma pessoa. Corrigindo para o cadastro completo."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"/>
            </label>
            <label className="flex items-start gap-2 text-xs text-slate-700">
              <input type="checkbox" className="mt-0.5" checked={confirmouTrocaCliente} onChange={e => setConfirmouTrocaCliente(e.target.checked)}/>
              Confirmo que {previaTrocaCliente.clienteAnterior.nome} e {previaTrocaCliente.clienteNovo.nome} correspondem à mesma pessoa ou que esta é a correção autorizada do cadastro.
            </label>
            <button type="button" onClick={() => void confirmarTrocaDeCliente()}
              disabled={carregandoTrocaCliente || !confirmouTrocaCliente || !obraIdTrocaCliente || motivoTrocaCliente.trim().length < 8}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
              {carregandoTrocaCliente ? <Loader2 size={13} className="animate-spin"/> : <CheckCircle2 size={13}/>}
              {carregandoTrocaCliente ? 'Alterando...' : 'Confirmar troca deste cliente'}
            </button>
          </>}
        </div>
      )}
      <p className="text-[11px] text-slate-500">A correção altera somente o vínculo do cliente, o WhatsApp associado e a obra escolhida. Valores, tipologias, medidas, imagens, anexos e histórico existente são preservados.</p>
    </div>
  )}
</section>
{naPrimeiraColuna && !sessaoAtiva && !podeEditarSemIniciar ? (
<div className="text-center py-10 space-y-4">
<p className="text-xs text-slate-400 uppercase tracking-wide">Cliente</p>
<p className="text-2xl font-bold text-slate-800">{cardSelecionado.cliente_nome}</p>
{editando.orcamento_iniciado_em && (
<p className="text-xs text-brand-navy">
Em andamento há {formatarDuracao(editando.orcamento_iniciado_em, new Date(agora).toISOString())}
</p>
)}
<button
onClick={editando.orcamento_iniciado_em ? retornarOrcamento : iniciarOrcamento}
className="w-full py-3 flex items-center justify-center gap-2 bg-brand-navy text-white rounded-xl font-medium hover:bg-brand-navyDark transition"
>
<Play size={16} /> {editando.orcamento_iniciado_em ? 'Retornar orçamento' : 'Iniciar orçamento'}
</button>
<p className="text-xs text-slate-400">
{editando.orcamento_iniciado_em
? 'Clique para continuar de onde parou.'
: 'Os detalhes do pedido liberam depois de iniciar.'}
</p>
<Link
href={`/orcamento-rapido?cliente=${encodeURIComponent(cardSelecionado.cliente_id || '')}&adicionarAo=${encodeURIComponent(cardSelecionado.id)}`}
className="w-full py-3 flex items-center justify-center gap-2 border border-brand-navy text-brand-navy bg-white rounded-xl font-medium hover:bg-slate-50 transition"
>
<Plus size={16} /> Adicionar tipologia
</Link>
{podeRetirarCard && (
<button
disabled={salvandoRetirada}
onClick={retirarCard}
className="w-full py-2 flex items-center justify-center gap-1.5 text-red-500 text-xs font-medium hover:bg-red-50 rounded-lg transition"
>
<Trash2 size={13} /> Retirar card duplicado/incorreto
</button>
)}
</div>
) : (
<>
<div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
<div className="font-medium text-slate-700">
Card adicionado em {new Date(cardSelecionado.kanban_entrada_em || cardSelecionado.created_at).toLocaleString('pt-BR')}
</div>
{cardSelecionado.criado_por_nome && (
<div className="mt-1 flex items-center gap-1.5">
<User size={13} /> Solicitado por {cardSelecionado.criado_por_nome}
</div>
)}
</div>
{ehOrcamentoWVetro(cardSelecionado) && (
<div id="wvetro-valor-venda" className="rounded-xl border border-blue-200 bg-white p-3 space-y-3">
  <div>
    <p className="text-sm font-bold text-slate-900">Conferência do valor de venda · W.Vetro #{numeroWVetroCard(cardSelecionado)}</p>
    <p className="mt-1 text-xs text-slate-600">O valor importado é apenas referência. Confira o preço contratado e corrija o total se necessário, sem alterar preços individuais ou custos das esquadrias.</p>
  </div>
  <div className="grid grid-cols-2 gap-2 text-xs">
    <div className="rounded-lg bg-slate-50 border p-2"><span className="text-slate-500">Origem W.Vetro</span><b className="mt-1 block">{valorOrigemVendaWVetro(fluxoWVetro(cardSelecionado)) == null ? 'Não informado' : formatarMoedaBRL(valorOrigemVendaWVetro(fluxoWVetro(cardSelecionado)))}</b></div>
    <div className="rounded-lg bg-slate-50 border p-2"><span className="text-slate-500">Atual no Atlas</span><b className="mt-1 block">{cardSelecionado.valor_estimado == null ? 'Não informado' : formatarMoedaBRL(cardSelecionado.valor_estimado)}</b></div>
  </div>
  {fluxoWVetro(cardSelecionado).valor_venda_conferencia?.conferido_em&&<p className="text-xs font-medium text-emerald-700">Última conferência: {fluxoWVetro(cardSelecionado).valor_venda_conferencia.status==='corrigido'?'valor corrigido':'valor validado'} por {fluxoWVetro(cardSelecionado).valor_venda_conferencia.conferido_por_nome||'usuário'} em {new Date(fluxoWVetro(cardSelecionado).valor_venda_conferencia.conferido_em).toLocaleString('pt-BR')}</p>}
  <label className="block text-xs font-medium text-slate-700">Valor total correto da venda
    <input type="text" inputMode="numeric" value={valorVendaWVetroDraft}
      disabled={conferindoValorVendaWVetro||validandoWVetro||sincronizandoWVetro}
      onChange={e=>{const digitos=e.target.value.replace(/\D/g,'').slice(0,11);setValorVendaWVetroDraft(digitos?formatarMoedaBRL(Number(digitos)/100):'')}}
      placeholder="R$ 0,00" className="mt-1 w-full rounded-lg border border-slate-300 p-2.5 text-sm"/>
  </label>
  <label className="block text-xs font-medium text-slate-700">Motivo da correção
    <textarea rows={2} maxLength={500} value={motivoValorVendaWVetro}
      disabled={conferindoValorVendaWVetro||validandoWVetro||sincronizandoWVetro}
      onChange={e=>setMotivoValorVendaWVetro(e.target.value)}
      placeholder="Ex.: valor conferido no orçamento vendido W.Vetro"
      className="mt-1 w-full rounded-lg border border-slate-300 p-2 text-sm"/>
  </label>
  <div className="flex flex-wrap gap-2">
    <button type="button" onClick={()=>void conferirValorVendaWVetro('validar')}
      disabled={conferindoValorVendaWVetro||validandoWVetro||sincronizandoWVetro||centavosVendaWVetro(cardSelecionado.valor_estimado)==null}
      className="rounded-lg border border-emerald-300 px-3 py-2 text-xs font-bold text-emerald-800 disabled:opacity-50">Validar valor atual</button>
    <button type="button" onClick={()=>void conferirValorVendaWVetro('corrigir')}
      disabled={conferindoValorVendaWVetro||validandoWVetro||sincronizandoWVetro}
      className="rounded-lg bg-brand-navy px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{conferindoValorVendaWVetro?'Salvando...':'Corrigir valor de venda'}</button>
  </div>
  <p className="text-[11px] text-slate-500">Cada confirmação registra valor anterior, novo valor, responsável e data. Vendas já confirmadas são protegidas: a correção deve ocorrer na aba Venda/CMV.</p>
</div>
)}
{ehOrcamentoWVetro(cardSelecionado) && (
<div className="rounded-xl border border-blue-200 bg-blue-50 p-3">
<p className="text-xs font-bold text-blue-900">W.Vetro #{numeroWVetroCard(cardSelecionado)} · Conferência por esquadria</p>
<p className="mt-1 text-xs text-slate-600">{(cardSelecionado.itens||[]).filter(i=>statusItemWVetro(i,fluxoWVetro(cardSelecionado))!=='pendente').length} de {(cardSelecionado.itens||[]).length} esquadrias conferidas. Use “Está certo” ou “Corrigir e ensinar” em cada item abaixo.</p>
{(cardSelecionado.itens||[]).some(i=>statusItemWVetro(i,fluxoWVetro(cardSelecionado))==='pendente')&&<p role="status" className="mt-2 rounded-lg bg-amber-50 p-2 text-xs font-semibold text-amber-800">Faltam confirmar: esquadrias {(cardSelecionado.itens||[]).map((i,idx)=>statusItemWVetro(i,fluxoWVetro(cardSelecionado))==='pendente'?idx+1:null).filter(x=>x!==null).join(', ')}. As demais estão salvas.</p>}
{!(cardSelecionado.itens||[]).length&&<p className="mt-1 text-xs text-amber-800">Não há esquadrias importadas para conferir. Sincronize os itens antes de validar.</p>}
</div>
)}
{cardSelecionado.ia_criado && (
<div className={`rounded-xl border p-3 ${
cardSelecionado.ia_validacao_status === 'aguardando'
? 'border-violet-200 bg-violet-50'
: cardSelecionado.ia_validacao_status === 'corrigido'
? 'border-blue-200 bg-blue-50'
: 'border-emerald-200 bg-emerald-50'
}`}>
<div className="flex items-start gap-2">
<div className="mt-0.5 rounded-lg bg-white p-1.5 shadow-sm"><CheckCircle2 size={16} className={
cardSelecionado.ia_validacao_status === 'aguardando' ? 'text-violet-600' :
cardSelecionado.ia_validacao_status === 'corrigido' ? 'text-blue-600' : 'text-emerald-600'
}/></div>
<div className="min-w-0 flex-1">
<p className="text-xs font-bold text-slate-800">
{cardSelecionado.ia_validacao_status === 'aguardando'
? 'Criado pela IA · aguardando sua conferência'
: cardSelecionado.ia_validacao_status === 'corrigido'
? 'IA corrigida e aprendizado registrado'
: 'Dados da IA conferidos'}
</p>
<p className="mt-1 text-[11px] leading-4 text-slate-600">
{cardSelecionado.ia_validacao_status === 'aguardando'
? 'Confira nome, telefone, cidade, tipologia, folhas, medidas, cor e observações. Se mudar qualquer informação, use “Corrigir e ensinar”.'
: `Validado por ${cardSelecionado.ia_validado_por_nome || 'usuário'}${cardSelecionado.ia_validado_em ? ' em ' + new Date(cardSelecionado.ia_validado_em).toLocaleString('pt-BR') : ''}.`}
</p>
</div>
</div>
{cardSelecionado.ia_validacao_status === 'aguardando' && (
<div className="mt-3 grid grid-cols-2 gap-2">
<button
type="button"
disabled={validandoIA}
onClick={() => void validarOuCorrigirIA('validar')}
className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
>
{validandoIA ? 'Registrando...' : '✓ Está correto'}
</button>
<button
type="button"
disabled={validandoIA}
onClick={() => void validarOuCorrigirIA('corrigir')}
className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
>
{validandoIA ? 'Registrando...' : 'Corrigir e ensinar'}
</button>
</div>
)}
</div>
)}
{cardSelecionado.cliente_id && (
<Link href={`/clientes/${cardSelecionado.cliente_id}`} className="text-xs text-brand-navy hover:underline">
Ver histórico e negociação no CRM
</Link>
)}
<div className="flex flex-wrap gap-1.5">
{cardSelecionado.tipo_medida && (
<span className={`inline-block text-xs px-2 py-0.5 rounded-full font-medium ${
cardSelecionado.tipo_medida === 'final' ? 'bg-brand-tealLight text-brand-teal' : 'bg-slate-100 text-slate-600'
}`}>
{cardSelecionado.tipo_medida === 'final' ? 'Medida final' : 'Orçamento comum'}
</span>
)}
{cardSelecionado.temperatura && temperaturaInfo[cardSelecionado.temperatura] && (
<span className={`inline-block text-xs px-2 py-0.5 rounded-full font-medium ${temperaturaInfo[cardSelecionado.temperatura].fundo} ${temperaturaInfo[cardSelecionado.temperatura].texto}`}>
{temperaturaInfo[cardSelecionado.temperatura].emoji} {temperaturaInfo[cardSelecionado.temperatura].label}
</span>
)}
</div>

<div>
<label className="block text-xs text-slate-500 mb-1">Nome do cliente</label>
<input
type="text"
value={editando.cliente_nome || ''}
onChange={e => atualizarCampo('cliente_nome', e.target.value)}
className="w-full border border-slate-300 rounded-xl p-3 text-sm"
/>
</div>

<div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
<div>
<label className="block text-xs text-slate-500 mb-1 flex items-center gap-1"><Phone size={12} /> WhatsApp</label>
<input
type="text"
value={editando.cliente_whatsapp || ''}
onChange={e => atualizarCampo('cliente_whatsapp', e.target.value)}
className="w-full border border-slate-300 rounded-xl p-3 text-sm"
/>
</div>
<div>
<label className="block text-xs text-slate-500 mb-1 flex items-center gap-1"><MapPin size={12} /> Cidade</label>
<input
type="text"
value={editando.cidade || ''}
onChange={e => atualizarCampo('cidade', e.target.value)}
className="w-full border border-slate-300 rounded-xl p-3 text-sm"
/>
</div>
</div>

<div>
<label className="block text-xs text-slate-500 mb-1">Cor / Acabamento</label>
<div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
{([
{ value: 'preto', label: 'Preto' },
{ value: 'branco', label: 'Branco' },
{ value: 'madeirado', label: 'Amadeirado' },
{ value: 'outro', label: 'Outra cor' },
] as const).map(a => (
<button
key={a.value}
type="button"
onClick={() => atualizarCampo('acabamento', a.value)}
className={`p-2 rounded-lg text-xs border transition ${
editando.acabamento === a.value
? 'border-brand-navy bg-brand-navyLight text-brand-navyDark font-medium'
: 'border-slate-200 hover:border-slate-300 text-slate-600'
}`}
>
{a.label}
</button>
))}
</div>
{editando.acabamento === 'outro' && (
<input
type="text"
value={editando.acabamento_outro_texto || ''}
onChange={e => atualizarCampo('acabamento_outro_texto', e.target.value)}
placeholder="Qual cor?"
className="w-full border border-slate-300 rounded-xl p-3 text-sm mt-2"
/>
)}
</div>

<div>
<label className="block text-xs text-slate-500 mb-1">Contramarco</label>
<select
value={editando.contramarco || ''}
onChange={e => atualizarCampo('contramarco', e.target.value)}
className="w-full border border-slate-300 rounded-xl p-3 text-sm"
>
<option value="">—</option>
<option value="com">Com contramarco</option>
<option value="sem">Sem contramarco</option>
</select>
</div>

{editando.tipo_medida && (
<div>
<label className="block text-xs text-slate-500 mb-1">Tipo de medida</label>
<select
value={editando.tipo_medida || ''}
onChange={e => atualizarCampo('tipo_medida', e.target.value)}
className="w-full border border-slate-300 rounded-xl p-3 text-sm"
>
<option value="comum">Orçamento comum</option>
<option value="final">Medida final</option>
</select>
</div>
)}

<div>
<label className="block text-xs text-slate-500 mb-1">Temperatura do orçamento</label>
<div className="grid grid-cols-3 gap-2">
{(['quente', 'morno', 'frio'] as const).map(t => (
<button
key={t}
type="button"
onClick={() => atualizarCampo('temperatura', t)}
className={`p-2 rounded-lg text-xs border transition ${
editando.temperatura === t
? `${temperaturaInfo[t].borda} ${temperaturaInfo[t].fundo} ${temperaturaInfo[t].texto} font-medium`
: 'border-slate-200 hover:border-slate-300 text-slate-600'
}`}
>
{temperaturaInfo[t].emoji} {temperaturaInfo[t].label}
</button>
))}
</div>
</div>

<div className="grid grid-cols-2 gap-3">
<div>
<label className="block text-xs text-slate-500 mb-1 flex items-center gap-1"><Building2 size={12} /> Arquiteto/Eng.</label>
<input
type="text"
value={editando.arquiteto_nome || ''}
onChange={e => atualizarCampo('arquiteto_nome', e.target.value)}
className="w-full border border-slate-300 rounded-xl p-3 text-sm"
/>
</div>
<div>
<label className="block text-xs text-slate-500 mb-1">Contato</label>
<input
type="text"
value={editando.arquiteto_contato || ''}
onChange={e => atualizarCampo('arquiteto_contato', e.target.value)}
className="w-full border border-slate-300 rounded-xl p-3 text-sm"
/>
</div>
</div>

<div className="space-y-2">
<div className="flex items-center justify-between">
<label className="block text-xs text-slate-500">Esquadrias</label>
<button onClick={adicionarItemEdit} className="flex items-center gap-1 text-xs text-brand-navy hover:text-brand-navyDark">
<Plus size={13} /> Adicionar
</button>
</div>
{(editando.itens || []).map((item, i) => (
<fieldset disabled={validandoWVetro||sincronizandoWVetro} key={item.id} className="bg-slate-50 rounded-xl p-3 space-y-2">
<div className="flex items-center justify-between">
<span className="text-xs text-slate-400">Esquadria {i + 1}</span>
<button onClick={() => removerItemEdit(item.id)} className="p-1 text-red-400 hover:text-red-600">
<Trash2 size={13} />
</button>
</div>
{ehOrcamentoWVetro(cardSelecionado)&&<ConferenciaItemWVetro item={item} original={cardSelecionado.itens?.find(it=>it.id===item.id)} fluxo={fluxoWVetro(cardSelecionado)} cardId={cardSelecionado.id} catalogo={tipoLabels} ocupado={validandoWVetro||sincronizandoWVetro} onConfirmar={modo=>conferirItemWVetro(item.id,modo)} onTipo={(tipo,texto)=>atualizarTipoWVetro(item.id,tipo,texto)} onCampo={(campo,valor)=>atualizarItemEdit(item.id,campo,valor)} onRestaurar={()=>restaurarItemWVetro(item.id)}/>}
<label className="block text-xs text-slate-500">Ambiente</label>
<input
type="text"
value={item.ambiente || ''}
onChange={e => atualizarItemEdit(item.id, 'ambiente', e.target.value || null)}
placeholder="Ambiente (ex: Sala, Quarto 1, Cozinha...)"
className="w-full border border-slate-300 rounded-lg p-2 text-xs"
/>
{ehOrcamentoWVetro(cardSelecionado)?<TipoImportadoWVetro item={item} catalogo={tipoLabels} onTipo={(tipo,texto)=>atualizarTipoWVetro(item.id,tipo,texto)}/>:<>
<select
value={item.tipo_esquadria}
onChange={e => atualizarItemEdit(item.id, 'tipo_esquadria', e.target.value as TipoEsquadria)}
className="w-full border border-slate-300 rounded-lg p-2 text-xs"
>
{Object.entries(tipoLabels).map(([v, l]) => (
<option key={v} value={v}>{l}</option>
))}
</select>
{item.tipo_esquadria === 'outro' && (
<input
type="text"
value={item.tipo_outro_texto || ''}
onChange={e => atualizarItemEdit(item.id, 'tipo_outro_texto', e.target.value)}
placeholder="Qual é o tipo de esquadria?"
className="w-full border border-slate-300 rounded-lg p-2 text-xs"
/>
)}
</>}
<input
type="text"
value={item.folhas || ''}
onChange={e => atualizarItemEdit(item.id, 'folhas', e.target.value || null)}
placeholder="Quantidade de folhas (ex: 2 ou 2 fixas + 1 móvel)"
className="w-full border border-slate-300 rounded-lg p-2 text-xs"
/>
{ehOrcamentoWVetro(cardSelecionado)
 ? <EditorTecnicoWVetro item={item} original={cardSelecionado.itens?.find(it=>it.id===item.id)}
      onCampo={(campo,valor)=>atualizarItemEdit(item.id,campo,valor)}
      ocupado={validandoWVetro||sincronizandoWVetro}/>
 : (item.linha_nome || item.configuracao_nome || item.tipologia_id || Object.keys(item.variaveis || {}).length > 0) && (
<div className={`rounded-xl border p-3 text-xs ${item.configuracao_validada ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
<div className="flex flex-wrap items-center gap-2 mb-2">
{item.linha_nome && <span className="rounded-full bg-white px-2 py-1 border border-slate-200">Linha: {item.linha_nome}</span>}
{item.configuracao_nome && <span className="rounded-full bg-white px-2 py-1 border border-slate-200 font-semibold">{item.configuracao_nome}</span>}
<span className={`rounded-full px-2 py-1 font-semibold ${item.configuracao_status === 'validada' ? 'bg-emerald-100 text-emerald-700' : item.configuracao_status === 'preenchida' ? 'bg-blue-100 text-blue-700' : 'bg-amber-100 text-amber-800'}`}>
{item.configuracao_status === 'validada' ? 'Configuração validada' : item.configuracao_status === 'preenchida' ? 'Variáveis preenchidas' : 'Conferir configuração'}
</span>
</div>
{Object.keys(item.variaveis || {}).length > 0 && <div className="grid sm:grid-cols-2 gap-1 text-slate-600">{Object.entries(item.variaveis || {}).map(([chave, valor]) => <span key={chave}><strong>{chave.replace(/_/g, ' ')}:</strong> {String(valor).replace(/_/g, ' ')}</span>)}</div>}
</div>
)}
<div className="rounded-xl border border-slate-200 bg-white p-3 space-y-3">
<div className="flex items-center justify-between gap-2">
<p className="text-[11px] font-medium text-slate-600 flex items-center gap-1.5"><Camera size={12} /> Fotos coletadas em campo</p>
<label className="flex items-center gap-1 px-2 py-1.5 border border-dashed border-slate-300 rounded-lg text-xs text-slate-500 cursor-pointer hover:border-brand-navy hover:text-brand-navy">
<Plus size={12} /> Adicionar fotos
<input type="file" accept="image/*" multiple className="hidden" onChange={e => adicionarFotosItem(item.id, e.target.files)} />
</label>
</div>

{(item.foto_larguras_url || item.foto_alturas_url) && (
<div className="grid grid-cols-2 gap-3">
{item.foto_larguras_url && (
<a href={item.foto_larguras_url} target="_blank" rel="noreferrer" className="block rounded-xl border border-blue-200 bg-blue-50/40 p-2">
<div className="flex items-center justify-between mb-1.5">
<span className="text-[10px] font-bold tracking-wide text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">LARGURA</span>
<span className="text-[9px] text-blue-500">Foto da medida</span>
</div>
<img src={item.foto_larguras_url} alt="Foto da largura" className="w-full h-24 object-cover rounded-lg border border-blue-200" />
</a>
)}
{item.foto_alturas_url && (
<a href={item.foto_alturas_url} target="_blank" rel="noreferrer" className="block rounded-xl border border-emerald-200 bg-emerald-50/40 p-2">
<div className="flex items-center justify-between mb-1.5">
<span className="text-[10px] font-bold tracking-wide text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">ALTURA</span>
<span className="text-[9px] text-emerald-500">Foto da medida</span>
</div>
<img src={item.foto_alturas_url} alt="Foto da altura" className="w-full h-24 object-cover rounded-lg border border-emerald-200" />
</a>
)}
</div>
)}

{fotosGeraisDoItem(item).length > 0 && (
<div>
<p className="text-[10px] font-medium text-slate-500 mb-1.5">Outras fotos</p>
<div className="grid grid-cols-4 gap-2">
{fotosGeraisDoItem(item).map((url, fotoIndex) => (
<a key={`${url}-${fotoIndex}`} href={url} target="_blank" rel="noreferrer" className="block">
<img src={url} alt={`Foto geral ${fotoIndex + 1}`} className="w-full aspect-square object-cover rounded-lg border border-slate-200" />
</a>
))}
</div>
</div>
)}

{!item.foto_larguras_url && !item.foto_alturas_url && fotosGeraisDoItem(item).length === 0 && (
<p className="text-[11px] text-slate-400">Nenhuma foto coletada para esta esquadria.</p>
)}
<p className="text-[10px] text-slate-400">Largura e altura ficam identificadas pela foto original de cada medicao. Clique para abrir maior.</p>
</div>
{editando.tipo_medida === 'final' && (item.foto_larguras_url || item.foto_alturas_url) && (
<LeituraTrenaIA
item={item}
onAtualizar={(campo, valor) => atualizarItemEdit(item.id, campo, valor)}
/>
)}
{editando.tipo_medida === 'final' ? (
<div className="space-y-2">
<div>
<p className="text-[11px] text-slate-400 mb-1">Larguras (mm) — baixo, meio, cima</p>
<div className="grid grid-cols-3 gap-2">
<input
type="number"
value={item.largura_baixo_mm || ''}
onChange={e => atualizarItemEdit(item.id, 'largura_baixo_mm', parseFloat(e.target.value) || 0)}
placeholder="Baixo"
className="w-full border border-slate-300 rounded-lg p-2 text-xs"
/>
<input
type="number"
value={item.largura_meio_mm || ''}
onChange={e => atualizarItemEdit(item.id, 'largura_meio_mm', parseFloat(e.target.value) || 0)}
placeholder="Meio"
className="w-full border border-slate-300 rounded-lg p-2 text-xs"
/>
<input
type="number"
value={item.largura_cima_mm || ''}
onChange={e => atualizarItemEdit(item.id, 'largura_cima_mm', parseFloat(e.target.value) || 0)}
placeholder="Cima"
className="w-full border border-slate-300 rounded-lg p-2 text-xs"
/>
</div>
</div>
<div>
<p className="text-[11px] text-slate-400 mb-1">Alturas (mm) — direita, meio, esquerda</p>
<div className="grid grid-cols-3 gap-2">
<input
type="number"
value={item.altura_direita_mm || ''}
onChange={e => atualizarItemEdit(item.id, 'altura_direita_mm', parseFloat(e.target.value) || 0)}
placeholder="Direita"
className="w-full border border-slate-300 rounded-lg p-2 text-xs"
/>
<input
type="number"
value={item.altura_meio_mm || ''}
onChange={e => atualizarItemEdit(item.id, 'altura_meio_mm', parseFloat(e.target.value) || 0)}
placeholder="Meio"
className="w-full border border-slate-300 rounded-lg p-2 text-xs"
/>
<input
type="number"
value={item.altura_esquerda_mm || ''}
onChange={e => atualizarItemEdit(item.id, 'altura_esquerda_mm', parseFloat(e.target.value) || 0)}
placeholder="Esquerda"
className="w-full border border-slate-300 rounded-lg p-2 text-xs"
/>
</div>
</div>
<input
type="number"
value={item.quantidade || ''}
onChange={e => atualizarItemEdit(item.id, 'quantidade', parseInt(e.target.value) || 1)}
placeholder="Qtd"
className="w-full border border-slate-300 rounded-lg p-2 text-xs"
/>
</div>
) : (
<div className="grid grid-cols-3 gap-2">
<input
type="number"
value={item.largura_mm || ''}
onChange={e => atualizarItemEdit(item.id, 'largura_mm', parseFloat(e.target.value) || 0)}
placeholder="Largura"
className="w-full border border-slate-300 rounded-lg p-2 text-xs"
/>
<input
type="number"
value={item.altura_mm || ''}
onChange={e => atualizarItemEdit(item.id, 'altura_mm', parseFloat(e.target.value) || 0)}
placeholder="Altura"
className="w-full border border-slate-300 rounded-lg p-2 text-xs"
/>
<input
type="number"
value={item.quantidade || ''}
onChange={e => atualizarItemEdit(item.id, 'quantidade', parseInt(e.target.value) || 1)}
placeholder="Qtd"
className="w-full border border-slate-300 rounded-lg p-2 text-xs"
/>
</div>
)}
{item.preco_unit != null && (
<p className="text-[11px] text-brand-teal">
Produto vinculado — R$ {item.preco_unit.toFixed(2)}{item.quantidade > 1 ? ` × ${item.quantidade} = R$ ${(item.preco_unit * item.quantidade).toFixed(2)}` : ''}
</p>
)}
<input
type="text"
value={item.cor || ''}
onChange={e => atualizarItemEdit(item.id, 'cor', e.target.value)}
placeholder="Cor desta esquadria (opcional, se diferente da geral)"
className="w-full border border-slate-300 rounded-lg p-2 text-xs"
/>
<label className="block text-xs font-semibold text-blue-700">Observação geral da esquadria — coletada na obra</label>
<textarea
value={item.observacao_geral || ''}
onChange={e => atualizarItemEdit(item.id, 'observacao_geral', e.target.value || null)}
placeholder="Detalhes gerais da obra para o orçamentista"
className="w-full border border-blue-200 bg-blue-50 rounded-lg p-2 text-xs resize-none h-16"
/>
<textarea
value={item.descricao || ''}
onChange={e => atualizarItemEdit(item.id, 'descricao', e.target.value)}
placeholder="Observação (opcional)"
className="w-full border border-slate-300 rounded-lg p-2 text-xs resize-none h-14"
/>
{ehOrcamentoWVetro(cardSelecionado)&&<>
  <label className="block text-xs text-slate-600">Contramarco da esquadria</label>
  <select value={item.contramarco||''} onChange={e=>atualizarItemEdit(item.id,'contramarco',e.target.value||null)} className="w-full border border-slate-300 rounded-lg p-2 text-xs">
    <option value="">Não informado</option>
    <option value="com">Com contramarco</option>
    <option value="sem">Sem contramarco</option>
  </select>
  <label className="block text-xs text-slate-600">Observação para produção</label>
  <textarea value={item.observacao_producao||''} onChange={e=>atualizarItemEdit(item.id,'observacao_producao',e.target.value||null)}
    placeholder="Orientações técnicas para produção" className="w-full border border-slate-300 rounded-lg p-2 text-xs resize-none h-14"/>
  <label className="block text-xs text-slate-600">Observação de têmpera</label>
  <input value={item.observacao_tempera||''} onChange={e=>atualizarItemEdit(item.id,'observacao_tempera',e.target.value||null)}
    placeholder="Opcional" className="w-full border border-slate-300 rounded-lg p-2 text-xs"/>
</>}
</fieldset>
))}
</div>

{cardSelecionado.descricao_livre && (
<p className="text-slate-500 text-sm whitespace-pre-wrap bg-slate-50 rounded-xl p-3">
{cardSelecionado.descricao_livre}
</p>
)}

{(cardSelecionado as any).fotos_urls?.length > 0 && (
<div className="grid grid-cols-4 gap-2">
{(cardSelecionado as any).fotos_urls.map((url: string, i: number) => (
<a key={i} href={url} target="_blank" rel="noreferrer"><img src={url} alt={`Foto ${i + 1}`} className="w-full h-16 object-cover rounded-lg" /></a>
))}
</div>
)}

{podeEditarSemIniciar && (
<div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-4">
<div className="flex flex-wrap items-center justify-between gap-2">
<div>
<p className="text-xs font-semibold text-slate-700">Orçamento W.Vetro e arquivos</p>
<p className="text-[11px] text-slate-500 mt-0.5">Sincronize o orçamento feito no W.Vetro ou anexe uma versão manual. O que já estiver neste card é preservado.</p>
</div>
<button
type="button"
onClick={() => void buscarWVetroCard()}
disabled={buscandoWVetro || sincronizandoWVetro || enviandoAnexo}
className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
>
{buscandoWVetro || sincronizandoWVetro ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
{sincronizandoWVetro ? 'Sincronizando...' : 'Sincronizar W.Vetro'}
</button>
<button
type="button"
onClick={() => { setAbrirBuscaNumeroWVetro(v => !v); setPreviaNumeroWVetro(null); setConfirmouNumeroWVetro(false); setConfirmouDivergenciaNumeroWVetro(false); setMensagemWVetro('') }}
disabled={buscandoWVetro || sincronizandoWVetro || enviandoAnexo}
className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3 py-2 text-xs font-bold text-blue-800 hover:bg-blue-50 disabled:opacity-50"
>
<Search size={13} /> Sincronizar por número W.Vetro
</button>
</div>

{abrirBuscaNumeroWVetro && (
<div className="space-y-3 rounded-xl border border-blue-200 bg-white p-3">
  <p className="text-xs font-bold text-slate-800">Buscar orçamento exato no W.Vetro</p>
  <div className="flex flex-wrap items-end gap-2">
    <label className="min-w-[160px] flex-1 text-xs font-semibold text-slate-600">
      Nº do orçamento W.Vetro
      <input type="text" inputMode="numeric" maxLength={10} placeholder="Ex.: 1255"
        value={numeroDigitadoWVetro}
        onChange={e => { setNumeroDigitadoWVetro(e.target.value.replace(/\D/g, '')); setPreviaNumeroWVetro(null); setConfirmouNumeroWVetro(false); setConfirmouDivergenciaNumeroWVetro(false) }}
        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500"
      />
    </label>
    <button type="button" onClick={() => void consultarNumeroWVetroCard()}
      disabled={buscandoWVetro || sincronizandoWVetro || !/^[1-9][0-9]{0,9}$/.test(numeroDigitadoWVetro)}
      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
      {buscandoWVetro ? <Loader2 size={13} className="animate-spin" /> : <Search size={13} />}
      {buscandoWVetro ? 'Consultando...' : 'Buscar número'}
    </button>
  </div>
  {previaNumeroWVetro && (
    <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <p className="text-xs font-bold text-slate-800">Prévia de conferência — nenhuma alteração feita</p>
      <dl className="grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
        <div><dt className="text-slate-500">Nº W.Vetro</dt><dd className="font-bold">#{previaNumeroWVetro.numero}</dd></div>
        <div><dt className="text-slate-500">Cliente no W.Vetro</dt><dd className="font-bold break-words">{previaNumeroWVetro.nomeWVetro}</dd></div>
        <div><dt className="text-slate-500">Cliente vinculado a este card</dt><dd className="font-bold break-words">{previaNumeroWVetro.clienteAtlas?.nome || 'Não identificado'}</dd></div>
        <div><dt className="text-slate-500">Origem / itens</dt><dd className="font-semibold">{previaNumeroWVetro.origem} · {previaNumeroWVetro.quantidadeItens} item(ns)</dd></div>
        <div><dt className="text-slate-500">Valor no W.Vetro</dt><dd className="font-semibold">{previaNumeroWVetro.valor == null ? 'Não informado' : formatarMoedaBRL(previaNumeroWVetro.valor)}</dd></div>
        <div><dt className="text-slate-500">Card de destino</dt><dd className="font-semibold break-words">{previaNumeroWVetro.nomeCard}</dd></div>
      </dl>
      {previaNumeroWVetro.existe && <p className="rounded-lg bg-amber-50 px-2 py-2 text-[11px] text-amber-800">
        Este número também consta em um orçamento Atlas de {previaNumeroWVetro.existe.nome || 'cliente não informado'}. O vínculo será permitido somente se a identidade for compatível.
      </p>}
      {previaNumeroWVetro.conflito
        ? <p className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs font-bold text-red-700">Bloqueado: este número pertence a outro cadastro. Confira o Cliente 360 antes de continuar.</p>
        : <>
          {!previaNumeroWVetro.compativel && <label className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900">
            <input type="checkbox" className="mt-0.5" checked={confirmouDivergenciaNumeroWVetro}
              onChange={e => setConfirmouDivergenciaNumeroWVetro(e.target.checked)} />
            Conferi a diferença entre o nome do W.Vetro e o Cliente 360 e confirmo que são a mesma pessoa.
          </label>}
          <label className="flex items-start gap-2 text-xs text-slate-700">
            <input type="checkbox" className="mt-0.5" checked={confirmouNumeroWVetro}
              onChange={e => setConfirmouNumeroWVetro(e.target.checked)} />
            Confirmo que o orçamento #{previaNumeroWVetro.numero} de {previaNumeroWVetro.nomeWVetro} pertence a este card.
          </label>
          <button type="button" onClick={() => void confirmarNumeroWVetroCard()}
            disabled={sincronizandoWVetro || !confirmouNumeroWVetro || (!previaNumeroWVetro.compativel && !confirmouDivergenciaNumeroWVetro)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
            {sincronizandoWVetro ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
            {sincronizandoWVetro ? 'Vinculando...' : 'Confirmar sincronização com este card'}
          </button>
        </>}
    </div>
  )}
  <p className="text-[11px] text-slate-500">O card e os anexos são preservados. Após vincular, as conferências de esquadrias e as regras de movimentação continuam obrigatórias.</p>
</div>
)}

{mensagemWVetro && (
<div className="rounded-lg border border-blue-100 bg-white px-3 py-2 text-xs text-slate-600">{mensagemWVetro}</div>
)}

{candidatosWVetro.length > 0 && (
<div className="space-y-2">
<p className="text-[11px] font-semibold text-slate-500">Escolha o orçamento correto</p>
{candidatosWVetro.map(c => (
<div key={c.numero} className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border p-2.5 ${c.nome_exato ? 'border-emerald-200 bg-emerald-50' : 'border-slate-200 bg-white'}`}>
<div className="min-w-0">
<div className="flex flex-wrap items-center gap-1.5">
<p className="text-xs font-semibold text-slate-700">W.Vetro #{c.numero} · {c.cliente}</p>
{c.nome_exato ? (
<span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700">NOME EXATO</span>
) : c.tipo_correspondencia === 'primeiro_nome' ? (
<span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold text-amber-700">MESMO PRIMEIRO NOME</span>
) : null}
{c.status_validacao === 'aprovado' && (
<span className="rounded-full bg-blue-100 px-1.5 py-0.5 text-[9px] font-bold text-blue-700">JÁ VALIDADO</span>
)}
</div>
<p className="text-[11px] text-slate-500">{c.data || 'sem data'} · {formatarMoedaBRL(c.valor)}{c.quantidade_itens ? ` · ${c.quantidade_itens} item(ns)` : ''}{c.situacao ? ` · situação ${c.situacao}` : ''}{c.atlas_numero ? ` · já importado no Atlas #${c.atlas_numero}` : ''}</p>
</div>
<button
type="button"
onClick={() => void vincularWVetroCard(c.numero)}
disabled={sincronizandoWVetro || enviandoAnexo}
className="rounded-lg bg-brand-navy px-3 py-1.5 text-[11px] font-semibold text-white disabled:opacity-50"
>
Usar este
</button>
</div>
))}
</div>
)}

<div className="border-t border-slate-200 pt-3">
<label className="block text-xs font-medium text-slate-600 mb-2">Anexos e versões do orçamento</label>
{(editando.anexos || []).length === 0 && (
<p className="mb-2 text-[11px] text-slate-400">Nenhum arquivo anexado neste card.</p>
)}
{(editando.anexos || []).map((a, i) => (
<div key={i} className={`mb-1.5 rounded-lg px-2 py-1.5 text-xs ${a.excluido_em ? 'border border-red-100 bg-red-50' : 'border border-slate-100 bg-white'}`}>
<div className="flex flex-wrap items-center gap-2">
<Paperclip size={12} className="flex-shrink-0" />
<a href={a.url} target="_blank" rel="noreferrer" className={`min-w-0 flex-1 truncate font-medium hover:underline ${a.excluido_em ? 'text-red-500 line-through' : 'text-brand-navy'}`}>{a.titulo} <span className="font-normal text-slate-400">({a.nome})</span></a>
{!a.excluido_em && (
<>
<button type="button" onClick={() => void enviarAnexoVendedor(a)} className="text-brand-navy hover:underline">Enviar</button>
<button type="button" onClick={() => void excluirAnexo(i)} className="text-red-500 hover:underline">Excluir</button>
</>
)}
</div>
</div>
))}
<div className="mt-2 flex items-center gap-2">
<input
type="text"
value={novoAnexoTitulo}
onChange={e => setNovoAnexoTitulo(e.target.value)}
placeholder="Título (ex: Orçamento W.Vetro / Revisão 02)"
className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white p-2 text-xs"
/>
<label className={`flex flex-shrink-0 items-center gap-1 rounded-lg border border-dashed px-2.5 py-2 text-xs ${novoAnexoTitulo.trim() ? 'cursor-pointer border-brand-navy text-brand-navy hover:bg-brand-navyLight' : 'border-slate-200 text-slate-300'}`}>
<Paperclip size={13} /> Anexar
<input type="file" className="hidden" disabled={!novoAnexoTitulo.trim() || enviandoAnexo} onChange={e => void adicionarAnexo(e.target.files?.[0])} />
</label>
</div>
<p className="mt-1 text-[11px] text-slate-400">Anexar ou sincronizar não apaga versões anteriores nem outros dados já preenchidos.</p>
</div>
</div>
)}

{!podeEditarSemIniciar && (
<div className="bg-slate-50 rounded-xl p-4 space-y-3">
<p className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
<Clock size={13} /> Elaboração do orçamento
</p>

{editando.orcamento_finalizado_em ? (
<div className="text-xs text-brand-tealDark space-y-1">
<p className="flex items-center gap-1.5">
<CheckCircle2 size={14} /> Finalizado — levou{' '}
{formatarDuracao(editando.orcamento_iniciado_em || '', editando.orcamento_finalizado_em)}
</p>
{editando.enviado_vendedor_em && (
<p className="flex items-center gap-1.5 text-brand-navy">
<Phone size={12} /> Enviado para {vendedorInfo?.nome || 'o vendedor'} em{' '}
{new Date(editando.enviado_vendedor_em).toLocaleString('pt-BR')}
</p>
)}
<div className="pt-2 mt-2 border-t border-slate-200 space-y-2 text-slate-600">
<p className="text-xs font-medium text-slate-500">Reenviar para {vendedorInfo?.nome || 'o vendedor'}</p>
<div>
<label className="block text-xs text-slate-500 mb-1 flex items-center gap-1">
<Phone size={12} /> WhatsApp do vendedor
</label>
<input
type="text"
value={whatsappVendedor}
onChange={e => setWhatsappVendedor(e.target.value)}
placeholder="Ex: 11999998888"
className="w-full border border-slate-300 rounded-lg p-2.5 text-sm bg-white"
/>
<p className="text-[11px] text-slate-400 mt-1">
{vendedorInfo?.whatsapp
? 'Preenchido automaticamente com o número cadastrado. Pode trocar por outro antes de reenviar.'
: 'Não há número cadastrado para este vendedor — informe um número antes de reenviar.'}
</p>
</div>
<div>
<label className="block text-xs text-slate-500 mb-1">Mensagem do reenvio</label>
<textarea
value={mensagemVendedor}
onChange={e => setMensagemVendedor(e.target.value)}
className="w-full h-16 border border-slate-300 rounded-lg p-2.5 text-sm resize-none bg-white"
/>
</div>
</div>

{(editando.anexos || []).map((a, i) => (
<div key={i} className={`rounded-lg px-2 py-1.5 ${a.excluido_em ? 'bg-red-50 border border-red-100' : ''}`}>
<div className="flex items-center gap-2">
<a
href={a.url}
target="_blank"
rel="noreferrer"
className={`hover:underline flex items-center gap-1 flex-1 min-w-0 ${a.excluido_em ? 'text-red-500 line-through' : 'text-brand-navy'}`}
>
<Paperclip size={12} className="flex-shrink-0" /> <span className="truncate">{a.titulo}</span> <span className={`${a.excluido_em ? 'text-red-300' : 'text-slate-400'} truncate`}>({a.nome})</span>
</a>
{!a.excluido_em && (
<>
<button onClick={() => enviarAnexoVendedor(a)} className="flex items-center gap-1 text-brand-navy hover:underline flex-shrink-0">
<Phone size={12} /> Reenviar
</button>
<button onClick={() => excluirAnexo(i)} className="flex items-center gap-1 text-red-500 hover:underline flex-shrink-0">
<Trash2 size={12} /> Excluir
</button>
</>
)}
</div>
{a.excluido_em && (
<p className="text-[10px] text-red-500 mt-1 pl-4">
Excluído em {new Date(a.excluido_em).toLocaleString('pt-BR')}
{a.excluido_por_nome ? ` por ${a.excluido_por_nome}` : ''}
{a.motivo_exclusao ? ` — motivo: ${a.motivo_exclusao}` : ''}. O arquivo continua disponível para abrir.
</p>
)}
</div>
))}

<div className="pt-3 mt-3 border-t border-slate-200 space-y-2">
<label className="block text-xs font-medium text-slate-600">Anexar novo orçamento / revisão</label>
<div className="flex items-center gap-2">
<input
type="text"
value={novoAnexoTitulo}
onChange={e => setNovoAnexoTitulo(e.target.value)}
placeholder="Título da nova versão (ex: Revisão 02)"
className="flex-1 border border-slate-300 rounded-lg p-2 text-xs text-slate-700 bg-white"
/>
<label
className={[
'flex items-center gap-1 px-2.5 py-2 border border-dashed rounded-lg text-xs flex-shrink-0',
novoAnexoTitulo.trim()
? 'border-brand-navy text-brand-navy cursor-pointer hover:bg-brand-navyLight'
: 'border-slate-200 text-slate-300'
].join(' ')}
>
<Paperclip size={13} /> Anexar
<input
type="file"
className="hidden"
disabled={!novoAnexoTitulo.trim() || enviandoAnexo}
onChange={e => adicionarAnexo(e.target.files?.[0])}
/>
</label>
</div>
<p className="text-[11px] text-slate-400">O novo arquivo fica salvo no orçamento assim que o upload termina e aparece acima para abrir ou reenviar. Os anexos anteriores são preservados.</p>
</div>
</div>
) : (
<div className="space-y-3">
<p className="text-xs text-brand-navy">
Em andamento há {formatarDuracao(editando.orcamento_iniciado_em || '', new Date(agora).toISOString())}
</p>

<div>
<label className="block text-xs text-slate-500 mb-1">Anexos e histórico de versões</label>
{(editando.anexos || []).map((a, i) => (
<div key={i} className={`text-xs mb-1 rounded-lg px-2 py-1.5 ${a.excluido_em ? 'bg-red-50 border border-red-100 text-red-500' : 'text-brand-teal'}`}>
<div className="flex items-center gap-2">
<Paperclip size={12} className="flex-shrink-0" />
<span className={`font-medium truncate ${a.excluido_em ? 'line-through' : ''}`}>{a.titulo}</span>
<a href={a.url} target="_blank" rel="noreferrer" className={`${a.excluido_em ? 'text-red-500' : 'text-brand-navy'} hover:underline flex-shrink-0`}>
ver
</a>
{!a.excluido_em && (
<>
<button onClick={() => enviarAnexoVendedor(a)} className="flex items-center gap-1 text-brand-navy hover:underline flex-shrink-0">
<Phone size={12} /> Enviar
</button>
<button onClick={() => excluirAnexo(i)} className="flex items-center gap-1 text-red-500 hover:text-red-600 flex-shrink-0">
<Trash2 size={12} /> Excluir
</button>
</>
)}
</div>
{a.excluido_em && (
<p className="text-[10px] text-red-500 mt-1 pl-4">
Excluído em {new Date(a.excluido_em).toLocaleString('pt-BR')}
{a.excluido_por_nome ? ` por ${a.excluido_por_nome}` : ''}
{a.motivo_exclusao ? ` — motivo: ${a.motivo_exclusao}` : ''}. O arquivo continua disponível para abrir.
</p>
)}
</div>
))}
<div className="flex items-center gap-2 mt-1">
<input
type="text"
value={novoAnexoTitulo}
onChange={e => setNovoAnexoTitulo(e.target.value)}
placeholder="Título (ex: Orçamento com contramarco)"
className="flex-1 border border-slate-300 rounded-lg p-2 text-xs"
/>
<label
className={`flex items-center gap-1 px-2.5 py-2 border border-dashed rounded-lg text-xs flex-shrink-0 ${
novoAnexoTitulo.trim()
? 'border-brand-navy text-brand-navy cursor-pointer hover:bg-brand-navyLight'
: 'border-slate-200 text-slate-300'
}`}
>
<Paperclip size={13} /> Anexar
<input
type="file"
className="hidden"
disabled={!novoAnexoTitulo.trim() || enviandoAnexo}
onChange={e => adicionarAnexo(e.target.files?.[0])}
/>
</label>
</div>
<p className="text-xs text-slate-400 mt-1">Dê um título antes de escolher o arquivo (ex: "Orçamento com contramarco"). O orçamento também é gerado automaticamente em PDF: no celular, abre o menu de compartilhar para anexar o PDF de verdade no WhatsApp; se não for possível, envia o link do PDF na mensagem.</p>
</div>

{!ehOrcamentoWVetro(cardSelecionado) ? <div>
<label className="block text-xs text-slate-500 mb-1">Valor total do orçamento</label>
<input
type="text"
value={editando.valor_estimado != null ? formatarMoedaBRL(editando.valor_estimado) : ''}
onChange={e => {
const digitos = e.target.value.replace(/\D/g, '')
atualizarCampo('valor_estimado', digitos ? Number(digitos) / 100 : null)
}}
placeholder="R$ 0,00"
inputMode="numeric"
className="w-full border border-slate-300 rounded-lg p-2.5 text-sm"
/>
</div> : <div className="rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-900">Valor de venda W.Vetro: <b>{editando.valor_estimado==null?'Não informado':formatarMoedaBRL(editando.valor_estimado)}</b>. Para alterar, use a conferência do valor de venda acima, que registra a correção e protege a próxima sincronização.</div>}

<div className="pt-2 border-t border-slate-200 space-y-2">
<p className="text-xs font-medium text-slate-500">
Enviar para {vendedorInfo?.nome || 'o vendedor'} e finalizar
</p>
<div>
<label className="block text-xs text-slate-500 mb-1 flex items-center gap-1">
<Phone size={12} /> WhatsApp do vendedor
</label>
<input
type="text"
value={whatsappVendedor}
onChange={e => setWhatsappVendedor(e.target.value)}
placeholder="Ex: 11999998888"
className="w-full border border-slate-300 rounded-lg p-2.5 text-sm"
/>
<p className="text-xs text-slate-400 mt-1">
{vendedorInfo?.whatsapp
? 'Preenchido automaticamente com o número cadastrado. Pode trocar por outro se precisar.'
: 'Não há número cadastrado para este vendedor — informe um número.'}
</p>
</div>
<div>
<label className="block text-xs text-slate-500 mb-1">Mensagem</label>
<textarea
value={mensagemVendedor}
onChange={e => setMensagemVendedor(e.target.value)}
className="w-full h-20 border border-slate-300 rounded-lg p-2.5 text-sm resize-none"
/>
</div>
</div>

<button
onClick={finalizarOrcamento}
disabled={
salvando ||
editando.valor_estimado == null ||
!whatsappVendedor.trim()
}
className="w-full py-2.5 bg-brand-teal text-white rounded-lg text-sm font-medium hover:bg-brand-tealDark transition disabled:opacity-50"
>
{salvando ? 'Gerando PDF e enviando...' : 'Enviar para o vendedor e finalizar'}
</button>
</div>
)}
</div>
)}

{!podeEditarSemIniciar && (
<div>
<label className="block text-xs text-slate-500 mb-1">Coluna</label>
<select
value={editando.coluna_id || ''}
onChange={e => atualizarCampo('coluna_id', e.target.value)}
className="w-full border border-slate-300 rounded-xl p-3 text-sm"
>
{colunas.map(c => (
<option key={c.id} value={c.id}>{c.nome}</option>
))}
</select>
</div>
)}

<button
onClick={salvarCard}
disabled={salvando || enviandoAnexo}
className="w-full py-3 bg-brand-navy text-white rounded-xl font-medium hover:bg-brand-navyDark transition disabled:opacity-50"
>
{salvando ? 'Salvando...' : ehOrcamentoWVetro(cardSelecionado) ? 'Salvar rascunho / alterações' : 'Salvar alterações'}
</button>
{avisoSalvo && !salvando && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-center text-sm font-semibold text-emerald-900">Alterações salvas.</p>}

{!ehOrcamentoWVetro(cardSelecionado) && String(cardSelecionado.status) !== 'vendido' && (cardSelecionado.itens || []).some((i: any) => !i?.item_tipo || i.item_tipo === 'sob_medida') && (
<button
type="button"
disabled={salvando || enviandoAnexo}
onClick={() => void abrirSobMedida()}
className="w-full min-h-11 py-3 flex items-center justify-center gap-2 border border-brand-navy text-brand-navy bg-white rounded-xl font-medium hover:bg-slate-50 transition disabled:opacity-50"
>
<Play size={16} /> {(cardSelecionado.itens || []).some((i: any) => i?.tipologia_id) ? 'Continuar orçamento' : 'Iniciar orçamento'}
</button>
)}

{podeRetirarCard && (
<button
disabled={salvandoRetirada}
onClick={retirarCard}
className="w-full py-2 flex items-center justify-center gap-1.5 text-red-500 text-xs font-medium hover:bg-red-50 rounded-lg transition"
>
<Trash2 size={13} /> Retirar card duplicado/incorreto
</button>
)}

</>
)}

{historico.length > 0 && (
<div className="pt-2 border-t border-slate-100">
<p className="flex items-center gap-1.5 text-xs font-medium text-slate-500 mb-2">
<Clock size={13} /> Histórico
</p>
<div className="space-y-2 max-h-40 overflow-y-auto">
{historico.map(h => (
<div key={h.id} className="text-xs text-slate-500">
<span className="font-medium text-slate-700">{h.usuario_nome || 'Sistema'}</span>
{' — '}{h.acao}
{h.detalhes && <span className="text-slate-400"> ({h.detalhes})</span>}
<div className="text-slate-300">{new Date(h.created_at).toLocaleString('pt-BR')}</div>
</div>
))}
</div>
</div>
)}
</div>
</div>
</div>
)}
</div>
)
}