import { supabase } from './supabase'
import { tokenAtual } from './auth'
import { ehWVetroVendidoValidado } from './medicaoVendaElegivel'
import { usoContramarcoAutomatico } from './contramarcoRegrasCorte'
import { descricaoItemMedicao, identificarItensMedicao, observacoesDoItem } from './medicaoDescricao'
import {
    MedicaoColuna, MedicaoFinal, MedicaoItem, TipologiaCampoExtra, TipoValorCampoExtra,
    Usuario, ItemEsquadria,
} from './tipos'

const COLUNA_1 = 'Aguardando medida final'
const COLUNA_2 = 'Liberado para medir'
const CHAVE_LIMITE_DIFERENCA = 'medicao_alerta_diferenca_mm'
const LIMITE_DIFERENCA_PADRAO = 10

export type TipoMedicaoFinal = 'contramarco' | 'tipologia'

export type FluxoVendaMedicao = {
  ativo: boolean
  vendaId: string | null
  obraId: string | null
  statusOrcamento: string | null
  colunaComercial: string | null
  wvetroVendidoValidado: boolean
}

export async function verificarFluxoVendaOrcamento(orcamentoId: string): Promise<FluxoVendaMedicao> {
  const [{ data: venda }, { data: orcamento }] = await Promise.all([
    supabase
      .from('vendas_obras')
      .select('id,obra_id')
      .eq('orcamento_id', orcamentoId)
      .eq('status', 'ativa')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle(),
    supabase
      .from('orcamentos')
      .select('status,obra_id,coluna_id,modo_entrada,origem,wvetro_fluxo')
      .eq('id', orcamentoId)
      .maybeSingle(),
  ])

  let colunaComercial: string | null = null
  if (orcamento?.coluna_id) {
    const { data: coluna } = await supabase
      .from('kanban_colunas')
      .select('nome')
      .eq('id', orcamento.coluna_id)
      .maybeSingle()
    colunaComercial = coluna?.nome || null
  }

  const wvetroFluxo = orcamento?.wvetro_fluxo && typeof orcamento.wvetro_fluxo === 'object'
    ? orcamento.wvetro_fluxo as Record<string, unknown>
    : {}
  const origemWVetro = String(wvetroFluxo.origem || orcamento?.modo_entrada || orcamento?.origem || '').trim().toLowerCase()
  const situacaoWVetro = String(wvetroFluxo.situacao || '').trim().toUpperCase()
  const vinculoWVetroValidado = wvetroFluxo.validacao_manual_cliente === true
    || String(wvetroFluxo.fonte_registro || '') === 'historico_validado'
  const wvetroVendidoValidado = origemWVetro.includes('wvetro')
    && vinculoWVetroValidado
    && ['V', 'F'].includes(situacaoWVetro)

  return {
    ativo: Boolean(venda?.id),
    vendaId: venda?.id || null,
    obraId: venda?.obra_id || orcamento?.obra_id || null,
    statusOrcamento: orcamento?.status || null,
    colunaComercial,
    wvetroVendidoValidado,
  }
}

// ---------- Colunas do quadro ----------

export async function listarColunasMedicao(): Promise<MedicaoColuna[]> {
    const { data, error } = await supabase
      .from('medicao_colunas')
      .select('*')
      .order('ordem', { ascending: true })

  if (error || !data) {
        console.error('Erro ao listar colunas de medicao:', error)
        return []
  }

  if (data.length === 0) {
        return await criarColunasPadrao()
  }

  return data as MedicaoColuna[]
}

async function criarColunasPadrao(): Promise<MedicaoColuna[]> {
    const { data, error } = await supabase
      .from('medicao_colunas')
      .insert([
        { nome: COLUNA_1, ordem: 0 },
        { nome: COLUNA_2, ordem: 1 },
            ])
      .select()

  if (error || !data) {
        console.error('Erro ao criar colunas padrao de medicao:', error)
        return []
  }
    return data as MedicaoColuna[]
}

