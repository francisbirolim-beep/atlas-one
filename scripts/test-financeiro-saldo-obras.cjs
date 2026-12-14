const fs=require('fs'),assert=require('assert')
const api=fs.readFileSync('app/api/financeiro/saldo-obras/route.ts','utf8')
assert(/temAcessoTotal\(u\.role\)/.test(api)&&/financeiro\.contas_receber\.consultar/.test(api),'permissao conferida')
assert(/catch\{permitido=false\}/.test(api),'falha nao concede')
assert(/if\(!permitido\)return NextResponse\.json\(\{ok:true,permitido:false\}/.test(api),'sem numeros quando negado')
assert(/eq\('empresa_id',u\.empresa_id\)/.test(api),'escopo empresa')
for(const f of ['app/obras/page.tsx','components/system/HomeSectorOverview.tsx']){
 const s=fs.readFileSync(f,'utf8')
 assert(!/from\('financeiro_contas_receber'\)/.test(s),f+' nao consulta contas a receber direto')
 assert(/saldo-obras/.test(s),f+' usa a API')
}
const g=fs.readFileSync('lib/guias.ts','utf8')
assert(/financeiro\/fluxo-caixa[^\n]*\n[^\n]*financeiro\/dre/.test(g)&&!/fluxo-caixa[^\n]*masterOnly/.test(g),'menu: Fluxo e DRE sem trava Master')
console.log('ok saldo obras e menu')
