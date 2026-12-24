import { NextRequest } from 'next/server'
import { randomUUID } from 'node:crypto'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { autorizarMaster, PAPEL_PONTO } from '@/lib/rhPontoServer'
import { erroRH, okRH, pessoaDaEmpresa, textoRH, uuidRH } from '@/lib/rhRotaServer'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const senhaValida = (v: unknown): v is string => typeof v === 'string' && v.length >= 8 && v.length <= 72

// Cria um login que só abre o ponto e já inclui a pessoa no teste.
export async function POST(req: NextRequest) {
  const a = await autorizarMaster(req, true); if (a.negado) return a.negado
  let criado = ''
  try {
    const b = await req.json().catch(() => ({})), login = textoRH(b?.login, 40).toLowerCase(), empresa_id = a.u.empresa_id
    if (!uuidRH(b?.rh_pessoa_id)) return erroRH('Escolha o funcionário.')
    if (!/^[a-z0-9][a-z0-9._-]{2,39}$/.test(login)) return erroRH('Use de 3 a 40 letras sem acento, números, ponto ou traço no login.')
    if (!senhaValida(b.senha)) return erroRH('A senha precisa ter de 8 a 72 caracteres.')
    const pessoa = await pessoaDaEmpresa(b.rh_pessoa_id, empresa_id)
    if (!pessoa || pessoa.tipo !== 'funcionario') return erroRH('Funcionário não encontrado.', 404)
    const [igual, nome, parte] = await Promise.all([
      supabaseAdmin.from('atlas_ponto_logins').select('usuario_id').eq('login', login).eq('ativo', true).maybeSingle(),
      supabaseAdmin.from('usuarios').select('id').ilike('nome', login.replace(/[%_\\]/g, '\\$&')).limit(1),
      supabaseAdmin.from('rh_ponto_participantes').select('id').eq('empresa_id', empresa_id).eq('rh_pessoa_id', b.rh_pessoa_id).eq('ativo', true).maybeSingle(),
    ])
    if (igual.error || nome.error || parte.error) throw igual.error || nome.error || parte.error
    if (igual.data || nome.data?.length) return erroRH('Esse login já existe. Escolha outro.', 409)
    if (parte.data) return erroRH('Esse funcionário já participa do teste.', 409)
    const email = `ponto-${randomUUID()}@atlasone.local`
    const c = await supabaseAdmin.auth.admin.createUser({ email, password: b.senha, email_confirm: true, role: PAPEL_PONTO })
    if (c.error || !c.data.user) throw c.error || new Error('Login não criado')
    criado = c.data.user.id
    // Sem o papel restrito, o login enxergaria tabelas abertas a qualquer usuário. Nesse caso ele é desfeito.
    if (c.data.user.role !== PAPEL_PONTO) throw new Error('Papel restrito não foi aplicado')
    const l = await supabaseAdmin.from('atlas_ponto_logins').insert({ usuario_id: criado, empresa_id, rh_pessoa_id: b.rh_pessoa_id, login, email, criado_por_id: a.u.id, criado_por_nome: a.u.nome })
    if (l.error) throw l.error
    const p = await supabaseAdmin.from('rh_ponto_participantes').insert({ empresa_id, rh_pessoa_id: b.rh_pessoa_id, usuario_id: criado, criado_por_id: a.u.id, criado_por_nome: a.u.nome })
    if (p.error) throw p.error
    return okRH({}, 201)
  } catch (e) {
    console.error('Ponto login POST', e)
    if (criado) {
      await supabaseAdmin.from('atlas_ponto_logins').update({ ativo: false, desativado_em: new Date().toISOString() }).eq('empresa_id', a.u.empresa_id).eq('usuario_id', criado)
      const d = await supabaseAdmin.auth.admin.deleteUser(criado)
      if (d.error) console.error('Ponto login: desfazer', d.error)
    }
    return erroRH('Não foi possível criar o login do ponto.', 500)
  }
}

// Troca a senha ou desativa. Só alcança logins exclusivos do ponto desta empresa.
export async function PATCH(req: NextRequest) {
  const a = await autorizarMaster(req, true); if (a.negado) return a.negado
  try {
    const b = await req.json().catch(() => ({}))
    if (!uuidRH(b?.usuario_id)) return erroRH('Login inválido.')
    if (b.acao !== 'senha' && b.acao !== 'desativar') return erroRH('Pedido inválido.')
    if (b.acao === 'senha' && !senhaValida(b.senha)) return erroRH('A senha precisa ter de 8 a 72 caracteres.')
    const l = await supabaseAdmin.from('atlas_ponto_logins').select('usuario_id').eq('empresa_id', a.u.empresa_id).eq('usuario_id', b.usuario_id).eq('ativo', true).maybeSingle()
    if (l.error) throw l.error
    if (!l.data) return erroRH('Login não encontrado.', 404)
    if (b.acao === 'senha') {
      const s = await supabaseAdmin.auth.admin.updateUserById(b.usuario_id, { password: b.senha })
      if (s.error) throw s.error
      return okRH({})
    }
    const agora = new Date().toISOString()
    // Primeiro corta o acesso no Atlas, que vale na hora; depois bloqueia a entrada.
    const d = await supabaseAdmin.from('atlas_ponto_logins').update({ ativo: false, desativado_em: agora }).eq('empresa_id', a.u.empresa_id).eq('usuario_id', b.usuario_id)
    if (d.error) throw d.error
    const p = await supabaseAdmin.from('rh_ponto_participantes').update({ ativo: false, encerrado_em: agora }).eq('empresa_id', a.u.empresa_id).eq('usuario_id', b.usuario_id).eq('ativo', true)
    if (p.error) throw p.error
    const s = await supabaseAdmin.auth.admin.updateUserById(b.usuario_id, { ban_duration: '876000h' })
    if (s.error) throw s.error
    return okRH({})
  } catch (e) { console.error('Ponto login PATCH', e); return erroRH('Não foi possível alterar o login.', 500) }
}