export async function criarColunaMedicao(nome: string): Promise<MedicaoColuna | null> {
    const { data: colunas } = await supabase
      .from('medicao_colunas')
      .select('ordem')
      .order('ordem', { ascending: false })
      .limit(1)

  const proximaOrdem = colunas && colunas.length > 0 ? colunas[0].ordem + 1 : 0

           const { data, error } = await supabase
      .from('medicao_colunas')
      .insert({ nome, ordem: proximaOrdem })
      .select()
      .single()

  if (error) {
        console.error('Erro ao criar coluna de medicao:', error)
        return null
  }
    return data as MedicaoColuna
}

export async function renomearColunaMedicao(id: string, nome: string): Promise<boolean> {
    const { error } = await supabase.from('medicao_colunas').update({ nome }).eq('id', id)
    return !error
}

export async function excluirColunaMedicao(id: string, colunaDestinoId: string): Promise<boolean> {
    const { error: moveError } = await supabase
      .from('medicoes_finais')
      .update({ coluna_id: colunaDestinoId })
      .eq('coluna_id', id)

  if (moveError) {
        console.error('Erro ao mover cards antes de excluir coluna:', moveError)
        return false
  }

        const { error } = await supabase.from('medicao_colunas').delete().eq('id', id)
    return !error
}

// ---------- Medições (cards) ----------

export async function listarMedicoes(): Promise<MedicaoFinal[]> {
    const { data, error } = await supabase
      .from('medicoes_finais')
      .select('*')
      .order('created_at', { ascending: true })

  if (error || !data) {
    console.error('Erro ao listar medicoes:', error)
    return []
  }

  // Regra da Medida Final: mostrar apenas pedidos efetivamente vendidos.
  // Os registros antigos sem venda continuam no banco, sem exclusão.
  const ids = [...new Set((data as MedicaoFinal[])
    .map(m => m.orcamento_id)
    .filter((id): id is string => Boolean(id)))]
  if (!ids.length) return []
  const [{ data: vendas, error: erroVendas }, { data: orcamentos, error: erroOrcamentos }] = await Promise.all([
    supabase.from('vendas_obras').select('orcamento_id')
      .eq('status', 'ativa').in('orcamento_id', ids),
    supabase.from('orcamentos').select('id,modo_entrada,origem,wvetro_fluxo').in('id', ids),
  ])
  if (erroVendas || erroOrcamentos) {
    console.error('Não foi possível validar as vendas das medições:', erroVendas || erroOrcamentos)
    return []
  }
  const vendidos = new Set((vendas || []).map(v => v.orcamento_id))
  for (const orcamento of orcamentos || []) {
    if (ehWVetroVendidoValidado(orcamento)) vendidos.add(orcamento.id)
  }
  return (data as MedicaoFinal[]).filter(m => m.orcamento_id && vendidos.has(m.orcamento_id))
}

