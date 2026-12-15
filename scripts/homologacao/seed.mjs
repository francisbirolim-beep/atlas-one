// Seed FICTICIO do ambiente de homologacao (branch Supabase sem dados reais).
// Cria 1 empresa de teste, 8 usuarios de teste (um por perfil) e suas permissoes.
// Senhas geradas aleatoriamente a cada execucao e gravadas SO no arquivo indicado (artefato privado do CI).
// Uso: SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... PROD_REF=... node seed.mjs /tmp/credenciais.json
import { randomBytes } from 'node:crypto'
import { writeFileSync } from 'node:fs'

const URL_ = process.env.SUPABASE_URL
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const PROD_REF = process.env.PROD_REF
const saida = process.argv[2]
if (!URL_ || !KEY || !saida) { console.error('Faltam SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY ou arquivo de saida'); process.exit(1) }
if (PROD_REF && URL_.includes(PROD_REF)) { console.error('ERRO: destino e a producao. Abortado.'); process.exit(1) }

const H = { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' }
async function api(path, method, body, extra = {}) {
  const r = await fetch(`${URL_}${path}`, { method, headers: { ...H, ...extra }, body: body ? JSON.stringify(body) : undefined })
  const t = await r.text()
  if (!r.ok) throw new Error(`${method} ${path} -> ${r.status} ${t.slice(0, 300)}`)
  return t ? JSON.parse(t) : null
}

const D = 'homologacao.atlas.teste' // dominio ficticio
// setores por perfil (nivel edicao); o resto fica oculto.
const PERFIS = [
  { chave: 'master', nome: 'Teste Master', role: 'master', cargo: 'Master', setores: [] },
  { chave: 'gerente', nome: 'Teste Gerente', role: 'acesso_total', cargo: 'Gerente', setores: [] },
  { chave: 'vendedor', nome: 'Teste Vendedor', role: 'funcionario', cargo: 'Vendedor', setores: ['crm', 'orcamentos', 'pos-venda', 'assistencia-painel', 'cadastro', 'relatorios'] },
  { chave: 'orcamentista', nome: 'Teste Orcamentista', role: 'funcionario', cargo: 'Orcamentista', setores: ['orcamentos', 'fazer-orcamento-msanfyvj', 'cadastro', 'engenharia'] },
  { chave: 'financeiro', nome: 'Teste Financeiro', role: 'funcionario', cargo: 'Financeiro', setores: ['financeiro', 'recebimento', 'recebimento-vendas', 'comissoes', 'crm', 'fiscal', 'relatorios'], nivel: 'edicao' },
  { chave: 'producao', nome: 'Teste Producao', role: 'funcionario', cargo: 'Producao', setores: ['producao', 'estoque', 'logistica', 'compras', 'qualidade'] },
  { chave: 'instalador', nome: 'Teste Instalador', role: 'funcionario', cargo: 'Instalador', setores: ['instalacao', 'medicao', 'medida-final-msdwtt9y', 'assistencia-painel'] },
  { chave: 'restrito', nome: 'Teste Restrito', role: 'funcionario', cargo: 'Funcionario restrito', setores: ['pos-venda', 'assistencia-painel'], nivel: 'consulta' },
]

const senha = () => 'Hm-' + randomBytes(12).toString('base64url')

// 1) empresa fictícia
const slug = 'homologacao'
let [emp] = await api(`/rest/v1/empresas?slug=eq.${slug}&select=id`, 'GET')
if (!emp) [emp] = await api('/rest/v1/empresas', 'POST', { nome: 'Esquadrifacio HOMOLOGACAO (ficticia)', slug, ativo: true }, { Prefer: 'return=representation' })
const empresa_id = emp.id

// 2) setores existentes (para nao inventar ids)
const setoresTodos = [...new Set((await api('/rest/v1/permissoes?select=setor_id', 'GET')).map(x => x.setor_id))]

const cred = []
let masterId = null
for (const p of PERFIS) {
  const email = `${p.chave}@${D}`
  const pw = senha()
  // cria (ou recria) usuario de auth
  const lista = await api(`/auth/v1/admin/users?per_page=200`, 'GET')
  const ja = (lista.users || []).find(u => u.email === email)
  let uid
  if (ja) {
    uid = ja.id
    await api(`/auth/v1/admin/users/${uid}`, 'PUT', { password: pw, email_confirm: true })
  } else {
    const u = await api('/auth/v1/admin/users', 'POST', { email, password: pw, email_confirm: true, user_metadata: { nome: p.nome } })
    uid = u.id
  }
  await api('/rest/v1/usuarios?on_conflict=id', 'POST', { id: uid, nome: p.nome, email, role: p.role, cargo: p.cargo, empresa_id, whatsapp: null },
    { Prefer: 'resolution=merge-duplicates,return=minimal' })
  await api(`/rest/v1/permissoes?usuario_id=eq.${uid}`, 'DELETE')
  if (p.chave === 'master') masterId = uid
  const alvo = p.role === 'funcionario' ? p.setores : []
  if (alvo.length) {
    await api('/rest/v1/permissoes', 'POST', alvo.map(s => ({ usuario_id: uid, setor_id: s, nivel: p.nivel || 'edicao', empresa_id })), { Prefer: 'return=minimal' })
  }
  // Comissoes: acesso nominal concedido pelo Master (tela /crm/comissoes > Acessos). Financeiro consulta; vendedor ve so as proprias sem concessao.
  if (p.chave === 'financeiro') {
    await api(`/rest/v1/comercial_comissao_acessos?on_conflict=empresa_id,usuario_id`, 'POST', { empresa_id, usuario_id: uid, consultar: true, configurar: false, aprovar: false, concedido_por: masterId },
      { Prefer: 'resolution=merge-duplicates,return=minimal' })
  }
  cred.push({ perfil: p.chave, email, senha: pw, role: p.role, setores: alvo })
}
writeFileSync(saida, JSON.stringify({ empresa_id, url: URL_, usuarios: cred }, null, 2))
console.log(`Seed ok: empresa ${slug}, ${cred.length} usuarios, ${setoresTodos.length} setores conhecidos. Credenciais em arquivo privado.`)
