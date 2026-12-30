// TipoEsquadria era um union fixo; agora e dinamico (tabela `tipologias`), mas mantido como alias
// de string para nao quebrar comparacoes/atribuicoes existentes com os valores historicos abaixo:
// 'porta_correr' | 'porta_pivotante' | 'porta_abrir' | 'janela_correr' | 'janela_maximiar'
// | 'janela_basculante' | 'vitro' | 'fachada' | 'box' | 'outro' | (qualquer chave criada pelo usuario)
export type TipoEsquadria = string

// A categoria da tipologia também é dinâmica: além de porta/janela, o Atlas
// trabalha com fachada, ripado, ACM, vidro, guarda-corpo, portão, box etc.
export type CategoriaTipologia = string

export interface Tipologia {
      id: string
      chave: string
      label: string
      categoria: CategoriaTipologia
      ordem: number
      created_at?: string
}

export type Acabamento =
      | 'natural' | 'branco' | 'preto' | 'cinza' | 'madeirado'
| 'pintura_eletrostatica' | 'outro'

export type StatusOrcamento =
      | 'rascunho' | 'enviado' | 'aprovado' | 'recusado' | 'convertido'

export type OrigemCliente =
      | 'indicacao' | 'arquiteto' | 'engenheiro' | 'construtora'
| 'instagram' | 'facebook' | 'google' | 'whatsapp'
| 'cliente_antigo' | 'passou_na_frente' | 'prospeccao_campo' | 'outros'

export type RoleUsuario = 'master' | 'funcionario' | 'acesso_total'

export type TemperaturaLead = 'quente' | 'morno' | 'frio'

export interface Usuario {
      id: string
      empresa_id?: string
      nome: string
      email: string
      role: RoleUsuario
      whatsapp?: string | null
      cargo?: string | null
      setor_principal_id?: string | null
      observacoes_perfil?: string | null
      created_at?: string
}

export interface Anexo {
      titulo: string
      nome: string
      url: string
      excluido_em?: string | null
      excluido_por_id?: string | null
      excluido_por_nome?: string | null
      motivo_exclusao?: string | null
}

export interface HistoricoItem {
      id: string
      orcamento_id: string
      usuario_nome?: string | null
      usuario_id?: string | null
      acao: string
      detalhes?: string | null
      created_at: string
}

export interface Cliente {
      id: string
      created_at: string
      nome: string
      whatsapp?: string
      cidade?: string
      cpf_cnpj?: string
      data_nascimento?: string
      endereco?: string
      bairro?: string
      cep?: string
      email?: string
      telefone?: string
      origem: OrigemCliente
      responsavel?: string
      observacoes?: string
}

export interface KanbanColuna {
      nome_exibicao?: string | null
      ordem_visual?: number | null
      personalizada?: boolean
      id: string
      nome: string
      ordem: number
      cor?: string
      cor_cards?: string | null
      sla_amarelo_horas?: number | null
      sla_vermelho_horas?: number | null
      sla_amarelo_cor?: string | null
      sla_vermelho_cor?: string | null
      // Marca se, ao entrar nessa coluna, o card representa um orçamento vendido
// (usado pelo módulo de Medição Final pra saber quais colunas contam como
// "vendido", sem depender do campo orcamentos.status que na prática fica
// desatualizado em relação à posição real no Kanban).
gera_medicao_final?: boolean
      created_at?: string
}

export type Contramarco = 'com' | 'sem'

export type TipoItemOrcamento = 'sob_medida' | 'medida_padrao' | 'kit_porta_pronta' | 'material_avulso'