// Orçamentos que estão numa coluna do Kanban Comercial marcada como "vendido"
// (kanban_colunas.gera_medicao_final = true) e ainda não têm uma medição
// final criada, pra aparecer no seletor de "Nova medição". Usa a coluna do
// Kanban como critério, não o campo orcamentos.status: na prática o status
// não é mantido em sincronia com a posição do card no quadro.
// Orçamentos de apoio criados pelo fluxo W.Vetro são internos e não pertencem
// ao bloco "OU USAR ORÇAMENTO DO ATLAS"; eles continuam preservados no banco
// e são tratados exclusivamente pelo importador W.Vetro.
export async function listarOrcamentosSemMedicao(tipoMedicao: TipoMedicaoFinal = 'tipologia'): Promise<
{ id: string; cliente_nome: string; cidade: string | null; created_at: string }[]
  > {
    const { data: colunasVendido, error: erroColunas } = await supabase
      .from('kanban_colunas')
      .select('id')
      .eq('gera_medicao_final', true)

  if (erroColunas) {
        console.error('Erro ao buscar colunas de venda do Kanban:', erroColunas)
        return []
  }

  const idsColunasVendido = (colunasVendido || []).map((c: any) => c.id)
    if (idsColunasVendido.length === 0) return []

        const [{ data: orcamentos }, { data: medicoes }] = await Promise.all([
              supabase
                .from('orcamentos')
                .select('id, cliente_nome, cidade, created_at, descricao_livre')
                .in('coluna_id', idsColunasVendido)
                .order('created_at', { ascending: false }),
              supabase.from('medicoes_finais').select('orcamento_id').eq('tipo_medicao', tipoMedicao),
            ])

  // Coluna Vendido só é uma indicação visual; exigir também venda operacional ativa.
  const idsOrcamentos = (orcamentos || []).map(o => o.id)
  if (!idsOrcamentos.length) return []
  const { data: vendas, error: erroVendas } = await supabase.from('vendas_obras')
    .select('orcamento_id').eq('status', 'ativa').in('orcamento_id', idsOrcamentos)
  if (erroVendas) {
    console.error('Erro ao conferir vendas dos orçamentos:', erroVendas)
    return []
  }
  const vendidos = new Set((vendas || []).map(v => v.orcamento_id))
  const jaTem = new Set((medicoes || []).map(m => m.orcamento_id).filter(Boolean))
  return (orcamentos || []).filter(o => {
    const ehApoioWVetro = String(o.descricao_livre || '').startsWith('Importado do W.Vetro |')
    return vendidos.has(o.id) && !jaTem.has(o.id) && !ehApoioWVetro
  })
}

