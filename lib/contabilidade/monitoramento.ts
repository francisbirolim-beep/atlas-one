export const fontesOficiais = [
 {id:'rfb-cbs',area:'Tributária',nome:'Receita Federal — documentação CBS',url:'https://docs.receitafederal.gov.br/apuracao-cbs/'},
 {id:'rfb-cbs-faq',area:'Tributária',nome:'Receita Federal — dúvidas e limites da API CBS',url:'https://docs.receitafederal.gov.br/apuracao-cbs/faq.html'},
 {id:'cgibs',area:'Tributária',nome:'Comitê Gestor IBS — legislação',url:'https://cgibs.gov.br/legislacoes'},
 {id:'agenda-rfb',area:'Tributária',nome:'Receita Federal — agenda tributária',url:'https://www.gov.br/receitafederal/pt-br/assuntos/agenda-tributaria'},
 {id:'simples',area:'Tributária',nome:'Simples Nacional — portal oficial',url:'https://www8.receita.fazenda.gov.br/SimplesNacional/'},
 {id:'esocial',area:'RH',nome:'eSocial — documentação técnica',url:'https://www.gov.br/esocial/pt-br/documentacao-tecnica/documentacao-tecnica'},
 {id:'mte',area:'RH',nome:'Ministério do Trabalho — normas regulamentadoras',url:'https://www.gov.br/trabalho-e-emprego/pt-br/assuntos/inspecao-do-trabalho/seguranca-e-saude-no-trabalho/ctpp-nrs/normas-regulamentadoras-nrs'},
 {id:'dou',area:'Jurídica',nome:'Diário Oficial da União — leitura do jornal',url:'https://www.in.gov.br/leiturajornal'},
 {id:'sefaz-sp',area:'Tributária',nome:'SEFAZ-SP — legislação tributária',url:'https://legislacao.fazenda.sp.gov.br/'},
 {id:'doe-sp',area:'Jurídica',nome:'Diário Oficial do Estado de São Paulo',url:'https://www.doe.sp.gov.br/'},
 {id:'cfc',area:'Contábil',nome:'CFC — normas brasileiras de contabilidade',url:'https://cfc.org.br/tecnica/normas-brasileiras-de-contabilidade/'}
] as const
export type ResultadoFonte={id:string;nome:string;area:string;url:string;data:string;situacao:'Base inicial'|'Sem alteração detectada'|'Revisão necessária'|'Consulta indisponível';hash?:string;anterior?:string;detalhe?:string}
export type RodadaMonitoramento={data:string;consultadoEm:string;resultados:ResultadoFonte[]}
export const horarioMonitoramento={local:'02:00',fuso:'America/Sao_Paulo',cronUtc:'0 5 * * *'}

// Redirecionamentos oficiais limitados à origem HTTPS da fonte cadastrada.
export async function consultarFonteHttp(url:string,fetcher:typeof fetch=fetch){
 const origem=new URL(url),signal=AbortSignal.timeout(12000)
 if(origem.protocol!=='https:'||origem.username||origem.password)throw Error('Origem inválida.')
 let destino=origem
 for(let i=0;i<=3;i++){
  const resposta=await fetcher(destino.href,{signal,redirect:'manual',cache:'no-store',headers:{Accept:'text/html','User-Agent':'AtlasOne-monitoramento-publico/1.0'}})
  if(![301,302,303,307,308].includes(resposta.status))return resposta
  const local=resposta.headers.get('location')
  await resposta.body?.cancel()
  if(!local||i===3)throw Error('Limite de redirecionamento.')
  const proximo=new URL(local,destino)
  if(proximo.origin!==origem.origin||proximo.protocol!=='https:'||proximo.username||proximo.password)throw Error('Redirecionamento fora da fonte cadastrada.')
  destino=proximo
 }
 throw Error('Redirecionamento inválido.')
}
