export type FonteMunicipal={titulo:string;url:string;dataReferencia?:string;tipo:'legislacao'|'mapa'|'contato';bairros?:string[]}
const fontes:Record<string,FonteMunicipal[]> = {
 '3525706':[{titulo:'Câmara de José Bonifácio — LC 7/2026, zoneamento e parcelamento (texto alterado)',url:'https://www.camarajosebonifacio.sp.gov.br/portal/leis_decretos/5767/',dataReferencia:'2026-06-02',tipo:'legislacao'}],
 '3549805':[{titulo:'Prefeitura de Rio Preto — mapa digital municipal',url:'https://servicos.sp.gov.br/fcarta/65EDA651-6615-44DE-845E-968C744294CB',tipo:'mapa'}],
 '3539608':[{titulo:'Prefeitura de Planalto — Lei 11/2026, criação do bairro Ipê Rosa',url:'https://www.planalto.sp.gov.br/portal/leis_decretos/1/0/0/375/0/0/0/0/0/0/0/0/0/0/0/0/0/0/E/data-decrescente/avancada',dataReferencia:'2026-05-27',tipo:'legislacao',bairros:['Ipê Rosa']},{titulo:'Prefeitura de Planalto — setor de Engenharia',url:'https://www.planalto.sp.gov.br/portal/secretarias/10/Engenharia',tipo:'contato'}],
 '3537305':[{titulo:'Prefeitura de Penápolis — Plano Diretor, mapas oficiais',url:'https://www.penapolis.sp.gov.br/portal/leis_decretos/10974/',dataReferencia:'2024-10-30',tipo:'legislacao'},{titulo:'Prefeitura de Penápolis — arquivos do Plano Diretor',url:'https://www.penapolis.sp.gov.br/planodiretor',tipo:'mapa'}],
}
export function fontesMunicipais(id:string):FonteMunicipal[]{return fontes[id]||[]}
