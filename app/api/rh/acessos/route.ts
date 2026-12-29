import { NextRequest } from 'next/server'
import { randomUUID } from 'node:crypto'
import { ehMaster } from '@/lib/perfilAcesso'
import { impedeLoginAtlas, lerNomeLogin, senhaLoginValida } from '@/lib/rhAcessos'
import { autorizarRH, erroRH, okRH, uuidRH } from '@/lib/rhRotaServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Criar login e liberar aplicativo continua sendo só do Master, mesmo para quem edita o RH.
async function autorizar(req: NextRequest, gravar: boolean) {
  const a = await autorizarRH(req, gravar); if (a.negado) return a
  return ehMaster(a.u.role) ? a : { negado: erroRH('Somente o Master libera acessos.', 403) }
}
async function lerPessoa(id: string, empresaId: string) {
  const { data, error } = await supabaseAdmin.from('rh_pessoas').select('id,nome,tipo,ativo,cargo,usuario_id').eq('empresa_id', empresaId).eq('id', id).maybeSingle()
  if (error) throw error
  return data
}

export async function GET(req: NextRequest) {
  const a = await autorizar(req, false); if (a.negado) return a.negado
  const e = a.u.empresa_id, id = req.nextUrl.searchParams.get('pessoa')
  if (!uuidRH(id)) return erroRH('Colaborador inválido.')
  try {
    const p = await lerPessoa(id, e)
    if (!p) return erroRH('Colaborador não encontrado.', 404)
    const vazio = { data: null, error: null, count: 0 }
    const [u, s, c, q] = await Promise.all([
      p.usuario_id ? supabaseAdmin.from('usuarios').select('id,nome,email,role').eq('empresa_id', e).eq('id', p.usuario_id).maybeSingle() : vazio,
      p.usuario_id ? supabaseAdmin.from('permissoes').select('setor_id', { count: 'exact', head: true }).eq('empresa_id', e).eq('usuario_id', p.usuario_id).neq('nivel', 'oculto') : vazio,
      p.usuario_id ? supabaseAdmin.from('usuario_comunicacao_permissoes').select('chat_interno').eq('empresa_id', e).eq('usuario_id', p.usuario_id).maybeSingle() : vazio,
      supabaseAdmin.from('rh_ponto_participantes').select('id,usuario_id').eq('empresa_id', e).eq('rh_pessoa_id', id).eq('ativo', true).maybeSingle(),
    ])
    const erro = u.error || s.error || c.error || q.error
    if (erro) throw erro
    const l = q.data ? await supabaseAdmin.from('atlas_ponto_logins').select('login').eq('empresa_id', e).eq('usuario_id', q.data.usuario_id).eq('ativo', true).maybeSingle() : vazio
    if (l.error) throw l.error
    return okRH({
      login: u.data ? { id: u.data.id, nome: u.data.nome, email: u.data.email?.endsWith('@atlasone.local') ? null : u.data.email, perfil: u.data.role, setores: s.count || 0 } : null,
      ponto: q.data ? { id: q.data.id, usuario_id: q.data.usuario_id, login: l.data?.login || null } : null,
      // Sem registro, o chat vale como liberado: é a regra que o banco já usa.
      chat: Boolean(u.data) && c.data?.chat_interno !== false,
    })
  } catch (x) { console.error('RH acessos GET', x); return erroRH('Não foi possível carregar os acessos.', 500) }
}

export async function POST(req: NextRequest) {
  const a = await autorizar(req, true); if (a.negado) return a.negado
  const e = a.u.empresa_id
  let criado = ''
  try {
    const b = await req.json().catch(() => ({}))
    if (!uuidRH(b?.rh_pessoa_id)) return erroRH('Colaborador inválido.')
    const p = await lerPessoa(b.rh_pessoa_id, e)
    if (!p) return erroRH('Colaborador não encontrado.', 404)

    if (b.acao === 'chat') {
      if (typeof b.liberado !== 'boolean') return erroRH('Pedido inválido.')
      if (!p.usuario_id) return erroRH('Crie primeiro o login do Atlas.')
      const r = await supabaseAdmin.from('usuario_comunicacao_permissoes').upsert({ empresa_id: e, usuario_id: p.usuario_id, chat_interno: b.liberado, updated_at: new Date().toISOString() }, { onConflict: 'empresa_id,usuario_id' })
      if (r.error) throw r.error
      return okRH({})
    }
    if (b.acao === 'liberar_ponto') {
      if (!p.ativo || p.tipo !== 'funcionario') return erroRH('Só funcionário ativo bate ponto.', 409)
      if (!p.usuario_id) return erroRH('Crie primeiro o login.')
      const r = await supabaseAdmin.from('rh_ponto_participantes').insert({ empresa_id: e, rh_pessoa_id: p.id, usuario_id: p.usuario_id, criado_por_id: a.u.id, criado_por_nome: a.u.nome })
      if (r.error) { if (r.error.code === '23505') return erroRH('O ponto dessa pessoa já está liberado.', 409); throw r.error }
      return okRH({}, 201)
    }
    if (b.acao !== 'criar_login') return erroRH('Pedido inválido.')

    const motivo = impedeLoginAtlas(p)
    if (motivo) return erroRH(motivo, 409)
    const nome = lerNomeLogin(b.nome)
    if (!nome) return erroRH('O nome para entrar precisa ter de 3 a 60 caracteres, sem @.')
    if (!senhaLoginValida(b.senha)) return erroRH('A senha precisa ter de 8 a 72 caracteres.')
    // Nome repetido impediria os dois de entrar, por isso vale para o Atlas inteiro.
    const [igual, ponto] = await Promise.all([
      supabaseAdmin.from('usuarios').select('id').ilike('nome', nome.replace(/[\\%_]/g, '\\$&')).limit(1),
      supabaseAdmin.from('atlas_ponto_logins').select('usuario_id').eq('login', nome.toLowerCase()).eq('ativo', true).limit(1),
    ])
    if (igual.error || ponto.error) throw igual.error || ponto.error
    if (igual.data.length || ponto.data.length) return erroRH('Já existe um login com esse nome. Escolha outro.', 409)

    const email = `rh-${randomUUID()}@atlasone.local`
    const c = await supabaseAdmin.auth.admin.createUser({ email, password: b.senha, email_confirm: true })
    if (c.error || !c.data.user) throw c.error || new Error('Login não criado')
    criado = c.data.user.id
    const u = await supabaseAdmin.from('usuarios').insert({ id: criado, nome, email, role: 'funcionario', cargo: p.cargo, empresa_id: e })
    if (u.error) throw u.error
    const v = await supabaseAdmin.from('rh_pessoas').update({ usuario_id: criado, updated_at: new Date().toISOString() }).eq('empresa_id', e).eq('id', p.id).is('usuario_id', null).select('id').maybeSingle()
    if (v.error || !v.data) throw v.error || new Error('Cadastro já ligado a outro login')
    return okRH({}, 201)
  } catch (x) {
    console.error('RH acessos POST', x)
    // Apagar o login recém-criado remove junto o usuário: não sobra acesso pela metade.
    if (criado) { const d = await supabaseAdmin.auth.admin.deleteUser(criado); if (d.error) console.error('RH acessos: desfazer', d.error) }
    return erroRH(criado ? 'Não foi possível criar o login. Nada foi criado.' : 'Não foi possível concluir.', 500)
  }
}
