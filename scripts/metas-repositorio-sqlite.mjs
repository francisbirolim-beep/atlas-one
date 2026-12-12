// Repositório exclusivo de homologação local, com SQLite e dados fictícios.
// Não importar na aplicação Next nem apontar para o banco de produção.
import { DatabaseSync } from 'node:sqlite'
export function abrirRepositorioMetasTeste(caminho, membros, destinatarios=[]){
 const db=new DatabaseSync(caminho)
 db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS metas (empresa TEXT NOT NULL, vendedor TEXT NOT NULL, frequencia TEXT NOT NULL, inicio TEXT NOT NULL, revisao INTEGER NOT NULL CHECK(revisao>0), payload TEXT NOT NULL, PRIMARY KEY(empresa,vendedor,frequencia,inicio))')
 db.exec('CREATE TABLE IF NOT EXISTS agendas (empresa TEXT NOT NULL, frequencia TEXT NOT NULL CHECK(frequencia IN (\'semanal\',\'mensal\')), payload TEXT NOT NULL, PRIMARY KEY(empresa,frequencia))')
 db.exec('CREATE TABLE IF NOT EXISTS fila_metas (empresa TEXT NOT NULL, chave TEXT NOT NULL, payload TEXT NOT NULL, PRIMARY KEY(empresa,chave))')
 return {
  async registrarSeNovo(r){
   if(r.estado!=='simulada'||!destinatarios.some(d=>d.empresaId===r.empresaId&&d.usuarioId===r.usuarioId&&d.ativo&&d.podeReceberRelatorioGeral))return false
   if(r.chave!==JSON.stringify([r.empresaId,r.frequencia,r.periodo.inicio,r.usuarioId]))throw Error('Chave inválida')
   return db.prepare('INSERT INTO fila_metas VALUES(?,?,?) ON CONFLICT DO NOTHING').run(r.empresaId,r.chave,JSON.stringify(r)).changes===1
  },
  async listarEntregas(empresa){return db.prepare('SELECT payload FROM fila_metas WHERE empresa=? ORDER BY chave').all(empresa).map(r=>JSON.parse(r.payload))},
  async listarDestinatarios(empresa){return destinatarios.filter(d=>d.empresaId===empresa).map(d=>({...d}))},
  async listarAgendas(empresa){return db.prepare('SELECT payload FROM agendas WHERE empresa=?').all(empresa).map(r=>JSON.parse(r.payload))},
  async gravarAgenda(a){db.prepare('INSERT INTO agendas VALUES(?,?,?) ON CONFLICT(empresa,frequencia) DO UPDATE SET payload=excluded.payload').run(a.empresaId,a.frequencia,JSON.stringify(a))},
  close:()=>db.close(),
  async listarMembros(empresa){return membros.filter(m=>m.empresaId===empresa).map(m=>({...m}))},
  async listarConfigs(empresa,vendedor){
   const rows=vendedor===undefined?db.prepare('SELECT payload FROM metas WHERE empresa=?').all(empresa):db.prepare('SELECT payload FROM metas WHERE empresa=? AND vendedor=?').all(empresa,vendedor)
   return rows.map(r=>JSON.parse(r.payload))
  },
  async gravarSeRevisao(c,r){
   if(c.revisao!==r+1||!membros.some(m=>m.ativo&&m.empresaId===c.empresaId&&m.vendedorId===c.vendedorId))return false
   const payload=JSON.stringify(c)
   const result=r===0?db.prepare('INSERT INTO metas VALUES(?,?,?,?,?,?) ON CONFLICT DO NOTHING').run(c.empresaId,c.vendedorId,c.frequencia,c.inicio,c.revisao,payload):db.prepare('UPDATE metas SET revisao=?,payload=? WHERE empresa=? AND vendedor=? AND frequencia=? AND inicio=? AND revisao=?').run(c.revisao,payload,c.empresaId,c.vendedorId,c.frequencia,c.inicio,r)
   return result.changes===1
  }
 }
}
