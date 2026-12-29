'use client'

import { Rosto } from '@/components/atendimento/base'
import { useEffect, useState } from 'react'
import { Check, Clipboard, Clock3, Mail, MapPin, Phone, Save, UserRoundPlus, X } from 'lucide-react'
import { tokenAtual } from '@/lib/auth'
import { nomeDePessoa, nomeDoContato, telefoneLegivel } from '@/lib/whatsappIdentidadeContato'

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
  contato_tipo?: 'fornecedor' | 'avulso' | null
  fornecedor_id?: string | null
  atende_sempre_id?: string | null
}

export type ContatoSalvo = { contato_nome: string; contato_tipo: 'fornecedor' | 'avulso'; fornecedor_id: string | null; atende_sempre_id: string | null }
type Tipo = 'cliente' | 'fornecedor' | 'avulso'
const TIPOS: { id: Tipo; rotulo: string; ajuda: string }[] = [
  { id: 'fornecedor', rotulo: 'Fornecedor', ajuda: 'Vai para o cadastro de fornecedores e não vira cliente.' },
  { id: 'cliente', rotulo: 'Cliente 360', ajuda: 'Cria o cadastro completo de cliente.' },
  { id: 'avulso', rotulo: 'Só contato', ajuda: 'Guarda só o nome aqui no atendimento, sem criar cadastro.' },
]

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
  pessoaContato: string
}

const camposVazios: CamposContato = {
  nome: '', empresa: '', email: '', telefoneSecundario: '', cpfCnpj: '',
  cidade: '', endereco: '', bairro: '', observacoes: '', pessoaContato: '',
}

