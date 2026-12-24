import { NextRequest, NextResponse } from 'next/server'
import { autenticarCompras, type UsuarioCompras } from '@/lib/comprasServer'
import { acessoRHServer } from '@/lib/rhAcessoServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'

export const BUCKET_RH = 'rh-documentos'
const semCache = { 'Cache-Control': 'private, no-store' }
export const erroRH = (m: string, status = 400) => NextResponse.json({ error: m }, { status, headers: semCache })
export const okRH = (dados: Record<string, unknown>, status = 200) => NextResponse.json({ ok: true, ...dados }, { status, headers: semCache })
export const uuidRH = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
export const textoRH = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max)

// Mesma permissão do cadastro de pessoas: Master, gerente ou liberação explícita.
export async function autorizarRH(req: NextRequest, editar: boolean): Promise<{ u: UsuarioCompras; podeEditar: boolean; negado?: undefined } | { negado: NextResponse }> {
  const u = await autenticarCompras(req)
  if (!u) return { negado: erroRH('Sessão inválida.', 401) }
  try {
    const acl = await acessoRHServer(u, 'pessoas')
    if (!acl.consultar || (editar && !acl.editar)) return { negado: erroRH('Sem autorização para o cadastro de RH.', 403) }
    if (editar && process.env.VERCEL_ENV === 'preview') return { negado: erroRH('Homologação somente leitura: nada foi gravado.', 423) }
    return { u, podeEditar: acl.editar }
  } catch (e) { console.error('Permissão RH', e); return { negado: erroRH('Não foi possível conferir o acesso de RH.', 503) } }
}

export async function pessoaDaEmpresa(id: string, empresaId: string) {
  const { data, error } = await supabaseAdmin.from('rh_pessoas').select('id,nome,tipo').eq('empresa_id', empresaId).eq('id', id).maybeSingle()
  if (error) throw error
  return data as { id: string; nome: string; tipo: string } | null
}