export interface ItemEsquadria {
      id: string
      item_tipo?: TipoItemOrcamento
      material_categoria?: 'perfil' | 'acessorio' | 'vidro' | 'outros' | null
      material_unidade?: string | null
      produto_nome?: string | null
      // Novos orçamentos: milímetros. Manter campos antigos somente para leitura histórica.
      largura_batente_mm?: number | null
      largura_guarnicao_mm?: number | null
      largura_batente_cm?: number | null
      largura_guarnicao_cm?: number | null
      contramarco?: Contramarco | null
      // Ambiente/cômodo onde essa esquadria vai ser instalada (ex: Sala, Quarto 1,
// Cozinha, Banheiro social...). Ajuda quem elabora o orçamento a saber onde
// fica cada item, sem depender só da ordem ou da descrição livre.
ambiente?: string | null
      tipo_esquadria: TipoEsquadria
      tipo_outro_texto?: string | null
      folhas?: string | null
      largura_mm: number
      altura_mm: number
      quantidade: number
      foto_url?: string | null
      // Fase 7: a esquadria pode ter varias fotos gerais (nao so uma). foto_url
// continua preenchida (com a primeira) por compatibilidade com telas que
// ainda mostram so uma foto por item; foto_urls tem a lista completa.
foto_urls?: string[] | null
      descricao?: string
      observacao_geral?: string | null
      observacao_cliente?: string | null
      /** Texto da proposta escrito à mão; vazio usa o automático. */
      descricao_proposta?: string | null
      observacao_tempera?: string | null
      observacao_producao?: string | null
      cor?: string | null
      // Medida final: 3 larguras (baixo/meio/cima) e 3 alturas (direita/meio/esquerda)
largura_baixo_mm?: number | null
      largura_meio_mm?: number | null
      largura_cima_mm?: number | null
      altura_direita_mm?: number | null
      altura_meio_mm?: number | null
      altura_esquerda_mm?: number | null
      // Fase 6: alternativa a digitar as medidas — foto da trena com as 3
// larguras / 3 alturas (mesmo padrão já usado na Medição Final).
foto_larguras_url?: string | null
      foto_alturas_url?: string | null
      referencia_vista?: 'interna' | 'externa' | null
      cadeirinha?: string | null
      // Fase 8: a esquadria pode vir de um Produto já cadastrado (Cadastro >
// Produtos) em vez de digitada na mão — nome/medidas/preço puxam do
// produto na hora de selecionar. Snapshot do preco na hora (não muda mais
// se o cadastro do produto for alterado depois — mesmo padrão do ItemBalcao).
produto_id?: string | null
      preco_unit?: number | null
      preco_total?: number | null
      // Dados técnicos importados do W.Vetro, opcionais nas outras origens.
      linha_id?: string | null
      linha_nome?: string | null
      tipologia_id?: string | null
      configuracao_preset_id?: string | null
      configuracao_nome?: string | null
      configuracao_validada?: boolean
      configuracao_status?: string | null
      modo_configuracao?: string | null
      variaveis?: Record<string, string | number | boolean | null>
}

export interface OrcamentoRapido {
      id: string
      created_at: string
      cliente_id?: string
      obra_id?: string | null
      cliente_nome: string
      cliente_whatsapp?: string
      cidade?: string
      origem?: OrigemCliente
      tipo_esquadria: TipoEsquadria
      largura_mm: number
      altura_mm: number
      quantidade: number
      acabamento?: Acabamento
      acabamento_outro_texto?: string | null
      contramarco?: Contramarco | null
      itens?: ItemEsquadria[]
      descricao_livre?: string
      valor_estimado?: number | null
      status: StatusOrcamento
      coluna_id?: string | null
      kanban_entrada_em?: string | null
      coluna_atualizada_em?: string | null
      data_venda?: string | null
      kanban_motivo_andamento?: string | null
      observacoes?: string
      arquiteto_nome?: string | null
      arquiteto_contato?: string | null
      parceiros_obra?: import('./parceirosPedido').ParceiroPedido[] | null
      criado_por_nome?: string | null
      criado_por_id?: string | null
      orcamento_iniciado_em?: string | null
      orcamento_finalizado_em?: string | null
      enviado_vendedor_em?: string | null
      anexo_url?: string | null
      anexo_nome?: string | null
      anexos?: Anexo[] | null
      tipo_medida?: 'comum' | 'final' | null
      temperatura?: TemperaturaLead | null
      motivo_perda?: string | null
      eh_assistencia?: boolean
      assistencia_id?: string | null
      numero?: number | null
      modo_entrada?: 'formulario' | 'texto_livre' | 'balcao' | 'whatsapp' | null
      itens_balcao?: ItemBalcao[] | null
      condicoes?: string | null
      ia_criado?: boolean
      ia_validacao_status?: 'aguardando' | 'validado' | 'corrigido' | null
      ia_resultado_original?: Record<string, any> | null
      ia_fontes?: Record<string, any> | null
      assumido_por_id?: string | null
      assumido_por_nome?: string | null
      assumido_em?: string | null
      ia_validado_por_id?: string | null
      ia_validado_por_nome?: string | null
      ia_validado_em?: string | null
      ia_correcao?: Record<string, any> | null
}