// Cria a medição a partir de um orçamento vendido: puxa cliente/endereço e
// gera a lista de itens (uma linha por tipologia) a partir de orcamentos.itens.
export async function criarMedicaoDoOrcamento(
    orcamentoId: string,
    usuario: Usuario | null,
    tipoMedicao: TipoMedicaoFinal = 'tipologia'
  ): Promise<MedicaoFinal | null> {
    const { data: existente, error: erroExistente } = await supabase
      .from('medicoes_finais')
      .select('*')
      .eq('orcamento_id', orcamentoId)
      .eq('tipo_medicao', tipoMedicao)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()

    if (erroExistente) {
      console.error('Erro ao conferir medicao existente:', erroExistente)
      return null
    }
    if (existente) return existente as MedicaoFinal

    const { data: orcamento, error: erroOrcamento } = await supabase
      .from('orcamentos')
      .select('id, cliente_id, cliente_nome, cliente_whatsapp, cidade, obra_id, itens, anexos')
      .eq('id', orcamentoId)
      .single()

  if (erroOrcamento || !orcamento) {
        console.error('Erro ao buscar orcamento para medicao:', erroOrcamento)
        return null
  }

  let endereco: string | null = null
    let bairro: string | null = null
    let cep: string | null = null

  if (orcamento.cliente_id) {
        const { data: cliente } = await supabase
          .from('clientes')
          .select('endereco, bairro, cep')
          .eq('id', orcamento.cliente_id)
          .maybeSingle()
        if (cliente) {
                endereco = cliente.endereco || null
                bairro = cliente.bairro || null
                cep = cliente.cep || null
        }
  }

  const colunas = await listarColunasMedicao()
    const primeiraColuna = colunas[0]

  const { data: medicao, error } = await supabase
      .from('medicoes_finais')
      .insert({
              tipo_medicao: tipoMedicao,
              orcamento_id: orcamento.id,
              cliente_id: orcamento.cliente_id || null,
              cliente_nome: orcamento.cliente_nome,
              cliente_whatsapp: orcamento.cliente_whatsapp || null,
              obra_id: orcamento.obra_id || null,
              endereco,
              bairro,
              cep,
              cidade: orcamento.cidade || null,
              coluna_id: primeiraColuna?.id || null,
              coluna_atualizada_em: new Date().toISOString(),
              criado_por_id: usuario?.id || null,
              criado_por_nome: usuario?.nome || null,
      })
      .select()
      .single()

  if (error || !medicao) {
        console.error('Erro ao criar medicao:', error)
        return null
  }

  let itensOrcamento = (orcamento.itens as ItemEsquadria[] | null) || []

      if (itensOrcamento.length === 0) {
            itensOrcamento = await importarItensDoPdfDoOrcamento(orcamentoId)
      }

      if (itensOrcamento.length > 0) {
            const linhas = itensOrcamento.map((it, idx) => ({
                    medicao_id: medicao.id,
                    tipo_esquadria: it.tipo_esquadria,
                    tipo_outro_texto: it.tipo_outro_texto || null,
                    ambiente: it.ambiente || null,
                    orcamento_largura_mm: Number.isFinite(Number(it.largura_mm)) ? Number(it.largura_mm) : null,
                    orcamento_altura_mm: Number.isFinite(Number(it.altura_mm)) ? Number(it.altura_mm) : null,
                    largura_baixo_mm: Number.isFinite(Number(it.largura_baixo_mm)) && Number(it.largura_baixo_mm) > 0 ? Number(it.largura_baixo_mm) : null,
                    largura_meio_mm: Number.isFinite(Number(it.largura_meio_mm)) && Number(it.largura_meio_mm) > 0 ? Number(it.largura_meio_mm) : null,
                    largura_cima_mm: Number.isFinite(Number(it.largura_cima_mm)) && Number(it.largura_cima_mm) > 0 ? Number(it.largura_cima_mm) : null,
                    altura_direita_mm: Number.isFinite(Number(it.altura_direita_mm)) && Number(it.altura_direita_mm) > 0 ? Number(it.altura_direita_mm) : null,
                    altura_meio_mm: Number.isFinite(Number(it.altura_meio_mm)) && Number(it.altura_meio_mm) > 0 ? Number(it.altura_meio_mm) : null,
                    altura_esquerda_mm: Number.isFinite(Number(it.altura_esquerda_mm)) && Number(it.altura_esquerda_mm) > 0 ? Number(it.altura_esquerda_mm) : null,
                    foto_larguras_url: it.foto_larguras_url || null,
                    foto_alturas_url: it.foto_alturas_url || null,
                    referencia_vista: it.referencia_vista || null,
                    contramarco: tipoMedicao === 'contramarco'
                      ? usoContramarcoAutomatico({ ...it, descricao: descricaoItemMedicao(it) })
                      : it.contramarco || null,
                    ...(tipoMedicao === 'contramarco' && usoContramarcoAutomatico({ ...it, descricao: descricaoItemMedicao(it) }) === 'nao'
                      ? { medido: true, status_medicao: 'concluida' } : {}),
                    cadeirinha: (it as any).cadeirinha || null,
                    descricao: descricaoItemMedicao(it),
                    observacoes_medicao: observacoesDoItem(it),
                    quantidade: it.quantidade || 1,
                    ordem: idx,
            }))
            const { error: erroItens } = await supabase.from('medicao_itens').insert(linhas)
            if (erroItens) console.error('Erro ao criar itens de medicao:', erroItens)
      }

  return medicao as MedicaoFinal
}

