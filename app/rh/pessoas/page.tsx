'use client'
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Loader2, Plus, RefreshCw, UsersRound, X } from 'lucide-react'
import { tokenAtual } from '@/lib/auth'
import { correspondeBuscaAtlas } from '@/lib/buscaAtlas'
import { formatarTextoMonetarioBR, lerMoedaDigitada } from '@/lib/rhMoeda'
import { hojeBrasil, jornadaNaData, rotuloHorario, type Jornada, type Turno } from '@/lib/rhJornada'
import { ficaramParaTras, inicioSugerido, pendenciasPessoa, type ItemPendente } from '@/lib/rhPendencias'
import FeriasFolgas from '@/components/rh/FeriasFolgas'
import { atualOuProximo, textoPeriodo, TIPOS_AFASTAMENTO, type Afastamento } from '@/lib/rhAfastamento'
import Desligamento from '@/components/rh/Desligamento'
import LoginsSemRH, { type LoginSemRH } from '@/components/rh/LoginsSemRH'
import CamposEndereco from '@/components/rh/CamposEndereco'
import ComissaoVendedor from '@/components/rh/ComissaoVendedor'
import AlertaHorarios from '@/components/rh/AlertaHorarios'
import AvisoPendencias from '@/components/rh/AvisoPendencias'
import PainelColaborador from '@/components/rh/PainelColaborador'
import TurnosRH from '@/components/rh/TurnosRH'
import { apiRH, dataBR } from '@/components/rh/apiRH'

