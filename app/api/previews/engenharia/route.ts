import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { autenticarBalcao } from '@/lib/balcaoServer'
import { nivelAcaoUsuarioServer } from '@/lib/acessoUsuarioServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Prévia: leitura exclusiva de variáveis e referências técnicas reais do Atlas/W.Vetro.
// Não oferece POST/PUT/DELETE e não executa nem altera fórmulas.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function GET(req: NextRequest) {
  // Consultas somente leitura para usuários autorizados de orçamento ou venda.
  const usuario=await autenticarBalcao(req,'venda-balcao','consulta')
    ||await autenticarBalcao(req,'fazer-orcamento-msanfyvj','consulta')
  if(!usuario)
    return NextResponse.json({error:'Sem permissão de consulta comercial. Solicite acesso ao Master.'},{status:403})

  const tipo=req.nextUrl.searchParams.get('tipo')||'variaveis'
  try {
    if(tipo==='tipologias'){
      // Busca somente os cadastros reais. A foto é da própria tipologia,
      // e os vínculos de linha são lidos diretamente de linha_tipologias.
      const [ts,ls,vs]=await Promise.all([
        supabaseAdmin.from('tipologias')
          .select('id,chave,label,categoria,ordem,foto_url,ativo')
          .eq('ativo',true).order('ordem',{ascending:true}).limit(500),
        supabaseAdmin.from('linhas_tecnicas')
          .select('id,chave,nome,ordem,apelidos,ativo')
          .eq('ativo',true).order('ordem',{ascending:true}).limit(500),
        supabaseAdmin.from('linha_tipologias')
          .select('tipologia_id,linha_id').limit(5000)
      ])
      if(ts.error||ls.error||vs.error)throw ts.error||ls.error||vs.error
      const links=vs.data||[]
      const tipologias=(ts.data||[]).map(t=>({
        ...t,
        linhaIds:links.filter(v=>v.tipologia_id===t.id).map(v=>v.linha_id)
      }))
      const linhas=(ls.data||[]).map(l=>({
        ...l,
        tipologia_ids:links.filter(v=>v.linha_id===l.id).map(v=>v.tipologia_id)
      }))
      return NextResponse.json({tipologias,linhas,somenteLeitura:true},
        {headers:{'Cache-Control':'no-store'}})
    }
    if(tipo==='variaveis'){
      const tipologiaId=req.nextUrl.searchParams.get('tipologiaId')||''
      if(tipologiaId&&!uuid.test(tipologiaId))
        return NextResponse.json({error:'Tipologia inválida.'},{status:400})
      const [vs,os,ts,rs]=await Promise.all([
        supabaseAdmin.from('engenharia_variaveis').select('id,chave,label,ordem').order('ordem',{ascending:true}).limit(150),
        supabaseAdmin.from('engenharia_variavel_opcoes').select('id,variavel_id,chave,label,ordem').order('ordem',{ascending:true}).limit(500),
        tipologiaId?lerVinculos(tipologiaId):Promise.resolve({data:[] as Vinculo[],error:null}),
        tipologiaId?lerRegras(tipologiaId):Promise.resolve([]),
      ])
      if(vs.error||os.error||ts.error) throw vs.error||os.error||ts.error
      return NextResponse.json({
        variaveis:(vs.data||[]).map(v=>({
          id:v.id,chave:v.chave,label:v.label,ordem:v.ordem,
          opcoes:(os.data||[]).filter(o=>o.variavel_id===v.id).map(o=>({id:o.id,chave:o.chave,label:o.label,ordem:o.ordem}))
        })),
        // Perguntas desligadas pelo Master (ativo=false) não aparecem no orçamento.
        vinculadas:(ts.data||[]).filter(x=>x.ativo!==false).map(x=>({variavelId:x.variavel_id,obrigatorio:x.obrigatorio,ordem:x.ordem})),
        regras:rs,
        somenteLeitura:true,
      },{headers:{'Cache-Control':'no-store'}})
    }
    if(tipo==='vidros'){
      const {data,error}=await supabaseAdmin.from('wvetro_referencias_vidros')
        .select('id,codigo,especificacao,produto_atlas_id,status_validacao,ocorrencias')
        .order('especificacao',{ascending:true}).limit(150)
      if(error)throw error
      // Vidros permitidos por linha (e por tipologia, quando houver lista própria).
      // Linha sem cadastro: todos os vidros continuam liberados.
      const linhaId=req.nextUrl.searchParams.get('linhaId')||''
      const tipologiaId=req.nextUrl.searchParams.get('tipologiaId')||''
      const permitidos=await lerVidrosPermitidos(usuario.empresa_id,uuid.test(linhaId)?linhaId:'',uuid.test(tipologiaId)?tipologiaId:'')
      const restrito=permitidos.length>0
      const podeLiberar=restrito?await podeUsarVidroForaDaLinha(usuario):true
      return NextResponse.json({
        vidros:(data||[]).filter(v=>!!v.especificacao).map(v=>{
          const p=permitidos.find(x=>x.vidro_referencia_id===v.id)
          return {
            id:v.id,codigo:v.codigo,descricao:v.especificacao,produtoAtlasId:v.produto_atlas_id,
            status:v.status_validacao,
            referenciaNaoPrecificada:!v.produto_atlas_id,
            permitido:!restrito||!!p,padrao:!!p?.padrao,ordemPermitido:p?.ordem??null,
          }
        }),
        restrito,podeLiberar,
        somenteLeitura:true,
      },{headers:{'Cache-Control':'no-store'}})
    }
    return NextResponse.json({error:'Consulta inválida.'},{status:400})
  } catch(e) {
    console.error('Erro ao ler referências para prévia de engenharia:',e)
    return NextResponse.json({error:'Não foi possível carregar o catálogo técnico.'},{status:500})
  }
}

