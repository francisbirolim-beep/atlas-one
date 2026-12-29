'use client'

import { useEffect, useMemo, useState } from 'react'
import { ImageIcon, Search, X } from 'lucide-react'
import { listarTipologias } from '@/lib/tipologias'
import { listarFormulasCorteAtivas } from '@/lib/engenhariaFormulasCorte'
import { listarLinhasTecnicas, type LinhaTecnica } from '@/lib/linhasTecnicas'
import type { Tipologia } from '@/lib/tipos'
import type { SelecaoEsquadriaOrcamento, StatusConfiguracaoOrcamento } from './SeletorEsquadriaInteligenteV3'
import ConfiguradorTecnicoWVetro from './ConfiguradorTecnicoWVetro'

export type { SelecaoEsquadriaOrcamento, StatusConfiguracaoOrcamento }

type Props = {
  value: SelecaoEsquadriaOrcamento
  onChange: (patch: Partial<SelecaoEsquadriaOrcamento>) => void
  /** 'com' ou 'sem', do pedido: muda as perguntas da tipologia. */
  contramarco?: string | null
  escolhida?: boolean
}

type LinhaBusca = LinhaTecnica & { virtualBox?: boolean }

function normalizar(valor: string) {
  return valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
}

function ehBox(t: Tipologia) {
  return normalizar(String((t as any).categoria || '')).includes('box') || normalizar(`${t.label} ${t.chave}`).includes('box')
}

function ehBoxCantoTexto(texto: string) {
  const q = normalizar(texto)
  return q.includes('box') && (q.includes('canto') || q.includes('angulo'))
}

function imagemTipologia(t: Tipologia) {
  const item = t as any
  return String(item.foto_url || item.imagem_url || item.desenho_url || item.thumbnail_url || '').trim() || null
}

function tipologiaPertenceLinha(t: Tipologia, linha: LinhaBusca) {
  if ((linha.tipologia_ids || []).includes(t.id)) return true
  const item = t as any
  const origem = normalizar(String(item.linha_origem_wvetro || ''))
  const aliases = [linha.nome, linha.chave, ...(linha.apelidos || [])]
    .map(normalizar)
    .filter(Boolean)
  if (origem && aliases.some(alias => origem === alias || origem.includes(alias) || alias.includes(origem))) return true
  const veioWvetro = item.origem_referencia === 'wvetro' || item.origem_referencia === 'misto'
  if (!veioWvetro) return false
  const texto = normalizar(`${t.label} ${t.chave}`)
  return aliases.some(alias => alias.length >= 4 && texto.includes(alias))
}

function folhasDaTipologia(t: Tipologia | null) {
  if (!t) return ''
  const texto = normalizar(`${t.label} ${t.chave}`)
  const match = texto.match(/(?:^|\s)(\d{1,2})\s*folhas?\b/)
  if (!match) return ''
  const numero = Number.parseInt(match[1], 10)
  return Number.isFinite(numero) && numero > 0 ? String(numero) : ''
}

