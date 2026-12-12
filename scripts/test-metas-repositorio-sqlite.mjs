import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {abrirRepositorioMetasTeste} from './metas-repositorio-sqlite.mjs'
import {salvarMetaAutorizada,consultarMetasAutorizadas} from '../lib/metasComerciais.ts'
const dir=mkdtempSync(join(tmpdir(),'atlas-metas-'))
const arquivo=join(dir,'teste.sqlite')
const membros=[{empresaId:'a',vendedorId:'g',ativo:true},{empresaId:'b',vendedorId:'g',ativo:true}]
const master={empresaId:'a',usuarioId:'m',papel:'master'}
const entrada={vendedorId:'g',frequencia:'semanal',inicio:'2026-12-07',alvos:{visitas:20},revisaoEsperada:0}
let repo=abrirRepositorioMetasTeste(arquivo,membros)
try{
 await salvarMetaAutorizada(master,repo,entrada)
 await salvarMetaAutorizada({...master,empresaId:'b'},repo,{...entrada,alvos:{visitas:10}})
 repo.close();repo=abrirRepositorioMetasTeste(arquivo,membros)
 assert.equal((await consultarMetasAutorizadas(master,repo))[0].alvos.visitas,20)
 assert.equal((await consultarMetasAutorizadas({...master,empresaId:'b'},repo))[0].alvos.visitas,10)
 const repo2=abrirRepositorioMetasTeste(arquivo,membros)
 try{const results=await Promise.allSettled([salvarMetaAutorizada(master,repo,{...entrada,revisaoEsperada:1}),salvarMetaAutorizada(master,repo2,{...entrada,revisaoEsperada:1})]);assert.equal(results.filter(x=>x.status==='fulfilled').length,1)}finally{repo2.close()}
 assert.equal((await consultarMetasAutorizadas(master,repo))[0].revisao,2)
 await assert.rejects(()=>salvarMetaAutorizada({...master,papel:'vendedor',vendedorId:'g'},repo,entrada),/Acesso/)
 console.log('PASS: SQLite isolado, persistência após reabertura, tenant e CAS atômico.')
}finally{repo.close();rmSync(dir,{recursive:true,force:true})}
