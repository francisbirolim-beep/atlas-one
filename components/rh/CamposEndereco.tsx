'use client'
import { useRef, useState, type ReactNode } from 'react'
import { fetchAutenticado } from '@/lib/fetchAutenticado'
import { lerEndereco, mascararCep, montarEndereco, separarTipo, TIPOS_VIA, type EnderecoRH } from '@/lib/rhEndereco'

const campo = 'mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none'

/** Só avisa o formulário quando alguém mexe: abrir e salvar não altera o endereço já gravado. */
export default function CamposEndereco({ inicial, aoMudar, aviso }: { inicial: string; aoMudar: (texto: string) => void; aviso?: ReactNode }) {
  const [e, setE] = useState<EnderecoRH>(() => lerEndereco(inicial))
  const atual = useRef(e), pedido = useRef(0)
  const [mensagem, setMensagem] = useState('')
  function mudar(parte: Partial<EnderecoRH>) {
    atual.current = { ...atual.current, ...parte }
    setE(atual.current); aoMudar(montarEndereco(atual.current))
  }
  async function mudarCep(valor: string) {
    const cep = mascararCep(valor), n = ++pedido.current
    mudar({ cep }); setMensagem('')
    if (cep.length !== 9) return
    setMensagem('Buscando a rua...')
    try {
      const r = await fetchAutenticado('/api/geocodificacao/cep?cep=' + encodeURIComponent(cep), { cache: 'no-store' })
      const j = await r.json()
      if (n !== pedido.current) return
      if (!r.ok) { setMensagem((j.error || 'CEP não encontrado.') + ' Você pode preencher à mão.'); return }
      const via = j.rua ? separarTipo(j.rua) : null
      mudar({ ...(via || {}), ...(j.bairro ? { bairro: j.bairro } : {}), ...(j.cidade ? { cidade: j.cidade } : {}), ...(j.uf ? { uf: j.uf } : {}) })
      setMensagem(via ? 'Endereço preenchido. Falta conferir o número.' : 'Este CEP é da cidade toda. Preencha a rua à mão.')
    } catch {
      if (n === pedido.current) setMensagem('Não foi possível consultar o CEP. Você pode preencher à mão.')
    }
  }
  return <fieldset className="min-w-0 rounded-xl border border-slate-200 p-3 sm:col-span-2">
    <legend className="px-1 text-xs font-semibold">Endereço{aviso}</legend>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
      <label className="text-xs font-semibold sm:col-span-2">CEP (opcional)<input inputMode="numeric" autoComplete="off" placeholder="00000-000" value={e.cep} onChange={x => void mudarCep(x.target.value)} className={campo} /></label>
      <label className="text-xs font-semibold sm:col-span-2">Tipo<select value={e.tipo} onChange={x => mudar({ tipo: x.target.value })} className={campo}>{TIPOS_VIA.map(t => <option key={t}>{t}</option>)}<option value="">Outro</option></select></label>
      <p role="status" className="col-span-2 self-end text-xs text-slate-600 empty:hidden sm:pb-2">{mensagem}</p>
      <label className="col-span-2 text-xs font-semibold sm:col-span-4 sm:col-start-1">Nome da rua<input maxLength={100} value={e.rua} onChange={x => mudar({ rua: x.target.value })} className={campo} /></label>
      <label className="col-span-2 text-xs font-semibold">Número<input maxLength={30} value={e.numero} onChange={x => mudar({ numero: x.target.value })} className={campo} /></label>
      <label className="col-span-2 text-xs font-semibold sm:col-span-3">Bairro<input maxLength={50} value={e.bairro} onChange={x => mudar({ bairro: x.target.value })} className={campo} /></label>
      <label className="text-xs font-semibold sm:col-span-2">Cidade<input maxLength={35} value={e.cidade} onChange={x => mudar({ cidade: x.target.value })} className={campo} /></label>
      <label className="text-xs font-semibold">UF<input maxLength={2} value={e.uf} onChange={x => mudar({ uf: x.target.value.toUpperCase() })} className={campo} /></label>
    </div>
  </fieldset>
}
