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
    else if(['convertido','aprovado'].includes(r.status || '')) linha.outros++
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
