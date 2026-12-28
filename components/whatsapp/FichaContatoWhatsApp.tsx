'use client'

import { Rosto } from '@/components/atendimento/base'
import { useEffect, useState } from 'react'
import { Check, Clipboard, Clock3, Mail, MapPin, Phone, Save, UserRoundPlus, X } from 'lucide-react'
import { tokenAtual } from '@/lib/auth'

export type ConversaContatoFicha = {
  id: string
  telefone: string
  contato_nome?: string | null
  cliente_id?: string | null
  contato_whatsapp_salvo?: boolean
  cliente_candidato_id?: string | null
  cliente_candidato_nome?: string | null
  status: string
  responsavel_nome?: string | null
  setor?: string | null
}

type DadosCliente = {
  nome?: string | null
  email?: string | null
  telefone?: string | null
  cidade?: string | null
  observacoes?: string | null
}

type CamposContato = {
  nome: string
  empresa: string
  email: string
  telefoneSecundario: string
  cpfCnpj: string
  cidade: string
  endereco: string
  bairro: string
  observacoes: string
}

const camposVazios: CamposContato = {
  nome: '', empresa: '', email: '', telefoneSecundario: '', cpfCnpj: '',
  cidade: '', endereco: '', bairro: '', observacoes: '',
}

function formatarTelefone(valor: string) {
  const numero = String(valor || '').replace(/\D/g, '')
  if (numero.startsWith('55') && numero.length === 13)
    return `+55 (${numero.slice(2, 4)}) ${numero.slice(4, 9)}-${numero.slice(9)}`
  if (numero.startsWith('55') && numero.length === 12)
    return `+55 (${numero.slice(2, 4)}) ${numero.slice(4, 8)}-${numero.slice(8)}`
  return valor
}

function campo(rotulo: string, valor: string, aoAlterar: (v: string) => void, props: {
  placeholder?: string; tipo?: string; obrigatorio?: boolean; maximo?: number
} = {}) {
  return (
    <label className="min-w-0 text-xs font-semibold text-slate-700">
      {rotulo}{props.obrigatorio && <span className="ml-1 text-red-600">*</span>}
      <input
        type={props.tipo || 'text'} value={valor} onChange={e=>aoAlterar(e.target.value)}
        placeholder={props.placeholder} required={props.obrigatorio} maxLength={props.maximo || 160}
        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal text-slate-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-blue-100"
      />
    </label>
  )
}

