import {requisitosFiscais,type RevisaoFiscal,type SugestaoFiscal} from './validacao'
import {complementos} from './fontes'
import type {CompetenciaFiscal} from './cenarios'
export const documentos=[
 ['Certificado digital A1 (.pfx ou .p12)','Representante legal','Habilitar configuração segura, validação do titular, validade, cadeia ICP-Brasil e teste de conexão antes de ativar consulta.'],
 ['Autorização e credencial CBS','Representante legal / contador','Autorizar somente consultas; verificar escopo e revogação no portal oficial.'],
 ['XMLs de entrada e saída anteriores','Contador / emissor','Recuperar documentos que não estão disponíveis na distribuição oficial.'],
 ['Notas de serviços e transporte','Contador / fiscal','Conferir municípios, modelos e serviços de distribuição aplicáveis.'],
 ['Conciliação de faturamento, CMV e despesas','Contador / financeiro','Fornecer informações por competência, sem duplicar compras, estoque ou fluxo de caixa.'],
 ['Folha, encargos e convenção coletiva','RH / contador','Informar totais, enquadramento sindical e obrigações aplicáveis.']
] as const

type FiscalResumo={registros:Pick<RevisaoFiscal,'campo'|'situacao'>[];sugestoes:Pick<SugestaoFiscal,'campo'>[];erroCadastro?:boolean}
export function listaPendencias(mes:string,fiscal:FiscalResumo|null,competencia:CompetenciaFiscal|null){
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes))throw Error('Competência inválida.')
 const comp=competencia?.mes===mes?competencia:null
 const linhas=['ATLAS ONE — LISTA DE CONFERÊNCIA CONTÁBIL','Competência: '+mes,'Rascunho para conferência do responsável e do contador. Não constitui apuração fiscal.','','1. Cadastro fiscal e documentos comprobatórios']
 for(const [id,n,e] of requisitosFiscais){
  const r=fiscal?.registros.find(x=>x.campo===id)
  if(r?.situacao==='Validado')continue
  const status=!fiscal?'Não consultado':r?.situacao==='Informado'?'Informado; revisar':fiscal.sugestoes.some(x=>x.campo===id)?'Sugestão; conferir':'Pendente'
  linhas.push('- '+n+' ['+status+'] — '+e)
 }
 if(fiscal&&requisitosFiscais.every(([id])=>fiscal.registros.some(x=>x.campo===id&&x.situacao==='Validado')))linhas.push('Todos os grupos constam como validados no Atlas; revisar se houve alterações.')
 if(fiscal?.erroCadastro)linhas.push('Atenção: a fonte cadastral automática estava indisponível.')
 linhas.push('','2. Complementos por competência')
 for(const [id,n] of complementos){
  const c=comp?.complementos[id]
  linhas.push('- '+n+' ['+(!comp?'Não consultado':c?.valor.trim()&&c?.fonte.trim()?'Informado com fonte; revisar':'Pendente')+']')
 }
 linhas.push('','3. Documentos externos e integrações a conferir')
 for(const [n,r,p] of documentos)linhas.push('- '+n+' | Responsável: '+r+' | '+p)
 linhas.push('','SEGURANÇA: não anexar certificado A1, senha, token ou credencial a esta lista nem enviar por chat ou e-mail. O upload seguro do A1 ainda depende de homologação. Não enviar dados pessoais individuais de funcionários.','','Este arquivo contém apenas tipos de documentos e estados de conferência; nenhum valor preenchido, evidência, identificador, nome de usuário ou credencial é exportado.')
 return linhas.join('\n')+'\n'
}
