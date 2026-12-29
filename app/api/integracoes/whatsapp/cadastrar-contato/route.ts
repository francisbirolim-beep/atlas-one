import { NextRequest, NextResponse } from 'next/server'
import { autenticarTenantCentral as autenticarTenant } from '@/lib/atlasChatEntradaServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { conversaAcessivel } from '@/lib/whatsappServer'
import { quemPodeAtender } from '@/lib/whatsappSetoresServer'

export const dynamic = 'force-dynamic'

function digitos(valor: string | null | undefined) {
  const numero = String(valor || '').replace(/\D/g, '')
  if (!numero) return ''
  return numero.startsWith('55') ? numero : '55' + numero
}

function texto(valor: unknown, maximo: number) {
  return typeof valor === 'string' ? valor.trim().slice(0, maximo) : ''
}

async function clientePeloNumero(empresaId: string, numero: string) {
  for (let inicio = 0; inicio < 100000; inicio += 1000) {
    const { data, error } = await supabaseAdmin.from('clientes')
      .select('id,nome,whatsapp,telefone')
      .eq('empresa_id', empresaId)
      .order('id')
      .range(inicio, inicio + 999)
    if (error) throw error
    const encontrado = (data || []).find(c =>
      digitos(c.whatsapp) === numero || digitos(c.telefone) === numero
    )
    if (encontrado) return encontrado
    if (!data || data.length < 1000) return null
  }
  throw new Error('Não foi possível verificar contatos duplicados. Tente novamente.')
}

const documento = (v: string | null | undefined) => String(v || '').replace(/\D/g, '')
const nomeIgual = (v: string | null | undefined) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** Fornecedor ou contato avulso: não vira Cliente 360. Guarda o nome e, se escolhido, com quem o contato fala sempre. */
async function cadastrarSemCliente(tipo: 'fornecedor' | 'avulso', body: any, conversa: any, usuario: { id: string; nome: string; empresa_id: string }) {
  const E = usuario.empresa_id, nome = texto(body?.nome, 160), whatsapp = digitos(conversa.telefone)
  if (nome.length < 2) return NextResponse.json({ error: 'Informe o nome (mínimo 2 letras).' }, { status: 400 })
  const email = texto(body?.email, 254).toLowerCase(), cpfCnpj = texto(body?.cpfCnpj, 20), pessoaContato = texto(body?.pessoaContato, 120)
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: 'Informe um e-mail válido.' }, { status: 400 })
  const sempre = texto(body?.atendeSempreId, 80) || null
  if (sempre && !(await quemPodeAtender(E)).some(p => p.id === sempre)) return NextResponse.json({ error: 'Essa pessoa ainda não pode atender o número principal.' }, { status: 400 })

  let fornecedor: { id: string; nome: string } | null = null, novo = false
  if (tipo === 'fornecedor') {
    const { data: lista, error } = await supabaseAdmin.from('fornecedores').select('id,nome,cnpj_cpf,telefone,whatsapp,contato,email,ativo').eq('empresa_id', E).limit(5000)
    if (error) throw error
    const escolhido = texto(body?.fornecedorId, 80) || conversa.fornecedor_id
    const achado = escolhido ? lista!.find(f => f.id === escolhido)
      : lista!.find(f => f.ativo !== false && (digitos(f.whatsapp) === whatsapp || digitos(f.telefone) === whatsapp || !!documento(cpfCnpj) && documento(f.cnpj_cpf) === documento(cpfCnpj) || nomeIgual(f.nome) === nomeIgual(nome)))
    if (escolhido && !achado) return NextResponse.json({ error: 'Fornecedor não encontrado.' }, { status: 404 })
    if (achado && !escolhido) return NextResponse.json({ error: `Já existe o fornecedor ${achado.nome}. Vincule a ele para não duplicar.`, fornecedorExistente: { id: achado.id, nome: achado.nome } }, { status: 409 })
    if (achado) {
      fornecedor = achado
      // Completa só o que estava vazio no cadastro.
      const falta = { ...(!achado.whatsapp && whatsapp ? { whatsapp } : {}), ...(!achado.contato && pessoaContato ? { contato: pessoaContato } : {}), ...(!achado.email && email ? { email } : {}) }
      if (Object.keys(falta).length) { const r = await supabaseAdmin.from('fornecedores').update({ ...falta, updated_at: new Date().toISOString() }).eq('id', achado.id).eq('empresa_id', E); if (r.error) throw r.error }
    } else {
      const r = await supabaseAdmin.from('fornecedores').insert({ empresa_id: E, nome, whatsapp: whatsapp || null, contato: pessoaContato || null, email: email || null, cnpj_cpf: cpfCnpj || null,
        cidade: texto(body?.cidade, 120) || null, observacoes: texto(body?.observacoes, 3000) || null, criado_por_id: usuario.id, criado_por_nome: usuario.nome }).select('id,nome').single()
      if (r.error) throw r.error
      fornecedor = r.data; novo = true
    }
  }
  const nomeSalvo = fornecedor ? [fornecedor.nome, pessoaContato].filter(Boolean).join(' · ').slice(0, 160) : nome
  const { data: gravada, error } = await supabaseAdmin.from('atendimento_conversas').update({
    contato_tipo: tipo, contato_nome: nomeSalvo, contato_nome_salvo: nomeSalvo, fornecedor_id: fornecedor?.id || null, atende_sempre_id: sempre, updated_at: new Date().toISOString(),
  }).eq('id', conversa.id).eq('empresa_id', E).is('cliente_id', null).select('id,contato_nome,contato_tipo,fornecedor_id,atende_sempre_id').maybeSingle()
  if (error) throw error
  if (!gravada) return NextResponse.json({ error: 'Esta conversa acabou de ser ligada a um Cliente 360. Atualize a página.' }, { status: 409 })
  await supabaseAdmin.from('atendimento_eventos').insert({ empresa_id: E, conversa_id: conversa.id, tipo: 'contato_cadastrado_whatsapp', usuario_id: usuario.id, usuario_nome: usuario.nome,
    dados: { contato_tipo: tipo, contato_nome: nomeSalvo, fornecedor_id: fornecedor?.id || null, atende_sempre_id: sempre } })
  return NextResponse.json({ ok: true, contato: gravada, fornecedorNovo: novo })
}

