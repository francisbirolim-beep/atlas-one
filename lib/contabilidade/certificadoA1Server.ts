// Protótipo exclusivamente servidor. Sem rota, upload, persistência ou chave configurada.
// A autenticação fiscal, o titular, a cadeia e a revogação ainda NÃO são homologados.
import {createCipheriv,createDecipheriv,randomBytes,type KeyObject} from 'node:crypto'
import {createSecureContext} from 'node:tls'
const maxPfx=256*1024,maxSenha=1024,maxPayload=4+maxPfx+maxSenha
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const algoritmo='aes-256-gcm'
export type ContextoA1={empresaId:string;certificadoId:string;keyId:string}
export type EnvelopeA1={v:1;alg:'aes-256-gcm';kid:string;iv:string;tag:string;dados:string}
function aad(c:ContextoA1){
 if(!uuid.test(c.empresaId)||!uuid.test(c.certificadoId)||!/^[-a-zA-Z0-9_]{1,64}$/.test(c.keyId))throw Error('Contexto de proteção inválido.')
 return Buffer.from(JSON.stringify(['atlas-contabilidade-a1',1,algoritmo,c.empresaId,c.certificadoId,c.keyId]),'utf8')
}
function verificarChave(chave:KeyObject){if(chave.type!=='secret'||chave.symmetricKeySize!==32)throw Error('Chave de proteção inválida.')}
function verificarMaterial(pfx:Buffer,senha:Buffer){
 if(!Buffer.isBuffer(pfx)||!pfx.length||pfx.length>maxPfx||!Buffer.isBuffer(senha)||!senha.length||senha.length>maxSenha||senha.includes(0))throw Error('Material A1 fora dos limites aceitos.')
}
function decodificar(s:unknown,min:number,max:number){
 if(typeof s!=='string'||s.length>4*Math.ceil(max/3)||s.length%4!==0||!(/^[A-Za-z0-9+/]+={0,2}$/.test(s)))throw Error('Envelope inválido.')
 const b=Buffer.from(s,'base64')
 if(b.length<min||b.length>max||b.toString('base64')!==s)throw Error('Envelope inválido.')
 return b
}
// Prova apenas que o runtime consegue abrir o contêiner PKCS#12 com a senha.
// NÃO comprova tipo A1, CNPJ, validade, cadeia confiável, revogação ou autorização.
export function testarAberturaPkcs12(pfx:Buffer,senha:Buffer):boolean{
 try{
  verificarMaterial(pfx,senha)
  const passphrase=senha.toString('utf8')
  const copia=Buffer.from(passphrase,'utf8')
  const utf8=copia.equals(senha);copia.fill(0)
  if(!utf8)return false
  createSecureContext({pfx,passphrase,minVersion:'TLSv1.2'})
  return true
 }catch{return false}
}
// Chave injetada por futuro provedor seguro. Não ler .env, banco ou Storage neste protótipo.
export function protegerMaterialA1(c:ContextoA1,chave:KeyObject,pfx:Buffer,senha:Buffer):EnvelopeA1{
 verificarChave(chave);verificarMaterial(pfx,senha)
 const contexto=aad(c),iv=randomBytes(12),plain=Buffer.alloc(4+pfx.length+senha.length)
 plain.writeUInt32BE(pfx.length,0);pfx.copy(plain,4);senha.copy(plain,4+pfx.length)
 try{
  const cipher=createCipheriv(algoritmo,chave,iv,{authTagLength:16})
  cipher.setAAD(contexto)
  const dados=Buffer.concat([cipher.update(plain),cipher.final()])
  return {v:1,alg:algoritmo,kid:c.keyId,iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),dados:dados.toString('base64')}
 }finally{plain.fill(0)}
}
// Só disponibiliza o material após autenticar o envelope inteiro; o chamador deve limpar os buffers.
export function abrirMaterialA1(c:ContextoA1,chave:KeyObject,e:EnvelopeA1):{pfx:Buffer;senha:Buffer}{
 verificarChave(chave)
 const contexto=aad(c)
 if(!e||e.v!==1||e.alg!==algoritmo||e.kid!==c.keyId)throw Error('Envelope incompatível.')
 const iv=decodificar(e.iv,12,12),tag=decodificar(e.tag,16,16),dados=decodificar(e.dados,6,maxPayload)
 let primeiro:Buffer|undefined,ultimo:Buffer|undefined,plain:Buffer|undefined
 try{
  const d=createDecipheriv(algoritmo,chave,iv,{authTagLength:16})
  d.setAAD(contexto);d.setAuthTag(tag)
  primeiro=d.update(dados);ultimo=d.final();plain=Buffer.concat([primeiro,ultimo])
  const tamanho=plain.readUInt32BE(0)
  if(tamanho<1||tamanho>maxPfx||tamanho+4>=plain.length||plain.length-4-tamanho>maxSenha)throw Error('Material inválido.')
  const pfx=Buffer.from(plain.subarray(4,4+tamanho)),senha=Buffer.from(plain.subarray(4+tamanho))
  try{verificarMaterial(pfx,senha)}catch(e){pfx.fill(0);senha.fill(0);throw e}
  return {pfx,senha}
 }catch{throw Error('Não foi possível autenticar o material protegido.')}
 finally{primeiro?.fill(0);ultimo?.fill(0);plain?.fill(0)}
}
