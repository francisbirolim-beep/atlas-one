export function chaveTerritorio(valor?: string | null): string {
  return (valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLocaleLowerCase('pt-BR')
}
export function nomeTerritorio(valor: string): string {
  return valor.trim().replace(/\s+/g,' ')
}
export type LinhaTerritorio = { cidade: string; bairro: string; uf: string; total: number; abertos: number; fechados: number; recusados: number; outros: number }
export function agruparOrcamentosTerritorio(registros: {cidade?: string|null; bairro?: string|null; uf?: string|null; status?: string|null; vendido:boolean}[]): LinhaTerritorio[] {
  const mapa = new Map<string,LinhaTerritorio>()
  for(const r of registros){
    const cidade = nomeTerritorio(r.cidade || '') || 'Não informada'
    const bairro = nomeTerritorio(r.bairro || '') || 'Não informado'
    const uf = nomeTerritorio(r.uf || '').toUpperCase()
    const chave = JSON.stringify([chaveTerritorio(cidade),uf,chaveTerritorio(bairro)])
    const linha = mapa.get(chave) || {cidade,bairro,uf,total:0,abertos:0,fechados:0,recusados:0,outros:0}
    linha.total++
    if(r.vendido) linha.fechados++
    else if(['recusado','cancelado','cancelada'].includes(r.status || '')) linha.recusados++
    else if(['convertido','aprovado','vendido'].includes(r.status || '')) linha.outros++
    else linha.abertos++
    mapa.set(chave,linha)
  }
  return [...mapa.values()].sort((a,b)=>a.cidade.localeCompare(b.cidade,'pt-BR')||a.uf.localeCompare(b.uf)||a.bairro.localeCompare(b.bairro,'pt-BR'))
}

// Link universal oficial: não consulta nem armazena dados do Google.
export function linkGoogleTerritorio(cidade:string,uf:string,bairro?:string,rua?:string,numero?:string):string {
 const query=[rua,numero,bairro,cidade,uf,'Brasil'].map(v=>v?.trim()).filter(Boolean).join(', ')
 return 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(query)
}

export type VendaTerritorial = {cidade?:string|null;bairro?:string|null;uf?:string|null;valor:number;semObra:boolean}
export type LinhaVendaTerritorial = {cidade:string;bairro:string;uf:string;vendas:number;valor:number;semObra:number}
export function agruparVendasTerritorio(registros:VendaTerritorial[]):LinhaVendaTerritorial[]{
 const mapa=new Map<string,LinhaVendaTerritorial>()
 for(const r of registros){
  const cidade=nomeTerritorio(r.cidade||'')||'Não informada',bairro=nomeTerritorio(r.bairro||'')||'Não informado',uf=nomeTerritorio(r.uf||'').toUpperCase()
  const chave=JSON.stringify([chaveTerritorio(cidade),uf,chaveTerritorio(bairro)])
  const linha=mapa.get(chave)||{cidade,bairro,uf,vendas:0,valor:0,semObra:0}
  linha.vendas++;linha.valor+=Math.round(r.valor*100);if(r.semObra)linha.semObra++
  mapa.set(chave,linha)
 }
 return [...mapa.values()].map(r=>({...r,valor:r.valor/100})).sort((a,b)=>a.cidade.localeCompare(b.cidade,'pt-BR')||a.uf.localeCompare(b.uf)||a.bairro.localeCompare(b.bairro,'pt-BR'))
}

export function celulaCsvTerritorial(valor:string|number):string|number {
 return typeof valor==='string'&&/^[\s\uFEFF]*[=+@-]/.test(valor)?"'"+valor:valor
}
