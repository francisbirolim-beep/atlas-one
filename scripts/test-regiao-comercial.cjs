const assert=require('node:assert/strict')
const r=require('../lib/dados/regiao-comercial-200km.json')
const ids=new Set()
for(const m of r.municipios){
 assert.match(m.id,/^\d{7}$/)
 assert.ok(!ids.has(m.id));ids.add(m.id)
 assert.ok(m.km>=0&&m.km<=200)
 const rad=x=>x*Math.PI/180
 const h=Math.sin(rad(m.lat-r.centro.lat)/2)**2+Math.cos(rad(r.centro.lat))*Math.cos(rad(m.lat))*Math.sin(rad(m.lon-r.centro.lon)/2)**2
 assert.ok(Math.abs(6371.0088*2*Math.asin(Math.sqrt(h))-m.km)<0.02)
}
assert.ok(ids.has('3525706')&&ids.has('3549805')&&ids.has('3539608')&&ids.has('3537305'))
assert.ok(r.municipios.every((m,i)=>i===0||m.km>=r.municipios[i-1].km))
console.log('PASS: '+ids.size+' códigos únicos, coordenadas, distâncias e ordenação conferidos.')
