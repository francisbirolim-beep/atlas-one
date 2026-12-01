export const complementos = [
 ['receitaFiscal','Receita fiscal por competência'],
 ['cmvReal','CMV realizado / inventário'],
 ['despesasCompetencia','Despesas por competência'],
 ['folha','Folha e encargos'],
 ['patrimonio','Patrimônio e depreciação'],
 ['balancete','Balancete e conciliação bancária'],
 ['historicoFiscal','Impostos, créditos e faturamento de 12 meses'],
 ['cadastroFiscal','CNAE, regime e benefícios fiscais'],
 ['notasSaida','Notas fiscais emitidas e devoluções'],
 ['classificacao','Classificação fiscal e documentos de suporte']
] as const
export const especialistas = [
 {nome:'Tributário',escopo:'Regimes, créditos, NCM, CFOP, IBS/CBS e benefícios fiscais.',fontes:[['Receita Federal','https://www.gov.br/receitafederal/pt-br'],['Simples Nacional','https://www8.receita.fazenda.gov.br/SimplesNacional/'],['SEFAZ SP','https://portal.fazenda.sp.gov.br/'],['Diário Oficial','https://www.in.gov.br/']]},
 {nome:'RH',escopo:'Folha, encargos, obrigações e legislação trabalhista.',fontes:[['Ministério do Trabalho','https://www.gov.br/trabalho-e-emprego/pt-br'],['eSocial','https://www.gov.br/esocial/pt-br'],['Diário Oficial','https://www.in.gov.br/']]},
 {nome:'Jurídico',escopo:'Legislação empresarial, contratos e normas aplicáveis.',fontes:[['Planalto','https://www.planalto.gov.br/'],['Diário Oficial','https://www.in.gov.br/'],['Diário Oficial SP','https://www.doe.sp.gov.br/']]}
] as const
export function periodoMensal(mes:string){
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes))throw Error('Competência inválida')
 const [ano,m]=mes.split('-').map(Number)
 return {inicio:mes+'-01',fim:mes+'-'+String(new Date(Date.UTC(ano,m,0)).getUTCDate()).padStart(2,'0')}
}
