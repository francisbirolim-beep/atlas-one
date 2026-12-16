import { usuarioPodeAcaoServer } from '@/lib/acessoUsuarioServer'

export const BUCKET_CHEQUES = 'financeiro-recebiveis'

type Usuario = { id: string; role: string; empresa_id: string }

// Mesmas ações do recebimento por parcelas (Caixa, Financeiro ou Recebimento de vendas).
// Falha ao conferir nunca concede acesso.
async function podeEmAlgumSetor(u: Usuario, acaoId: string, minimo: 'consulta' | 'edicao', incluirVendas: boolean) {
  const setores = ['caixa-balcao', 'financeiro']
  try {
    const checks = setores.map(setorId => usuarioPodeAcaoServer({ usuarioId: u.id, role: u.role, empresaId: u.empresa_id, setorId, acaoId, minimo }))
    if (incluirVendas) checks.push(usuarioPodeAcaoServer({ usuarioId: u.id, role: u.role, empresaId: u.empresa_id, setorId: 'recebimento-vendas', acaoId: 'financeiro.recebimento_vendas.registrar', minimo }))
    return (await Promise.all(checks)).some(Boolean)
  } catch { return false }
}

export const podeConsultarCheques = (u: Usuario) => podeEmAlgumSetor(u, 'financeiro.contas_receber.consultar', 'consulta', true)
export const podeRegistrarCheques = (u: Usuario) => podeEmAlgumSetor(u, 'financeiro.contas_receber.receber', 'edicao', true)
// Depositar, compensar, devolver: só quem baixa títulos no Caixa ou no Financeiro.
export const podeMovimentarCheques = (u: Usuario) => podeEmAlgumSetor(u, 'financeiro.contas_receber.receber', 'edicao', false)
