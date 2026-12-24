'use client'

import { fetchAutenticado } from '@/lib/fetchAutenticado'
import { useEffect, useMemo, useRef, useState } from 'react'
import regiaoComercial from '@/lib/dados/regiao-comercial-200km.json'
import {linkGoogleTerritorio} from '@/lib/territorioComercial'
import type { Prospeccao } from '@/lib/prospeccao'
import type { RegistroMapaGeral } from '@/lib/mapaGeral'
import { STATUS_PROSPECCAO } from '@/lib/prospeccao'
import {
  GRUPOS_MAPA, agruparPontosPorBairro, pontosValidos,
  type ClassificacaoMapa, type GrupoBairro, type PontoProspeccao,
} from '@/lib/prospeccaoMapa'
import 'leaflet/dist/leaflet.css'

const COR = Object.fromEntries(GRUPOS_MAPA.map(grupo => [grupo.id, grupo.cor])) as Record<ClassificacaoMapa, string>

function escaparHtml(valor: string) {
  return valor.replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

function gerarPopupPonto(ponto: PontoProspeccao) {
  const { registro } = ponto
  const caixa = document.createElement('div')
  caixa.style.minWidth = '195px'
  const titulo = document.createElement('strong')
  titulo.textContent = registro.nome_obra || registro.nome_cliente
  caixa.append(titulo)
  const endereco = document.createElement('p')
  endereco.style.margin = '7px 0'
  endereco.textContent = [registro.endereco, registro.bairro, registro.cidade].filter(Boolean).join(' · ') || 'Endereço não informado'
  caixa.append(endereco)
  const fase = document.createElement('p')
  fase.style.margin = '7px 0'
  fase.textContent = 'Situação: ' +
    (STATUS_PROSPECCAO.find(status => status.id === registro.status)?.label || registro.status)
  caixa.append(fase)
  const vendedor = document.createElement('p')
  vendedor.style.margin = '7px 0'
  vendedor.textContent = 'Responsável: ' + (registro.responsavel_nome || 'Não informado')
  caixa.append(vendedor)
  const ficha = document.createElement('a')
  ficha.href = '/prospeccao/' + encodeURIComponent(registro.id)
  ficha.textContent = 'Abrir ficha da obra'
  ficha.style.display = 'block'
  ficha.style.margin = '8px 0'
  ficha.style.color = '#1d4ed8'
  caixa.append(ficha)
  const mapa = document.createElement('a')
  mapa.href = `https://www.google.com/maps/search/?api=1&query=${ponto.latitude},${ponto.longitude}`
  mapa.target = '_blank'
  mapa.rel = 'noopener noreferrer'
  mapa.textContent = 'Ver rua e satélite no Google Maps'
  mapa.style.color = '#1d4ed8'
  caixa.append(mapa)
  return caixa
}

function gerarPopupOrcamento(obra: RegistroMapaGeral, latitude: number, longitude: number) {
  const caixa = document.createElement('div')
  caixa.style.minWidth = '195px'
  const titulo = document.createElement('strong')
  titulo.textContent = obra.nome || 'Obra com orçamento'
  caixa.append(titulo)
  const situacao = document.createElement('p')
  situacao.style.margin = '7px 0'
  situacao.textContent = 'Orçamento realizado · ' + ({
    'prospeccao': 'prospecção', 'orcamento': 'em orçamento', 'venda': 'venda',
    'producao': 'produção', 'concluida': 'concluída', 'perdida': 'perdida',
  }[obra.etapa] || obra.etapa)
  caixa.append(situacao)
  const endereco = document.createElement('p')
  endereco.style.margin = '7px 0'
  endereco.textContent = [obra.endereco, obra.bairro, obra.cidade].filter(Boolean).join(' · ') || 'Endereço não informado'
  caixa.append(endereco)
  if (obra.cliente) {
    const cliente = document.createElement('p')
    cliente.style.margin = '7px 0'
    cliente.textContent = 'Cliente: ' + obra.cliente
    caixa.append(cliente)
  }
  const ficha = document.createElement('a')
  ficha.href = obra.href
  ficha.textContent = 'Abrir obra e orçamentos'
  ficha.style.display = 'block'
  ficha.style.margin = '8px 0'
  ficha.style.color = '#1d4ed8'
  caixa.append(ficha)
  const google = document.createElement('a')
  google.href = 'https://www.google.com/maps/search/?api=1&query=' + latitude + ',' + longitude
  google.textContent = 'Ver localização no Google Maps'
  google.target = '_blank'
  google.rel = 'noopener noreferrer'
  google.style.color = '#1d4ed8'
  caixa.append(google)
  return caixa
}

type MarcadorOrcamento = { registro: RegistroMapaGeral; latitude: number; longitude: number }

type GrupoOrcamentosMapa = { pontos: MarcadorOrcamento[]; x: number; y: number }

/** Aproxima pontos visualmente sem perder as coordenadas originais.
 * Um grupo abre a região em zoom alto; só os pinos individuais indicam a posição exata.
 */
function agruparOrcamentosVisuais(
  pontos: MarcadorOrcamento[],
  projetar: (latitude: number, longitude: number) => { x: number; y: number },
  limitePixels: number,
): GrupoOrcamentosMapa[] {
  const grupos: GrupoOrcamentosMapa[] = []
  for (const ponto of pontos) {
    const pixel = projetar(ponto.latitude, ponto.longitude)
    const grupo = grupos.find(g => Math.hypot(g.x - pixel.x, g.y - pixel.y) < limitePixels)
    if (grupo) {
      const total = grupo.pontos.length
      grupo.x = (grupo.x * total + pixel.x) / (total + 1)
      grupo.y = (grupo.y * total + pixel.y) / (total + 1)
      grupo.pontos.push(ponto)
    } else {
      grupos.push({ pontos: [ponto], x: pixel.x, y: pixel.y })
    }
  }
  return grupos
}

function gerarPopupBairro(grupo: GrupoBairro) {
  const caixa = document.createElement('div')
  caixa.style.minWidth = '180px'
  const titulo = document.createElement('strong')
  titulo.textContent = grupo.nome + ' · ' + grupo.cidade
  caixa.append(titulo)
  const total = document.createElement('p')
  total.style.margin = '6px 0'
  total.textContent = grupo.pontos.length + ' obra(s) prospectada(s)'
  caixa.append(total)
  for (const tipo of GRUPOS_MAPA) {
    const quantidade = grupo.pontos.filter(p => p.classificacao === tipo.id).length
    if (!quantidade) continue
    const linha = document.createElement('div')
    linha.style.display = 'flex'
    linha.style.alignItems = 'center'
    linha.style.gap = '7px'
    linha.style.margin = '4px 0'
    const ponto = document.createElement('span')
    ponto.style.cssText = `display:inline-block;width:9px;height:9px;border-radius:50%;background:${tipo.cor}`
    linha.append(ponto)
    linha.append(document.createTextNode(tipo.titulo + ': ' + quantidade))
    caixa.append(linha)
  }
  const indicacao = document.createElement('small')
  indicacao.textContent = 'Clique no marcador para aproximar e ver cada obra.'
  indicacao.style.display = 'block'
  indicacao.style.marginTop = '8px'
  caixa.append(indicacao)
  return caixa
}

export default function MapaProspeccoes({
  registros, orcamentos = [], carregandoOrcamentos = false, avisoOrcamentos = '', municipioInicial,
}: {
  registros: Prospeccao[]
  orcamentos?: RegistroMapaGeral[]
  carregandoOrcamentos?: boolean
  avisoOrcamentos?: string
  municipioInicial?: {uf:string;id:string}
}) {
  const elemento = useRef<HTMLDivElement>(null)
  const mapaRef = useRef<import('leaflet').Map | null>(null)
  const [filtroSituacao, setFiltroSituacao] = useState<ClassificacaoMapa | ''>('')
  const [erroMapa, setErroMapa] = useState('')
  const [emTelaCheia, setEmTelaCheia] = useState(false)
  const [mostrarOrcamentos, setMostrarOrcamentos] = useState(true)
  const [ufMunicipio,setUfMunicipio]=useState(municipioInicial?.uf||'SP')
  const municipioPendente=useRef(municipioInicial)
  const [municipios,setMunicipios]=useState<{id:string;nome:string}[]>([])
  const [municipio,setMunicipio]=useState('')
  function selecionarMunicipioRegional(id:string){
    const m=regiaoComercial.municipios.find(m=>m.id===id)
    if(!m)return
    if(m.id===municipio)return
    setLimiteMunicipal(null)
    if(m.uf===ufMunicipio){setMunicipio(m.id);return}
    municipioPendente.current={uf:m.uf,id:m.id}
    setUfMunicipio(m.uf)
  }
  const [limiteMunicipal,setLimiteMunicipal]=useState<import('geojson').FeatureCollection|null>(null)
  const [avisoMunicipio,setAvisoMunicipio]=useState('')
  const [consultandoMunicipio,setConsultandoMunicipio]=useState(false)
  useEffect(()=>{
    const abort=new AbortController()
    setMunicipios([]);setMunicipio('');setLimiteMunicipal(null);setAvisoMunicipio('')
    fetchAutenticado('/api/geocodificacao/municipios?uf='+ufMunicipio,{signal:abort.signal})
      .then(async r=>{if(!r.ok)throw Error();return r.json()})
      .then((d:{id:string;nome:string}[])=>{if(!abort.signal.aborted){setMunicipios(d);const inicial=municipioPendente.current;if(inicial?.uf===ufMunicipio){municipioPendente.current=undefined;if(d.some(m=>m.id===inicial.id))setMunicipio(inicial.id);else setAvisoMunicipio('Município não encontrado no estado informado.')}}})
      .catch(()=>{if(!abort.signal.aborted)setAvisoMunicipio('Lista do IBGE indisponível. O mapa de obras permanece disponível.')})
    return ()=>abort.abort()
  },[ufMunicipio])
  useEffect(()=>{
    if(!municipio){setConsultandoMunicipio(false);return}
    const abort=new AbortController()
    setConsultandoMunicipio(true);setAvisoMunicipio('')
    fetchAutenticado('/api/geocodificacao/municipios?id='+municipio,{signal:abort.signal})
      .then(async r=>{if(!r.ok)throw Error();return r.json()})
      .then(d=>{if(!abort.signal.aborted)setLimiteMunicipal(d)})
      .catch(()=>{if(!abort.signal.aborted)setAvisoMunicipio('Contorno indisponível. Os pinos existentes foram preservados.')})
      .finally(()=>{if(!abort.signal.aborted)setConsultandoMunicipio(false)})
    return ()=>abort.abort()
  },[municipio])


  const pontos = useMemo(() => pontosValidos(registros), [registros])
  const pontosVisiveis = useMemo(() => pontos.filter(p => !filtroSituacao || p.classificacao === filtroSituacao), [pontos, filtroSituacao])
  // Apenas obras com GPS confirmado e evento de orçamento, vindas do Mapa Geral.
  // Esses pinos complementam a prospecção; não modificam cadastros ou status.
  const pontosOrcamentos = useMemo(() => (mostrarOrcamentos ? orcamentos : [])
    .filter(p => p.lat != null && p.lng != null &&
      Number.isFinite(p.lat) && Number.isFinite(p.lng) &&
      Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180)
    .map(p => ({ registro: p, latitude: p.lat!, longitude: p.lng! })), [mostrarOrcamentos, orcamentos])
  const todosPontos = useMemo(() => [
    ...pontosVisiveis.map(p => ({ latitude: p.latitude, longitude: p.longitude })),
    ...pontosOrcamentos.map(p => ({ latitude: p.latitude, longitude: p.longitude })),
  ], [pontosVisiveis, pontosOrcamentos])
  const gruposBairro = useMemo(() => agruparPontosPorBairro(pontosVisiveis), [pontosVisiveis])
  const semGps = registros.length - pontos.length
  const totalPorSituacao = useMemo(() => GRUPOS_MAPA.map(tipo => ({
    ...tipo,
    total: pontos.filter(p => p.classificacao === tipo.id).length,
  })), [pontos])

  useEffect(() => {
    let ativo = true
    let mapa: import('leaflet').Map | undefined
    let camada: import('leaflet').LayerGroup | undefined
    let resize: ResizeObserver | undefined

    async function iniciar() {
      if (!elemento.current || (todosPontos.length === 0 && !limiteMunicipal)) return
      try {
        const L = await import('leaflet')
        if (!ativo || !elemento.current) return
        const map = L.map(elemento.current, {
          scrollWheelZoom: true,
          zoomControl: false,
          minZoom: 4,
          maxZoom: 19,
        })
        mapa = map
        mapaRef.current = map
        L.control.zoom({ position: 'topright' }).addTo(map)
        // Camada padrão sem chave de API. O antigo CARTO/Voyager deixou de
        // entregar imagens das ruas e exibe "API KEY REQUIRED" em seu lugar.
        // Mantemos os marcadores, agrupamentos, controles e link para satélite.
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
          maxNativeZoom: 19,
          maxZoom: 19,
        }).addTo(map)

        camada = L.layerGroup().addTo(map)
        const layer = camada
        const desenhar = () => {
          layer.clearLayers()
          if (map.getZoom() < 14) {
            for (const grupo of gruposBairro) {
              const coracoes = GRUPOS_MAPA.filter(tipo => grupo.pontos.some(p => p.classificacao === tipo.id))
                .map(tipo => `<i style="display:inline-block;background:${tipo.cor};width:8px;height:8px;border-radius:50%;margin-right:3px"></i>`).join('')
              const html = `<div style="display:flex;align-items:center;gap:6px;white-space:nowrap;padding:7px 9px;border-radius:12px;background:#fff;border:1px solid #cbd5e1;box-shadow:0 2px 12px #0f172a30;font-family:Arial,sans-serif;font-size:12px;font-weight:700;color:#0f172a">
                <span>${escaparHtml(grupo.nome)}</span><span style="border-radius:8px;padding:2px 6px;background:#e2e8f0">${grupo.pontos.length}</span><span>${coracoes}</span>
              </div>`
              const icon = L.divIcon({
                html,
                className: 'atlas-grupo-bairro',
                iconSize: [165, 37],
                iconAnchor: [82, 18],
              })
              L.marker([grupo.latitude, grupo.longitude], { icon, title: `${grupo.nome}: ${grupo.pontos.length} obras` })
                .on('click', () => map.flyTo([grupo.latitude, grupo.longitude], 16, { duration: 0.6 }))
                .bindPopup(gerarPopupBairro(grupo))
                .addTo(layer)
            }
          } else {
            for (const ponto of pontosVisiveis) {
              const icone = L.divIcon({
                html: `<span style="display:block;width:19px;height:19px;border-radius:50%;background:${COR[ponto.classificacao]};border:3px solid white;box-shadow:0 2px 8px #0f172a70"></span>`,
                className: 'atlas-pino-obra',
                iconSize: [19, 19],
                iconAnchor: [9, 9],
              })
              L.marker([ponto.latitude, ponto.longitude], {
                icon: icone,
                title: (ponto.registro.nome_obra || ponto.registro.nome_cliente),
              }).bindPopup(gerarPopupPonto(ponto)).addTo(layer)
            }
          }
          // Em zoom de cidade, os pinos de orçamento se sobrepunham entre si
          // e ficavam atrás das etiquetas de prospecção. Agrupamos apenas no
          // desenho, sem alterar coordenadas ou registros originais.
          const gruposOrcamento = agruparOrcamentosVisuais(
            pontosOrcamentos,
            (latitude, longitude) => map.project([latitude, longitude], map.getZoom()),
            map.getZoom() < 14 ? 68 : 34,
          )
          for (const grupo of gruposOrcamento) {
            const ponto = grupo.pontos[0]
            const multiplo = grupo.pontos.length > 1
            const visaoRegional = map.getZoom() < 14
            const cidade = ponto.registro.cidade || 'Localização registrada'
            // Ícones compactos: as etiquetas extensas escondiam os demais
            // marcadores ao afastar o zoom (ex.: José Bonifácio e Planalto).
            const tamanho = multiplo || visaoRegional ? 42 : 30
            const conteudo = multiplo ? String(grupo.pontos.length) : 'O'
            const html = '<span style="display:grid;place-items:center;width:' + tamanho + 'px;height:' + tamanho + 'px;border-radius:50%;background:#c2410c;color:white;font:800 15px Arial,sans-serif;border:3px solid white;box-shadow:0 3px 10px #7c2d1280">' + conteudo + '</span>'
            const icone = L.divIcon({
              html,
              className: 'atlas-pino-orcamento',
              iconSize: [tamanho, tamanho],
              iconAnchor: [tamanho / 2, tamanho / 2],
            })
            const marcador = L.marker([ponto.latitude, ponto.longitude], {
              icon: icone,
              title: multiplo ? grupo.pontos.length + ' orçamentos próximos' : 'Orçamento: ' + ponto.registro.nome,
              // Mantém os orçamentos VISÍVEIS por cima das etiquetas de bairros.
              zIndexOffset: 2000,
            }).addTo(layer)
            if (multiplo) {
              marcador.on('click', () => {
                const limites = L.latLngBounds(grupo.pontos.map(p => [p.latitude, p.longitude] as [number, number]))
                if (limites.getNorthEast().equals(limites.getSouthWest())) map.flyTo([ponto.latitude, ponto.longitude], 17)
                else map.flyToBounds(limites, { padding: [65, 65], maxZoom: 17 })
              })
              marcador.bindTooltip(grupo.pontos.length + ' orçamentos em ' + cidade + ' · clique para aproximar', { direction: 'top' })
            } else {
              marcador.bindTooltip('Orçamento · ' + cidade, { direction: 'top' })
              marcador.bindPopup(gerarPopupOrcamento(ponto.registro, ponto.latitude, ponto.longitude))
            }
          }
        }
        map.on('zoomend', desenhar)
        const limites = L.latLngBounds(todosPontos.map(p => [p.latitude, p.longitude] as [number, number]))
        if(limiteMunicipal){
          const contorno=L.geoJSON(limiteMunicipal,{interactive:false,style:{color:'#2563eb',weight:2,fillOpacity:0.04}}).addTo(map)
          const limitesMunicipio=contorno.getBounds()
          if(limitesMunicipio.isValid())map.fitBounds(limitesMunicipio,{padding:[24,24],maxZoom:15})
          else if(limites.isValid())map.fitBounds(limites,{maxZoom:13})
          else map.setView([-14,-52],4)
        }
        else if (todosPontos.length === 1) map.setView(limites.getCenter(), 13)
        else map.fitBounds(limites, { padding: [55, 55], maxZoom: 13 })
        desenhar()
        requestAnimationFrame(() => { if (ativo) map.invalidateSize() })
        if (typeof ResizeObserver !== 'undefined' && elemento.current) {
          resize = new ResizeObserver(() => { if (ativo) map.invalidateSize() })
          resize.observe(elemento.current)
        }
        setErroMapa('')
      } catch {
        if (ativo) setErroMapa('Não foi possível carregar o mapa. Confira a conexão ou tente abrir no Google Maps.')
      }
    }

    void iniciar()
    return () => {
      ativo = false
      resize?.disconnect()
      if (mapaRef.current === mapa) mapaRef.current = null
      if (mapa) mapa.remove()
    }
  }, [pontosVisiveis, pontosOrcamentos, todosPontos, gruposBairro, limiteMunicipal])

  useEffect(() => {
    function sincronizarTelaCheia() {
      setEmTelaCheia(document.fullscreenElement === elemento.current)
      if (!document.fullscreenElement && elemento.current) elemento.current.style.height = ''
      setTimeout(() => mapaRef.current?.invalidateSize(), 150)
    }
    document.addEventListener('fullscreenchange', sincronizarTelaCheia)
    return () => document.removeEventListener('fullscreenchange', sincronizarTelaCheia)
  }, [])

  function focarBairro(chave: string) {
    const grupo = gruposBairro.find(grupo => grupo.chave === chave)
    if (!grupo || !mapaRef.current) return
    mapaRef.current.flyTo([grupo.latitude, grupo.longitude], 16, { duration: 0.5 })
  }

  function focarOrcamento(ponto: MarcadorOrcamento) {
    const mapa = mapaRef.current
    if (!mapa) return
    mapa.flyTo([ponto.latitude, ponto.longitude], 17, { duration: 0.65 })
    elemento.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  function verOrcamentos() {
    const mapa = mapaRef.current
    if (!mapa || !pontosOrcamentos.length) return
    const limites = pontosOrcamentos.map(p => [p.latitude, p.longitude] as [number, number])
    if (limites.length === 1) mapa.setView(limites[0], 16)
    else mapa.fitBounds(limites, { padding: [55, 55], maxZoom: 15 })
  }

  function verTudo() {
    const mapa = mapaRef.current
    if (!mapa || todosPontos.length === 0) return
    const latitudes = todosPontos.map(p => p.latitude)
    const longitudes = todosPontos.map(p => p.longitude)
    if (todosPontos.length === 1) mapa.setView([latitudes[0], longitudes[0]], 13)
    else mapa.fitBounds([[Math.min(...latitudes), Math.min(...longitudes)], [Math.max(...latitudes), Math.max(...longitudes)]], { padding: [55, 55], maxZoom: 13 })
  }

  async function alternarTelaCheia() {
    if (!elemento.current) return
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen()
      } else if (elemento.current.requestFullscreen) {
        elemento.current.style.height = '100dvh'
        await elemento.current.requestFullscreen()
      }
      setTimeout(() => mapaRef.current?.invalidateSize(), 180)
    } catch {
      if (elemento.current) elemento.current.style.height = ''
      setErroMapa('Tela cheia não está disponível neste aparelho.')
    }
  }

  function abrirGoogleMaps() {
    const mapa = mapaRef.current
    const centro = mapa?.getCenter()
    const ponto = todosPontos[0]
    if (!centro && !ponto) return
    const latitude = centro?.lat ?? ponto.latitude
    const longitude = centro?.lng ?? ponto.longitude
    const zoom = Math.round(mapa?.getZoom() ?? 14)
    window.open(`https://www.google.com/maps/@${latitude},${longitude},${zoom}z`, '_blank', 'noopener,noreferrer')
  }

  return (
    <section className="space-y-3 rounded-2xl border bg-white p-3 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 px-1 pt-1">
        <div>
          <h2 className="text-base font-bold text-slate-900">Mapa das prospecções e orçamentos com GPS</h2>
          <p className="mt-1 max-w-2xl text-xs text-slate-500">
            Prospecções agrupadas por bairro e orçamentos identificados em laranja. Use "Ver orçamentos no mapa" para localizar todos, inclusive em outras cidades.
          </p>
        </div>
        <div className="text-right text-xs text-slate-500">
          <strong className="block text-lg font-bold text-slate-900">{todosPontos.length}</strong>
          locais com GPS no filtro atual
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 px-1">
        <select
          value={filtroSituacao}
          onChange={event => setFiltroSituacao(event.target.value as ClassificacaoMapa | '')}
          aria-label="Filtrar situação das obras no mapa"
          className="min-w-[160px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
        >
          <option value="">Todas as situações</option>
          {GRUPOS_MAPA.map(tipo => <option key={tipo.id} value={tipo.id}>{tipo.titulo}</option>)}
        </select>
        <select
          value=""
          onChange={event => { focarBairro(event.target.value); event.target.value = '' }}
          aria-label="Aproximar para um bairro"
          className="min-w-[160px] max-w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
        >
          <option value="">Aproximar um bairro…</option>
          {gruposBairro.map(grupo => <option key={grupo.chave} value={grupo.chave}>
            {grupo.nome} · {grupo.cidade} ({grupo.pontos.length})
          </option>)}
        </select>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
          <input type="checkbox" checked={mostrarOrcamentos} onChange={event => setMostrarOrcamentos(event.target.checked)} />
          Orçamentos com GPS: {orcamentos.length}
        </label>
        <button type="button" onClick={verOrcamentos} disabled={!pontosOrcamentos.length || carregandoOrcamentos}
          className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 disabled:opacity-50">
          {carregandoOrcamentos ? 'Carregando orçamentos...' : 'Ver os ' + pontosOrcamentos.length + ' orçamentos no mapa'}
        </button>
        <button type="button" onClick={verTudo} disabled={!todosPontos.length}
          className="rounded-lg border px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50">Ver todos os bairros</button>
        <button type="button" onClick={() => void alternarTelaCheia()} disabled={!todosPontos.length&&!limiteMunicipal}
          className="rounded-lg border px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50">{emTelaCheia ? 'Sair da tela cheia' : 'Tela cheia'}</button>
        <button type="button" onClick={abrirGoogleMaps} disabled={!todosPontos.length&&!limiteMunicipal}
          className="rounded-lg border px-3 py-2 text-xs font-bold text-blue-700 disabled:opacity-50">Google Maps / Satélite ↗</button>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border p-3 text-xs">
        <strong>Mapa municipal — IBGE</strong>
        {municipio&&municipios.some(m=>m.id===municipio)&&<a href={linkGoogleTerritorio(municipios.find(m=>m.id===municipio)!.nome,ufMunicipio)} target="_blank" rel="noopener noreferrer" className="rounded border border-blue-300 px-3 py-2 font-semibold text-blue-700">Abrir município no Google Maps</a>}
        <label className="flex min-w-0 max-w-full flex-col gap-1"><span>Região comercial · até 200 km de José Bonifácio ({regiaoComercial.municipios.length} municípios)</span><select aria-label="Município da região comercial" value={regiaoComercial.municipios.some(m=>m.id===municipio)?municipio:''} onChange={e=>selecionarMunicipioRegional(e.target.value)} className="max-w-full rounded border p-2"><option value="">Selecionar cidade próxima…</option>{regiaoComercial.municipios.map(m=><option key={m.id} value={m.id}>{m.nome} / {m.uf} — {m.km.toLocaleString('pt-BR')} km</option>)}</select><span className="text-slate-500">Distância em linha reta entre sedes municipais; mapa sob demanda.</span></label>
        <select aria-label="Estado do município" value={ufMunicipio} onChange={e=>{municipioPendente.current=undefined;setUfMunicipio(e.target.value)}} className="rounded border p-2">{'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SE SP TO'.split(' ').map(uf=><option key={uf}>{uf}</option>)}</select>
        <select aria-label="Município do IBGE" value={municipio} onChange={e=>{setLimiteMunicipal(null);setMunicipio(e.target.value)}} className="min-w-0 max-w-full rounded border p-2"><option value="">Escolher município…</option>{municipios.map(m=><option key={m.id} value={m.id}>{m.nome}</option>)}</select>
        {consultandoMunicipio&&<span role="status">Consultando contorno…</span>}
        {avisoMunicipio&&<span role="alert">{avisoMunicipio}</span>}
        <span className="text-slate-500">Contorno municipal oficial; os pinos e filtros comerciais não são alterados.</span>
      </div>
      {todosPontos.length > 0 || limiteMunicipal ? (
        <div ref={elemento} className="relative isolate h-[540px] w-full overflow-hidden rounded-xl border bg-slate-100 md:h-[620px]"
          aria-label="Mapa interativo com ruas e pinos de prospecções e orçamentos com GPS"
          style={{ zIndex: 0 }} />
      ) : (
        <div className="grid min-h-52 place-items-center rounded-xl border border-dashed bg-slate-50 p-6 text-center text-sm text-slate-500">
          {pontos.length || orcamentos.length ? 'Nenhuma obra nas situações selecionadas. Ajuste os filtros ou habilite os orçamentos.' : 'Nenhuma obra ou orçamento com coordenadas GPS nos filtros escolhidos.'}
        </div>
      )}
      {carregandoOrcamentos && <p role="status" className="px-2 text-xs text-slate-500">Consultando locais de orçamentos com GPS...</p>}
      {avisoOrcamentos && <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">{avisoOrcamentos}</p>}
      {erroMapa && <p role="alert" className="px-2 text-xs text-amber-800">{erroMapa}</p>}

      <div className="flex flex-wrap gap-x-5 gap-y-3 border-t px-1 pt-3">
        {totalPorSituacao.map(tipo => (
          <button type="button" key={tipo.id} title={tipo.explicacao} onClick={() => setFiltroSituacao(atual => atual === tipo.id ? '' : tipo.id)}
            className={`inline-flex items-center gap-2 rounded-lg px-1 py-1 text-xs ${filtroSituacao === tipo.id ? 'font-bold text-slate-950 underline' : 'text-slate-700'}`}>
            <i className="inline-block h-3 w-3 rounded-full" style={{ backgroundColor: tipo.cor }} />
            {tipo.titulo}: {tipo.total}
          </button>
        ))}
      </div>

      {pontosOrcamentos.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3">
          <h3 className="font-bold text-sm text-amber-950">Orçamentos com localização GPS — {pontosOrcamentos.length} locais</h3>
          <p className="mt-1 text-xs text-amber-900">Os orçamentos podem ficar agrupados no mapa quando estão próximos. Use “Ver no mapa” para chegar ao pino exato e “Abrir obra” para consultar a ficha.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {pontosOrcamentos.map(ponto => (
              <div key={ponto.registro.id} className="rounded-xl border border-amber-200 bg-white p-3">
                <p className="flex items-start gap-2 text-sm font-bold text-slate-900"><span className="text-orange-700">📍</span><span className="min-w-0 break-words">{ponto.registro.nome}</span></p>
                <p className="mt-1 text-xs text-slate-600">{[ponto.registro.bairro, ponto.registro.cidade].filter(Boolean).join(' · ') || 'Endereço não informado'}</p>
                <div className="mt-3 flex flex-wrap gap-3">
                  <button type="button" className="text-xs font-bold text-orange-800 underline" onClick={() => focarOrcamento(ponto)}>Ver no mapa</button>
                  <a className="text-xs font-bold text-blue-700 underline" href={ponto.registro.href}>Abrir obra</a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
      {gruposBairro.length > 0 && (
        <div className="border-t px-1 pt-3">
          <h3 className="text-sm font-bold text-slate-900">Obras por bairro</h3>
          <p className="text-xs text-slate-500">Clique no bairro para aproximar o mapa e visualizar os pinos individuais.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {gruposBairro.map(grupo => (
              <button key={grupo.chave} type="button" onClick={() => focarBairro(grupo.chave)}
                className="rounded-lg border border-slate-200 px-3 py-2 text-left text-xs text-slate-700 hover:border-blue-400">
                <strong className="block text-slate-900">{grupo.nome} · {grupo.cidade}</strong>
                <span>{grupo.pontos.length} obra{grupo.pontos.length === 1 ? '' : 's'}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {semGps > 0 && <p className="px-1 text-xs text-amber-700">
        {semGps} registro(s) fora do mapa por falta de coordenadas GPS.
      </p>}
      <p className="px-1 text-[11px] text-slate-500">
        Mapa online de ruas: © OpenStreetMap contributors. Os bairros são agrupados pelo cadastro do CRM, não por limites oficiais do município. A localização do pino depende da precisão do GPS.
      </p>
    </section>
  )
}
