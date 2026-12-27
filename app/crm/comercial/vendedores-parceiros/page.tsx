'use client'
import {useState,useEffect} from 'react'
import Link from 'next/link'
import {tokenAtual} from '@/lib/auth'
import {categoriasParceiro} from '@/lib/cadastroBeneficiarios'
import RtParceiros from '@/components/comissoes/RtParceiros'
import {percentualPontosBase} from '@/lib/simulacaoComissoes'
type Pessoa={id:string;nome:string;cargo?:string;tipo?:string;categoria?:string;ativo?:boolean;telefone?:string;nascimento?:string;pix_tipo?:string}
type Regra={id:string;beneficiario_id:string;inicio:string;percentual_bps:number;gatilho:string;dia_referencia:number|null;meta_economica_centavos:number|null;premio_centavos:number|null;estado:string}
type Dados={usuarios:Pessoa[];rh:Pessoa[];beneficiarios:Pessoa[];regras:Regra[];preview:boolean;pixDisponivel:boolean}
const moeda=(n:number)=>n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'})
const centavos=(s:string)=>{const v=s.trim().replace(',','.');return /^\d{1,9}(?:\.\d{1,2})?$/.test(v)?Math.round(Number(v)*100):NaN}
export default function VendedoresParceiros(){
 const [d,setD]=useState<Dados|null>(null),[erro,setErro]=useState(''),[ok,setOk]=useState(''),[busy,setBusy]=useState(false)
 const [tipo,setTipo]=useState('vendedor'),[usuarioId,setUsuario]=useState(''),[rhId,setRh]=useState(''),[nome,setNome]=useState(''),[categoria,setCategoria]=useState('outro'),[confere,setConfere]=useState(false)
 const [telefone,setTelefone]=useState(''),[nascimento,setNascimento]=useState(''),[pixTipo,setPixTipo]=useState(''),[pix,setPix]=useState('')
 const [busca,setBusca]=useState(''),[beneficiarioId,setBeneficiario]=useState(''),[inicio,setInicio]=useState('2027-01-01'),[percentual,setPercentual]=useState('0,5'),[gatilho,setGatilho]=useState('recebimento'),[dia,setDia]=useState('13'),[meta,setMeta]=useState('50000'),[premio,setPremio]=useState('200')
 const selecionado=d?.beneficiarios.find(p=>p.id===beneficiarioId)
 async function carregar(){setBusy(true);setErro('');try{const token=await tokenAtual();if(!token)throw Error('Sessão inválida.');const r=await fetch('/api/comercial/beneficiarios',{headers:{Authorization:'Bearer '+token},cache:'no-store'});const v=await r.json();if(!r.ok)throw Error(v.error);setD(v)}catch(e){setD(null);setErro(e instanceof Error?e.message:'Consulta indisponível.')}finally{setBusy(false)}}
 useEffect(()=>{void carregar()},[])
 async function enviar(body:object){if(busy||!d||d.preview)return;setBusy(true);setErro('');setOk('');try{const token=await tokenAtual();if(!token)throw Error('Sessão inválida.');const r=await fetch('/api/comercial/beneficiarios',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});const v=await r.json();if(!r.ok)throw Error(v.error);setOk('Registro incluído. Nenhuma comissão ativada.');setConfere(false);setNome('');setTelefone('');setNascimento('');setPixTipo('');setPix('');setUsuario('');setRh('');await carregar()}catch(e){setErro(e instanceof Error?e.message:'Falha ao salvar.')}finally{setBusy(false)}}
 const campo='block w-full rounded border p-2 text-sm'
 return <main className="mx-auto max-w-6xl space-y-4 p-4">
 <Link href="/crm/comercial" className="text-sm text-blue-700">Voltar ao comercial</Link>
 <h1 className="text-xl font-bold">Vendedores e parceiros</h1>
 <p className="rounded border border-amber-200 bg-amber-50 p-3 text-sm">A comissão do vendedor é definida no RH, no cadastro dele. A do parceiro é definida aqui, em Comissão do parceiro. As propostas mais abaixo continuam só como rascunho e não geram pagamento. Pagamento dos empregados e premiação dependem de validação do RH/contador. O código de ética do CAU manda o arquiteto recusar comissão de fornecedor: confira com o advogado antes de definir o percentual dele.</p>
 {erro&&<p role="alert" className="text-sm text-red-700">{erro}</p>}{ok&&<p role="status" className="text-sm text-green-700">{ok}</p>}
 {!d&&<button disabled={busy} onClick={()=>void carregar()} className="rounded border p-2">{busy?'Consultando…':'Consultar cadastro'}</button>}
 {d&&<><p className="text-xs text-slate-600">{d.preview?'Prévia somente leitura.':'Cadastros vinculados por ID, sem associar nomes automaticamente.'}</p>
 <form className="space-y-3 rounded-xl border p-4" onSubmit={e=>{e.preventDefault();if(tipo==='vendedor'&&!confere)return;void enviar({acao:'beneficiario',tipo,usuarioId,rhId,nome,categoria,confere,telefone,nascimento,pixTipo:d.pixDisponivel?pixTipo:'',pix:d.pixDisponivel?pix:''})}}>
 <h2 className="font-bold">Novo beneficiário</h2>
 <label className="block text-sm">Tipo<select className={campo} value={tipo} onChange={e=>{setTipo(e.target.value);setConfere(false)}}><option value="vendedor">Vendedor funcionário</option><option value="parceiro">Parceiro externo</option></select></label>
 {tipo==='vendedor'?<><label className="block text-sm">Usuário Atlas<select required className={campo} value={usuarioId} onChange={e=>{setUsuario(e.target.value);setConfere(false)}}><option value="">Selecionar usuário</option>{d.usuarios.map(p=><option key={p.id} value={p.id}>{p.nome} · {p.cargo||'Cargo não informado'}</option>)}</select></label>
 <label className="block text-sm">Funcionário RH<select required className={campo} value={rhId} onChange={e=>{setRh(e.target.value);setConfere(false)}}><option value="">Selecionar funcionário</option>{d.rh.map(p=><option key={p.id} value={p.id}>{p.nome} · {p.cargo||'Cargo não informado'}</option>)}</select></label>
 <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confere} onChange={e=>setConfere(e.target.checked)}/>Confirmo que o usuário e o cadastro RH representam a mesma pessoa.</label></>:<>
 <label className="block text-sm">Nome completo<input required maxLength={160} className={campo} value={nome} onChange={e=>setNome(e.target.value)}/></label>
 <label className="block text-sm">Categoria<select className={campo} value={categoria} onChange={e=>setCategoria(e.target.value)}>{categoriasParceiro.map(c=><option key={c} value={c}>{c}</option>)}</select></label>
 <label className="block text-sm">Telefone (opcional)<input type="tel" maxLength={30} className={campo} value={telefone} onChange={e=>setTelefone(e.target.value)}/></label>
 <label className="block text-sm">Nascimento (opcional)<input type="date" min="1900-01-01" className={campo} value={nascimento} onChange={e=>setNascimento(e.target.value)}/></label>
 <label className="block text-sm">Tipo de chave Pix (opcional)<select disabled={!d.pixDisponivel} className={campo} value={pixTipo} onChange={e=>{setPixTipo(e.target.value);setPix('')}}><option value="">Não informar</option><option value="cpf">CPF</option><option value="cnpj">CNPJ</option><option value="email">E-mail</option><option value="telefone">Telefone (+55)</option><option value="aleatoria">Chave aleatória</option></select></label>
 {!d.pixDisponivel&&<p className="text-xs text-amber-800">Cadastro de Pix aguardando configuração da proteção. Cadastre o parceiro sem Pix.</p>}
 {d.pixDisponivel&&pixTipo&&<label className="block text-sm">Chave Pix (somente cadastro, sem pagamento)<input required autoComplete="off" maxLength={140} className={campo} value={pix} onChange={e=>setPix(e.target.value)}/></label>}</>}
 <button disabled={busy||d.preview||(tipo==='vendedor'&&(!usuarioId||!rhId||!confere))||(tipo==='parceiro'&&!nome.trim())} className="rounded bg-blue-700 px-3 py-2 text-sm text-white disabled:opacity-50">Cadastrar</button></form>
 <section className="rounded-xl border p-4"><h2 className="font-bold">Beneficiários cadastrados</h2><input className={campo+' mt-2'} value={busca} onChange={e=>setBusca(e.target.value)} placeholder="Pesquisar nome ou categoria"/>
 <div className="mt-2 space-y-2">{d.beneficiarios.filter(p=>(p.nome+' '+p.categoria).toLowerCase().includes(busca.toLowerCase())).map(p=><div key={p.id} className="rounded border p-2 text-sm"><strong>{p.nome}</strong> · {p.categoria} · {p.ativo?'Ativo no cadastro':'Inativo'}{p.pix_tipo&&<span> · Pix cadastrado ({p.pix_tipo})</span>}</div>)}</div></section>
 <RtParceiros parceiros={d.beneficiarios.filter(p=>p.tipo==='parceiro'&&p.ativo)}/>
 <form className="space-y-3 rounded-xl border p-4" onSubmit={e=>{e.preventDefault();const bps=percentualPontosBase(percentual);if(bps===null){setErro('Percentual inválido.');return}void enviar({acao:'regra',beneficiarioId,inicio,bps,gatilho,diaReferencia:selecionado?.tipo==='vendedor'?Number(dia):null,metaCentavos:selecionado?.tipo==='vendedor'?centavos(meta):null,premioCentavos:selecionado?.tipo==='vendedor'?centavos(premio):null})}}>
 <h2 className="font-bold">Programar regra em rascunho</h2>
 <label className="block text-sm">Beneficiário<select required className={campo} value={beneficiarioId} onChange={e=>{setBeneficiario(e.target.value);const p=d.beneficiarios.find(x=>x.id===e.target.value);setPercentual(p?.tipo==='vendedor'?'0,5':'5')}}><option value="">Selecionar</option>{d.beneficiarios.filter(p=>p.ativo).map(p=><option key={p.id} value={p.id}>{p.nome} · {p.categoria}</option>)}</select></label>
 {selecionado&&<><div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm">Início da vigência<input required type="date" min="2027-01-01" className={campo} value={inicio} onChange={e=>setInicio(e.target.value)}/></label><label className="block text-sm">Percentual (%)<input required inputMode="decimal" className={campo} value={percentual} onChange={e=>setPercentual(e.target.value)}/></label>
 <label className="block text-sm">Condição proposta<select className={campo} value={gatilho} onChange={e=>setGatilho(e.target.value)}><option value="recebimento">No recebimento</option><option value="venda">Na venda</option></select></label>
 {selecionado.tipo==='vendedor'&&<><label className="block text-sm">Dia de referência (validar folha)<input type="number" min="1" max="28" required className={campo} value={dia} onChange={e=>setDia(e.target.value)}/></label><label className="block text-sm">Meta mensal linha econômica (R$)<input required inputMode="decimal" className={campo} value={meta} onChange={e=>setMeta(e.target.value)}/></label><label className="block text-sm">Premiação proposta (R$)<input required inputMode="decimal" className={campo} value={premio} onChange={e=>setPremio(e.target.value)}/></label></>}
 </div><button disabled={busy||d.preview} className="rounded bg-blue-700 px-3 py-2 text-sm text-white disabled:opacity-50">Guardar proposta</button></>}
 </form>
 <section className="rounded-xl border p-4"><h2 className="font-bold">Histórico de propostas</h2>{d.regras.map(r=><div key={r.id} className="mt-2 rounded border p-3 text-sm"><strong>{d.beneficiarios.find(p=>p.id===r.beneficiario_id)?.nome||'Beneficiário'}</strong> · {r.percentual_bps/100}% · {r.inicio} · {r.gatilho} · Rascunho{r.meta_economica_centavos!==null&&<p>Meta {moeda(r.meta_economica_centavos/100)} · prêmio {moeda((r.premio_centavos||0)/100)} · referência dia {r.dia_referencia}</p>}</div>)}</section>
 </>}
 </main>
}
