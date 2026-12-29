'use client'
import { useEffect, useState } from 'react'
import { Pencil, Share2 } from 'lucide-react'
import EnderecoSeparado from '@/components/system/EnderecoSeparado'
import { enderecoCompletoObra, linkRotaObra, mensagemCompartilharLocalizacao } from '@/lib/enderecoObra'
import { fetchAutenticado } from '@/lib/fetchAutenticado'

type Partes = { rua: string; numero: string; cep: string; bairro: string; cidade: string; uf: string; versao: string | null }
type Obra = Partes & { id: string; nome: string; gps: string | null }
export type LinhaObra = { id: string; nome: string; endereco: string | null; numero_endereco: string | null; bairro: string | null; cidade: string | null; uf: string | null; cep: string | null; observacoes: string | null }
type Dados = { cliente: Partes | null; obra: Obra | null; editarCliente: boolean; editarObra: boolean }
const botao = 'inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 text-xs font-bold text-blue-700 disabled:opacity-50'
const inteiro = (p: Partes) => enderecoCompletoObra({ endereco: p.rua, numero_endereco: p.numero, cep: p.cep, bairro: p.bairro, cidade: p.cidade, uf: p.uf })

/** Endereço do cliente e da obra no próprio card, com edição rápida e envio da localização. */
export default function EnderecosDoCard({ clienteId, clienteNome, obraId, aoSalvarObra, aoCompartilhar }: { clienteId: string; clienteNome: string; obraId: string | null; aoSalvarObra: (o: LinhaObra) => void; aoCompartilhar: (texto: string) => void }) {
  const [d, setD] = useState<Dados | null>(null), [erro, setErro] = useState(''), [aviso, setAviso] = useState(''), [aberto, setAberto] = useState<'' | 'cliente' | 'obra'>(''), [f, setF] = useState<Partes | null>(null), [trocarGps, setTrocarGps] = useState(false), [salvando, setSalvando] = useState(false)
  const url = `/api/clientes/${clienteId}/enderecos`
  useEffect(() => { let vivo = true; fetchAutenticado(url + (obraId ? '?obra=' + obraId : ''), { cache: 'no-store' }).then(async r => { const j = await r.json(); if (!vivo) return; if (r.ok) setD(j); else setErro(j.error || 'Não foi possível consultar os endereços.') }).catch(() => { if (vivo) setErro('Não foi possível consultar os endereços.') }); return () => { vivo = false } }, [url, obraId])
  function abrir(t: 'cliente' | 'obra') { setF({ ...d![t]! }); setTrocarGps(false); setErro(''); setAviso(''); setAberto(t) }
  // Endereço igual é comum em reforma: copia o do cliente e a pessoa confere antes de salvar.
  const copiar = () => setF(x => x && d?.cliente ? { ...d.cliente, uf: d.cliente.uf || x.uf, versao: x.versao } : x)
  async function salvar() {
    if (!f || salvando) return
    setSalvando(true); setErro('')
    try {
      const r = await fetchAutenticado(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tipo: aberto, obraId, ...f, trocarGps }) }), j = await r.json()
      if (!r.ok) throw new Error(j.error || 'Não foi possível salvar o endereço.')
      setD(x => x && ({ ...x, ...(j.obra ? { obra: j.obra } : { cliente: j.cliente }) }))
      if (j.linha) aoSalvarObra(j.linha)
      setAberto(''); setAviso('Endereço salvo.')
    } catch (e) { setErro(e instanceof Error ? e.message : 'Não foi possível salvar o endereço.') } finally { setSalvando(false) }
  }
  function compartilharCliente() {
    const endereco = inteiro(d!.cliente!), link = linkRotaObra({ endereco })
    if (link) aoCompartilhar(mensagemCompartilharLocalizacao({ cliente: clienteNome, endereco, link }))
  }
  const editor = f && aberto !== '' && <div className="space-y-2 rounded-xl border border-blue-200 bg-white p-3">
    {aberto === 'obra' && d?.cliente?.rua && <button type="button" onClick={copiar} className={botao}>Usar o endereço do cliente</button>}
    <EnderecoSeparado titulo={aberto === 'obra' ? 'Endereço da obra' : 'Endereço do cliente'} valor={{ endereco: f.rua, numero: f.numero, bairro: f.bairro, cidade: f.cidade, cep: f.cep, ...(aberto === 'obra' ? { uf: f.uf } : {}) }}
      aoMudar={p => setF(x => x && ({ ...x, ...(p.endereco !== undefined ? { rua: p.endereco } : {}), ...(p.numero !== undefined ? { numero: p.numero } : {}), ...(p.bairro !== undefined ? { bairro: p.bairro } : {}), ...(p.cidade !== undefined ? { cidade: p.cidade } : {}), ...(p.cep !== undefined ? { cep: p.cep } : {}), ...(p.uf !== undefined ? { uf: p.uf } : {}) }))} />
    {aberto === 'obra' && d?.obra?.gps && <label className="flex min-h-11 items-center gap-2 text-xs"><input type="checkbox" className="h-5 w-5 shrink-0" checked={trocarGps} onChange={e => setTrocarGps(e.target.checked)} />Usar este endereço no mapa, no lugar do GPS marcado na obra</label>}
    {erro && <p role="alert" className="text-xs text-red-700">{erro}</p>}
    <div className="flex flex-wrap gap-2"><button type="button" onClick={() => setAberto('')} disabled={salvando} className={botao}>Cancelar</button><button type="button" onClick={() => void salvar()} disabled={salvando} className="min-h-11 rounded-lg bg-blue-900 px-4 text-xs font-bold text-white disabled:opacity-50">{salvando ? 'Salvando...' : 'Salvar endereço'}</button></div>
  </div>
  if (!d) return erro ? <p role="alert" className="mt-2 text-xs text-red-700">{erro}</p> : null
  return <div className="mt-2 space-y-2 border-t border-blue-100 pt-2 text-xs text-slate-700">
    {d.cliente && <div className="space-y-1"><p className="break-words"><b>Endereço do cliente:</b> {inteiro(d.cliente) || 'ainda não informado'}</p>
      <div className="flex flex-wrap gap-2">{d.editarCliente && aberto !== 'cliente' && <button type="button" onClick={() => abrir('cliente')} className={botao}><Pencil size={14} />Editar cliente</button>}{d.cliente.rua && <button type="button" onClick={compartilharCliente} className={botao}><Share2 size={14} />Compartilhar</button>}</div>{aberto === 'cliente' && editor}</div>}
    {d.obra && <div className="space-y-1">{d.obra.rua && !d.obra.numero && <p className="font-semibold text-amber-800">Falta o número no endereço da obra.</p>}
      {d.editarObra && aberto !== 'obra' && <button type="button" onClick={() => abrir('obra')} className={botao}><Pencil size={14} />Editar endereço da obra</button>}{aberto === 'obra' && editor}</div>}
    {aviso && <p role="status" className="font-semibold text-emerald-700">{aviso}</p>}
  </div>
}