type Tipo='funcionario'|'prestador'|'terceiro'|'fornecedor'
type Pessoa={id:string;nome:string;tipo:Tipo;cpf_cnpj:string|null;telefone:string|null;email:string|null;endereco:string|null;cargo:string|null;setor:string|null;data_admissao:string|null;salario_base:number|null;cartao_alimentacao?:number|null;observacoes:string|null;ativo:boolean;usuario_id?:string|null;data_desligamento?:string|null;created_at?:string}
type FormPessoa={nome:string;tipo:Tipo;cpf_cnpj:string;telefone:string;email:string;endereco:string;cargo:string;setor:string;data_admissao:string;salario_base:string;cartao_alimentacao:string;observacoes:string;ativo:boolean;usuario_id?:string}
const vazio=():FormPessoa=>({nome:'',tipo:'funcionario',cpf_cnpj:'',telefone:'',email:'',endereco:'',cargo:'',setor:'',data_admissao:'',salario_base:'',cartao_alimentacao:'',observacoes:'',ativo:true})
const tipos:Record<Tipo,string>={funcionario:'Funcionário',prestador:'Prestador de serviço',terceiro:'Terceiro, sem vínculo',fornecedor:'Fornecedor'}
const campo='mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none'
export default function PessoasRH(){
 const[pessoas,setPessoas]=useState<Pessoa[]>([])
 const [podeEditar,setPodeEditar]=useState(false),[podeAcessos,setPodeAcessos]=useState(false)
 const[carregando,setCarregando]=useState(true),[salvando,setSalvando]=useState(false)
 const[erro,setErro]=useState(''),[aviso,setAviso]=useState('')
 const[busca,setBusca]=useState(''),[filtro,setFiltro]=useState<Tipo|'todos'>('todos'),[inativos,setInativos]=useState(false)
 const[aberto,setAberto]=useState(false),[editando,setEditando]=useState('')
 const[form,setForm]=useState<FormPessoa>(vazio)
 const[turnos,setTurnos]=useState<Turno[]>([]),[jornadas,setJornadas]=useState<Jornada[]>([]),[erroHorarios,setErroHorarios]=useState('')
 const[painel,setPainel]=useState<Pessoa|null>(null),[verTurnos,setVerTurnos]=useState(false),[definirHorario,setDefinirHorario]=useState(false),[verFerias,setVerFerias]=useState(false),[afastamentos,setAfastamentos]=useState<Afastamento[]|null>(null),[logins,setLogins]=useState<LoginSemRH[]>([])
 const[soPendentes,setSoPendentes]=useState(false),[horariosProntos,setHorariosProntos]=useState(false),[contratos,setContratos]=useState<string[]|null>(null)
 const mudar=(campo:keyof FormPessoa,valor:string|boolean)=>setForm(p=>({...p,[campo]:valor}))
 async function carregar(){
  setCarregando(true);setErro('')
  try{
   const t=await tokenAtual()
   if(!t)throw new Error('Sessão expirada. Faça login novamente.')
   const r=await fetch('/api/rh/pessoas',{headers:{Authorization:'Bearer '+t},cache:'no-store'})
   const j=await r.json()
   if(!r.ok)throw new Error(j.error||'Não foi possível consultar RH.')
   setPessoas(j.pessoas||[]);setPodeEditar(j.podeEditar===true);setPodeAcessos(j.podeAcessos===true)
   if(j.podeEditar===true)try{setLogins((await apiRH<{logins:LoginSemRH[]}>('logins')).logins)}catch{setLogins([])}
  }catch(e){setErro(e instanceof Error?e.message:'Falha ao consultar RH.')}
  finally{setCarregando(false)}
 }
 // Separado do cadastro: se os horários falharem, a lista de pessoas continua funcionando.
 async function carregarHorarios(){
  try{
   const [t,j]=await Promise.all([apiRH<{turnos:Turno[]}>('turnos'),apiRH<{jornadas:Jornada[]}>('jornadas')])
   setTurnos(t.turnos);setJornadas(j.jornadas);setErroHorarios('');setHorariosProntos(true)
  }catch{setHorariosProntos(false);setErroHorarios('Não foi possível carregar os horários. O cadastro de pessoas continua funcionando.')}
  try{setAfastamentos((await apiRH<{afastamentos:Afastamento[]}>('afastamentos')).afastamentos)}catch{setAfastamentos(null)}
  try{setContratos((await apiRH<{pessoas:string[]}>('documentos?contratos=1')).pessoas)}catch{setContratos(null)}
 }
 const horarioDe=(id:string)=>{const j=jornadaNaData(jornadas.filter(x=>x.rh_pessoa_id===id),hojeBrasil());if(j)return rotuloHorario(j);const f=jornadas.filter(x=>x.rh_pessoa_id===id).sort((a,b)=>a.vigente_desde.localeCompare(b.vigente_desde))[0];return f?`A partir de ${dataBR(f.vigente_desde)}: ${rotuloHorario(f)}`:'Não definido'}
 useEffect(()=>{void carregar();void carregarHorarios()},[])
 function iniciar(p?:Pessoa,l?:LoginSemRH){
  setErro('');setAviso('');setEditando(p?.id||'')
  setForm(p?{nome:p.nome,tipo:p.tipo,cpf_cnpj:p.cpf_cnpj||'',telefone:p.telefone||'',email:p.email||'',endereco:p.endereco||'',cargo:p.cargo||'',setor:p.setor||'',data_admissao:p.data_admissao||'',salario_base:p.salario_base==null?'':String(p.salario_base),cartao_alimentacao:p.cartao_alimentacao==null?'':String(p.cartao_alimentacao),observacoes:p.observacoes||'',ativo:p.ativo}:l?{...vazio(),nome:l.nome,cargo:l.cargo||'',email:l.email||'',usuario_id:l.id}:vazio())
  setAberto(true)
 }
 // Horário que ainda vai começar também conta como definido.
 const pendencias=useMemo(()=>{
  const h=horariosProntos?new Set(jornadas.map(j=>j.rh_pessoa_id)):null,c=contratos?new Set(contratos):null
  return new Map<string,ItemPendente[]>(pessoas.map(p=>[p.id,pendenciasPessoa(p,h,c)]))
 },[pessoas,jornadas,horariosProntos,contratos])
 const paradoDe=(id:string)=>{const a=atualOuProximo((afastamentos||[]).filter(x=>x.rh_pessoa_id===id),hojeBrasil());return a?<p className="mt-1 font-semibold text-violet-900">{TIPOS_AFASTAMENTO[a.tipo]}: {textoPeriodo(a)}</p>:null}
 const abrirPainel=(p:Pessoa,horario=false)=>{setDefinirHorario(horario);setPainel(p)}
 const paraTras=useMemo(()=>horariosProntos?ficaramParaTras(pessoas,jornadas):null,[pessoas,jornadas,horariosProntos])
 const pendentesDe=(id:string)=>pendencias.get(id)||[]
 const totalPendentes=useMemo(()=>[...pendencias.values()].filter(x=>x.length).length,[pendencias])
 const faltaNoForm=editando?pendentesDe(editando):[]
 const falta=(chave:string)=>faltaNoForm.some(x=>x.chave===chave)&&!String(form[chave as keyof FormPessoa]).trim()?<span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold text-amber-900">Pendente</span>:null
 const filtradas=useMemo(()=>pessoas.filter(p=>(inativos||p.ativo)&&(!soPendentes||(pendencias.get(p.id)||[]).length>0)&&(filtro==='todos'||p.tipo===filtro)&&correspondeBuscaAtlas(busca,p.nome,p.cpf_cnpj,p.cargo,p.setor,p.telefone,p.email)),[pessoas,inativos,filtro,busca,soPendentes,pendencias])
 const totais=useMemo(()=>({ativos:pessoas.filter(p=>p.ativo).length,funcionarios:pessoas.filter(p=>p.ativo&&p.tipo==='funcionario').length,prestadores:pessoas.filter(p=>p.ativo&&p.tipo==='prestador').length}),[pessoas])
 async function salvar(e:React.FormEvent){
  e.preventDefault();setErro('')
  if(form.nome.trim().length<3){setErro('Informe o nome completo ou razão social.');return}
  setSalvando(true)
  try{
   const t=await tokenAtual();if(!t)throw new Error('Sessão expirada.')
   const r=await fetch('/api/rh/pessoas',{method:editando?'PATCH':'POST',headers:{Authorization:'Bearer '+t,'Content-Type':'application/json'},body:JSON.stringify({...form,id:editando||undefined,salario_base:form.salario_base===''?null:Number(form.salario_base),cartao_alimentacao:form.cartao_alimentacao===''?null:Number(form.cartao_alimentacao)})})
   const j=await r.json();if(!r.ok)throw new Error(j.error||'Não foi possível salvar.')
   setAberto(false);setAviso('Cadastro salvo com sucesso.');await carregar()
   // Funcionário novo segue direto para o horário dele.
   if(!editando&&j.pessoa?.id&&j.pessoa.tipo==='funcionario'&&j.pessoa.ativo)abrirPainel(j.pessoa,true)
  }catch(e){setErro(e instanceof Error?e.message:'Erro ao salvar cadastro.')}
  finally{setSalvando(false)}
 }
 return <main className="min-h-screen bg-slate-50 p-4 sm:p-6"><div className="mx-auto max-w-6xl space-y-5">
  <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-slate-500">Recursos Humanos</p><h1 className="mt-1 text-2xl font-bold text-slate-900">Cadastro de pessoas</h1><p className="mt-1 text-sm text-slate-600">Funcionários, prestadores, terceiros e fornecedores{podeAcessos?', com os acessos de cada um':''}.</p></div>
   <div className="flex flex-wrap gap-2"><Link href="/rh/holerites" className="inline-flex items-center rounded-xl border bg-white px-4 py-2.5 text-sm font-bold">Gerar holerite</Link><button onClick={()=>setVerTurnos(true)} className="rounded-xl border bg-white px-4 py-2.5 text-sm font-bold">Turnos</button>{afastamentos&&<button onClick={()=>setVerFerias(true)} className="rounded-xl border bg-white px-4 py-2.5 text-sm font-bold">Férias e folgas</button>}<button onClick={()=>{void carregar();void carregarHorarios()}} title="Atualizar" className="rounded-xl border bg-white p-2.5"><RefreshCw size={18}/></button>{podeEditar&&<button onClick={()=>iniciar()} className="inline-flex items-center gap-2 rounded-xl bg-blue-900 px-4 py-2.5 text-sm font-bold text-white"><Plus size={16}/>Novo cadastro</button>}</div>
  </header>
  <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{[['Ativos',totais.ativos],['Funcionários',totais.funcionarios],['Prestadores',totais.prestadores]].map(([rotulo,valor])=><div key={rotulo} className="rounded-xl border bg-white p-4"><p className="text-xs text-slate-500">{rotulo}</p><p className="text-2xl font-bold text-slate-900">{valor}</p></div>)}<button type="button" aria-pressed={soPendentes} onClick={()=>setSoPendentes(v=>!v)} className={'rounded-xl border p-4 text-left '+(soPendentes?'border-amber-500 bg-amber-100':'bg-white')}><p className="text-xs text-slate-600">Pendentes</p><p className="text-2xl font-bold text-amber-600">{carregando?'—':totalPendentes}</p></button></div>
  <div className="rounded-xl border bg-white p-4"><div className="flex flex-wrap items-end gap-3"><label className="min-w-48 flex-1 text-xs font-semibold text-slate-600">Pesquisar<input value={busca} onChange={e=>setBusca(e.target.value)} placeholder="Nome, CPF/CNPJ, cargo ou setor" className={campo}/></label><label className="text-xs font-semibold text-slate-600">Tipo<select value={filtro} onChange={e=>setFiltro(e.target.value as Tipo|'todos')} className={campo}><option value="todos">Todos os tipos</option>{Object.entries(tipos).map(([id,nome])=><option key={id} value={id}>{nome}</option>)}</select></label><label className="flex items-center gap-2 pb-2 text-xs"><input type="checkbox" checked={inativos} onChange={e=>setInativos(e.target.checked)}/>Mostrar inativos</label><label className="flex items-center gap-2 pb-2 text-xs"><input type="checkbox" checked={soPendentes} onChange={e=>setSoPendentes(e.target.checked)}/>Só pendentes</label></div></div>
  {aviso&&<p role="status" className="rounded-xl bg-blue-50 p-3 text-sm text-blue-800">{aviso}</p>}
  {erro&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{erro}</p>}
  {erroHorarios&&<p role="status" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{erroHorarios}</p>}
  {logins.length>0&&<LoginsSemRH logins={logins} pessoas={pessoas.filter(p=>p.ativo&&!p.usuario_id&&p.tipo!=='fornecedor')} cadastrar={l=>iniciar(undefined,l)} aoMudar={carregar}/>}
  {paraTras&&!carregando&&<AlertaHorarios data={paraTras.data} podeEditar={podeEditar} aoMudar={carregarHorarios} alterar={id=>{const p=pessoas.find(x=>x.id===id);if(p)abrirPainel(p,true)}} pessoas={paraTras.ids.map(id=>({id,nome:pessoas.find(p=>p.id===id)?.nome||'',horario:horarioDe(id)}))}/>}
  {carregando?<p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="animate-spin" size={17}/>Carregando RH...</p>:<div className="overflow-x-auto rounded-xl border bg-white"><table className="min-w-full text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-600"><tr><th className="p-3">Nome</th><th className="p-3">Vínculo</th><th className="p-3">Cargo / setor</th><th className="p-3">Horário</th><th className="p-3">Contato</th><th className="p-3">Situação</th><th className="p-3 text-right">Ação</th></tr></thead><tbody>{filtradas.map(p=><tr key={p.id} className="border-t"><td className="min-w-44 p-3 font-semibold">{p.nome}<div className="text-xs font-normal text-slate-500">{p.cpf_cnpj||'Documento não informado'}</div>{pendentesDe(p.id).length>0&&<button type="button" onClick={()=>abrirPainel(p)} className="mt-1 max-w-56 rounded-lg bg-amber-100 px-2 py-1 text-left text-xs font-semibold text-amber-900">Falta: {pendentesDe(p.id).map(x=>x.rotulo).join(', ')}</button>}</td><td className="p-3">{tipos[p.tipo]}</td><td className="p-3">{[p.cargo,p.setor].filter(Boolean).join(' · ')||'—'}</td><td className="p-3 text-xs">{p.tipo==='funcionario'&&!erroHorarios?horarioDe(p.id):'—'}{paradoDe(p.id)}</td><td className="p-3">{p.telefone||p.email||'—'}</td><td className="p-3">{p.ativo?'Ativo':p.data_desligamento?'Saiu em '+dataBR(p.data_desligamento):'Inativo'}</td><td className="p-3 text-right"><div className="flex min-w-60 flex-wrap justify-end gap-2"><button onClick={()=>abrirPainel(p)} className="rounded-lg border px-3 py-1.5 text-xs font-bold">{(p.tipo==='funcionario'?podeAcessos?'Horário, contrato e acessos':'Horário e contrato':podeAcessos&&p.tipo!=='fornecedor'?'Documentos e acessos':'Documentos')}</button>{podeEditar?<button onClick={()=>iniciar(p)} className="rounded-lg border px-3 py-1.5 text-xs font-bold">Editar</button>:<span className="text-xs text-slate-500">Consulta</span>}</div></td></tr>)}</tbody></table>{!filtradas.length&&<p className="p-8 text-center text-sm text-slate-500">Nenhum cadastro encontrado.</p>}</div>}
  <p className="text-xs text-slate-500">Dados de salário e admissão ficam restritos ao RH/Master. Para criar títulos, use <Link className="font-semibold text-blue-700 underline" href="/financeiro/contas-pagar">Contas a Pagar</Link> ou <Link className="font-semibold text-blue-700 underline" href="/financeiro/contas-receber">Contas a Receber</Link>.</p>
  {painel&&<PainelColaborador key={painel.id} definirHorario={definirHorario} dataMudanca={paraTras?.ids.includes(painel.id)?paraTras.data:''} pessoa={painel} acessos={podeAcessos} turnos={turnos} podeEditar={podeEditar} aoMudar={carregarHorarios} pendencias={pendentesDe(painel.id)} inicioSugerido={inicioSugerido(jornadas,hojeBrasil())} aoCompletarCadastro={()=>{const p=pessoas.find(x=>x.id===painel.id);setPainel(null);if(p&&!aberto)iniciar(p)}} fechar={()=>setPainel(null)}/>}
  {verFerias&&afastamentos&&<FeriasFolgas funcionarios={pessoas.filter(p=>p.ativo&&p.tipo==='funcionario')} nomes={new Map(pessoas.map(p=>[p.id,p.nome]))} afastamentos={afastamentos} podeEditar={podeEditar} aoMudar={carregarHorarios} fechar={()=>setVerFerias(false)}/>}
  {verTurnos&&<TurnosRH funcionarios={pessoas.filter(p=>p.ativo&&p.tipo==='funcionario')} jornadas={jornadas} inicioSugerido={inicioSugerido(jornadas,hojeBrasil())} turnos={turnos} podeEditar={podeEditar} aoMudar={carregarHorarios} fechar={()=>setVerTurnos(false)}/>}
  {podeEditar&&aberto&&<div role="dialog" aria-modal="true" aria-label="Cadastro de pessoa" className="fixed inset-0 z-[70] overflow-y-auto bg-slate-950/60 p-3 sm:p-8"><section className="mx-auto max-w-3xl rounded-2xl border bg-white p-5 shadow-xl"><header className="mb-4 flex items-center justify-between"><h2 className="text-xl font-bold">{editando?'Editar cadastro':'Cadastrar pessoa'}</h2><button onClick={()=>setAberto(false)} title="Fechar" className="rounded-lg border p-2"><X size={18}/></button></header>{faltaNoForm.length>0?<div className="mb-4"><AvisoPendencias itens={faltaNoForm}>{faltaNoForm.some(x=>x.onde!=='cadastro')&&<p className="text-xs">Horário e contrato ficam no primeiro botão da pessoa, na lista.</p>}</AvisoPendencias></div>:!editando&&<p className="mb-4 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">Só o nome e o vínculo são obrigatórios. Se for funcionário, o que ficar em branco aparece como pendente.</p>}<form onSubmit={salvar} className="grid gap-3 sm:grid-cols-2">
   <label className="text-xs font-semibold">Nome completo / razão social *<input required minLength={3} value={form.nome} onChange={e=>mudar('nome',e.target.value)} className={campo}/></label>
   <label className="text-xs font-semibold">Tipo de vínculo *<select value={form.tipo} onChange={e=>mudar('tipo',e.target.value)} className={campo}>{Object.entries(tipos).map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>
   <label className="text-xs font-semibold">CPF/CNPJ (opcional){falta('cpf_cnpj')}<input value={form.cpf_cnpj} onChange={e=>mudar('cpf_cnpj',e.target.value)} className={campo}/></label>
   <label className="text-xs font-semibold">Telefone{falta('telefone')}<input value={form.telefone} onChange={e=>mudar('telefone',e.target.value)} className={campo}/></label>
   <label className="text-xs font-semibold sm:col-span-2">E-mail<input type="email" value={form.email} onChange={e=>mudar('email',e.target.value)} className={campo}/></label>
   <CamposEndereco key={editando||'novo'} inicial={form.endereco} aoMudar={t=>mudar('endereco',t)} aviso={falta('endereco')}/>
   <label className="text-xs font-semibold">Cargo / função{falta('cargo')}<input value={form.cargo} onChange={e=>mudar('cargo',e.target.value)} className={campo}/></label>
   <label className="text-xs font-semibold">Setor{falta('setor')}<input value={form.setor} onChange={e=>mudar('setor',e.target.value)} className={campo}/></label>
   <label className="text-xs font-semibold">Data de admissão (se aplicável){falta('data_admissao')}<input type="date" value={form.data_admissao} onChange={e=>mudar('data_admissao',e.target.value)} className={campo}/></label>
   <label className="text-xs font-semibold">Salário base em R$ (se aplicável){falta('salario_base')}<input type="text" inputMode="decimal" aria-label="Salário base em reais" placeholder="0,00" value={formatarTextoMonetarioBR(form.salario_base)} onChange={e=>mudar('salario_base',e.target.value?String(lerMoedaDigitada(e.target.value)):'')} className={campo}/></label>
   <label className="text-xs font-semibold">Cartão alimentação em R$ por mês (se houver)<input type="text" inputMode="decimal" placeholder="0,00" value={formatarTextoMonetarioBR(form.cartao_alimentacao)} onChange={e=>mudar('cartao_alimentacao',e.target.value?String(lerMoedaDigitada(e.target.value)):'')} className={campo}/></label>
   <label className="text-xs font-semibold sm:col-span-2">Observações<textarea rows={3} value={form.observacoes} onChange={e=>mudar('observacoes',e.target.value)} className={campo}/></label>
   <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={form.ativo} onChange={e=>mudar('ativo',e.target.checked)}/>Cadastro ativo</label>
   {editando&&<div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3 sm:col-span-2"><p className="text-sm">Contrato, RG, CPF, comprovantes e outros arquivos</p><button type="button" onClick={()=>{const p=pessoas.find(x=>x.id===editando);if(p)abrirPainel(p)}} className="rounded-lg border px-4 py-2 text-sm font-bold">Enviar documentos</button></div>}
   {editando&&form.ativo&&form.tipo==='funcionario'&&<div className="sm:col-span-2"><ComissaoVendedor key={editando} pessoaId={editando}/></div>}
   {editando&&form.ativo&&<div className="sm:col-span-2"><Desligamento pessoa={{id:editando,nome:form.nome}} aoSalvar={async t=>{setAberto(false);setAviso(t);await carregar();await carregarHorarios()}}/></div>}
   <div className="sm:col-span-2 flex justify-end gap-2"><button type="button" onClick={()=>setAberto(false)} className="rounded-lg border px-4 py-2 text-sm">Cancelar</button><button disabled={salvando} className="rounded-lg bg-blue-900 px-5 py-2 text-sm font-bold text-white">{salvando?'Salvando...':'Salvar cadastro'}</button></div>
  </form></section></div>}
 </div></main>
}