export async function POST(req: NextRequest) {
  const usuario = await autenticarTenant(req)
  if (!usuario) return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 })
  try {
    const body = await req.json()
    const conversaId = texto(body?.conversaId, 80)
    if (!conversaId) return NextResponse.json({ error: 'Conversa obrigatória.' }, { status: 400 })
    const conversa = await conversaAcessivel(conversaId, usuario, true)
    if (!conversa || conversa.whatsapp_chat_tipo === 'grupo') {
      return NextResponse.json({ error: 'Este contato não pode ser cadastrado por esta conversa.' }, { status: 403 })
    }
    if (conversa.cliente_id) {
      return NextResponse.json({ error: 'Esta conversa já possui um Cliente 360 vinculado.' }, { status: 409 })
    }
    const whatsapp = digitos(conversa.telefone)
    if (whatsapp.length < 12 || whatsapp.length > 13) {
      return NextResponse.json({ error: 'O WhatsApp desta conversa não possui telefone válido.' }, { status: 400 })
    }
    if (body?.tipo === 'fornecedor' || body?.tipo === 'avulso') return await cadastrarSemCliente(body.tipo, body, conversa, usuario)
    const nome = texto(body?.nome, 160)
    if (!nome || nome.length < 2) {
      return NextResponse.json({ error: 'Informe o nome completo (mínimo 2 caracteres).' }, { status: 400 })
    }
    const email = texto(body?.email, 254).toLowerCase()
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: 'Informe um e-mail válido.' }, { status: 400 })
    }
    const cpfCnpj = texto(body?.cpfCnpj, 20)
    const empresa = texto(body?.empresa, 160)
    const observacoes = texto(body?.observacoes, 3000)
    const notas = [
      ...(empresa ? [`Empresa/organização: ${empresa}`] : []),
      ...(observacoes ? [observacoes] : []),
    ].join('\n')

    const existente = await clientePeloNumero(usuario.empresa_id, whatsapp)
    if (existente && body?.confirmarVinculo !== true) {
      return NextResponse.json({
        error: `Este número já pertence ao cadastro ${existente.nome}. Confirme o vínculo para evitar duplicidade.`,
        clienteExistente: { id: existente.id, nome: existente.nome },
      }, { status: 409 })
    }

    let clienteId = existente?.id || ''
    let criadoAgora = false
    if (!clienteId) {
      const { data: novo, error: criarError } = await supabaseAdmin.from('clientes').insert({
        empresa_id: usuario.empresa_id,
        nome,
        whatsapp,
        origem: 'whatsapp',
        email: email || null,
        telefone: texto(body?.telefoneSecundario, 30) || null,
        cidade: texto(body?.cidade, 120) || null,
        endereco: texto(body?.endereco, 250) || null,
        bairro: texto(body?.bairro, 120) || null,
        cpf_cnpj: cpfCnpj || null,
        observacoes: notas || null,
      }).select('id').single()
      if (criarError || !novo?.id) throw criarError || new Error('Não foi possível salvar o contato.')
      clienteId = novo.id
      criadoAgora = true
    }

    const { data: vinculada, error: vincularError } = await supabaseAdmin
      .from('atendimento_conversas')
      .update({
        cliente_id: clienteId,
        contato_nome: existente?.nome || nome,
        contato_tipo: null, contato_nome_salvo: null, fornecedor_id: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', conversa.id)
      .eq('empresa_id', usuario.empresa_id)
      .is('cliente_id', null)
      .select('id').maybeSingle()
    if (vincularError || !vinculada) {
      // Em concorrência não deixar um cadastro órfão recém-criado.
      if (criadoAgora) await supabaseAdmin.from('clientes')
        .delete().eq('id', clienteId).eq('empresa_id', usuario.empresa_id)
      throw vincularError || new Error('Conversa vinculada por outra operação. Atualize a página.')
    }

    await supabaseAdmin.from('atendimento_eventos').insert({
      empresa_id: usuario.empresa_id,
      conversa_id: conversa.id,
      tipo: existente ? 'contato_existente_vinculado' : 'contato_cadastrado_whatsapp',
      usuario_id: usuario.id,
      usuario_nome: usuario.nome,
      dados: { cliente_id: clienteId, contato_nome: existente?.nome || nome },
    })
    return NextResponse.json({
      ok: true,
      cliente: { id: clienteId, nome: existente?.nome || nome },
      vinculadoExistente: Boolean(existente),
    })
  } catch (e) {
    return NextResponse.json({
      error: e instanceof Error ? e.message : 'Erro ao cadastrar contato.',
    }, { status: 400 })
  }
}
