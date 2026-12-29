import { NextRequest, NextResponse } from 'next/server'
import { contextoCliente360Server } from '@/lib/cliente360AcessoServer'
import { podeCliente360 } from '@/lib/cliente360Permissoes'
import { cepValido, normalizarCEP, ufValida } from '@/lib/cadastroCliente360Regras'
import { decomporEnderecoObra, localizacaoRegistradaNaObra, registrarFeedbackLocalizacao } from '@/lib/enderecoObra'
import { supabaseAdmin as db } from '@/lib/supabaseAdmin'
import { autenticarTenant } from '@/lib/tenantServer'

export const dynamic = 'force-dynamic'
const resp = (b: unknown, status = 200) => NextResponse.json(b, { status, headers: { 'Cache-Control': 'private, no-store' } })
const uuid = (s: unknown): s is string => typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)
const txt = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n)
const COLUNAS = 'id,endereco,bairro,cidade,cep,updated_at', DA_OBRA = COLUNAS + ',nome,numero_endereco,uf,observacoes'

/** Cadastro antigo guarda "Rua, 10 - CEP 00000-000" em um campo só: aqui sai separado. */
function separar(l: any) {
  const p = decomporEnderecoObra(l.endereco, l.numero_endereco, l.cep)
  return { rua: p.rua, numero: p.numero, cep: p.cep, bairro: l.bairro || '', cidade: l.cidade || '', uf: l.uf || '', versao: l.updated_at }
}
const daObra = (o: any) => ({ id: o.id, nome: o.nome, ...separar(o), gps: localizacaoRegistradaNaObra(o.observacoes) })

async function carregar(empresa: string, cliente: string, obra: string | null) {
  const [c, o] = await Promise.all([
    db.from('clientes').select(COLUNAS).eq('empresa_id', empresa).eq('id', cliente).maybeSingle(),
    obra ? db.from('obras').select(DA_OBRA).eq('empresa_id', empresa).eq('cliente_id', cliente).eq('id', obra).maybeSingle() : Promise.resolve({ data: null, error: null }),
  ])
  if (c.error || o.error) throw c.error || o.error
  return { cliente: c.data as any, obra: o.data as any }
}

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const u = await autenticarTenant(req); if (!u) return resp({ error: 'Sessão inválida.' }, 401)
    const obraId = req.nextUrl.searchParams.get('obra')
    if (!uuid(params.id) || (obraId && !uuid(obraId))) return resp({ error: 'Cadastro inválido.' }, 400)
    const ctx = await contextoCliente360Server(u), d = await carregar(u.empresa_id, params.id, obraId)
    if (!d.cliente) return resp({ error: 'Cliente não encontrado.' }, 404)
    return resp({
      cliente: podeCliente360(ctx, 'cadastro') ? separar(d.cliente) : null, editarCliente: podeCliente360(ctx, 'cadastro', true),
      obra: d.obra && podeCliente360(ctx, 'obras') ? daObra(d.obra) : null, editarObra: podeCliente360(ctx, 'obras', true),
    })
  } catch (e) { console.error('Endereços do cliente GET', e); return resp({ error: 'Não foi possível consultar os endereços.' }, 500) }
}

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const u = await autenticarTenant(req); if (!u) return resp({ error: 'Sessão inválida.' }, 401)
    const b = await req.json().catch(() => ({})), ehObra = b.tipo === 'obra'
    if (!uuid(params.id) || !['cliente', 'obra'].includes(b.tipo) || (ehObra && !uuid(b.obraId))) return resp({ error: 'Cadastro inválido.' }, 400)
    if (!podeCliente360(await contextoCliente360Server(u), ehObra ? 'obras' : 'cadastro', true)) return resp({ error: 'Sem permissão para editar este cadastro.' }, 403)
    const rua = txt(b.rua, 180), numero = txt(b.numero, 40), cep = txt(b.cep, 9), uf = txt(b.uf, 2).toUpperCase()
    if (numero && !rua) return resp({ error: 'Informe a rua antes do número.' }, 400)
    if (!cepValido(cep)) return resp({ error: 'O CEP deve ter 8 dígitos.' }, 400)
    if (!ufValida(uf)) return resp({ error: 'Informe a UF com duas letras.' }, 400)
    const d = await carregar(u.empresa_id, params.id, ehObra ? b.obraId : null), atual = ehObra ? d.obra : d.cliente
    if (!atual) return resp({ error: 'Cadastro não encontrado.' }, 404)
    if (atual.updated_at !== b.versao) return resp({ error: 'Outra pessoa mudou este cadastro agora. Feche, abra de novo e confira.' }, 409)
    const comum = { bairro: txt(b.bairro, 120) || null, cidade: txt(b.cidade, 120) || null, cep: normalizarCEP(cep) || null, updated_at: new Date().toISOString() }
    const gps = ehObra ? localizacaoRegistradaNaObra(atual.observacoes) : null
    let q = ehObra
      ? db.from('obras').update({ ...comum, endereco: rua || null, numero_endereco: numero || null, uf: uf || null, ...(gps && b.trocarGps === true ? { observacoes: registrarFeedbackLocalizacao(atual.observacoes, null, gps) } : {}) }).eq('cliente_id', params.id).eq('id', atual.id)
      : db.from('clientes').update({ ...comum, endereco: [rua, numero].filter(Boolean).join(', ') || null }).eq('id', params.id)
    q = q.eq('empresa_id', u.empresa_id)
    q = atual.updated_at ? q.eq('updated_at', atual.updated_at) : q.is('updated_at', null)
    const r = await q.select(ehObra ? DA_OBRA : COLUNAS).maybeSingle()
    if (r.error) throw r.error
    if (!r.data) return resp({ error: 'Outra pessoa mudou este cadastro agora. Feche, abra de novo e confira.' }, 409)
    return resp(ehObra ? { obra: daObra(r.data), linha: r.data } : { cliente: separar(r.data) })
  } catch (e) { console.error('Endereços do cliente POST', e); return resp({ error: 'Não foi possível salvar o endereço.' }, 500) }
}