type Vinculo={variavel_id:string;tipologia_id:string;ordem:number;obrigatorio:boolean;ativo?:boolean}
const colunaInexistente=(e:{code?:string;message?:string}|null)=>!!e&&(e.code==='42703'||e.code==='42P01'||e.code==='PGRST204'||e.code==='PGRST205'||/does not exist|could not find/i.test(e.message||''))

// Lê os vínculos com a flag "ativo". Antes da migration a coluna não existe: lê sem ela (todas ligadas).
async function lerVinculos(tipologiaId:string){
  const r=await supabaseAdmin.from('engenharia_tipologia_variaveis').select('variavel_id,tipologia_id,ordem,obrigatorio,ativo').eq('tipologia_id',tipologiaId).order('ordem',{ascending:true}).limit(150)
  if(!colunaInexistente(r.error))return r as {data:Vinculo[]|null;error:typeof r.error}
  return await supabaseAdmin.from('engenharia_tipologia_variaveis').select('variavel_id,tipologia_id,ordem,obrigatorio').eq('tipologia_id',tipologiaId).order('ordem',{ascending:true}).limit(150) as {data:Vinculo[]|null;error:typeof r.error}
}

// Regras entre perguntas: as da tipologia e as gerais (tipologia_id nulo).
async function lerRegras(tipologiaId:string){
  const {data,error}=await supabaseAdmin.from('engenharia_tipologia_regras')
    .select('id,tipologia_id,tipo,quando,variavel_chave,opcoes,valor_padrao,mensagem,ordem,ativo')
    .or(`tipologia_id.eq.${tipologiaId},tipologia_id.is.null`).eq('ativo',true).order('ordem',{ascending:true}).limit(500)
  if(error){if(colunaInexistente(error))return [];throw error}
  return data||[]
}

async function lerVidrosPermitidos(empresaId:string,linhaId:string,tipologiaId:string){
  if(!linhaId&&!tipologiaId)return []
  let q=supabaseAdmin.from('engenharia_vidros_permitidos').select('linha_id,tipologia_id,vidro_referencia_id,padrao,ordem').eq('empresa_id',empresaId)
  q=linhaId?q.eq('linha_id',linhaId):q.eq('tipologia_id',tipologiaId)
  const {data,error}=await q.limit(1000)
  if(error){if(colunaInexistente(error))return [];throw error}
  const linhas=data||[]
  // A lista da tipologia, quando existe, substitui a lista geral da linha.
  const daTipologia=tipologiaId?linhas.filter(x=>x.tipologia_id===tipologiaId):[]
  return daTipologia.length?daTipologia:linhas.filter(x=>!x.tipologia_id)
}

async function podeUsarVidroForaDaLinha(usuario:{id:string;role:string;empresa_id:string}){
  try{
    const nivel=await nivelAcaoUsuarioServer({usuarioId:usuario.id,role:usuario.role,empresaId:usuario.empresa_id,setorId:'fazer-orcamento-msanfyvj',acaoId:'comercial.orcamento.vidro_fora_linha'})
    return nivel!=='oculto'
  }catch{return false}
}