export default function SeletorEsquadriaInteligenteV4({ value, onChange, contramarco, escolhida }: Props) {
  const [tipologias, setTipologias] = useState<Tipologia[]>([])
  const [linhas, setLinhas] = useState<LinhaTecnica[]>([])
  const [tipologiasValidadas, setTipologiasValidadas] = useState<Set<string>>(new Set())
  const [descricoesOrcamento, setDescricoesOrcamento] = useState<Record<string,string>>({})
  const [carregando, setCarregando] = useState(true)
  const [buscaTipologia, setBuscaTipologia] = useState('')
  const [buscaLinha, setBuscaLinha] = useState(value.linhaNome || '')
  const [linhaFocada, setLinhaFocada] = useState(false)
  const [tipologiaFocada, setTipologiaFocada] = useState(false)
  const [catalogoTipologiasAberto, setCatalogoTipologiasAberto] = useState(false)
  const [linhaSelecionadaId, setLinhaSelecionadaId] = useState<string | null>(value.linhaId)

  useEffect(() => {
    let ativo = true

    // Linha/tipologia são opcionais no levantamento. Offline, não fazemos
    // consultas Supabase: descrição livre + medidas continuam disponíveis.
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setCarregando(false)
      return () => { ativo = false }
    }

    Promise.all([listarTipologias(), listarLinhasTecnicas(), listarFormulasCorteAtivas()])
      .then(([ts, ls, formulas]) => {
        if (!ativo) return
        setTipologias(ts.filter((t: any) => t.ativo !== false))
        setLinhas(ls.filter(l => l.ativo))
        setTipologiasValidadas(new Set(formulas.filter(f => f.status === 'validada').map(f => f.tipologia_id)))
        setDescricoesOrcamento(Object.fromEntries(formulas
          .filter(f => f.status === 'validada' && f.ativo && typeof f.metadados_editor?.descricao_orcamento === 'string')
          .map(f => [f.tipologia_id, String(f.metadados_editor.descricao_orcamento)])))
        setCarregando(false)
      })
      .catch(() => {
        if (ativo) setCarregando(false)
      })

    return () => { ativo = false }
  }, [])

  const tipologiasBox = useMemo(() => tipologias.filter(ehBox), [tipologias])
  const temLinhaBoxReal = useMemo(() => linhas.some(l => normalizar(`${l.nome} ${l.chave}`).includes('box')), [linhas])

  const linhasDisponiveis = useMemo<LinhaBusca[]>(() => {
    const base: LinhaBusca[] = [...linhas]
    if (!temLinhaBoxReal && tipologiasBox.length) {
      base.push({
        id: '__box__',
        chave: 'box',
        nome: 'BOX',
        fabricante: null,
        descricao: 'Linha comercial de boxes',
        apelidos: ['BOX'],
        ativo: true,
        ordem: 900,
        tipologia_ids: tipologiasBox.map(t => t.id),
        produto_ids: [],
        virtualBox: true,
      })
    }
    return base.sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, 'pt-BR'))
  }, [linhas, temLinhaBoxReal, tipologiasBox])

  const linhaSelecionada = useMemo(() => {
    if (linhaSelecionadaId) return linhasDisponiveis.find(l => l.id === linhaSelecionadaId) || null
    if (value.linhaId) return linhasDisponiveis.find(l => l.id === value.linhaId) || null
    if (normalizar(value.linhaNome || '') === 'box') return linhasDisponiveis.find(l => normalizar(l.nome) === 'box') || null
    return null
  }, [linhaSelecionadaId, linhasDisponiveis, value.linhaId, value.linhaNome])

  const tipologiasDaLinha = useMemo(() => {
    if (!linhaSelecionada) return tipologias
    if (linhaSelecionada.virtualBox) return tipologiasBox
    return tipologias.filter(t => tipologiaPertenceLinha(t, linhaSelecionada))
  }, [linhaSelecionada, tipologias, tipologiasBox])

  const linhasFiltradas = useMemo(() => {
    const q = normalizar(buscaLinha)
    if (!q) return linhasDisponiveis.slice(0, 12)
    return linhasDisponiveis.filter(l => normalizar(`${l.nome} ${l.chave} ${(l.apelidos || []).join(' ')}`).includes(q)).slice(0, 12)
  }, [buscaLinha, linhasDisponiveis])

  const pesquisaTipologia = useMemo(() => {
    const termos = normalizar(buscaTipologia).split(/\s+/).filter(Boolean)
    if (!termos.length) return []

    // No W.Vetro, uma mesma tipologia estrutural pode receber acabamentos e
    // preenchimentos diferentes (ex.: porta de giro Suprema com vidro ou lambri).
    // Esses qualificadores não podem esconder a tipologia-base do resultado.
    const palavrasLigacao = new Set(['de','da','do','das','dos','e','em','com','sem','para'])
    const palavrasContexto = new Set(['linha','linhas','modelo','modelos','tipologia','tipologias','esquadria','esquadrias','projeto','projetos'])
    const qualificadoresTecnicos = new Set([
      'vidro','vidros','lambril','lambri','duplo','dupla','horizontal','vertical',
      'fechadura','convencional','contramarco','veneziana','cega','ripado','ripado',
      'motor','automatizada','automatizado','automatica','automatico','persiana',
      'tela','mosquiteiro','mosquiteira','fixo','fixa','movel','moveis',
    ])

    // Quando a linha já foi escolhida, palavras que apenas repetem o nome/alias
    // da linha não podem virar requisito da busca da tipologia. Ex.:
    // "porta giro da linha Suprema de vidro" precisa procurar por "porta giro"
    // dentro de SUPREMA, e não exigir que o texto da tipologia contenha "linha".
    const termosLinhaSelecionada = new Set(
      linhaSelecionada
        ? [linhaSelecionada.nome, linhaSelecionada.chave, ...(linhaSelecionada.apelidos || [])]
            .flatMap(valor => normalizar(String(valor || '')).split(/\s+/))
            .filter(Boolean)
        : [],
    )
    const ignorarNaEstrutura = (termo: string) =>
      palavrasLigacao.has(termo)
      || palavrasContexto.has(termo)
      || qualificadoresTecnicos.has(termo)
      || (Boolean(linhaSelecionada) && termosLinhaSelecionada.has(termo))

    const estruturais = termos.filter(termo => !ignorarNaEstrutura(termo))
    const obrigatorios = estruturais.length
      ? estruturais
      : termos.filter(termo => !palavrasLigacao.has(termo) && !palavrasContexto.has(termo) && !(linhaSelecionada && termosLinhaSelecionada.has(termo)))

    return tipologiasDaLinha
      .map(t => {
        const texto = normalizar([
          t.label,
          t.chave,
          (t as any).categoria || '',
          (t as any).descricao || '',
          (t as any).modelo || '',
          (t as any).modelo_origem_wvetro || '',
          (t as any).apelidos || '',
        ].join(' '))
        const corresponde = obrigatorios.length > 0 && obrigatorios.every(termo => texto.includes(termo))
        const pontuacaoEstrutural = obrigatorios.reduce((total, termo) => total + (texto.startsWith(termo) ? 4 : texto.includes(termo) ? 2 : 0), 0)
        const bonusQualificadores = termos
          .filter(termo => qualificadoresTecnicos.has(termo))
          .reduce((total, termo) => total + (texto.includes(termo) ? 1 : 0), 0)
        return { t, corresponde, pontuacao: pontuacaoEstrutural + bonusQualificadores }
      })
      .filter(item => item.corresponde)
      .sort((a, b) => b.pontuacao - a.pontuacao || a.t.label.localeCompare(b.t.label, 'pt-BR'))
      .slice(0, 30)
      .map(item => item.t)
  }, [buscaTipologia, tipologiasDaLinha, linhaSelecionada])

  const projetosVisiveis = useMemo(() => {
    if (!linhaSelecionada || buscaTipologia.trim()) return []
    return [...tipologiasDaLinha]
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'))
      .slice(0, 24)
  }, [buscaTipologia, linhaSelecionada, tipologiasDaLinha])

  const tipologiaAtual = tipologias.find(t => t.id === value.tipologiaId) || null
  const portaSequencial = tipologiaAtual?.chave === 'porta_correr_sequencial_suprema'
  const numeroFolhasSequencial = value.variaveis?.numero_folhas || value.folhas || '2'
  const folhasValidas = ['2','3','4','5','6']
  const boxCanto = Boolean(
    (tipologiaAtual && ehBoxCantoTexto(`${tipologiaAtual.label} ${tipologiaAtual.chave}`)) ||
    ehBoxCantoTexto(value.tipoOutroTexto || '') ||
    value.variaveis?.atlas_medida_layout === 'box_canto'
  )

  function linhaDaTipologia(t: Tipologia) {
    return linhaSelecionada
      || linhasDisponiveis.find(l => tipologiaPertenceLinha(t, l))
      || (ehBox(t) ? linhasDisponiveis.find(l => normalizar(l.nome) === 'box') : null)
  }

  function mudarDescricaoLivre(texto: string) {
    const preenchido = Boolean(texto.trim())
    setBuscaTipologia(texto)
    setTipologiaFocada(preenchido)
    onChange({
      tipo: preenchido ? 'outro' : '',
      tipoOutroTexto: texto,
      tipologiaId: null,
      produtoId: null,
      precoUnit: null,
      configuracaoPresetId: null,
      configuracaoNome: null,
      configuracaoValidada: false,
      configuracaoStatus: 'pendente',
      modoConfiguracao: 'rapido',
      modoOrigem: 'manual',
      variaveis: ehBoxCantoTexto(texto) ? { atlas_medida_layout: 'box_canto' } : {},
    })
  }

  function selecionarLinha(linha: LinhaBusca) {
    setLinhaSelecionadaId(linha.id)
    setBuscaLinha(linha.nome)
    setLinhaFocada(false)
    setBuscaTipologia(value.tipoOutroTexto || '')
    setTipologiaFocada(Boolean(value.tipoOutroTexto?.trim()))
    setCatalogoTipologiasAberto(!value.tipoOutroTexto?.trim())
    onChange({
      linhaId: linha.virtualBox ? null : linha.id,
      linhaNome: linha.nome,
      tipologiaId: null,
      produtoId: null,
      precoUnit: null,
      configuracaoPresetId: null,
      configuracaoNome: null,
      configuracaoValidada: false,
      configuracaoStatus: 'pendente',
      modoConfiguracao: 'rapido',
      modoOrigem: 'manual',
      variaveis: {},
    })
  }

  function limparLinha() {
    setLinhaSelecionadaId(null)
    setBuscaLinha('')
    setLinhaFocada(false)
    setBuscaTipologia('')
    setCatalogoTipologiasAberto(false)
    onChange({
      linhaId: null,
      linhaNome: null,
      tipologiaId: null,
      produtoId: null,
      precoUnit: null,
      configuracaoPresetId: null,
      configuracaoNome: null,
      configuracaoValidada: false,
      configuracaoStatus: 'pendente',
      modoConfiguracao: 'rapido',
      modoOrigem: 'manual',
      variaveis: {},
    })
  }

  function selecionarTipologia(t: Tipologia) {
    const linhaReal = linhaDaTipologia(t)
    const canto = ehBoxCantoTexto(`${t.label} ${t.chave}`)
    const folhasDefinidas = folhasDaTipologia(t)

    if (linhaReal) {
      setLinhaSelecionadaId(linhaReal.id)
      setBuscaLinha(linhaReal.nome)
    }
    setBuscaTipologia(t.label)
    setTipologiaFocada(false)
    setCatalogoTipologiasAberto(false)

    onChange({
      linhaId: linhaReal?.virtualBox ? null : (linhaReal?.id || value.linhaId || null),
      linhaNome: linhaReal?.nome || value.linhaNome || null,
      tipologiaId: t.id,
      tipo: t.chave || 'outro',
      tipoOutroTexto: t.label,
      folhas: t.chave === 'porta_correr_sequencial_suprema' ? '2' : folhasDefinidas,
      modoOrigem: 'manual',
      produtoId: null,
      precoUnit: null,
      configuracaoPresetId: null,
      configuracaoNome: descricoesOrcamento[t.id]?.replace(/\{folhas\}/gi, t.chave === 'porta_correr_sequencial_suprema' ? '2' : folhasDefinidas) || null,
      configuracaoValidada: false,
      configuracaoStatus: 'pendente',
      modoConfiguracao: 'rapido',
      variaveis: t.chave === 'porta_correr_sequencial_suprema' ? { numero_folhas: '2' } : canto ? { atlas_medida_layout: 'box_canto' } : {},
    })
  }

  function alterarMedidaBox(chave: 'esquerda' | 'direita' | 'altura', valor: string) {
    if (chave === 'esquerda') {
      onChange({ largura: valor, variaveis: { ...value.variaveis, atlas_medida_layout: 'box_canto', largura_esquerda_mm: valor } })
      return
    }
    if (chave === 'direita') {
      onChange({ variaveis: { ...value.variaveis, atlas_medida_layout: 'box_canto', largura_direita_mm: valor } })
      return
    }
    onChange({ altura: valor, variaveis: { ...value.variaveis, atlas_medida_layout: 'box_canto', altura_mm: valor } })
  }

  return (
    <div className={`atlas-orcamento-selector-v4 space-y-4 ${boxCanto ? 'atlas-box-canto-selector' : ''}`}>
      <style jsx global>{`
        .atlas-orcamento-selector-v4 + div:has(> label) { display: none; }
        .atlas-box-canto-selector + div + div.grid.grid-cols-3.gap-3 { display: none; }
      `}</style>

      <div hidden={escolhida} className="rounded-xl border border-blue-200 bg-blue-50/60 p-3">
        <label className="mb-1 block text-xs font-semibold text-slate-700">3. O que você precisa?</label>
        <input
          type="text"
          data-preserve-case="true"
          value={value.tipoOutroTexto || ''}
          onChange={e => mudarDescricaoLivre(e.target.value)}
          placeholder="Ex.: Porta de correr 3 folhas"
          className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm"
        />
        <p className="mt-1.5 text-[11px] text-blue-800">Digite de forma simples. O Atlas usa este texto para localizar a tipologia; no Sob Medida você escolhe um projeto cadastrado antes de calcular.</p>
      </div>

      <div hidden={escolhida} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
        <label className="mb-1 block text-xs font-semibold text-slate-700">4. Linha</label>
        <div className="relative">
          <Search size={16} className="absolute left-3 top-3 text-slate-400" />
          <input
            data-preserve-case="true"
            value={buscaLinha}
            onChange={e => {
              setBuscaLinha(e.target.value)
              setLinhaFocada(true)
              setLinhaSelecionadaId(null)
              onChange({ linhaId: null, linhaNome: null, tipologiaId: null })
            }}
            onFocus={() => setLinhaFocada(true)}
            placeholder="Digite: Suprema, Linha 30, Linha 42, BOX..."
            className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-9 text-sm"
          />
          {buscaLinha && <button type="button" onClick={limparLinha} className="absolute right-2.5 top-2.5 p-1 text-slate-400"><X size={15}/></button>}
          {linhaFocada && (
            <div className="absolute z-50 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl">
              {linhasFiltradas.map(l => (
                <button key={l.id} type="button" onMouseDown={e => e.preventDefault()} onClick={() => selecionarLinha(l)} className="block w-full rounded-lg px-3 py-2 text-left hover:bg-slate-50">
                  <span className="block text-sm font-semibold text-slate-800">{l.nome}</span>
                  {l.fabricante && <span className="text-[11px] text-slate-500">{l.fabricante}</span>}
                </button>
              ))}
              {!linhasFiltradas.length && <div className="p-3 text-xs text-slate-500">Nenhuma linha encontrada. Você pode deixar a linha em branco.</div>}
            </div>
          )}
        </div>
        {linhaSelecionada && <p className="mt-1.5 text-[11px] text-slate-500">A pesquisa abaixo mostrará somente tipologias vinculadas à linha <strong>{linhaSelecionada.nome}</strong>.</p>}
      </div>

      <div hidden={escolhida} className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3">
        <label className="mb-1 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-700">5. Escolher tipologia / projeto
          {value.tipologiaId && tipologiasValidadas.has(value.tipologiaId) && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">✓ Validado</span>}
        </label>
        <div className="relative">
          <Search size={16} className="absolute left-3 top-3 text-slate-400" />
          <input
            data-preserve-case="true"
            value={buscaTipologia}
            onChange={e => { setBuscaTipologia(e.target.value); setTipologiaFocada(true); if (e.target.value.trim()) setCatalogoTipologiasAberto(false) }}
            onFocus={() => setTipologiaFocada(true)}
            placeholder={linhaSelecionada ? `Pesquisar somente em ${linhaSelecionada.nome}...` : 'Digite: porta giro, correr 3, box de canto, maxim-ar...'}
            className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-9 pr-9 text-sm"
          />
          {buscaTipologia && <button type="button" onClick={() => setBuscaTipologia('')} className="absolute right-2.5 top-2.5 p-1 text-slate-400"><X size={15}/></button>}
          {tipologiaFocada && buscaTipologia.trim() && (
            <div className="absolute z-50 mt-1 max-h-[420px] w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
              {pesquisaTipologia.length ? pesquisaTipologia.map(t => {
                const linhaResultado = linhaDaTipologia(t)
                const imagem = imagemTipologia(t)
                return (
                  <button key={t.id} type="button" onMouseDown={e => e.preventDefault()} onClick={() => selecionarTipologia(t)} className="mb-1 flex w-full items-center gap-3 rounded-xl border border-transparent px-2 py-2 text-left hover:border-emerald-200 hover:bg-emerald-50">
                    <span className="flex h-16 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50">
                      {imagem ? (
                        <img src={imagem} alt={`Desenho de ${t.label}`} className="h-full w-full object-contain" />
                      ) : (
                        <span className="flex flex-col items-center gap-1 px-1 text-center text-[9px] leading-tight text-slate-400"><ImageIcon size={18}/><span>Desenho pendente</span></span>
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-800">{t.label}
                        {tipologiasValidadas.has(t.id) && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">✓ Validado</span>}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-slate-500">{(t as any).categoria || 'Tipologia'}</span>
                      <span className="mt-1 inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">{linhaResultado?.nome || 'Linha não vinculada'}</span>
                    </span>
                  </button>
                )
              }) : (
                <div className="p-3 text-xs text-slate-500">
                  {linhaSelecionada
                    ? `Nenhuma tipologia encontrada na linha ${linhaSelecionada.nome}. Ajuste a busca ou limpe a linha.`
                    : 'Nenhuma tipologia encontrada. Ajuste a busca para localizar um projeto cadastrado.'}
                </div>
              )}
            </div>
          )}
        </div>

        {linhaSelecionada && !buscaTipologia.trim() && (
          <div className="mt-3 border-t border-emerald-100 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-100 bg-white px-3 py-2.5">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-700">
                  {tipologiaAtual ? `Selecionado: ${tipologiaAtual.label}` : `${tipologiasDaLinha.length} tipologia(s) disponível(is) em ${linhaSelecionada.nome}`}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500">A lista fica fechada para não ocupar a tela. Abra somente quando precisar escolher ou alterar.</p>
              </div>
              <button
                type="button"
                onClick={() => setCatalogoTipologiasAberto(aberto => !aberto)}
                className="shrink-0 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800"
              >
                {catalogoTipologiasAberto ? 'Fechar tipologias' : `Ver ${tipologiasDaLinha.length} tipologia(s)`}
              </button>
            </div>

            {catalogoTipologiasAberto && (
              <div className="mt-3">
                <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-800">Escolha o desenho / projeto</p>
                    <p className="text-[11px] text-slate-500">Projetos vinculados à linha {linhaSelecionada.nome}. Clique no desenho para configurar.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCatalogoTipologiasAberto(false)}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600"
                  >
                    Fechar
                  </button>
                </div>
                {projetosVisiveis.length ? (
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {projetosVisiveis.map(t => {
                      const imagem = imagemTipologia(t)
                      const selecionada = value.tipologiaId === t.id
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => selecionarTipologia(t)}
                          className={`overflow-hidden rounded-xl border bg-white text-left transition ${selecionada ? 'border-emerald-500 ring-2 ring-emerald-100' : 'border-slate-200 hover:border-emerald-300 hover:shadow-sm'}`}
                        >
                          <span className="flex aspect-[4/3] w-full items-center justify-center border-b border-slate-100 bg-slate-50 p-2">
                            {imagem ? <img src={imagem} alt={`Desenho de ${t.label}`} className="h-full w-full object-contain" /> : <span className="flex flex-col items-center gap-1 text-center text-[10px] text-slate-400"><ImageIcon size={26}/><span>Desenho pendente</span></span>}
                          </span>
                          <span className="block p-3">
                            <span className="block text-xs font-bold leading-snug text-slate-800">{t.label}</span>
                            {tipologiasValidadas.has(t.id) && <span className="mt-1 inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">✓ Validado</span>}
                            <span className="mt-1 block text-[10px] uppercase tracking-wide text-slate-400">{(t as any).categoria || 'Projeto'}</span>
                            {selecionada && <span className="mt-2 inline-flex rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">SELECIONADO</span>}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-emerald-200 bg-white p-4 text-center text-xs text-slate-500">Nenhum projeto vinculado a esta linha.</div>
                )}
                {tipologiasDaLinha.length > projetosVisiveis.length && <p className="mt-2 text-[11px] text-slate-500">Mostrando os primeiros {projetosVisiveis.length}. Use a busca acima para localizar outros projetos.</p>}
              </div>
            )}
          </div>
        )}
      </div>

      {portaSequencial && (
        <section className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-emerald-900">Porta de correr sequencial · Suprema</h3>
            {tipologiasValidadas.has(value.tipologiaId || '') && <span className="rounded-full bg-emerald-200 px-2 py-0.5 text-xs font-bold text-emerald-900">✓ Validado</span>}
          </div>
          <label className="mt-3 block max-w-xs text-sm font-semibold text-slate-700">Quantidade de folhas / planos
            <select value={folhasValidas.includes(numeroFolhasSequencial) ? numeroFolhasSequencial : '2'} onChange={e => onChange({ folhas: e.target.value, variaveis: { ...value.variaveis, numero_folhas: e.target.value }, configuracaoNome: descricoesOrcamento[value.tipologiaId || '']?.replace(/\{folhas\}/gi,e.target.value) || value.configuracaoNome })} className="mt-1 w-full rounded-lg border border-emerald-300 bg-white p-3 text-sm">
              {folhasValidas.map(n => <option key={n} value={n}>{n} folhas · {n} planos</option>)}
            </select>
          </label>
          <div className="mt-3 flex h-[84px] max-w-[400px] gap-[2px] rounded-md border-4 border-slate-700 bg-slate-100 p-1" aria-label={`Croqui esquemático com ${numeroFolhasSequencial} folhas móveis em planos sequenciais`}>
            {Array.from({ length: Number(numeroFolhasSequencial) || 2 }).map((_, i) => (
              <div key={i} className="relative min-w-0 flex-1 border-2 border-slate-500 bg-sky-100/80">
                <span className="absolute inset-0 grid place-items-center text-lg font-black text-slate-700">←</span>
              </div>
            ))}
          </div>
          <p className="mt-2 text-xs text-emerald-800">O desenho e a receita mudam automaticamente de 2 a 6 folhas. Receita validada apenas para mão-amiga comum sem reforço, montante lateral SU280, trilho de embutir e todas móveis; as variantes especiais permanecem disponíveis em seus cadastros. Sentido definitivo de abertura conforme projeto.</p>
        </section>
      )}

      {boxCanto && (
        <div className="rounded-xl border border-violet-200 bg-violet-50/60 p-3">
          <p className="mb-2 text-xs font-semibold text-violet-800">Medidas do Box de Canto</p>
          <div className="grid gap-3 sm:grid-cols-4">
            <div><label className="mb-1 block text-xs text-slate-600">Largura esquerda (mm)</label><input type="number" value={value.variaveis?.largura_esquerda_mm || value.largura || ''} onChange={e => alterarMedidaBox('esquerda', e.target.value)} placeholder="900" className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm"/></div>
            <div><label className="mb-1 block text-xs text-slate-600">Largura direita (mm)</label><input type="number" value={value.variaveis?.largura_direita_mm || ''} onChange={e => alterarMedidaBox('direita', e.target.value)} placeholder="1200" className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm"/></div>
            <div><label className="mb-1 block text-xs text-slate-600">Altura (mm)</label><input type="number" value={value.altura || ''} onChange={e => alterarMedidaBox('altura', e.target.value)} placeholder="2000" className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm"/></div>
            <div className="flex items-end"><div className="w-full rounded-lg border border-violet-100 bg-white px-3 py-2.5 text-xs text-violet-700">Somente Box de Canto usa duas larguras.</div></div>
          </div>
        </div>
      )}

      {value.tipologiaId && <ConfiguradorTecnicoWVetro value={value} onChange={onChange} contramarco={contramarco} />}

      {carregando && <p className="text-[11px] text-slate-400">Carregando catálogo...</p>}
    </div>
  )
}
