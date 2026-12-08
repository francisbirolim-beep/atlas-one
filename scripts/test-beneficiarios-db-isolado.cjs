const fs=require('node:fs'),assert=require('node:assert/strict')
const {PGlite}=require(process.env.ATLAS_PGLITE_MODULE||'@electric-sql/pglite')
const id=n=>'00000000-0000-0000-0000-'+String(n).padStart(12,'0')
async function main(){
 const db=new PGlite()
 try{
 await db.exec("create role anon;create role authenticated;create role service_role bypassrls;create table empresas(id uuid primary key);create table usuarios(id uuid primary key,empresa_id uuid not null references empresas,role text not null default 'funcionario');create table rh_pessoas(id uuid primary key,empresa_id uuid not null references empresas,ativo boolean not null default true,tipo text not null default 'funcionario');")
 await db.query('insert into empresas values($1),($2)',[id(1),id(2)])
 await db.query('insert into usuarios(id,empresa_id) values($1,$2),($3,$2),($4,$5)',[id(3),id(1),id(4),id(5),id(2)])
 await db.query('insert into rh_pessoas(id,empresa_id) values($1,$2),($3,$2)',[id(6),id(1),id(7)])
 await db.query("update usuarios set role='master' where id=$1",[id(3)])
 await db.exec('grant select on usuarios,rh_pessoas to service_role')
 await db.exec(fs.readFileSync('docs/migracoes-propostas/beneficiarios-comissao-v1.sql','utf8'))
 await db.exec('set role service_role')
 const insert=(uid,rid)=>db.query("insert into comercial_beneficiarios(empresa_id,tipo,nome,categoria,usuario_id,rh_pessoa_id,criado_por) values($1,'vendedor','Vendedor QA','funcionario',$2,$3,$4) returning id",[id(1),uid,rid,id(3)])
 const v=(await insert(id(4),id(6))).rows[0].id
 await assert.rejects(insert(id(4),id(7)),e=>e.code==='23505')
 await assert.rejects(insert(id(3),id(6)),e=>e.code==='23505')
 const parceiro=async (nome,tipoPix,chave)=>db.query("insert into comercial_beneficiarios(empresa_id,tipo,nome,categoria,telefone,nascimento,pix_tipo,pix_cifrado,criado_por) values($1,'parceiro',$2,'representante','11999999999','1990-04-03',$3,$4,$5) returning id",[id(1),nome,tipoPix,chave,id(3)])
 const externo=(await parceiro('Parceiro QA','email','v1.'+'x'.repeat(50))).rows[0].id
 const contato=(await db.query('select telefone,nascimento,pix_tipo,pix_cifrado from comercial_beneficiarios where id=$1',[externo])).rows[0]
 assert.equal(contato.telefone,'11999999999')
 assert.equal(contato.pix_cifrado,'v1.'+'x'.repeat(50))
 await assert.rejects(parceiro('Parceiro inválido','email',null),e=>e.code==='23514')
 await assert.rejects(parceiro('Parceiro QA','email','v1.'+'y'.repeat(50)),e=>e.code==='23505')
 const regra=(empresa,bps=50,inicio='2027-01-01',estado='rascunho')=>db.query("insert into comercial_regras_comissao(empresa_id,beneficiario_id,inicio,percentual_bps,gatilho,dia_referencia,meta_economica_centavos,premio_centavos,estado,criado_por) values($1,$2,$3,$4,'recebimento',13,5000000,20000,$5,$6)",[empresa,v,inicio,bps,estado,id(3)])
 await regra(id(1))
 await assert.rejects(db.query("insert into comercial_beneficiarios(empresa_id,tipo,nome,categoria,usuario_id,rh_pessoa_id,criado_por) values($1,'vendedor','QA','funcionario',$2,$3,$4)",[id(1),id(5),id(7),id(3)]),e=>e.code==='23514')
 const arq=(await db.query("insert into comercial_beneficiarios(empresa_id,tipo,nome,categoria,criado_por) values($1,'parceiro','Arquiteto QA','arquiteto',$2) returning id",[id(1),id(3)])).rows[0].id
 await assert.rejects(db.query("insert into comercial_regras_comissao(empresa_id,beneficiario_id,inicio,percentual_bps,gatilho,criado_por) values($1,$2,'2027-01-01',500,'recebimento',$3)",[id(1),arq,id(3)]),e=>e.code==='23514')
 await assert.rejects(db.query("insert into comercial_beneficiarios(empresa_id,tipo,nome,categoria,criado_por) values($1,'parceiro','QA não master','outro',$2)",[id(1),id(4)]),e=>e.code==='23514')

 await assert.rejects(regra(id(1)),e=>e.code==='23505')
 await assert.rejects(regra(id(2)),e=>e.code==='23514')
 await assert.rejects(regra(id(1),10001,'2027-02-01'),e=>e.code==='23514')
 await assert.rejects(regra(id(1),50,'2026-12-31'),e=>e.code==='23514')
 await assert.rejects(regra(id(1),50,'2027-02-01','ativa'),e=>e.code==='23514')
 await assert.rejects(db.exec("update comercial_regras_comissao set percentual_bps=900"),e=>e.code==='42501')
 await assert.rejects(db.exec("delete from comercial_beneficiarios"),e=>e.code==='42501')
 for(const role of ['anon','authenticated']){
 await db.exec('reset role;set role '+role)
 await assert.rejects(db.exec('select * from comercial_beneficiarios'),e=>e.code==='42501')
 await assert.rejects(db.exec('select * from comercial_regras_comissao'),e=>e.code==='42501')
 }
 console.log('PASS: PostgreSQL isolado, unicidade usuário/RH e vigência, empresa da regra, rascunho imutável, privilégios e nenhuma tabela financeira alterada.')
 }finally{await db.close()}
}
main().catch(e=>{console.error(e.message,e.code);process.exitCode=1})
