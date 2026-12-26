// Monta lib/testador/esquema.json (comandos para criar a cópia vazia do banco) a partir do resultado de esquema.sql.
const fs = require('node:fs'), path = require('node:path'), { gzipSync } = require('node:zlib')
const d = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), q = x => '"' + x.replace(/"/g, '""') + '"'
const tabela = t => `create table ${q(t.s)}.${q(t.n)}(${(t.c || []).map(c => `${q(c.n)} ${c.t}${c.g === 's' ? ` generated always as (${c.d}) stored` : c.i ? ` generated ${c.i === 'a' ? 'always' : 'by default'} as identity` : c.d ? ` default ${c.d}` : ''}${c.nn ? ' not null' : ''}`).join(',')})`
const regra = c => `alter table ${c.t} add constraint ${q(c.n)} ${c.d.replace(/ NOT VALID$/, '')}`
const de = k => d.constraints.filter(c => c.k === k).map(regra)
const etapas = [d.seq.map(s => `create sequence ${q(s.s)}.${q(s.n)}`), [...d.tabelas.map(tabela), ...d.funcoes.map(f => f.d)], d.views.map(v => `create view ${q(v.s)}.${q(v.n)} as ${v.d}`), [...de('p'), ...de('u'), ...de('c'), ...d.indices.map(i => i.d)], de('f'), d.gatilhos.map(g => g.d)]
fs.writeFileSync(path.join(__dirname, '../../lib/testador/esquema.json'), JSON.stringify({ geradoEm: new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date()), gz: gzipSync(JSON.stringify(etapas), { level: 9 }).toString('base64') }))
console.log(etapas.map(e => e.length).join(' '))
