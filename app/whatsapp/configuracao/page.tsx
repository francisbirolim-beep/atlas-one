'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ArrowLeft, MessageCircleMore, Plus, Save, ShieldCheck, Trash2, Users } from 'lucide-react'
import RecessoWhatsApp from '@/components/whatsapp/RecessoWhatsApp'
import SetoresWhatsApp from '@/components/whatsapp/SetoresWhatsApp'
import { tokenAtual } from '@/lib/auth'

type Usuario = { id: string; nome: string; role?: string | null }
type CanalResumo = {
  id: string
  nome: string
  numero_declarado?: string | null
  numero_conectado?: string | null
  principal?: boolean
  gateway_status?: string | null
}
type PermissaoCanal = {
  id?: string
  canal_id: string
  usuario_id: string
  pode_visualizar: boolean
  pode_atender: boolean
  pode_transferir: boolean
  pode_supervisionar: boolean
  pode_gerenciar_conexao: boolean
}
type GrupoWhatsApp = {
  id: string
  whatsapp_canal_id: string
  grupo_jid: string
  nome: string
  participantes: number
  sincronizado_em?: string | null
}
type GrupoAutomacao = {
  grupoId: string
  ativo: boolean
  responsavelId: string
  criarRascunho: boolean
  criarTarefa: boolean
  janelaAgregacaoMinutos: number
  separarConversa?: boolean
}
type PermissaoGrupo = {
  id?: string
  grupo_id: string
  usuario_id: string
  nivel: 'sem_acesso' | 'acompanhar' | 'atender' | 'gerenciar'
  responsavel_principal: boolean
}
type Regra = {
  nome: string
  prioridade: number
  palavrasChave: string
  setor: string
  usuarioId: string
  ativo: boolean
}