export async function criarMedicaoManualCliente(
    clienteId: string,
    obraId: string | null,
    usuario: Usuario | null,
    tipoMedicao: TipoMedicaoFinal = 'tipologia'
  ): Promise<MedicaoFinal | null> {
    const { data: cliente, error: erroCliente } = await supabase
      .from('clientes')
      .select('id,nome,whatsapp,telefone,endereco,bairro,cep,cidade')
      .eq('id', clienteId)
      .maybeSingle()

    if (erroCliente || !cliente) {
      console.error('Erro ao buscar cliente para Medida Final manual:', erroCliente)
      return null
    }

    const colunas = await listarColunasMedicao()
    const primeiraColuna = colunas[0]
    const { data: medicao, error } = await supabase
      .from('medicoes_finais')
      .insert({
        tipo_medicao: tipoMedicao,
        orcamento_id: null,
        cliente_id: cliente.id,
        cliente_nome: cliente.nome,
        cliente_whatsapp: cliente.whatsapp || cliente.telefone || null,
        obra_id: obraId || null,
        endereco: cliente.endereco || null,
        bairro: cliente.bairro || null,
        cep: cliente.cep || null,
        cidade: cliente.cidade || null,
        coluna_id: primeiraColuna?.id || null,
        coluna_atualizada_em: new Date().toISOString(),
        status_operacional: 'a_medir',
        criado_por_id: usuario?.id || null,
        criado_por_nome: usuario?.nome || null,
      })
      .select()
      .single()

    if (error || !medicao) {
      console.error('Erro ao criar Medida Final manual:', error)
      return null
    }
    return medicao as MedicaoFinal
}

async function importarItensDoPdfDoOrcamento(orcamentoId: string): Promise<ItemEsquadria[]> {
  try {
    const token = await tokenAtual()
    const resp = await fetch('/api/importar-itens-orcamento', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (token || '') },
      body: JSON.stringify({ orcamentoId }),
    })
    if (!resp.ok) return []
    const json = await resp.json()
    return (json.itens as ItemEsquadria[]) || []
  } catch (e) {
    console.error('Erro ao importar itens do PDF automaticamente:', e)
    return []
  }
}

export async function moverMedicao(id: string, novaColunaId: string): Promise<boolean> {
    const { error } = await supabase
      .from('medicoes_finais')
      .update({ coluna_id: novaColunaId, coluna_atualizada_em: new Date().toISOString() })
      .eq('id', id)
    return !error
}

export async function excluirMedicao(id: string): Promise<boolean> {
    const { error } = await supabase.from('medicoes_finais').delete().eq('id', id)
    return !error
}

export async function buscarMedicao(id: string): Promise<MedicaoFinal | null> {
    const { data, error } = await supabase.from('medicoes_finais').select('*').eq('id', id).maybeSingle()
    if (error) {
          console.error('Erro ao buscar medicao:', error)
          return null
    }
    return (data as MedicaoFinal) || null
}

// ---------- Itens (tipologias) de uma medição ----------

export async function listarItensMedicao(medicaoId: string): Promise<MedicaoItem[]> {
    const { data, error } = await supabase
      .from('medicao_itens')
      .select('*')
      .eq('medicao_id', medicaoId)
      .order('ordem', { ascending: true })

  if (error || !data) {
        console.error('Erro ao listar itens de medicao:', error)
        return []
  }
    const itens = data as MedicaoItem[]
    const { data: medicao } = await supabase.from('medicoes_finais').select('orcamento_id').eq('id', medicaoId).maybeSingle()
    const { data: orcamento } = medicao?.orcamento_id
      ? await supabase.from('orcamentos').select('itens').eq('id', medicao.orcamento_id).maybeSingle()
      : { data: null }
    return identificarItensMedicao(itens, Array.isArray(orcamento?.itens) ? orcamento.itens : [])
}

export async function adicionarItemMedicao(
    medicaoId: string,
    tipoEsquadria: string,
    tipoOutroTexto: string | null,
    descricao: string,
    quantidade: number,
    ambiente: string | null = null
  ): Promise<MedicaoItem | null> {
    const itensAtuais = await listarItensMedicao(medicaoId)
    const proximaOrdem = itensAtuais.length

  const { data, error } = await supabase
      .from('medicao_itens')
      .insert({
              medicao_id: medicaoId,
              tipo_esquadria: tipoEsquadria,
              tipo_outro_texto: tipoOutroTexto,
              ambiente,
              descricao,
              quantidade,
              ordem: proximaOrdem,
      })
      .select()
      .single()

  if (error) {
        console.error('Erro ao adicionar item de medicao:', error)
        return null
  }
    return data as MedicaoItem
}

