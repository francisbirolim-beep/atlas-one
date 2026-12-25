import { NextRequest, NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { lerApps, lerPrazo, MARCA_TESTE, MAX_DIAS_TESTE } from '@/lib/testeLogin'

export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('authorization') || ''
    const token = authHeader.replace('Bearer ', '').trim()
    if (!token) {
      return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    }

    const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token)
    if (userErr || !userData?.user) {
      return NextResponse.json({ error: 'Sessão inválida' }, { status: 401 })
    }

    const { data: perfil } = await supabaseAdmin
      .from('usuarios')
      .select('role,empresa_id')
      .eq('id', userData.user.id)
      .maybeSingle()

    if (!perfil || perfil.role !== 'master' || !perfil.empresa_id) {
      return NextResponse.json({ error: 'Apenas o usuário master da empresa pode cadastrar novos usuários' }, { status: 403 })
    }

    const body = await req.json()
    const nome = (body.nome || '').trim()
    const emailInformado = (body.email || '').trim().toLowerCase()
    const senha = (body.senha || '').trim()
    // Login de teste: tem prazo e é sempre funcionário, sem poder de Master ou gerente.
    const ehTeste = body.teste !== undefined && body.teste !== null
    const prazoMs = ehTeste ? lerPrazo(body.teste?.quantidade, body.teste?.unidade) : null
    const appsTeste = ehTeste ? lerApps(body.teste?.apps) : null
    if (ehTeste && !prazoMs) return NextResponse.json({ error: `Informe o prazo do teste, de 1 hora até ${MAX_DIAS_TESTE} dias.` }, { status: 400 })
    if (ehTeste && !appsTeste) return NextResponse.json({ error: 'Escolha pelo menos um aplicativo para o teste.' }, { status: 400 })
    const etiqueta = ehTeste ? { app_metadata: { [MARCA_TESTE]: true } } : {}
    const role = ehTeste ? 'funcionario' : body.role === 'master' ? 'master' : body.role === 'acesso_total' ? 'acesso_total' : 'funcionario'
    const whatsapp = (body.whatsapp || '').trim() || null
    const cargo = (body.cargo || '').trim() || null
    const setorPrincipalId = (body.setor_principal_id || '').trim() || null
    const observacoesPerfil = (body.observacoes_perfil || '').trim() || null

    if (!nome || !senha) {
      return NextResponse.json({ error: 'Preencha nome e senha' }, { status: 400 })
    }
    if (senha.length < 6) {
      return NextResponse.json({ error: 'A senha precisa ter pelo menos 6 caracteres' }, { status: 400 })
    }
    if (setorPrincipalId) {
      const { data: setor } = await supabaseAdmin.from('setores').select('id').eq('id', setorPrincipalId).maybeSingle()
      if (!setor) return NextResponse.json({ error: 'Setor principal inválido.' }, { status: 400 })
    }

    const gerarEmailAuto = (nomeBase: string): string => {
      const base = nomeBase
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, '')
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .join('.') || 'usuario'
      const sufixo = Math.floor(1000 + Math.random() * 9000)
      return `${base}${sufixo}@atlasone.local`
    }

    const emailGerado = !emailInformado
    let emailFinal = emailInformado
    let novo: any = null
    let criarErr: any = null

    if (emailGerado) {
      for (let tentativa = 0; tentativa < 5; tentativa++) {
        const candidato = gerarEmailAuto(nome)
        const resultado = await supabaseAdmin.auth.admin.createUser({
          email: candidato,
          password: senha,
          email_confirm: true,
          ...etiqueta,
        })
        if (!resultado.error && resultado.data?.user) {
          novo = resultado.data
          emailFinal = candidato
          criarErr = null
          break
        }
        criarErr = resultado.error
      }
    } else {
      const resultado = await supabaseAdmin.auth.admin.createUser({
        email: emailFinal,
        password: senha,
        email_confirm: true,
        ...etiqueta,
      })
      novo = resultado.data
      criarErr = resultado.error
    }

    if (criarErr || !novo?.user) {
      return NextResponse.json({ error: criarErr?.message || 'Erro ao criar usuário' }, { status: 400 })
    }

    // O prazo entra antes do cadastro: nunca existe um login de teste sem vencimento.
    const expiraEm = prazoMs ? new Date(Date.now() + prazoMs).toISOString() : null
    if (expiraEm) {
      const { error: testeErr } = await supabaseAdmin.from('usuarios_teste').insert({
        usuario_id: novo.user.id, empresa_id: perfil.empresa_id, expira_em: expiraEm, apps: appsTeste, criado_por_id: userData.user.id,
      })
      if (testeErr) {
        await supabaseAdmin.auth.admin.deleteUser(novo.user.id)
        console.error('Login de teste', testeErr)
        return NextResponse.json({ error: 'Não foi possível criar o login de teste. Nada foi criado.' }, { status: 500 })
      }
    }

    const { error: perfilErr } = await supabaseAdmin.from('usuarios').insert({
      id: novo.user.id,
      nome,
      email: emailFinal,
      role,
      whatsapp,
      cargo,
      setor_principal_id: setorPrincipalId,
      observacoes_perfil: observacoesPerfil,
      empresa_id: perfil.empresa_id,
    })

    if (perfilErr) {
      await supabaseAdmin.auth.admin.deleteUser(novo.user.id)
      return NextResponse.json({ error: perfilErr.message }, { status: 400 })
    }

    return NextResponse.json({ ok: true, id: novo.user.id, email: emailFinal, emailGerado, ...(expiraEm ? { expiraEm } : {}) })
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Erro inesperado' }, { status: 500 })
  }
}
