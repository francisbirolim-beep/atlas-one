// Repositório exclusivo de homologação local, com SQLite e dados fictícios.
// Não importar na aplicação Next nem apontar para o banco de produção.
import { DatabaseSync } from 'node:sqlite'
export function abrirRepositorioMetasTeste(caminho, membros){
 const db=new DatabaseSync(caminho)
 db.exec('PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS metas (empresa TEXT NOT NULL, vendedor TEXT NOT NULL, frequencia TEXT NOT NULL, inicio TEXT NOT NULL, revisao INTEGER NOT NULL CHECK(revisao>0), payload TEXT NOT NULL, PRIMARY KEY(empresa,vendedor,frequencia,inicio))')
 return {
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
