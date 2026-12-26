import { temAcessoTotal } from './perfilAcesso'
import type { NivelPermissao, Setor } from './tipos'
import type { AcessoUsuarioConfig } from './acessoUsuario'
import { montarBlocosPermissao } from './permissoesBlocos'
import { resolverContextoPermissoes } from './permissoesContextuais'
import { podeExecutarAcao } from './producaoPermissoes'

const ROTAS_RH: Record<string,[string,string]> = {
 '/rh/pessoas':['rh.colaboradores.consultar','rh.colaboradores.editar'],
 '/rh/holerites':['rh.holerites.consultar','rh.holerites.gerenciar'],
 '/rh/adiantamentos':['rh.adiantamentos.consultar','rh.adiantamentos.gerenciar'],
 '/ponto/equipe':['rh.ponto.aprovar','rh.ponto.aprovar'],
}

// null = página sem módulo catalogado: não altera os fluxos legados específicos.
// false = setor, tela/módulo ou suas ações foram efetivamente negadas.
// Master acessa todas as rotas, sem restrição.
export function podeAcessarRotaCatalogada(
 pathname:string, role:string, setores:Record<string,NivelPermissao>,
 config:Pick<AcessoUsuarioConfig,'acoes'|'modulos'>, catalogo:Setor[],
):boolean|null {
 if(temAcessoTotal(role))return true
 if(pathname==='/consultoria/documentos'||pathname.startsWith('/consultoria/documentos/'))return false
 if(pathname==='/consultoria/implantacao'||pathname.startsWith('/consultoria/implantacao/'))return false
 if(pathname==='/consultoria/prazos'||pathname.startsWith('/consultoria/prazos/'))return false
 if(pathname==='/consultoria/alertas'||pathname.startsWith('/consultoria/alertas/'))return false
 if(pathname==='/consultoria/validacao'||pathname.startsWith('/consultoria/validacao/'))return false
 if(pathname==='/consultoria/central')return podeExecutarAcao(role,setores,config,'consultoria','consultoria.acompanhamentos','consulta')
 if(pathname==='/juridico'||pathname.startsWith('/juridico/'))return false
 if(pathname==='/contabilidade'||pathname.startsWith('/contabilidade/')||pathname==='/consultoria/especialistas'||pathname.startsWith('/consultoria/especialistas/'))return false
 // RH só abre com ação nominalmente liberada.
 const rotaRH=Object.keys(ROTAS_RH).find(prefixo=>pathname===prefixo || pathname.startsWith(prefixo+'/'))
 if(rotaRH){
  const [ler,editar]=ROTAS_RH[rotaRH]
  return podeExecutarAcao(role,setores,config,'rh',ler,'consulta') || podeExecutarAcao(role,setores,config,'rh',editar,'edicao')
 }
 // Configurações administrativas (incluindo ACL e integrações) são somente do Master.
 if(pathname==='/configuracoes'||pathname.startsWith('/configuracoes/'))return false
 if(pathname==='/setores')return true
 if(pathname==='/setor'||pathname.startsWith('/setor/')){
   const id=pathname.split('/')[2]
   return id ? Boolean(catalogo.some(s=>s.id===id && (setores[id]||'oculto')!=='oculto')) : null
 }
 // Cliente 360 tem proteção por aba própria. O portão genérico protege /clientes
 // e deixa as subrotas para o guard específico já instalado.
 if(/^\/clientes\/[^/]+(?:\/|$)/.test(pathname))return null
 const contexto=resolverContextoPermissoes(pathname)
 if(!contexto.moduloIds.length)return null
 const modulos=montarBlocosPermissao(catalogo).flatMap(b=>b.itens)
 const aplicaveis=contexto.moduloIds.map(id=>modulos.find(m=>m.id===id)).filter(
   (m):m is NonNullable<typeof m>=>Boolean(m))
 if(!aplicaveis.length)return false // Rota conhecida sem módulo habilitado: bloquear, nunca liberar.
 // Usa o módulo MAIS ESPECÍFICO listado primeiro no catálogo da rota.
 // Liberar Contas a Pagar não libera o resumo do Financeiro, por exemplo.
 const principal=aplicaveis[0]
 return principal.acoes.some(acao=>podeExecutarAcao(
  role,setores,config,principal.setorId,acao.id,'consulta'))
}