export type TipoInteracao = 'ligacao' | 'whatsapp' | 'visita' | 'proposta' | 'negociacao' | 'nota' | 'outro'

export interface Tarefa {
      id: string
      cliente_id?: string | null
      cliente_nome?: string | null
      orcamento_id?: string | null
      titulo: string
      descricao?: string | null
      data_vencimento?: string | null
      concluida: boolean
      concluida_em?: string | null
      responsavel_id?: string | null
      responsavel_nome?: string | null
      created_at: string
}

export interface Interacao {
      id: string
      cliente_id: string
      orcamento_id?: string | null
      tipo: TipoInteracao
      descricao?: string | null
      anexos?: Anexo[] | null
      usuario_id?: string | null
      usuario_nome?: string | null
      created_at: string
}

export interface Meta {
      id: string
      mes: string
      usuario_id?: string | null
      usuario_nome?: string | null
      meta_valor?: number | null
      meta_quantidade?: number | null
      created_at?: string
      updated_at?: string
}

export interface OrcamentoDetalhado extends OrcamentoRapido {
      fotos_urls: string[]
      medidas_trena: MedidaTrena[]
      perfis: ItemPerfil[]
      acessorios: ItemAcessorio[]
      vidro: ItemVidro
      custo_material: number
      custo_fabricacao: number
      margem: number
      valor_final: number
}

export interface MedidaTrena {
      label: string
      largura_mm: number
      altura_mm: number
      foto_url?: string
}

export interface ItemPerfil {
      nome: string
      referencia: string
      quantidade_m: number
      preco_m: number
}

export interface ItemAcessorio {
      nome: string
      quantidade: number
      preco_unit: number
}

export interface ItemVidro {
      tipo: string
      espessura_mm: number
      area_m2: number
      preco_m2: number
}

export type StatusAssistencia = 'aberto' | 'em_atendimento' | 'resolvido'

export interface AssistenciaColuna {
      id: string
      nome: string
      ordem: number
      cor_cards?: string | null
      created_at?: string
}

export interface AssistenciaItem {
      id: string
      titulo: string
      descricao: string
      fotos_urls: string[]
}

export interface Assistencia {
      id: string
      created_at: string
      cliente_id?: string | null
      cliente_nome: string
      cliente_whatsapp?: string | null
      cidade?: string | null
      endereco?: string | null
      numero?: string | null
      bairro?: string | null
      descricao_problema: string
      itens?: AssistenciaItem[] | null
      responsavel_abertura_nome?: string | null
      fotos_urls?: string[] | null
      status: StatusAssistencia
      criado_por_nome?: string | null
      criado_por_id?: string | null
      atualizado_em?: string | null
      coluna_id?: string | null
      coluna_atualizada_em?: string | null
}

export interface ProducaoColuna {
      id: string
      nome: string
      ordem: number
      created_at?: string
}

export interface ProducaoItem {
      id: string
      created_at?: string
      atualizado_em?: string
      titulo: string
      descricao?: string | null
      coluna_id: string
      orcamento_id?: string | null
      criado_por_id?: string | null
      criado_por_nome?: string | null
}

export interface SetorKanbanColuna {
      nome_exibicao?: string | null
      ordem_visual?: number | null
      personalizada?: boolean
      id: string
      setor_id: string
      nome: string
      descricao?: string | null
      ordem: number
      created_at?: string
}

export interface SetorKanbanItem {
      id: string
      created_at?: string
      atualizado_em?: string
      titulo: string
      descricao?: string | null
      coluna_id: string
      criado_por_id?: string | null
      criado_por_nome?: string | null
      // Fase J: quando o card foi criado automaticamente a partir de um orçamento
// vendido (automação de setor), guarda o id do orçamento de origem — permite
// rastrear de onde veio o card, sem duplicar dados do orçamento aqui.
orcamento_id?: string | null
}

export type GrupoSetor =
      | 'Comercial' | 'Técnico' | 'Operações' | 'Administrativo'
| 'Relacionamento' | 'Conhecimento' | 'Sistema'

export type NivelPermissao = 'oculto' | 'consulta' | 'edicao'

export interface Setor {
      id: string
      nome: string
      grupo: GrupoSetor
      ordem: number
      ativo: boolean
      rota?: string | null
      descricao?: string | null
}

