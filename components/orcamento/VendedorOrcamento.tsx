'use client'
import { useEffect, useRef, useState } from 'react'
import { fetchAutenticado } from '@/lib/fetchAutenticado'

type Vendedor = { id: string; nome: string; cargo: string | null; cadastrado: boolean }
type Resposta = { vendedores: Vendedor[]; vendedorId: string | null; vendido: boolean; sugerido: string | null; editavel: boolean; error?: string }

/** Com orcamentoId salva na hora. Sem ele, só devolve a escolha para o orçamento que está sendo criado. */
export default function VendedorOrcamento({ orcamentoId, valor = '', aoEscolher }: { orcamentoId?: string; valor?: string; aoEscolher?: (id: string) => void }) {
  const [d, setD] = useState<Resposta | null>(null), [salvo, setSalvo] = useState(''), [ocupado, setOcupado] = useState(false), [erro, setErro] = useState(''), [aviso, setAviso] = useState('')
  const escolher = useRef(aoEscolher), atual = useRef(valor)
  escolher.current = aoEscolher; atual.current = valor
  useEffect(() => {
    let ativo = true
    fetchAutenticado('/api/comercial/vendedor-orcamento' + (orcamentoId ? '?orcamentoId=' + orcamentoId : ''), { cache: 'no-store' }).then(async r => {
      const j = await r.json() as Resposta
      if (!r.ok) throw Error(j.error)
      if (!ativo) return
      setD(j); setSalvo(j.vendedorId || '')
      // Quem está cadastrado como vendedor já entra escolhido no orçamento novo; dá para trocar.
      if (!orcamentoId && !atual.current && j.sugerido) escolher.current?.(j.sugerido)
    }).catch(() => { if (ativo) setErro('Não foi possível carregar os vendedores. Dá para escolher depois, no cartão do orçamento.') })
    return () => { ativo = false }
  }, [orcamentoId])
  async function mudar(id: string) {
    setErro(''); setAviso('')
    if (!orcamentoId) { aoEscolher?.(id); return }
    setOcupado(true)
    try {
      const r = await fetchAutenticado('/api/comercial/vendedor-orcamento', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ orcamentoId, vendedorId: id || null }) })
      const j = await r.json()
      if (!r.ok) throw Error(j.error)
      setSalvo(id); setAviso('Vendedor salvo.')
    } catch (e) { setErro(e instanceof Error && e.message ? e.message : 'Não foi possível salvar o vendedor.') } finally { setOcupado(false) }
  }
  const selecionado = orcamentoId ? salvo : valor
  return <section className="space-y-1 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
    <label className="block text-sm font-extrabold">Vendedor
      <select value={d ? selecionado : ''} disabled={!d || !d.editavel || ocupado} onChange={e => void mudar(e.target.value)} className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-normal disabled:opacity-70">
        <option value="">{d ? 'Escolha quem está vendendo' : erro ? 'Lista indisponível' : 'Carregando...'}</option>
        {d?.vendedores.map(v => <option key={v.id} value={v.id}>{v.nome}{v.cargo ? ' · ' + v.cargo : ''}</option>)}
      </select>
    </label>
    {d && !selecionado && <p className="text-xs font-semibold text-amber-800">{d.vendido ? 'Vendido sem vendedor. Para corrigir, use Comissões, no vínculo da obra.' : 'Sem vendedor, a venda não entra na comissão de ninguém.'}</p>}
    {aviso && <p role="status" className="text-xs text-emerald-800">{aviso}</p>}
    {erro && <p role="alert" className="text-xs text-red-700">{erro}</p>}
  </section>
}
