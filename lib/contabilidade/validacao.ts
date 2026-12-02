export const requisitosFiscais = [
 ['cnpj','CNPJ e razão social','Cartão CNPJ e contrato social'],
 ['cnae','CNAEs principal e secundários','Comprovante de inscrição e atividades efetivas'],
 ['regime','Regime e anexo atual','Consulta de opção, PGDAS e validação do contador'],
 ['inscricoes','Inscrições estadual e municipal','Cadastro SEFAZ e prefeitura'],
 ['faturamento','Faturamento acumulado e segregação de receitas','PGDAS, notas e demonstrativos dos últimos 12 meses'],
 ['produtos','NCM, CFOP e classificação tributária','Catálogo fiscal conferido e XML de entrada e saída'],
 ['beneficios','Benefícios, créditos e tratamentos específicos','Base legal, vigência e parecer do contador'],
 ['contabilidade','Balancete, CMV real e patrimônio','Documentação por competência'],
 ['folha','Folha e encargos consolidados','Resumo da folha, sem dados pessoais individuais'],
 ['cbs','Autorização de consulta CBS','Confirmação do representante ou procurador; não inserir credenciais'],
 ['prazos','Opções de regime e prazos aplicáveis','Comprovante de opção e publicação oficial']
] as const
export type RequisitoFiscal = typeof requisitosFiscais[number][0]
export type RevisaoFiscal = {id:string;campo:RequisitoFiscal;valor:string;evidencia:string;situacao:'Informado'|'Validado';autor:string;criadoEm:string}

export type SugestaoFiscal = {campo:RequisitoFiscal;valor:string;evidencia:string}
export function sugerirCadastroFiscal(dados:unknown,empresaId:string):SugestaoFiscal[]{
 const cadastro=dados&&typeof dados==='object'?dados as Record<string,unknown>:{}
 const texto=(v:unknown)=>typeof v==='string'?v.trim():''
 const cnpj=texto(cadastro.cnpj),nome=texto(cadastro.nome)
 const confirmado=empresaId==='87897d68-1334-491c-b29b-4065cd83760c'
 const esperado='38370906000170'
 const corresponde=confirmado&&(!cnpj||cnpj.replace(/\D/g,'')===esperado)
 const sugestoes:SugestaoFiscal[]=[]
 if(cnpj||corresponde)sugestoes.push({campo:'cnpj',valor:[cnpj||'38.370.906/0001-70',nome||(corresponde?'Esquadrifácio Solução em Alumínio Ltda':'')].filter(Boolean).join(' · '),evidencia:cnpj?'Cadastro da empresa no Atlas; conferir cartão CNPJ e razão social.':'CNPJ confirmado pelo responsável em 30/11/2026; conferir cartão CNPJ e razão social.'})
 if(corresponde){
  sugestoes.push({campo:'cnae',valor:'2512-8/00 — Fabricação de esquadrias de metal. CNAEs secundários a conferir.',evidencia:'Referência cadastral inicial; conferir comprovante oficial de inscrição e atividades.'})
  sugestoes.push({campo:'regime',valor:'Simples Nacional — informado pelo responsável. Anexo e opção IBS/CBS a conferir.',evidencia:'Informação do responsável em 30/11/2026; confirmar opção vigente, PGDAS e enquadramento com o contador.'})
 }
 return sugestoes
}