export interface Permissao {
      id: string
      usuario_id: string
      setor_id: string
      nivel: NivelPermissao
      created_at?: string
      updated_at?: string
}

export interface TarefaPessoalColuna {
      id: string
      usuario_id: string
      nome: string
      ordem: number
      created_at?: string
}

export interface TarefaPessoal {
      id: string
      usuario_id: string
      coluna_id: string
      titulo: string
      descricao?: string | null
      data_hora?: string | null
      concluida_em?: string | null
      recorrencia_tipo?: string | null
      recorrencia_valor?: number | null
      regra_origem_id?: string | null
      solicitante_id?: string | null
      solicitante_nome?: string | null
      atribuida_em?: string | null
      prioridade?: 'baixa' | 'normal' | 'alta' | 'urgente'
      created_at?: string
}

export interface Notificacao {
      id: string
      usuario_id: string
      categoria: 'tarefas' | 'agenda' | 'chat' | 'operacao'
      tipo: string
      titulo: string
      mensagem?: string | null
      href?: string | null
      origem_tipo?: string | null
      origem_id?: string | null
      criado_por_id?: string | null
      criado_por_nome?: string | null
      lida_em?: string | null
      created_at: string
}

export interface NotificacaoPreferencias {
      usuario_id: string
      som_ativo: boolean
      som_volume: number
      tarefas: boolean
      agenda: boolean
      chat: boolean
      operacao: boolean
      push_ativo: boolean
      nao_perturbe_ativo: boolean
      nao_perturbe_inicio: string
      nao_perturbe_fim: string
      timezone: string
      updated_at?: string
}

export type StatusConvite = 'pendente' | 'aceito' | 'recusado'

export interface Evento {
      id: string
      usuario_id: string
      titulo: string
      descricao?: string | null
      local?: string | null
      data_inicio: string
      data_fim?: string | null
      recorrencia_tipo?: string | null
      recorrencia_valor?: number | null
      regra_origem_id?: string | null
      created_at?: string
}

export interface EventoConvidado {
      id: string
      evento_id: string
      usuario_id: string
      status: StatusConvite
      created_at?: string
}

export interface AutomacaoOrcamento {
      id: string
      nome?: string | null
      coluna_id: string
      destino_tipo: 'fixo' | 'solicitante'
      usuario_id: string | null
      titulo_tarefa: string
      ativo: boolean
      created_at?: string
}

export interface AutomacaoAssistencia {
      id: string
      nome?: string | null
      destino_tipo: 'fixo' | 'solicitante'
      usuario_id: string | null
      titulo_tarefa: string
      ativo: boolean
      created_at?: string
}

// Fase J: automação "fan-out" — quando um orçamento entra na coluna
// (coluna_id, geralmente "Vendido"), cria um card automaticamente no
// quadro do setor (setor_id) escolhido. Vários setores podem estar
// configurados pra mesma coluna (várias linhas), sem precisar de código
// novo pra cada setor. Regra de segurança: só o setor "financeiro" recebe
// o card com valores do orçamento — a montagem do card (feita em
// lib/automacoesSetor.ts) decide isso pelo setor_id, não por essa tabela.
export interface AutomacaoSetor {
      id: string
      nome?: string | null
      coluna_id: string
      setor_id: string
      ativo: boolean
      created_at?: string
}

export type TipoValorCampoExtra = 'numero' | 'texto' | 'foto'

export interface TipologiaCampoExtra {
      id: string
      tipo_esquadria: string | null
      chave: string
      nome: string
      tipo_valor: TipoValorCampoExtra
      obrigatorio: boolean
      ordem: number
      created_at?: string
}

export interface MedicaoColuna {
      id: string
      nome: string
      ordem: number
      created_at?: string
}