async function authHeaders() {
  const token = await tokenAtual()
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token || ''}`,
  }
}

export default function ConfiguracaoWhatsAppPage() {
  const [usuarios,setUsuarios]=useState<Usuario[]>([])
  const [canais,setCanais]=useState<CanalResumo[]>([])
  const [permissoes,setPermissoes]=useState<PermissaoCanal[]>([])
  const [grupos,setGrupos]=useState<GrupoWhatsApp[]>([])
  const [gruposAutomacao,setGruposAutomacao]=useState<GrupoAutomacao[]>([])
  const [gruposPermissoes,setGruposPermissoes]=useState<PermissaoGrupo[]>([])
  const [numero,setNumero]=useState('5517996355667')
  const [setorPadrao,setSetorPadrao]=useState('')
  const [usuarioPadraoId,setUsuarioPadraoId]=useState('')
  const [regras,setRegras]=useState<Regra[]>([])
  const [erro,setErro]=useState('')
  const [salvando,setSalvando]=useState(false)
  const [salvo,setSalvo]=useState(false)
  const [distribAtivo,setDistribAtivo]=useState(false)
  const [principalDistribId,setPrincipalDistribId]=useState('')
  const [secundariosIds,setSecundariosIds]=useState<string[]>([])
  const [prazoMinutos,setPrazoMinutos]=useState(10)
  const [salvandoDistrib,setSalvandoDistrib]=useState(false)
  const [mensagemDistrib,setMensagemDistrib]=useState('')
  const [repasseAutomatico,setRepasseAutomatico]=useState(false)
  const [reservaId,setReservaId]=useState('')
  const [foraHorarioAtivo,setForaHorarioAtivo]=useState(false)
  const [foraHorarioId,setForaHorarioId]=useState('')
  const [horarioAtivo,setHorarioAtivo]=useState(false)
  const [horarioSemanal,setHorarioSemanal]=useState<Record<string,{inicio:string;fim:string}[]>>({})
  const [mensagemFora,setMensagemFora]=useState('')
  const [horarioCarregado,setHorarioCarregado]=useState(false)

  useEffect(()=>{void carregar();void carregarDistribuicao()},[])

  async function carregarDistribuicao() {
    try {
      const resp = await fetch('/api/integracoes/whatsapp/distribuicao', { headers: await authHeaders() })
      const json = await resp.json()
      if (!resp.ok) throw new Error(json.error || 'Falha ao carregar distribuição.')
      const d = json.distribuicao
      if (d) {
        setDistribAtivo(d.ativo === true)
        setPrincipalDistribId(d.usuario_principal_id || '')
        setSecundariosIds(Array.isArray(d.secundarios_ids) ? d.secundarios_ids : [])
        setPrazoMinutos(d.prazo_minutos || 10)
        setRepasseAutomatico(d.repasse_automatico === true)
        setReservaId(Array.isArray(d.secundarios_ids) && d.secundarios_ids[0] ? d.secundarios_ids[0] : '')
        setForaHorarioAtivo(d.fora_horario_ativo === true)
        setForaHorarioId(d.responsavel_fora_horario_id || '')
      }
      if (json.horario) {
        setHorarioAtivo(json.horario.ativo === true)
        setHorarioSemanal(json.horario.semanal || {})
        setMensagemFora(json.horario.mensagem || '')
        setHorarioCarregado(true)
      }
    } catch (e) {
      setMensagemDistrib(e instanceof Error ? e.message : 'Falha ao carregar distribuição.')
    }
  }

  async function salvarDistribuicao() {
    setSalvandoDistrib(true)
    setMensagemDistrib('')
    try {
      const resp = await fetch('/api/integracoes/whatsapp/distribuicao', {
        method: 'PUT',
        headers: await authHeaders(),
        body: JSON.stringify({
          ativo: distribAtivo,
          principalId: principalDistribId,
          // O reserva vai primeiro: é ele que recebe o repasse automático.
          secundariosIds: reservaId && secundariosIds.includes(reservaId) ? [reservaId, ...secundariosIds.filter(id=>id!==reservaId)] : secundariosIds,
          prazoMinutos,
          repasseAutomatico,
          foraHorarioAtivo,
          foraHorarioId,
          ...(horarioCarregado ? { horario: { ativo: horarioAtivo, semanal: horarioSemanal, mensagem: mensagemFora } } : {}),
        }),
      })
      const json = await resp.json()
      if (!resp.ok) throw new Error(json.error || 'Falha ao salvar distribuição.')
      setMensagemDistrib('Distribuição salva. O prazo vale para novas mensagens não respondidas.')
      await carregarDistribuicao()
    } catch (e) {
      setMensagemDistrib(e instanceof Error ? e.message : 'Falha ao salvar distribuição.')
    } finally {
      setSalvandoDistrib(false)
    }
  }

  async function carregar(){
    setErro('')
    const headers=await authHeaders()
    const resp=await fetch('/api/integracoes/whatsapp/configuracao',{headers})
    const json=await resp.json()
    if(!resp.ok){setErro(json.error||'Nao foi possivel carregar.');return}
    setUsuarios(json.usuarios||[])
    setCanais(json.canais||[])
    setPermissoes(json.permissoes||[])
    setGruposPermissoes(json.gruposPermissoes||[])
    const gruposRecebidos:GrupoWhatsApp[]=json.grupos||[]
    const automacoesRecebidas:any[]=json.gruposAutomacao||[]
    const automacaoPorGrupo=new Map(automacoesRecebidas.map(a=>[a.grupo_id,a]))
    setGrupos(gruposRecebidos)
    setGruposAutomacao(gruposRecebidos.map(g=>{
      const a=automacaoPorGrupo.get(g.id)
      return {
        grupoId:g.id,
        ativo:Boolean(a?.ativo),
        responsavelId:a?.responsavel_id||'',
        criarRascunho:a?.criar_rascunho!==false,
        criarTarefa:a?.criar_tarefa!==false,
        janelaAgregacaoMinutos:Number(a?.janela_agregacao_minutos||1),
        separarConversa:a?.separar_conversa!==false,
      }
    }))
    const c=json.configuracao
    if(c){
      setNumero(c.numero_principal||'5517996355667')
      setSetorPadrao(c.setor_padrao||'')
      setUsuarioPadraoId(c.usuario_padrao_id||'')
    }
    setRegras((json.regras||[]).map((r:any)=>({
      nome:r.nome||'',
      prioridade:r.prioridade||100,
      palavrasChave:(r.palavras_chave||[]).join(', '),
      setor:r.setor||'',
      usuarioId:r.usuario_id||'',
      ativo:r.ativo!==false,
    })))
  }

  function alterar(indice:number, campo:keyof Regra, valor:string|number|boolean){
    setRegras(rs=>rs.map((r,i)=>i===indice?{...r,[campo]:valor}:r))
  }

  function alterarGrupo(grupoId:string,campo:keyof GrupoAutomacao,valor:string|number|boolean){
    setGruposAutomacao(gs=>gs.map(g=>g.grupoId===grupoId?{...g,[campo]:valor}:g))
  }

  function permissaoDoGrupo(grupoId:string,usuarioId:string){
    return gruposPermissoes.find(p=>p.grupo_id===grupoId&&p.usuario_id===usuarioId)||null
  }

  async function salvarPermissaoGrupo(
    grupoId:string,
    usuarioId:string,
    nivel:'sem_acesso'|'acompanhar'|'atender'|'gerenciar'|'herdar',
    responsavelPrincipal=false,
  ){
    setErro('')
    try{
      const headers=await authHeaders()
      if(nivel==='herdar'){
        const resp=await fetch(`/api/integracoes/whatsapp/grupos/permissoes?grupoId=${encodeURIComponent(grupoId)}&usuarioId=${encodeURIComponent(usuarioId)}`,{
          method:'DELETE',headers,
        })
        const json=await resp.json()
        if(!resp.ok)throw new Error(json.error||'Nao foi possivel remover a regra do grupo.')
        setGruposPermissoes(lista=>lista.filter(p=>!(p.grupo_id===grupoId&&p.usuario_id===usuarioId)))
        return
      }
      const resp=await fetch('/api/integracoes/whatsapp/grupos/permissoes',{
        method:'PUT',headers,
        body:JSON.stringify({grupoId,usuarioId,nivel,responsavelPrincipal}),
      })
      const json=await resp.json()
      if(!resp.ok)throw new Error(json.error||'Nao foi possivel salvar a regra do grupo.')
      setGruposPermissoes(lista=>[
        ...lista.filter(p=>!(p.grupo_id===grupoId&&p.usuario_id===usuarioId) && !(responsavelPrincipal&&p.grupo_id===grupoId&&p.responsavel_principal)),
        json.permissao,
      ])
    }catch(e){
      setErro(e instanceof Error?e.message:'Nao foi possivel salvar a permissao do grupo.')
    }
  }

  function permissaoDoUsuario(canalId:string,usuarioId:string):PermissaoCanal {
    return permissoes.find(p=>p.canal_id===canalId&&p.usuario_id===usuarioId)||{
      canal_id:canalId,
      usuario_id:usuarioId,
      pode_visualizar:false,
      pode_atender:false,
      pode_transferir:false,
      pode_supervisionar:false,
      pode_gerenciar_conexao:false,
    }
  }

  async function salvarPermissao(
    canalId:string,
    usuarioId:string,
    campo:'pode_visualizar'|'pode_atender'|'pode_transferir'|'pode_supervisionar'|'pode_gerenciar_conexao',
    valor:boolean,
  ){
    setErro('')
    try{
      const atual=permissaoDoUsuario(canalId,usuarioId)
      const proxima={...atual,[campo]:valor}
      if(campo!=='pode_visualizar'&&campo!=='pode_gerenciar_conexao'&&valor)proxima.pode_visualizar=true
      const headers=await authHeaders()
      const resp=await fetch('/api/integracoes/whatsapp/canais/permissoes',{
        method:'PUT',headers,
        body:JSON.stringify({
          canalId,usuarioId,
          podeVisualizar:proxima.pode_visualizar,
          podeAtender:proxima.pode_atender,
          podeTransferir:proxima.pode_transferir,
          podeSupervisionar:proxima.pode_supervisionar,
          podeGerenciarConexao:false,
        }),
      })
      const json=await resp.json()
      if(!resp.ok)throw new Error(json.error||'Nao foi possivel salvar a permissao.')
      setPermissoes(lista=>[
        ...lista.filter(p=>!(p.canal_id===canalId&&p.usuario_id===usuarioId)),
        json.permissao,
      ])
    }catch(e){
      setErro(e instanceof Error?e.message:'Nao foi possivel salvar a permissao.')
    }
  }

  async function revogarPermissao(canalId:string,usuarioId:string){
    setErro('')
    try{
      const headers=await authHeaders()
      const resp=await fetch(`/api/integracoes/whatsapp/canais/permissoes?canalId=${encodeURIComponent(canalId)}&usuarioId=${encodeURIComponent(usuarioId)}`,{
        method:'DELETE',headers,
      })
      const json=await resp.json()
      if(!resp.ok)throw new Error(json.error||'Nao foi possivel revogar a permissao.')
      setPermissoes(lista=>lista.filter(p=>!(p.canal_id===canalId&&p.usuario_id===usuarioId)))
    }catch(e){
      setErro(e instanceof Error?e.message:'Nao foi possivel revogar a permissao.')
    }
  }

  function adicionar(){
    setRegras(rs=>[...rs,{
      nome:'Nova regra',
      prioridade:(rs.length+1)*10,
      palavrasChave:'',
      setor:'',
      usuarioId:'',
      ativo:true,
    }])
  }

  async function salvar(){
    setSalvando(true);setErro('');setSalvo(false)
    try{
      const headers=await authHeaders()
      const resp=await fetch('/api/integracoes/whatsapp/configuracao',{
        method:'PUT',headers,
        body:JSON.stringify({
          numeroPrincipal:numero,
          setorPadrao:setorPadrao||null,
          usuarioPadraoId:usuarioPadraoId||null,
          regras:regras.map(r=>({
            ...r,
            palavrasChave:r.palavrasChave.split(',').map(p=>p.trim()).filter(Boolean),
          })),
          gruposAutomacao,
        }),
      })
      const json=await resp.json()
      if(!resp.ok)throw new Error(json.error||'Nao foi possivel salvar.')
      setSalvo(true)
      await carregar()
    }catch(e){
      setErro(e instanceof Error?e.message:'Nao foi possivel salvar.')
    }finally{setSalvando(false)}
  }

  return <main className="min-h-screen bg-slate-100 p-4 md:p-8">
    <div className="mx-auto max-w-5xl overflow-hidden rounded-2xl border bg-white shadow-sm">
      <header className="flex items-center justify-between border-b px-5 py-4">
        <div className="flex items-center gap-3">
          <Link href="/whatsapp" className="rounded-lg p-2 hover:bg-slate-100"><ArrowLeft size={18}/></Link>
          <div>
            <h1 className="font-bold text-slate-900">Configurações do WhatsApp</h1>
            <p className="text-xs text-slate-500">Multiatendimento, equipe, permissões, filas e automações</p>
          </div>
        </div>
        <button onClick={()=>void salvar()} disabled={salvando}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
          <Save size={16}/>{salvando?'Salvando...':'Salvar'}
        </button>
      </header>

      {erro&&<div className="border-b bg-red-50 px-5 py-2 text-sm text-red-700">{erro}</div>}
      {salvo&&<div className="border-b bg-emerald-50 px-5 py-2 text-sm text-emerald-700">Configuracao salva.</div>}

      <div className="space-y-6 p-5">
        <section className="flex flex-col gap-4 rounded-2xl border p-5 md:flex-row md:items-center">
          <div className="flex-1">
            <div className="mb-2 flex items-center gap-2">
              <MessageCircleMore size={20} className="text-emerald-600"/>
              <h2 className="font-bold text-slate-900">Números conectados</h2>
            </div>
            <p className="text-sm text-slate-600">
              O QR Code, o vínculo de cada número com seu usuário e o status de conexão ficam no painel de números.
            </p>
          </div>
          <Link href="/whatsapp/numeros"
            className="rounded-xl bg-emerald-600 px-4 py-2.5 text-center text-sm font-bold text-white">
            Gerenciar números
          </Link>
        </section>

        <section className="rounded-2xl border p-5">
          <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <ShieldCheck size={20} className="text-blue-600"/>
                <h2 className="font-bold text-slate-900">Equipe e permissões</h2>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Todo usuário cadastrado no Atlas aparece aqui automaticamente. O Master sempre possui acesso total.
              </p>
            </div>
            <span className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-bold text-blue-700">
              {usuarios.filter(u=>u.role!=='master').length} usuários configuráveis
            </span>
          </div>

          <div className="space-y-4">
            {canais.map(canal=>(
              <div key={canal.id} className="overflow-hidden rounded-2xl border">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-slate-50 px-4 py-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <b className="text-sm text-slate-900">{canal.nome}</b>
                      {canal.principal&&(
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          PRINCIPAL
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {canal.gateway_status==='connected'?'Conectado':'Desconectado'}
                    </p>
                  </div>
                  <p className="text-[11px] text-slate-500">Ver · Atender · Transferir · Supervisionar · Conectar</p>
                </div>

                <div className="divide-y">
                  {usuarios.filter(u=>u.role!=='master').map(u=>{
                    const p=permissaoDoUsuario(canal.id,u.id)
                    const ativa=Boolean(
                      p.id||p.pode_visualizar||p.pode_atender||p.pode_transferir||p.pode_supervisionar||p.pode_gerenciar_conexao
                    )
                    return (
                      <div key={u.id} className="grid gap-3 px-4 py-3 md:grid-cols-[minmax(140px,1fr)_repeat(4,110px)_70px] md:items-center">
                        <div className="min-w-0">
                          <b className="block truncate text-sm text-slate-800">{u.nome}</b>
                          <span className="text-[10px] uppercase tracking-wide text-slate-400">{u.role||'usuario'}</span>
                        </div>
                        {([
                          ['pode_visualizar','Ver'],
                          ['pode_atender','Atender'],
                          ['pode_transferir','Transferir'],
                          ['pode_supervisionar','Supervisionar'],
                        ] as const).map(([campo,rotulo])=>(
                          <label key={campo} className="flex cursor-pointer items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-700">
                            <input type="checkbox" checked={Boolean(p[campo])}
                              onChange={e=>void salvarPermissao(canal.id,u.id,campo,e.target.checked)}/>
                            <span>{rotulo}</span>
                          </label>
                        ))}
                        <button disabled={!ativa} onClick={()=>void revogarPermissao(canal.id,u.id)}
                          className="text-xs font-bold text-red-600 disabled:cursor-not-allowed disabled:opacity-25">
                          Revogar
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-blue-200 bg-blue-50/40 p-4">
          <div className="mb-4">
            <h2 className="font-bold text-slate-900">Primeiro atendimento e repasse por demora</h2>
            <p className="mt-1 text-xs text-slate-600">
              Para conversas individuais do número principal. O Master vistoria todas pela aba Monitoramento, sem misturar com sua caixa pessoal.
              Grupos, canais pessoais e regras especiais de roteamento são preservados.
            </p>
          </div>
          <label className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-800">
            <input type="checkbox" checked={distribAtivo} onChange={e=>setDistribAtivo(e.target.checked)} />
            Ativar atribuição ao principal e disponibilizar aos secundários após o prazo
          </label>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-sm font-semibold text-slate-700">
              Responsável pelo primeiro atendimento
              <select value={principalDistribId} onChange={e=>{
                const id=e.target.value
                setPrincipalDistribId(id)
                setSecundariosIds(ids=>ids.filter(item=>item!==id))
              }} className="mt-1 w-full rounded-xl border bg-white px-3 py-2 font-normal">
                <option value="">Selecione o atendente principal</option>
                {usuarios.map(u=><option key={u.id} value={u.id}>{u.nome}</option>)}
              </select>
            </label>
            <label className="text-sm font-semibold text-slate-700">
              Aguardar sem resposta (minutos)
              <input type="number" min={1} max={1440} step={1} value={prazoMinutos}
                onChange={e=>setPrazoMinutos(Number(e.target.value))}
                className="mt-1 w-full rounded-xl border bg-white px-3 py-2 font-normal" />
            </label>
          </div>
          <div className="mt-4">
            <p className="text-sm font-semibold text-slate-700">Atendentes secundários que podem assumir depois do prazo</p>
            <div className="mt-2 grid gap-2 md:grid-cols-2">
              {usuarios.filter(u=>u.id!==principalDistribId).map(u=>(
                <label key={u.id} className="flex cursor-pointer items-center gap-2 rounded-xl border bg-white px-3 py-2 text-sm text-slate-700">
                  <input type="checkbox" checked={secundariosIds.includes(u.id)} onChange={e=>
                    setSecundariosIds(ids=>e.target.checked?[...ids,u.id]:ids.filter(id=>id!==u.id))
                  } />
                  {u.nome}{u.role==='master'?' (Master)':''}
                </label>
              ))}
            </div>
          </div>
          <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50/60 p-4">
            <p className="text-sm font-bold text-slate-800">Regras automáticas do número principal</p>
            <label className="mt-3 flex items-start gap-2 text-sm text-slate-700">
              <input type="checkbox" className="mt-1" checked={repasseAutomatico} onChange={e=>setRepasseAutomatico(e.target.checked)} />
              <span>Se o principal não responder no prazo, passar a conversa <b>sozinha</b> para o reserva (com aviso no celular dos dois). Conta só dentro do horário de atendimento.</span>
            </label>
            <label className="mt-2 block text-sm font-semibold text-slate-700">Reserva (recebe o repasse)
              <select value={reservaId} onChange={e=>{const id=e.target.value;setReservaId(id);if(id)setSecundariosIds(ids=>ids.includes(id)?ids:[...ids,id])}} className="mt-1 w-full rounded-xl border bg-white px-3 py-2 font-normal">
                <option value="">Escolha o reserva</option>
                {usuarios.filter(u=>u.id!==principalDistribId).map(u=><option key={u.id} value={u.id}>{u.nome}</option>)}
              </select>
            </label>
            <label className="mt-4 flex items-start gap-2 text-sm text-slate-700">
              <input type="checkbox" className="mt-1" checked={foraHorarioAtivo} onChange={e=>setForaHorarioAtivo(e.target.checked)} />
              <span>Fora do horário e fim de semana: mandar a mensagem automática ao cliente e passar a conversa para:</span>
            </label>
            <select value={foraHorarioId} onChange={e=>setForaHorarioId(e.target.value)} aria-label="Quem recebe fora do horário" className="mt-1 w-full rounded-xl border bg-white px-3 py-2 text-sm">
              <option value="">Escolha quem recebe fora do horário</option>
              {usuarios.map(u=><option key={u.id} value={u.id}>{u.nome}{u.role==='master'?' (Master)':''}</option>)}
            </select>
            <p className="mt-1 text-xs text-slate-600">Quando o expediente abre, o que ficou sem resposta volta para o principal.</p>
            {horarioCarregado && <div className="mt-4">
              <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
                <input type="checkbox" checked={horarioAtivo} onChange={e=>setHorarioAtivo(e.target.checked)} />Usar horário de atendimento
              </label>
              <div className="mt-2 grid gap-2">
                {([['seg','Segunda'],['ter','Terça'],['qua','Quarta'],['qui','Quinta'],['sex','Sexta'],['sab','Sábado'],['dom','Domingo']] as const).map(([dia,nome])=>{
                  const faixas=horarioSemanal[dia]||[]
                  const mudar=(i:number,campo:'inicio'|'fim',v:string)=>setHorarioSemanal(h=>({...h,[dia]:(h[dia]||[]).map((f,k)=>k===i?{...f,[campo]:v}:f)}))
                  return <div key={dia} className="flex flex-wrap items-center gap-2 rounded-lg border bg-white px-3 py-2 text-sm">
                    <span className="w-20 font-semibold">{nome}</span>
                    {faixas.length===0&&<span className="text-slate-500">Fechado</span>}
                    {faixas.map((f,i)=><span key={i} className="flex items-center gap-1">
                      <input type="time" value={f.inicio} onChange={e=>mudar(i,'inicio',e.target.value)} aria-label={`${nome} início ${i+1}`} className="rounded border px-2 py-1"/>às
                      <input type="time" value={f.fim} onChange={e=>mudar(i,'fim',e.target.value)} aria-label={`${nome} fim ${i+1}`} className="rounded border px-2 py-1"/>
                    </span>)}
                    {faixas.length<2&&<button type="button" onClick={()=>setHorarioSemanal(h=>({...h,[dia]:[...(h[dia]||[]),faixas.length?{inicio:'13:00',fim:'18:00'}:{inicio:'08:00',fim:'12:00'}]}))} className="rounded border px-2 py-1 text-xs">+ faixa</button>}
                    {faixas.length>0&&<button type="button" onClick={()=>setHorarioSemanal(h=>({...h,[dia]:[]}))} className="rounded border px-2 py-1 text-xs">Fechar o dia</button>}
                  </div>
                })}
              </div>
              <label className="mt-3 block text-sm font-semibold text-slate-700">Mensagem automática fora do horário
                <textarea value={mensagemFora} onChange={e=>setMensagemFora(e.target.value)} rows={4} maxLength={1000} className="mt-1 w-full rounded-xl border bg-white px-3 py-2 font-normal"/>
              </label>
              <p className="text-xs text-slate-600">Use {'{{proximo_atendimento}}'} para o Atlas escrever quando abre de novo (ex.: “segunda-feira às 08:00”). Vai no máximo uma vez a cada 12 h por cliente.</p>
            </div>}
          </div>
          <p className="mt-3 text-xs text-slate-600">
            Sem o repasse automático ligado, após o prazo a conversa não é enviada automaticamente nem duplicada: aparece como disponível aos secundários.
            O primeiro que assumir fica responsável; o principal deixa de ser o responsável. Sem resposta significa uma mensagem recebida sem envio posterior.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button type="button" disabled={salvandoDistrib} onClick={()=>void salvarDistribuicao()}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
              <Save size={16}/>{salvandoDistrib?'Salvando...':'Salvar distribuição'}
            </button>
            {mensagemDistrib&&<p role="status" className="text-xs font-semibold text-slate-700">{mensagemDistrib}</p>}
          </div>
        </section>

        <SetoresWhatsApp />

        <RecessoWhatsApp />

        <section className="grid gap-4 rounded-2xl border p-4 md:grid-cols-3">
          <label className="text-sm font-semibold text-slate-700">
            Numero principal
            <input value={numero} readOnly
              className="mt-1 w-full rounded-xl border bg-slate-50 px-3 py-2 font-normal text-slate-600" placeholder="5517996355667"/>
          </label>
          <label className="text-sm font-semibold text-slate-700">
            Setor padrao
            <input value={setorPadrao} onChange={e=>setSetorPadrao(e.target.value)}
              className="mt-1 w-full rounded-xl border px-3 py-2 font-normal" placeholder="Ex.: Comercial"/>
          </label>
          <label className="text-sm font-semibold text-slate-700">
            Usuario padrao
            <select value={usuarioPadraoId} onChange={e=>setUsuarioPadraoId(e.target.value)}
              className="mt-1 w-full rounded-xl border bg-white px-3 py-2 font-normal">
              <option value="">Deixar em espera</option>
              {usuarios.map(u=><option key={u.id} value={u.id}>{u.nome}</option>)}
            </select>
          </label>
          <p className="md:col-span-3 text-xs text-slate-500">
            Se nenhuma regra abaixo combinar, a conversa usa o usuario padrao. Sem usuario padrao, entra na fila para alguem assumir.
          </p>
        </section>

        <section>
          <div className="mb-3">
            <h2 className="font-bold text-slate-900">Grupos do WhatsApp e automações</h2>
            <p className="text-xs text-slate-500">
              Somente grupos de números conectados aparecem aqui. Grupos desconectados e suas configurações permanecem guardados. "Só acompanhar" permite leitura sem atuar.
            </p>
          </div>
          <div className="space-y-3">
            {grupos.length===0&&(
              <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-slate-400">
                {canais.some(c=>c.gateway_status==='connected')
                  ? 'Nenhum grupo sincronizado para os números conectados. Os grupos aparecem após a sincronização.'
                  : 'Nenhum WhatsApp conectado. Abra Gerenciar números para conectar um celular.'}
              </div>
            )}
            {grupos.map(g=>{
              const auto=gruposAutomacao.find(a=>a.grupoId===g.id)
              const canal=canais.find(c=>c.id===g.whatsapp_canal_id)
              return <div key={g.id} className="overflow-hidden rounded-2xl border">
                <div className="grid gap-4 p-4 md:grid-cols-[minmax(0,1.4fr)_180px_210px_120px] md:items-center">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-violet-50 text-violet-700"><Users size={17}/></span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900">{g.nome}</p>
                        <p className="truncate text-[11px] text-slate-500">
                          {canal?.nome||'WhatsApp'}{canal?.numero_conectado?` · ${canal.numero_conectado}`:''}{canal?.principal?' · Principal':''} · {g.participantes||0} participantes
                        </p>
                      </div>
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <input type="checkbox" checked={auto?.ativo===true}
                      onChange={e=>alterarGrupo(g.id,'ativo',e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300"/>
                    Automatizar orçamento
                  </label>
                  <label className="text-xs font-semibold text-slate-500">
                    Responsável da automação
                    <select value={auto?.responsavelId||''} disabled={!auto?.ativo}
                      onChange={e=>{
                        alterarGrupo(g.id,'responsavelId',e.target.value)
                        alterarGrupo(g.id,'criarTarefa',Boolean(e.target.value))
                      }}
                      className="mt-1 w-full rounded-lg border bg-white px-2 py-2 text-sm font-normal text-slate-900 disabled:bg-slate-50 disabled:text-slate-400">
                      <option value="">Só criar rascunho no Kanban</option>
                      {usuarios.map(u=><option key={u.id} value={u.id}>{u.nome}</option>)}
                    </select>
                  </label>
                  <label className="text-xs font-semibold text-slate-500">
                    Agrupar por
                    <div className="mt-1 flex items-center gap-1">
                      <input type="number" min={1} max={120} value={auto?.janelaAgregacaoMinutos||1}
                        disabled={!auto?.ativo}
                        onChange={e=>alterarGrupo(g.id,'janelaAgregacaoMinutos',Number(e.target.value)||1)}
                        className="w-16 rounded-lg border px-2 py-2 text-sm font-normal disabled:bg-slate-50"/>
                      <span className="text-[11px] text-slate-500">min</span>
                    </div>
                  </label>
                  {auto?.ativo===true&&<label className="flex min-h-11 items-center gap-2 text-xs font-semibold text-slate-700 md:col-span-4">
                    <input type="checkbox" checked={auto.separarConversa!==false}
                      onChange={e=>alterarGrupo(g.id,'separarConversa',e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300"/>
                    Conversa solta não vira card. Fica numa lista no quadro, onde dá para criar o card.
                  </label>}
                </div>

                <details className="border-t bg-slate-50/70">
                  <summary className="cursor-pointer px-4 py-3 text-xs font-bold text-slate-700">
                    Responsável e permissões deste grupo
                  </summary>
                  <div className="divide-y border-t bg-white">
                    {usuarios.filter(u=>u.role!=='master').map(u=>{
                      const pg=permissaoDoGrupo(g.id,u.id)
                      const grupoConfigurado=gruposPermissoes.some(p=>p.grupo_id===g.id)
                      const nivel=(pg?.nivel||(grupoConfigurado?'sem_acesso':'herdar')) as 'herdar'|'sem_acesso'|'acompanhar'|'atender'|'gerenciar'
                      return <div key={u.id} className="grid gap-3 px-4 py-3 md:grid-cols-[minmax(130px,1fr)_210px_170px] md:items-center">
                        <div>
                          <b className="block text-sm text-slate-800">{u.nome}</b>
                          <span className="text-[10px] text-slate-400">
                            {pg?.responsavel_principal?'Responsável principal do grupo':'Permissão específica do grupo'}
                          </span>
                        </div>
                        <select value={nivel}
                          onChange={e=>void salvarPermissaoGrupo(g.id,u.id,e.target.value as any,false)}
                          className="rounded-lg border bg-white px-2 py-2 text-xs font-semibold text-slate-700">
                          {!gruposPermissoes.some(p=>p.grupo_id===g.id)&&(
                            <option value="herdar">Ainda segue acesso do número</option>
                          )}
                          <option value="sem_acesso">Não pode ver este grupo</option>
                          <option value="acompanhar">Só acompanhar</option>
                          <option value="atender">Pode atender</option>
                          <option value="gerenciar">Pode gerenciar</option>
                        </select>
                        <button type="button"
                          disabled={nivel==='sem_acesso'||nivel==='acompanhar'||nivel==='herdar'}
                          onClick={()=>void salvarPermissaoGrupo(g.id,u.id,nivel==='gerenciar'?'gerenciar':'atender',true)}
                          className={`rounded-lg border px-3 py-2 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-35 ${pg?.responsavel_principal?'border-emerald-300 bg-emerald-50 text-emerald-800':'bg-white text-slate-600'}`}>
                          {pg?.responsavel_principal?'✓ Responsável principal':'Definir responsável'}
                        </button>
                      </div>
                    })}
                  </div>
                  <div className="border-t bg-blue-50 px-4 py-3 text-[11px] leading-relaxed text-blue-800">
                    Ao configurar o primeiro usuário, este grupo fica <b>restrito somente às pessoas liberadas aqui</b> (o Master continua com acesso total).
                    <span className="mt-1 block"><b>Só acompanhar:</b> lê a conversa sem responder ou alterar. <b>Pode atender:</b> responde, reage e finaliza quando assumir. <b>Pode gerenciar:</b> também transfere atendimentos.</span>
                  </div>
                </details>
              </div>
            })}
          </div>
          <p className="mt-3 rounded-xl bg-blue-50 p-3 text-xs leading-relaxed text-blue-800">
            O Atlas junta texto, foto, áudio e documento do mesmo pedido e só cria um card em Fazer orçamento depois do período sem novas mensagens. Cada nova mensagem reinicia a contagem; a palavra “pronto” fecha o pacote imediatamente. A IA tenta identificar o cliente e o que precisa ser orçado sem confundir o remetente do grupo com o cliente.
          </p>
        </section>

        <section>
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="font-bold text-slate-900">Regras automaticas</h2>
              <p className="text-xs text-slate-500">A menor prioridade numerica e analisada primeiro.</p>
            </div>
            <button onClick={adicionar} className="inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold">
              <Plus size={15}/> Nova regra
            </button>
          </div>
          <div className="space-y-3">
            {regras.length===0&&<div className="rounded-xl border border-dashed p-8 text-center text-sm text-slate-400">Nenhuma regra cadastrada.</div>}
            {regras.map((r,i)=><div key={i} className="grid gap-3 rounded-2xl border p-4 md:grid-cols-[90px_1fr_1.3fr_1fr_1fr_44px]">
              <label className="text-xs font-semibold text-slate-500">Prioridade
                <input type="number" value={r.prioridade} onChange={e=>alterar(i,'prioridade',Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border px-2 py-2 text-sm font-normal text-slate-900"/>
              </label>
              <label className="text-xs font-semibold text-slate-500">Nome
                <input value={r.nome} onChange={e=>alterar(i,'nome',e.target.value)}
                  className="mt-1 w-full rounded-lg border px-2 py-2 text-sm font-normal text-slate-900"/>
              </label>
              <label className="text-xs font-semibold text-slate-500">Palavras-chave
                <input value={r.palavrasChave} onChange={e=>alterar(i,'palavrasChave',e.target.value)}
                  placeholder="orcamento, preco, projeto" className="mt-1 w-full rounded-lg border px-2 py-2 text-sm font-normal text-slate-900"/>
              </label>
              <label className="text-xs font-semibold text-slate-500">Setor
                <input value={r.setor} onChange={e=>alterar(i,'setor',e.target.value)}
                  className="mt-1 w-full rounded-lg border px-2 py-2 text-sm font-normal text-slate-900"/>
              </label>
              <label className="text-xs font-semibold text-slate-500">Direcionar para
                <select value={r.usuarioId} onChange={e=>alterar(i,'usuarioId',e.target.value)}
                  className="mt-1 w-full rounded-lg border bg-white px-2 py-2 text-sm font-normal text-slate-900">
                  <option value="">Somente setor/fila</option>
                  {usuarios.map(u=><option key={u.id} value={u.id}>{u.nome}</option>)}
                </select>
              </label>
              <button onClick={()=>setRegras(rs=>rs.filter((_,x)=>x!==i))}
                className="self-end rounded-lg p-2 text-red-600 hover:bg-red-50" title="Excluir regra">
                <Trash2 size={17}/>
              </button>
            </div>)}
          </div>
        </section>
        <section className="rounded-2xl bg-slate-50 p-4 text-sm text-slate-600">
          <b className="text-slate-800">Como funciona:</b> quando o cliente envia uma mensagem,
          o Atlas compara o texto com as palavras-chave na ordem de prioridade. A primeira regra
          compativel define o setor e, se configurado, o usuario responsavel. Conversas recorrentes
          continuam com o atendente que ja estava responsavel.
        </section>
      </div>
    </div>
  </main>
}