const formatarTelefone = (valor: string) => telefoneLegivel(valor)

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
  conversa, nomeCanal, cliente, aoCadastrar, aoSalvarContato,
}: {
  conversa: ConversaContatoFicha
  nomeCanal?: string | null
  cliente?: DadosCliente | null
  aoCadastrar: (novo: {id: string; nome: string}) => void
  aoSalvarContato?: (novo: ContatoSalvo) => void
}) {
  const [aberto, setAberto] = useState(false)
  const [campos, setCampos] = useState<CamposContato>(camposVazios)
  const [salvando, setSalvando] = useState(false)
  const [vinculando, setVinculando] = useState(false)
  const [erro, setErro] = useState('')
  const [duplicado, setDuplicado] = useState<{id:string; nome:string}|null>(null)
  const [tipo, setTipo] = useState<Tipo | null>(null)
  const [sempre, setSempre] = useState('')
  const [pessoas, setPessoas] = useState<{id:string; nome:string}[]>([])

  useEffect(() => {
    setAberto(false)
    setCampos({...camposVazios, nome: nomeDePessoa(conversa.contato_nome)})
    setErro('')
    setDuplicado(null)
    setTipo(null)
  }, [conversa.id])

  const comPessoaFixa = conversa.atende_sempre_id
  useEffect(() => {
    if (!aberto && !comPessoaFixa || pessoas.length) return
    let vale = true
    tokenAtual().then(t => fetch('/api/integracoes/whatsapp/setores', { cache: 'no-store', headers: { Authorization: `Bearer ${t || ''}` } }))
      .then(r => r.ok ? r.json() : null).then(j => { if (vale && Array.isArray(j?.pessoas)) setPessoas(j.pessoas) }).catch(() => {})
    return () => { vale = false }
  }, [aberto, comPessoaFixa, pessoas.length])

  function abrirCadastro() {
    setAberto(v => !v)
    setErro(''); setDuplicado(null)
    setTipo(conversa.contato_tipo || null)
    setSempre(conversa.atende_sempre_id || '')
    if (conversa.contato_tipo) setCampos(c => ({ ...c, nome: conversa.contato_nome || '' }))
  }

  function alterar(chave: keyof CamposContato, valor: string) {
    setCampos(atual=>({...atual, [chave]:valor}))
    setErro('')
    setDuplicado(null)
  }

  async function salvar(confirmarVinculo = false) {
    if (salvando || conversa.cliente_id || !tipo) return
    if (campos.nome.trim().length < 2) {
      setErro('Informe o nome com pelo menos 2 letras.')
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
          ...(tipo !== 'cliente' ? { tipo, atendeSempreId: sempre || null, ...(confirmarVinculo && duplicado ? { fornecedorId: duplicado.id } : {}) } : {}),
        }),
      })
      const json = await resp.json()
      if (!resp.ok) {
        if (resp.status === 409 && (json.clienteExistente || json.fornecedorExistente)) setDuplicado(json.clienteExistente || json.fornecedorExistente)
        throw new Error(json.error || 'Não foi possível cadastrar este contato.')
      }
      if (tipo !== 'cliente') {
        if (!json.contato) throw new Error('Servidor não retornou o contato salvo.')
        setAberto(false); setDuplicado(null)
        aoSalvarContato?.(json.contato)
        return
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

  const nome = (conversa.contato_whatsapp_salvo || conversa.contato_tipo ? conversa.contato_nome : null) || cliente?.nome || nomeDoContato(conversa)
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
              <span className={`text-xs ${salvo||conversa.contato_tipo?'text-slate-600':conversa.contato_whatsapp_salvo?'text-slate-600':candidato?'font-semibold text-emerald-800':'text-amber-800'}`}>
                {salvo ? 'Cliente cadastrado' : conversa.contato_tipo === 'fornecedor' ? 'Fornecedor' : conversa.contato_tipo === 'avulso' ? 'Só contato' : conversa.contato_whatsapp_salvo ? 'Salvo no WhatsApp' : candidato ? 'Cliente 360 encontrado' : 'Contato não salvo'}
              </span>
            </div>
            <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
              {formatarTelefone(conversa.telefone)}
              <button type="button" onClick={()=>void navigator.clipboard?.writeText(conversa.telefone)}
                className="rounded p-1 text-slate-500 hover:bg-slate-100" title="Copiar número do WhatsApp" aria-label="Copiar telefone"><Clipboard size={13}/></button>
              <span>{[situacao, nomeCanal && `via ${nomeCanal}`, conversa.setor, comPessoaFixa && pessoas.find(p=>p.id===comPessoaFixa) && `fala sempre com ${pessoas.find(p=>p.id===comPessoaFixa)!.nome}`].filter(Boolean).join(' · ')}</span>
            </p>
          </div>
          {!salvo && candidato ? (
            <button type="button" onClick={()=>void vincularCandidato()} disabled={vinculando}
              className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
              <UserRoundPlus size={15}/> {vinculando ? 'Vinculando...' : <><span className="xl:hidden">Vincular</span><span className="hidden xl:inline">Vincular Cliente 360</span></>}
            </button>
          ) : !salvo && (
            <button type="button" onClick={abrirCadastro}
              className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              aria-expanded={aberto}>
              {aberto ? <X size={14}/> : <UserRoundPlus size={15}/>}
              {aberto ? 'Fechar' : conversa.contato_tipo ? 'Editar contato' : 'Cadastrar'}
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
              <div><b className="text-sm text-slate-900">Quem é este contato?</b>
                <p className="text-xs text-slate-600">{TIPOS.find(t=>t.id===tipo)?.ajuda || 'Escolha uma opção. O número já vai preenchido.'}</p></div>
            </div>
            <div role="group" aria-label="Tipo de contato" className="mb-3 grid grid-cols-1 gap-2 min-[360px]:grid-cols-3">
              {TIPOS.map(t=><button key={t.id} type="button" aria-pressed={tipo===t.id} onClick={()=>{setTipo(t.id);setErro('');setDuplicado(null)}}
                className={`min-h-11 rounded-lg border px-2 text-sm font-semibold ${tipo===t.id?'border-emerald-700 bg-emerald-50 text-emerald-900':'border-slate-300 bg-white text-slate-700'}`}>{t.rotulo}</button>)}
            </div>
            {tipo && tipo !== 'cliente' && <div className="grid gap-3 sm:grid-cols-2">
              {campo(tipo==='fornecedor'?'Empresa fornecedora':'Nome', campos.nome, v=>alterar('nome',v), {placeholder:tipo==='fornecedor'?'Nome da empresa':'Nome da pessoa',obrigatorio:true})}
              {tipo==='fornecedor' && !conversa.fornecedor_id && <>
                {campo('Pessoa de contato', campos.pessoaContato, v=>alterar('pessoaContato',v), {placeholder:'Vendedor (opcional)',maximo:120})}
                {campo('CNPJ / CPF', campos.cpfCnpj, v=>alterar('cpfCnpj',v), {placeholder:'Opcional',maximo:20})}
                {campo('E-mail', campos.email, v=>alterar('email',v), {tipo:'email',placeholder:'Opcional',maximo:254})}
              </>}
              <label className="text-xs font-semibold text-slate-700">Quem atende sempre
                <select value={sempre} onChange={e=>setSempre(e.target.value)} className="mt-1 min-h-11 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-normal text-slate-900">
                  <option value="">Atendimento geral</option>
                  {pessoas.map(p=><option key={p.id} value={p.id}>{p.nome}</option>)}
                </select>
                <span className="mt-1 block font-normal text-slate-600">{tipo==='fornecedor' ? 'Na próxima conversa, cai direto com essa pessoa. Em branco, vale quem receber a primeira transferência.' : 'Na próxima conversa, cai direto com essa pessoa.'}</span>
              </label>
            </div>}
            {tipo === 'cliente' && <div className="grid gap-3 sm:grid-cols-2">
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
            </div>}
            {erro && <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{erro}</p>}
            {duplicado && <button type="button" disabled={salvando} onClick={()=>void salvar(true)}
              className="mt-2 inline-flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-800">
              <Check size={14}/> Vincular cadastro existente: {duplicado.nome}
            </button>}
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="submit" disabled={salvando || !tipo || !campos.nome.trim()}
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