export function FichaContatoWhatsApp({
  conversa, nomeCanal, cliente, aoCadastrar,
}: {
  conversa: ConversaContatoFicha
  nomeCanal?: string | null
  cliente?: DadosCliente | null
  aoCadastrar: (novo: {id: string; nome: string}) => void
}) {
  const [aberto, setAberto] = useState(false)
  const [campos, setCampos] = useState<CamposContato>(camposVazios)
  const [salvando, setSalvando] = useState(false)
  const [vinculando, setVinculando] = useState(false)
  const [erro, setErro] = useState('')
  const [duplicado, setDuplicado] = useState<{id:string; nome:string}|null>(null)

  useEffect(() => {
    setAberto(false)
    setCampos({...camposVazios, nome: conversa.contato_nome || ''})
    setErro('')
    setDuplicado(null)
  }, [conversa.id])

  function alterar(chave: keyof CamposContato, valor: string) {
    setCampos(atual=>({...atual, [chave]:valor}))
    setErro('')
    setDuplicado(null)
  }

  async function salvar(confirmarVinculo = false) {
    if (salvando || conversa.cliente_id) return
    if (campos.nome.trim().length < 2) {
      setErro('Informe o nome completo com pelo menos 2 caracteres.')
      return
    }
    setSalvando(true)
    setErro('')
    try {
      const token = await tokenAtual()
      const resp = await fetch('/api/integracoes/whatsapp/cadastrar-contato', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type':'application/json', Authorization:`Bearer ${token || ''}` },
        body: JSON.stringify({
          conversaId: conversa.id, ...campos, confirmarVinculo,
        }),
      })
      const json = await resp.json()
      if (!resp.ok) {
        if (resp.status === 409 && json.clienteExistente) setDuplicado(json.clienteExistente)
        throw new Error(json.error || 'Não foi possível cadastrar este contato.')
      }
      if (!json.cliente?.id) throw new Error('Servidor não retornou o cadastro salvo.')
      setAberto(false)
      setDuplicado(null)
      aoCadastrar(json.cliente)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao salvar contato.')
    } finally {
      setSalvando(false)
    }
  }

  const salvo = Boolean(conversa.cliente_id)
  const candidato = !salvo && conversa.cliente_candidato_id ? {
    id: conversa.cliente_candidato_id,
    nome: conversa.cliente_candidato_nome || 'Cliente existente',
  } : null

  async function vincularCandidato() {
    if (!candidato || vinculando || salvando) return
    if (!window.confirm('Vincular esta conversa ao Cliente 360 "' + candidato.nome + '"? Nenhum cadastro novo será criado.')) return
    setVinculando(true)
    setErro('')
    try {
      const token = await tokenAtual()
      const resp = await fetch('/api/integracoes/whatsapp/vincular-cliente', {
        method: 'POST',
        headers: {'Content-Type':'application/json', Authorization: 'Bearer ' + (token || '')},
        body: JSON.stringify({conversaId: conversa.id, clienteId: candidato.id}),
      })
      const json = await resp.json()
      if (!resp.ok || !json.cliente?.id) throw new Error(json.error || 'Não foi possível vincular o cliente.')
      setAberto(false)
      aoCadastrar(json.cliente)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Falha ao vincular o cliente.')
    } finally {
      setVinculando(false)
    }
  }

  const nome = (conversa.contato_whatsapp_salvo ? conversa.contato_nome : null) || cliente?.nome || conversa.contato_nome || 'Contato sem nome'
  const empresa = cliente?.observacoes?.split('\n')
    .find(linha=>linha.startsWith('Empresa/organização: '))?.replace('Empresa/organização: ','')
  const situacao = conversa.status === 'finalizado' ? 'Encerrado'
    : conversa.status === 'em_atendimento' ? 'Em atendimento' : 'Aguardando'

  return (
    <section aria-label="Ficha do contato WhatsApp"
      className="shrink-0 bg-white px-2 pt-2 sm:px-3">
      <div>
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          <span className="hidden sm:block"><Rosto nome={nome} tamanho={36} /></span>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <h2 className="max-w-full truncate text-sm font-semibold text-slate-900" title={nome}>{nome}</h2>
              <span className={`text-xs ${salvo?'text-slate-600':conversa.contato_whatsapp_salvo?'text-slate-600':candidato?'font-semibold text-emerald-800':'text-amber-800'}`}>
                {salvo ? 'Cliente cadastrado' : conversa.contato_whatsapp_salvo ? 'Salvo no WhatsApp' : candidato ? 'Cliente 360 encontrado' : 'Contato não salvo'}
              </span>
            </div>
            <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
              {formatarTelefone(conversa.telefone)}
              <button type="button" onClick={()=>void navigator.clipboard?.writeText(conversa.telefone)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100" title="Copiar número do WhatsApp" aria-label="Copiar telefone"><Clipboard size={13}/></button>
              <span>{[situacao, nomeCanal && `via ${nomeCanal}`, conversa.setor].filter(Boolean).join(' · ')}</span>
            </p>
          </div>
          {!salvo && candidato ? (
            <button type="button" onClick={()=>void vincularCandidato()} disabled={vinculando}
              className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
              <UserRoundPlus size={15}/> {vinculando ? 'Vinculando...' : <><span className="xl:hidden">Vincular</span><span className="hidden xl:inline">Vincular Cliente 360</span></>}
            </button>
          ) : !salvo && (
            <button type="button" onClick={()=>setAberto(v=>!v)}
              className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              aria-expanded={aberto}>
              {aberto ? <X size={14}/> : <UserRoundPlus size={15}/>}
              {aberto ? 'Fechar cadastro' : <><span className="xl:hidden">Cadastrar</span><span className="hidden xl:inline">Cadastrar no Cliente 360</span></>}
            </button>
          )}
        </div>

        {!aberto && candidato && (
          <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
            Este número já está no Cliente 360 como <b>{candidato.nome}</b>. Você pode vincular o cadastro existente, sem criar outro.
          </p>
        )}
        {erro && !aberto && <p role="alert" className="mt-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{erro}</p>}
        {!aberto && salvo && [cliente?.email, cliente?.telefone, empresa, cliente?.cidade].some(Boolean) && (
          <p className="mt-1 flex flex-wrap gap-x-3 text-xs text-slate-600">
            {cliente?.email && <span className="inline-flex items-center gap-1"><Mail size={13} />{cliente.email}</span>}
            {cliente?.telefone && <span className="inline-flex items-center gap-1"><Phone size={13} />{cliente.telefone}</span>}
            {(empresa || cliente?.cidade) && <span className="inline-flex items-center gap-1"><MapPin size={13} />{[empresa, cliente?.cidade].filter(Boolean).join(' · ')}</span>}
          </p>
        )}

        {!salvo && aberto && (
          <form className="mt-3 max-h-[42dvh] overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3"
            onSubmit={e=>{e.preventDefault();void salvar(false)}}>
            <div className="mb-3 flex items-center gap-2">
              <UserRoundPlus className="text-slate-600" size={18}/>
              <div><b className="text-sm text-slate-900">Cadastrar contato no Cliente 360</b>
                <p className="text-[11px] text-slate-500">WhatsApp preenchido automaticamente. Os demais campos são opcionais.</p></div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {campo('Nome completo', campos.nome, v=>alterar('nome',v), {placeholder:'Digite o nome completo',obrigatorio:true})}
              {campo('Empresa / organização', campos.empresa, v=>alterar('empresa',v), {placeholder:'Empresa (opcional)'})}
              {campo('E-mail', campos.email, v=>alterar('email',v), {tipo:'email',placeholder:'contato@exemplo.com',maximo:254})}
              <label className="text-xs font-semibold text-slate-700">WhatsApp principal
                <div className="mt-1 rounded-lg border border-slate-200 bg-slate-100 px-3 py-2.5 text-sm font-normal text-slate-700">
                  {formatarTelefone(conversa.telefone)}
                </div>
              </label>
              {campo('Telefone secundário',campos.telefoneSecundario,v=>alterar('telefoneSecundario',v),{placeholder:'Telefone adicional',maximo:30})}
              {campo('CPF / CNPJ',campos.cpfCnpj,v=>alterar('cpfCnpj',v),{placeholder:'CPF ou CNPJ',maximo:20})}
              {campo('Cidade',campos.cidade,v=>alterar('cidade',v),{placeholder:'Cidade',maximo:120})}
              {campo('Bairro',campos.bairro,v=>alterar('bairro',v),{placeholder:'Bairro',maximo:120})}
              <div className="sm:col-span-2">
                {campo('Endereço',campos.endereco,v=>alterar('endereco',v),{placeholder:'Endereço (opcional)',maximo:250})}
              </div>
              <label className="text-xs font-semibold text-slate-700 sm:col-span-2">
                Observações
                <textarea value={campos.observacoes} onChange={e=>alterar('observacoes',e.target.value)}
                  maxLength={3000} rows={2} placeholder="Informações adicionais sobre o contato"
                  className="mt-1 w-full resize-y rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-normal outline-none focus:border-emerald-600"/>
              </label>
            </div>
            {erro && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{erro}</p>}
            {duplicado && <button type="button" disabled={salvando} onClick={()=>void salvar(true)}
              className="mt-2 inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">
              <Check size={14}/> Vincular cadastro existente: {duplicado.nome}
            </button>}
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="submit" disabled={salvando || !campos.nome.trim()}
                className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50">
                <Save size={15}/>{salvando ? 'Salvando...' : 'Salvar contato'}
              </button>
              <button type="button" disabled={salvando} onClick={()=>{setAberto(false);setDuplicado(null);setErro('')}}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-600">
                Cancelar
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  )
}
