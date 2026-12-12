export const categoriasParceiro=['arquiteto','engenheiro','pedreiro','mestre de obras','construtora','representante','designer de interiores','instalador','outro'] as const
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(v)
function opcional(v:unknown,limite:number,campo:string){
 if(v===undefined||v===null||v==='')return null
 if(typeof v!=='string'||v.trim().length>limite||/[\x00-\x1f\x7f]/.test(v))throw Error(campo+' inválido.')
 return v.trim()||null
}
export function validarBeneficiario(b:any){
 if(b?.tipo==='vendedor'){
  if(b.confere!==true||!uuid(b.usuarioId)||!uuid(b.rhId))throw Error('Confirme o usuário e o funcionário do RH.')
  return {tipo:'vendedor' as const,categoria:'funcionario',usuario_id:b.usuarioId,rh_pessoa_id:b.rhId,nome:''}
 }
 if(b?.tipo!=='parceiro'||!categoriasParceiro.includes(b.categoria))throw Error('Categoria inválida.')
 const nome=typeof b.nome==='string'?b.nome.trim().replace(/\s+/g,' '):''
 if(!nome||nome.length>160)throw Error('Informe o nome completo do parceiro.')
 const telefone=opcional(b.telefone,30,'Telefone')
 const nascimento=opcional(b.nascimento,10,'Nascimento')
 if(nascimento&&(!/^\d{4}-\d{2}-\d{2}$/.test(nascimento)||!Number.isFinite(Date.parse(nascimento))||new Date(nascimento).toISOString().slice(0,10)!==nascimento||nascimento>new Date().toISOString().slice(0,10)||nascimento<'1900-01-01'))throw Error('Nascimento inválido.')
 const pix=opcional(b.pix,140,'Chave Pix')
 const pixTipo=opcional(b.pixTipo,16,'Tipo de Pix')
 if((pix===null)!==(pixTipo===null)||pixTipo&&!['cpf','cnpj','email','telefone','aleatoria'].includes(pixTipo))throw Error('Informe o tipo e a chave Pix juntos.')
 if(pix&&pixTipo){
  const formato:Record<string,RegExp>={cpf:/^\d{11}$/,cnpj:/^\d{14}$/,email:/^[^\s@]+@[^\s@]+\.[^\s@]+$/,telefone:/^\+55\d{10,11}$/,aleatoria:/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i}
  if(!formato[pixTipo].test(pix))throw Error('Formato da chave Pix inválido.')
 }
 return {tipo:'parceiro' as const,categoria:String(b.categoria),usuario_id:null,rh_pessoa_id:null,nome,telefone,nascimento,pix_tipo:pixTipo,pix_chave:pix}
}
export function validarRegra(b:any,pessoa:{tipo:string;categoria:string}){
 if(!uuid(b?.beneficiarioId))throw Error('Beneficiário inválido.')
 const inicio=String(b.inicio||'')
 if(!/^\d{4}-\d{2}-\d{2}$/.test(inicio)||!Number.isFinite(Date.parse(inicio))||new Date(inicio).toISOString().slice(0,10)!==inicio||inicio<'2027-01-01')throw Error('Vigência a partir de 01/01/2027.')
 if(typeof b.bps!=='number'||!Number.isInteger(b.bps)||b.bps<0||b.bps>10000)throw Error('Percentual inválido.')
 if(!['venda','recebimento'].includes(b.gatilho))throw Error('Gatilho inválido.')
 if(pessoa.categoria==='arquiteto'&&b.bps!==0)throw Error('Arquiteto pode ser vinculado à obra, sem comissão por indicação.')
 const dia=b.diaReferencia??null,meta=b.metaCentavos??null,premio=b.premioCentavos??null
 if(pessoa.tipo==='vendedor'){
  if(!Number.isInteger(dia)||dia<1||dia>28)throw Error('Dia de referência inválido.')
  if(!Number.isSafeInteger(meta)||meta<=0||!Number.isSafeInteger(premio)||premio<0)throw Error('Meta ou prêmio inválido.')
 }else if(dia!==null||meta!==null||premio!==null)throw Error('Metas e referência de folha são exclusivas dos vendedores.')
 return {beneficiario_id:b.beneficiarioId,inicio,percentual_bps:b.bps,gatilho:b.gatilho,dia_referencia:dia,meta_economica_centavos:meta,premio_centavos:premio,estado:'rascunho'}
}