export async function editarItemMedicao(
    itemId: string,
    campos: { tipo_esquadria?: string; tipo_outro_texto?: string | null; ambiente?: string | null; descricao?: string; quantidade?: number }
  ): Promise<boolean> {
    const { error } = await supabase.from('medicao_itens').update(campos).eq('id', itemId)
    return !error
}

export async function removerItemMedicao(itemId: string): Promise<boolean> {
    const { error } = await supabase.from('medicao_itens').delete().eq('id', itemId)
    return !error
}

export interface DadosMedidaItem {
    largura_baixo_mm: number | null
    largura_meio_mm: number | null
    largura_cima_mm: number | null
    altura_direita_mm: number | null
    altura_meio_mm: number | null
    altura_esquerda_mm: number | null
    vao_largura_mm?: number | null
    vao_altura_mm?: number | null
    folga_largura_mm?: number | null
    folga_altura_mm?: number | null
    producao_largura_mm?: number | null
    producao_altura_mm?: number | null
    referencia_vista: 'interna' | 'externa' | null
    contramarco: string | null
    cadeirinha: string | null
    observacoes_medicao: string | null
    foto_larguras_url: string | null
    foto_alturas_url: string | null
    campos_extras: Record<string, string | number>
}

export async function salvarMedidaItem(
    itemId: string,
    dados: DadosMedidaItem,
    usuario: Usuario | null
  ): Promise<boolean> {
    const ehContramarco = dados.vao_largura_mm != null || dados.vao_altura_mm != null
    if (ehContramarco) {
      const vaoLargura = Number(dados.vao_largura_mm)
      const vaoAltura = Number(dados.vao_altura_mm)
      const folgaLargura = Number(dados.folga_largura_mm ?? 0)
      const folgaAltura = Number(dados.folga_altura_mm ?? 0)
      const producaoLargura = Number(dados.producao_largura_mm)
      const producaoAltura = Number(dados.producao_altura_mm)
      const invalidos = [vaoLargura, vaoAltura, producaoLargura, producaoAltura].some(v => !Number.isFinite(v) || v <= 0)
        || !Number.isFinite(folgaLargura) || folgaLargura < 0
        || !Number.isFinite(folgaAltura) || folgaAltura < 0
        || producaoLargura !== vaoLargura - folgaLargura
        || producaoAltura !== vaoAltura - folgaAltura
      if (invalidos) {
        console.error('Contramarco incompleto: informe vão e folga válidos para largura e altura.')
        return false
      }
    } else {
      const medidas = [dados.largura_baixo_mm, dados.largura_meio_mm, dados.largura_cima_mm, dados.altura_direita_mm, dados.altura_meio_mm, dados.altura_esquerda_mm]
      if (medidas.some(valor => valor == null || !Number.isFinite(valor) || valor <= 0) || !dados.referencia_vista) {
        console.error('Medida Final incompleta: informe as 3 larguras, 3 alturas e a referencia de vista.')
        return false
      }
    }

    const { error } = await supabase
      .from('medicao_itens')
      .update({
              ...dados,
              medido: true,
              status_medicao: 'concluida',
              updated_at: new Date().toISOString(),
              medido_em: new Date().toISOString(),
              medido_por_id: usuario?.id || null,
              medido_por_nome: usuario?.nome || null,
      })
      .eq('id', itemId)
    return !error
}

