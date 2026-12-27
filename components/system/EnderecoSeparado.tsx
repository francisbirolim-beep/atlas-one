'use client'
import { useRef, useState, type ReactNode } from 'react'
import { consultarCep } from '@/lib/consultaCep'
import { lerVia, mascararCep, montarVia, separarTipo, TIPOS_VIA } from '@/lib/rhEndereco'

/** Só passe as partes que o cadastro guarda em campo próprio. Sem `numero`, o número vai junto em `endereco` ("Rua Tal, 220"). */
export type PartesEndereco = { endereco: string; numero?: string; bairro?: string; cidade?: string; uf?: string; cep?: string }
type Chave = keyof PartesEndereco
const TITULOS: Record<Chave, string> = { cep: 'CEP (opcional)', endereco: 'Nome da rua', numero: 'Número', bairro: 'Bairro', cidade: 'Cidade', uf: 'UF' }

export default function EnderecoSeparado({ titulo = 'Endereço', valor, aoMudar, desativado, titulos = {}, dicas = {}, className = '', campo = 'mt-1 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm' }: {
  titulo?: ReactNode; valor: PartesEndereco; aoMudar: (partes: Partial<PartesEndereco>) => void; desativado?: boolean
  titulos?: Partial<Record<Chave, ReactNode>>; dicas?: Partial<Record<Chave, string>>; className?: string; campo?: string
}) {
  const proprio = valor.numero !== undefined
  const ler = (texto: string) => proprio ? { ...separarTipo(texto), numero: '' } : lerVia(texto)
  const inicial = (texto: string) => { const v = ler(texto); return texto.trim() ? v : { ...v, tipo: 'Rua' } }
  const [via, setVia] = useState(() => inicial(valor.endereco)), [origem, setOrigem] = useState(valor.endereco)
  const [cepLivre, setCepLivre] = useState(''), [mensagem, setMensagem] = useState('')
  const atual = useRef(via), pedido = useRef(0)
  // O endereço mudou por fora (escolheu outro cliente, cancelou a edição): lê de novo.
  if (valor.endereco !== origem) { const v = inicial(valor.endereco); setOrigem(valor.endereco); setVia(v); atual.current = v; pedido.current++; setMensagem(''); setCepLivre('') }
  function mudarVia(parte: Partial<typeof via>, outras: Partial<PartesEndereco> = {}) {
    const v = { ...atual.current, ...parte }, endereco = montarVia(proprio ? { ...v, numero: '' } : v)
    atual.current = v; setVia(v); setOrigem(endereco); aoMudar({ ...outras, endereco })
  }
  async function mudarCep(texto: string) {
    const cep = mascararCep(texto), n = ++pedido.current
    if (valor.cep !== undefined) aoMudar({ cep }); else setCepLivre(cep)
    setMensagem('')
    if (cep.length !== 9) return
    setMensagem('Buscando a rua...')
    const a = await consultarCep(cep)
    if (n !== pedido.current) return
    setMensagem(a.mensagem)
    const outras: Partial<PartesEndereco> = {}
    for (const k of ['bairro', 'cidade', 'uf'] as const) if (valor[k] !== undefined && a[k]) outras[k] = a[k]
    if (a.via) mudarVia(a.via, outras); else if (a.ok) aoMudar(outras)
  }
  const rotulo = (k: Chave) => titulos[k] ?? TITULOS[k]
  const simples = (k: 'bairro' | 'cidade' | 'uf', classe: string) => valor[k] !== undefined && <label className={'min-w-0 text-xs font-semibold ' + classe}>{rotulo(k)}<input maxLength={k === 'uf' ? 2 : 120} value={valor[k]} placeholder={dicas[k]} onChange={x => aoMudar({ [k]: k === 'uf' ? x.target.value.toUpperCase() : x.target.value })} className={campo} /></label>
  return <fieldset disabled={desativado} className={'min-w-0 rounded-xl border border-slate-200 p-3 ' + className}>
    <legend className="px-1 text-xs font-semibold">{titulo}</legend>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
      <label className="min-w-0 text-xs font-semibold sm:col-span-2">{rotulo('cep')}<input inputMode="numeric" placeholder="00000-000" value={valor.cep ?? cepLivre} onChange={x => void mudarCep(x.target.value)} className={campo} /></label>
      <label className="min-w-0 text-xs font-semibold sm:col-span-2">Tipo<select value={via.tipo} onChange={x => mudarVia({ tipo: x.target.value })} className={campo}>{TIPOS_VIA.map(t => <option key={t}>{t}</option>)}<option value="">Outro</option></select></label>
      <p role="status" className="col-span-2 self-end text-xs text-slate-600 empty:hidden sm:pb-2">{mensagem}</p>
      <label className="col-span-2 min-w-0 text-xs font-semibold sm:col-span-4 sm:col-start-1">{rotulo('endereco')}<input maxLength={180} value={via.rua} placeholder={dicas.endereco} onChange={x => mudarVia({ rua: x.target.value })} className={campo} /></label>
      <label className="col-span-2 min-w-0 text-xs font-semibold">{rotulo('numero')}<input maxLength={40} value={proprio ? valor.numero : via.numero} placeholder={dicas.numero} onChange={x => proprio ? aoMudar({ numero: x.target.value }) : mudarVia({ numero: x.target.value })} className={campo} /></label>
      {simples('bairro', 'col-span-2 sm:col-span-3')}
      {simples('cidade', valor.uf === undefined ? 'col-span-2 sm:col-span-3' : 'sm:col-span-2')}
      {simples('uf', '')}
    </div>
  </fieldset>
}
