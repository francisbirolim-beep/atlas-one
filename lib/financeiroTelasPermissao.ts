import { temAcessoTotal } from './perfilAcesso'
import { usuarioPodeAcaoServer } from '@/lib/acessoUsuarioServer'

// Permissões das telas novas do Financeiro. Reutilizam ações que já existem no catálogo
// (nenhuma ação nova, ninguém perde acesso): o Master continua com tudo; funcionários dependem
// da liberação do setor financeiro e da ação, como nas telas de Contas a Pagar e a Receber.
export const ACOES_FINANCEIRO_TELAS={
 consultaFluxo:{acaoId:'financeiro.geral.consultar',minimo:'consulta'},
 relatorio:{acaoId:'financeiro.relatorios.relatorio',minimo:'consulta'},
 editarLancamento:{acaoId:'financeiro.contas_pagar.editar',minimo:'edicao'},
 editarReceita:{acaoId:'financeiro.contas_receber.editar',minimo:'edicao'}
} as const

export async function podeFinanceiroTela(u:{id:string;role:string;empresa_id:string},regra:{acaoId:string;minimo:'consulta'|'edicao'}):Promise<boolean>{
 if(temAcessoTotal(u.role))return true
 try{
  return await usuarioPodeAcaoServer({usuarioId:u.id,role:u.role,empresaId:u.empresa_id,setorId:'financeiro',acaoId:regra.acaoId,minimo:regra.minimo})
 }catch{return false} // falha ao conferir nunca concede acesso
}