export async function definirUsoContramarco(
    itemId: string,
    usar: boolean,
    usuario: Usuario | null
  ): Promise<boolean> {
    const agora = new Date().toISOString()
    const atualizacao = usar
      ? {
          contramarco: 'sim',
          medido: false,
          status_medicao: 'rascunho',
          updated_at: agora,
          medido_em: null,
          medido_por_id: null,
          medido_por_nome: null,
        }
      : {
          contramarco: 'nao',
          vao_largura_mm: null,
          vao_altura_mm: null,
          folga_largura_mm: null,
          folga_altura_mm: null,
          producao_largura_mm: null,
          producao_altura_mm: null,
          largura_baixo_mm: null,
          largura_meio_mm: null,
          largura_cima_mm: null,
          altura_direita_mm: null,
          altura_meio_mm: null,
          altura_esquerda_mm: null,
          referencia_vista: null,
          foto_larguras_url: null,
          foto_alturas_url: null,
          medido: true,
          status_medicao: 'concluida',
          updated_at: agora,
          medido_em: agora,
          medido_por_id: usuario?.id || null,
          medido_por_nome: usuario?.nome || null,
        }

    const { error } = await supabase
      .from('medicao_itens')
      .update(atualizacao)
      .eq('id', itemId)

    if (error) {
      console.error('Erro ao definir uso de contramarco:', error)
      return false
    }
    return true
}

export async function reabrirItemMedicao(itemId: string): Promise<boolean> {
    const { error } = await supabase.from('medicao_itens').update({ medido: false, status_medicao: 'rascunho', updated_at: new Date().toISOString() }).eq('id', itemId)
    return !error
}

// ---------- Campos extras por tipologia (configurável pelo master) ----------

export async function listarCamposExtras(tipoEsquadria: string): Promise<TipologiaCampoExtra[]> {
    const { data, error } = await supabase
      .from('tipologia_campos_extras')
      .select('*')
      .or(`tipo_esquadria.is.null,tipo_esquadria.eq.${tipoEsquadria}`)
      .order('tipo_esquadria', { ascending: true, nullsFirst: true })
      .order('ordem', { ascending: true })

  if (error || !data) return []
      return data as TipologiaCampoExtra[]
}

export async function listarTodosCamposExtras(): Promise<TipologiaCampoExtra[]> {
    const { data, error } = await supabase
      .from('tipologia_campos_extras')
      .select('*')
      .order('tipo_esquadria', { ascending: true, nullsFirst: true })
      .order('ordem', { ascending: true })

  if (error || !data) return []
      return data as TipologiaCampoExtra[]
}

export async function criarCampoExtra(
    tipoEsquadria: string | null,
    chave: string,
    nome: string,
    tipoValor: TipoValorCampoExtra,
    obrigatorio: boolean
  ): Promise<TipologiaCampoExtra | null> {
    const { data, error } = await supabase
      .from('tipologia_campos_extras')
      .insert({ tipo_esquadria: tipoEsquadria, chave, nome, tipo_valor: tipoValor, obrigatorio })
      .select()
      .single()

  if (error) {
          console.error('Erro ao criar campo extra:', error)
        return null
  }
    return data as TipologiaCampoExtra
}

export async function editarCampoExtra(
    id: string,
    nome: string,
    tipoValor: TipoValorCampoExtra,
    obrigatorio: boolean
  ): Promise<boolean> {
    const { error } = await supabase
      .from('tipologia_campos_extras')
      .update({ nome, tipo_valor: tipoValor, obrigatorio })
      .eq('id', id)
    return !error
}

export async function excluirCampoExtra(id: string): Promise<boolean> {
    const { error } = await supabase.from('tipologia_campos_extras').delete().eq('id', id)
    return !error
}

// ---------- Limite de alerta de diferença entre medidas ----------

export async function lerLimiteAlertaDiferenca(): Promise<number> {
    const { data } = await supabase
      .from('configuracoes_gerais')
      .select('valor')
      .eq('chave', CHAVE_LIMITE_DIFERENCA)
      .maybeSingle()
    const valor = data?.valor ? parseInt(data.valor, 10) : NaN
    return Number.isFinite(valor) ? valor : LIMITE_DIFERENCA_PADRAO
}

export async function salvarLimiteAlertaDiferenca(mm: number): Promise<boolean> {
    const { error } = await supabase
      .from('configuracoes_gerais')
      .upsert({ chave: CHAVE_LIMITE_DIFERENCA, valor: String(mm), updated_at: new Date().toISOString() })
    return !error
}