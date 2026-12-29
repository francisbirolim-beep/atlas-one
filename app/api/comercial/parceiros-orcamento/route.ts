import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenant, type UsuarioTenant } from '@/lib/tenantServer'
import { usuarioPodeAcaoServer } from '@/lib/acessoUsuarioServer'
import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { consolidarParceiros } from '@/lib/parceirosPedido'
import { completarCadastro, ligarAoCadastro, situacaoDosParceiros } from '@/lib/parceirosCadastroServer'
import { pixConfigurado } from '@/lib/comercialPixServer'
export const runtime='nodejs'
export const dynamic='force-dynamic'
const uuid=(s:unknown):s is string=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)
const resp=(body:unknown,status=200)=>NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
const editavel=(status:unknown,atual:unknown)=>atual===true&&['rascunho','enviado','aprovado'].includes(String(status))
async function permitido(u:UsuarioTenant,editar:boolean){
 const base={usuarioId:u.id,role:u.role,empresaId:u.empresa_id,setorId:'orcamentos'}
 return usuarioPodeAcaoServer({...base,acaoId:editar?'comercial.pedido_orcamento.editar':'comercial.pedido_orcamento.consultar',minimo:editar?'edicao':'consulta'})
}
async function ler(u:UsuarioTenant,id:string){
 const {data,error}=await db.from('orcamentos').select('id,status,revisao_atual,parceiros_obra').eq('empresa_id',u.empresa_id).eq('id',id).maybeSingle()
 if(error)throw error;return data
}
// Completa celular e Pix de um parceiro que já está neste orçamento.
async function completar(u:UsuarioTenant,b:any){
 if(!uuid(b.orcamentoId)||!uuid(b.beneficiarioId))return resp({error:'Dados inválidos'},400)
 const o=await ler(u,b.orcamentoId),lista=consolidarParceiros(o?.parceiros_obra)
 if(!o||!lista.some(p=>p.beneficiarioId===b.beneficiarioId))return resp({error:'Parceiro não encontrado neste orçamento.'},404)
 let r:Awaited<ReturnType<typeof completarCadastro>>
 try{r=await completarCadastro(u,b.beneficiarioId,b)}catch(e){if(e instanceof Error&&/^(Telefone|Chave Pix|Tipo de Pix|Formato|Informe|Parceiro|Pix)/.test(e.message))return resp({error:e.message},422);throw e}
 if(r.feito.length){const h=await db.from('historico').insert({orcamento_id:o.id,usuario_id:u.id,usuario_nome:u.nome||'Sistema',acao:'Completou cadastro de parceiro',detalhes:r.nome+': '+r.feito.join(' e ')});if(h.error)console.error('Histórico do parceiro',h.error)}
 return resp({parceiros:lista,situacao:await situacaoDosParceiros(u.empresa_id,lista)})
}
export async function GET(req:NextRequest){
 try{const u=await autenticarTenant(req);if(!u)return resp({error:'Sessão inválida'},401);if(!await permitido(u,false))return resp({error:'Acesso indisponível'},403)
 const id=req.nextUrl.searchParams.get('orcamentoId');if(!uuid(id))return resp({error:'Orçamento inválido'},400)
 const o=await ler(u,id);if(!o)return resp({error:'Orçamento não encontrado'},404)
 const lista=consolidarParceiros(o.parceiros_obra)
 return resp({parceiros:lista,situacao:await situacaoDosParceiros(u.empresa_id,lista),pixDisponivel:pixConfigurado(),editavel:editavel(o.status,o.revisao_atual)&&await permitido(u,true)})
 }catch{return resp({error:'Não foi possível consultar os parceiros.'},503)}
}
export async function POST(req:NextRequest){
 try{const u=await autenticarTenant(req);if(!u)return resp({error:'Sessão inválida'},401);if(!await permitido(u,true))return resp({error:'Acesso indisponível'},403)
 if(process.env.VERCEL_ENV==='preview')return resp({error:'Prévia somente para consulta de pedidos existentes.'},403)
 const b=await req.json().catch(()=>null)
 if(b?.acao==='completar')return await completar(u,b)
 const vincular=b?.acao==='vincular';if(vincular)b.parceiros=[]
 if(!uuid(b?.orcamentoId)||!Array.isArray(b?.parceiros)||b.parceiros.length>50)return resp({error:'Dados inválidos'},400)
 const novos=consolidarParceiros(b.parceiros);if(!novos.length&&!vincular)return resp({error:'Informe os parceiros'},400)
 const o=await ler(u,b.orcamentoId);if(!o)return resp({error:'Orçamento não encontrado'},404);if(!editavel(o.status,o.revisao_atual))return resp({error:'Orçamento encerrado ou revisão histórica.'},409)
 const venda=await db.from('vendas_obras').select('id').eq('empresa_id',u.empresa_id).eq('orcamento_id',o.id).limit(1);if(venda.error)throw venda.error;if(venda.data?.length)return resp({error:'Venda já confirmada.'},409)
 const ids=novos.flatMap(p=>p.beneficiarioId?[p.beneficiarioId]:[])
 if(ids.length){const r=await db.from('comercial_beneficiarios').select('id,nome,categoria').eq('empresa_id',u.empresa_id).eq('tipo','parceiro').eq('ativo',true).in('id',ids);if(r.error)throw r.error;const mapa=new Map((r.data||[]).map(p=>[p.id,p]));for(const p of novos){if(!p.beneficiarioId)continue;const cadastro=mapa.get(p.beneficiarioId);if(!cadastro||cadastro.nome!==p.nome)return resp({error:'Parceiro cadastrado inválido. Pesquise novamente.'},422)}}
 const parceiros=consolidarParceiros(await ligarAoCadastro(u,consolidarParceiros(o.parceiros_obra,novos)));if(parceiros.length>50)return resp({error:'Limite de 50 parceiros por orçamento.'},400)
 let q=db.from('orcamentos').update({parceiros_obra:parceiros}).eq('empresa_id',u.empresa_id).eq('id',o.id).eq('status',o.status).eq('revisao_atual',true)
 q=o.parceiros_obra===null?q.is('parceiros_obra',null):q.eq('parceiros_obra',JSON.stringify(o.parceiros_obra))
 const {data,error}=await q.select('id,parceiros_obra').maybeSingle();if(error)throw error;if(!data)return resp({error:'Orçamento alterado em outra sessão. Reabra e confira.'},409)
 const lista=consolidarParceiros(data.parceiros_obra);return resp({parceiros:lista,situacao:await situacaoDosParceiros(u.empresa_id,lista)})
 }catch{return resp({error:'Não foi possível salvar os parceiros.'},503)}
}
