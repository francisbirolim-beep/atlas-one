require('node:module')
const {execFileSync}=require('node:child_process'),path=require('node:path'),fs=require('node:fs'),os=require('node:os')
const out=fs.mkdtempSync(path.join(os.tmpdir(),'cm-'))
execFileSync(process.execPath,[require.resolve('typescript/bin/tsc'),'lib/comissaoMotor.ts','lib/desempenhoVendedores.ts','--outDir',out,'--module','commonjs','--target','es2020','--strict'],{stdio:'inherit'})
const m=require(path.join(out,'comissaoMotor.js')),a=require('node:assert/strict')
// Faixas de TESTE (fictícias, não são regra do negócio)
const F=[{deCentavos:0,ateCentavos:1000000,bps:0},{deCentavos:1000000,ateCentavos:2000000,bps:100},{deCentavos:2000000,ateCentavos:null,bps:200}]
a.equal(m.validarFaixas(F),null)
a.ok(m.validarFaixas([{deCentavos:5,ateCentavos:null,bps:1}]))
a.ok(m.validarFaixas([{deCentavos:0,ateCentavos:10,bps:1},{deCentavos:11,ateCentavos:null,bps:1}]))
a.ok(m.validarFaixas([{deCentavos:0,ateCentavos:10,bps:1}]))
a.ok(m.validarFaixas([{deCentavos:0,ateCentavos:null,bps:10001}]))
// faixa_total
a.equal(m.comissaoPorFaixas(999999,F,'faixa_total'),0)
a.equal(m.comissaoPorFaixas(1000000,F,'faixa_total'),10000)
a.equal(m.comissaoPorFaixas(2500000,F,'faixa_total'),50000)
// marginal
a.equal(m.comissaoPorFaixas(500000,F,'marginal'),0)
a.equal(m.comissaoPorFaixas(1500000,F,'marginal'),5000)
a.equal(m.comissaoPorFaixas(2500000,F,'marginal'),10000+10000)
a.equal(m.comissaoPorFaixas(0,F,'marginal'),0)
// arredondamento meio centavo para cima
a.equal(m.comissaoPorFaixas(1000050,[{deCentavos:0,ateCentavos:null,bps:50}],'faixa_total'),5000)
const P=(o={})=>({id:'p1',empresaId:'e',beneficiarioId:'v',inicio:'2027-01-01',fim:null,estado:'aprovada',base:'valor_venda',gatilho:'venda',modo:'faixa_total',faixas:F,...o})
const it=(id,b,e='ativo')=>({vendaId:id,vendedorId:'v',baseCentavos:b,estado:e})
// rascunho nunca calcula
let r=m.apurarCompetencia([P({estado:'rascunho'})],'e','v','2027-02',[it('1',3000000)])
a.equal(r.estado,'politica_rascunho');a.equal(r.comissaoCentavos,null)
a.equal(m.apurarCompetencia([],'e','v','2027-02',[]).estado,'sem_politica')
// vigência: antes do início não vale; política antiga preservada
a.equal(m.apurarCompetencia([P()],'e','v','2026-12',[it('1',1)]).estado,'sem_politica')
const antiga=P({id:'old',fim:'2027-03-01'}),nova=P({id:'new',inicio:'2027-03-01',faixas:[{deCentavos:0,ateCentavos:null,bps:300}]})
a.equal(m.apurarCompetencia([antiga,nova],'e','v','2027-02',[it('1',1000000)]).politicaId,'old')
a.equal(m.apurarCompetencia([antiga,nova],'e','v','2027-03',[it('1',1000000)]).comissaoCentavos,30000)
// conflito
a.equal(m.apurarCompetencia([P(),P({id:'p2'})],'e','v','2027-02',[]).estado,'politica_conflitante')
// outra empresa/outro vendedor não mistura
a.equal(m.apurarCompetencia([P({empresaId:'x'})],'e','v','2027-02',[]).estado,'sem_politica')
// cancelado/estornado saem da base; duplicata idêntica não soma; conflitante falha
r=m.apurarCompetencia([P()],'e','v','2027-02',[it('1',1500000),it('2',900000,'cancelado'),it('3',700000,'estornado'),it('1',1500000)])
a.equal(r.baseTotalCentavos,1500000);a.equal(r.comissaoCentavos,15000);a.equal(r.vendas,3)
a.throws(()=>m.apurarCompetencia([P()],'e','v','2027-02',[it('1',1),it('1',2)]))
a.throws(()=>m.apurarCompetencia([P()],'e','v','2027-02',[it('1',1.5)]))
a.throws(()=>m.apurarCompetencia([P()],'e','v','2027-13',[]))
// faixas inválidas na política aprovada não calculam
a.equal(m.apurarCompetencia([P({faixas:[{deCentavos:1,ateCentavos:null,bps:1}]})],'e','v','2027-02',[it('1',1)]).estado,'faixas_invalidas')
// ajuste/estorno
a.deepEqual(m.ajusteSobreApurado(50000,50000),{deltaCentavos:0,tipo:'nenhum'})
a.deepEqual(m.ajusteSobreApurado(50000,20000),{deltaCentavos:-30000,tipo:'estorno'})
a.deepEqual(m.ajusteSobreApurado(0,20000),{deltaCentavos:20000,tipo:'complemento'})
// vínculo retroativo confirmado vale para venda anterior; sem a marca, continua pendente
const d=require(path.join(out,'desempenhoVendedores.js'))
const venda={id:'v',numero:1,obra_id:'o',cliente_id:'c',confirmado_em:'2026-01-10T12:00:00Z',valor_venda:100,orcamento_id:'q'}
const vin=r=>[{obra_id:'o',vendedor_id:'u',vendedor_nome:'U',registrado_em:'2026-12-12T12:00:00Z',retroativo:r}]
a.equal(d.consolidarDesempenhoVendedores([],[],[venda],[{id:'o',cliente_id:'c'}],vin(false)).fila[0].vendedorId,null)
a.equal(d.consolidarDesempenhoVendedores([],[],[venda],[{id:'o',cliente_id:'c'}],vin(true)).fila[0].vendedorId,'u')
console.log('comissao-motor: ok')
