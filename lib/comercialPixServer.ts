import 'server-only'
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto'
const contexto=(empresaId:string,beneficiarioId:string)=>Buffer.from('atlas:pix:v1:'+empresaId+':'+beneficiarioId,'utf8')
function chave(){
 const raw=process.env.ATLAS_COMERCIAL_PIX_CHAVE||''
 const key=Buffer.from(raw,'base64')
 if(key.length!==32||key.toString('base64')!==raw)throw Error('Cadastro de Pix indisponível: proteção de dados não configurada.')
 return key
}
export function pixConfigurado(){try{chave();return true}catch{return false}}
export function cifrarPix(pix:string,empresaId:string,beneficiarioId:string){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',chave(),iv)
 cipher.setAAD(contexto(empresaId,beneficiarioId))
 const encrypted=Buffer.concat([cipher.update(pix,'utf8'),cipher.final()])
 return 'v1.'+[iv,cipher.getAuthTag(),encrypted].map(b=>b.toString('base64url')).join('.')
}
// Apenas servidor, para futura conferência financeira autorizada. Sem rota de leitura nesta etapa.
export function decifrarPix(valor:string,empresaId:string,beneficiarioId:string){
 const [v,i,t,e,...resto]=valor.split('.')
 if(v!=='v1'||!i||!t||!e||resto.length)throw Error('Dados de pagamento inválidos.')
 const iv=Buffer.from(i,'base64url'),tag=Buffer.from(t,'base64url')
 if(iv.length!==12||tag.length!==16)throw Error('Dados de pagamento inválidos.')
 const d=createDecipheriv('aes-256-gcm',chave(),iv)
 d.setAAD(contexto(empresaId,beneficiarioId));d.setAuthTag(tag)
 return Buffer.concat([d.update(Buffer.from(e,'base64url')),d.final()]).toString('utf8')
}
