import { NextRequest, NextResponse } from 'next/server'
import { autenticarCompras } from '@/lib/comprasServer'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const H = { 'Cache-Control': 'private, no-store' }
// Soma dos salários do RH (funcionários ativos). Só o total: nenhum salário individual sai daqui.
export async function GET(req: NextRequest) {
  const u = await autenticarCompras(req)
  if (!u) return NextResponse.json({ error: 'Sessão inválida.' }, { status: 401, headers: H })
  if (u.role !== 'master') return NextResponse.json({ error: 'Acesso reservado ao Master.' }, { status: 403, headers: H })
  const { data, error } = await supabaseAdmin.from('rh_pessoas').select('salario_base').eq('empresa_id', u.empresa_id).eq('ativo', true).eq('tipo', 'funcionario').limit(2000)
  if (error) return NextResponse.json({ error: 'Falha ao ler o RH.' }, { status: 500, headers: H })
  const salarios = (data || []).map(x => Number(x.salario_base) || 0)
  return NextResponse.json({ ok: true, funcionarios: salarios.length, semSalario: salarios.filter(v => v <= 0).length, totalSalarios: Math.round(salarios.reduce((s, v) => s + v, 0) * 100) / 100 }, { headers: H })
}
