import { NextRequest, NextResponse } from 'next/server'
import { autenticarBalcao } from '@/lib/balcaoServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'

export const runtime='nodejs'
export const dynamic='force-dynamic'

// Prévia de consulta. Nenhuma mutação de custos, cores ou precificação oficial.
export async function GET(req:NextRequest){
  // Consultas somente leitura para usuários autorizados de orçamento ou venda.
  const usuario=await autenticarBalcao(req,'venda-balcao','consulta')
    ||await autenticarBalcao(req,'fazer-orcamento-msanfyvj','consulta')
  if(!usuario)
    return NextResponse.json({error:'Sem permissão de consulta comercial. Solicite acesso ao Master.'},{status:403})
  try{
    const [config,cores,daEmpresa]=await Promise.all([
      supabaseAdmin.from('configuracoes_precificacao').select('valor')
        .eq('empresa_id',usuario.empresa_id).eq('chave','preco_kg_aluminio').maybeSingle(),
      supabaseAdmin.from('cores').select('id,nome,ativo,adicional_kg,pintura')
        .eq('ativo',true).order('nome',{ascending:true}).limit(500),
      supabaseAdmin.from('cores_adicional_empresa').select('cor_id,adicional_kg').eq('empresa_id',usuario.empresa_id),
    ])
    const meu=new Map((daEmpresa.data||[]).map(x=>[x.cor_id,Number(x.adicional_kg)]))
    if(config.error||cores.error)throw config.error||cores.error
    // Zero/nulo no alumínio natural significa preço pendente para orçamento.
    const bruto=config.data?.valor==null?null:Number(config.data.valor)
    const natural=bruto!=null&&Number.isFinite(bruto)&&bruto>0?bruto:null
    return NextResponse.json({
      natural,cores:(cores.data||[]).map(c=>({
        id:c.id,nome:c.nome,ativo:c.ativo,pintura:c.pintura,
        adicionalKg:meu.has(c.id)?meu.get(c.id)!:c.adicional_kg==null?null:Number(c.adicional_kg),
      })),somenteLeitura:true,
    },{headers:{'Cache-Control':'no-store'}})
  }catch(e){
    console.error('Erro na consulta de preços do alumínio para prévia:',e)
    return NextResponse.json({error:'Não foi possível carregar a precificação do alumínio.'},{status:500})
  }
}