export interface MedicaoItem {
      id: string
      medicao_id: string
      tipo_esquadria: string
      tipo_outro_texto?: string | null
      descricao?: string | null
      ambiente?: string | null
      folhas?: string | null
      orcamento_largura_mm?: number | null
      orcamento_altura_mm?: number | null
      quantidade: number
      ordem: number
      largura_baixo_mm?: number | null
      largura_meio_mm?: number | null
      largura_cima_mm?: number | null
      altura_direita_mm?: number | null
      altura_meio_mm?: number | null
      altura_esquerda_mm?: number | null
      vao_largura_mm?: number | null
      vao_altura_mm?: number | null
      folga_largura_mm?: number | null
      folga_altura_mm?: number | null
      producao_largura_mm?: number | null
      producao_altura_mm?: number | null
      referencia_vista?: 'interna' | 'externa' | null
      contramarco?: string | null
      cadeirinha?: string | null
      observacoes_medicao?: string | null
      status_medicao?: 'rascunho' | 'concluida' | 'aguardando_conferencia' | 'remedicao_solicitada' | 'aprovada'
      updated_at?: string | null
      foto_larguras_url?: string | null
      foto_alturas_url?: string | null
      campos_extras: Record<string, string | number>
      medido: boolean
      medido_em?: string | null
      medido_por_id?: string | null
      medido_por_nome?: string | null
}

export interface MedicaoFinal {
      id: string
      created_at: string
      tipo_medicao?: 'contramarco' | 'tipologia'
      orcamento_id?: string | null
      cliente_id?: string | null
      cliente_nome: string
      cliente_whatsapp?: string | null
      endereco?: string | null
      bairro?: string | null
      cidade?: string | null
      cep?: string | null
      coluna_id?: string | null
      coluna_atualizada_em?: string | null
      criado_por_id?: string | null
      criado_por_nome?: string | null
      status_operacional?: string | null
      responsavel_id?: string | null
      responsavel_nome?: string | null
      liberado_em?: string | null
      liberado_por_id?: string | null
      liberado_por_nome?: string | null
      iniciado_em?: string | null
      concluido_em?: string | null
      aprovado_em?: string | null
      aprovado_por_id?: string | null
      aprovado_por_nome?: string | null
      versao?: number
      observacoes?: string | null
}

// Categoria de produto e dinamica. Os valores historicos continuam validos,
// mas novas categorias podem ser criadas pelo usuario em Cadastro.
export type CategoriaProduto = string

export interface Produto {
      id: string
      created_at: string
      updated_at?: string
      nome: string
      categoria: CategoriaProduto
      preco: number
      unidade: string | null
      largura_mm?: number | null
      altura_mm?: number | null
      descricao?: string | null
      foto_url?: string | null
      ativo: boolean
      criado_por_id?: string | null
      criado_por_nome?: string | null
      custo?: number | null
      margem_percentual?: number | null
      grupo?: string | null
      peso_kg?: number | null
      marca?: string | null
      fornecedor_id?: string | null
  linha_id?: string | null
  cor_id?: string | null
      ncm?: string | null
      icms_percentual?: number | null
      ipi_percentual?: number | null
      pis_percentual?: number | null
      cofins_percentual?: number | null
      codigo?: string | null
      codigo_origem?: string | null
      origem?: string | null
      id_externo_wvetro?: string | null
      peso_kg_m?: number | null
      tamanho_barra_mm?: number | null
      tamanho_barra_mm_origem?: number | null
      unidade_origem?: string | null
      qtde_embalagem_origem?: number | null
      dados_origem?: Record<string, any> | null
      status_validacao?: string | null
      validado_em?: string | null
      validado_por_id?: string | null
      validado_por_nome?: string | null
      observacao_validacao?: string | null
      ncm_origem?: string | null
      ncm_status?: string | null
}

export interface ItemBalcao {
      produto_id: string
      nome: string
      categoria: CategoriaProduto
      descricao?: string | null
      foto_url?: string | null
      unidade: string
      quantidade: number
      preco_unit: number
      preco_total: number
}

export interface DadosEmpresa {
      nome: string
      cnpj?: string
      ie?: string
      endereco?: string
      cidadeUf?: string
      cep?: string
      tel?: string
      tel2?: string
      email?: string
      condicoesPadrao?: string
}

export interface Fornecedor {
      id: string
      created_at: string
      updated_at?: string
      nome: string
      cnpj_cpf?: string | null
      contato?: string | null
      telefone?: string | null
      email?: string | null
      endereco?: string | null
      cidade?: string | null
      observacoes?: string | null
      ativo: boolean
      pedido_minimo?: number | null
      prazo_entrega_dias?: number | null
      criado_por_id?: string | null
      criado_por_nome?: string | null
}


export interface Linha {
  id: string
  nome: string
  ativo: boolean
  created_at?: string
}

export interface Cor {
  id: string
  nome: string
  peso_kg_metro?: number | null
  pintura?: boolean
  adicional_kg?: number
  ativo: boolean
  created_at?: string
}
