export type ParceiroPedido = { id: string; atividade: string; nome: string; beneficiarioId?: string | null }
export const atividadesParceiro = ['Arquiteto', 'Engenheiro', 'Pedreiro', 'Mestre de obras', 'Construtora', 'Representante', 'Designer de interiores', 'Instalador', 'Outro']
const normalizar = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, ' ').toLowerCase()
export function consolidarParceiros(...listas: unknown[]): ParceiroPedido[] {
  const resultado: ParceiroPedido[] = []
  for (const lista of listas) {
    if (!Array.isArray(lista)) continue
    for (const p of lista) {
      if (!p || typeof p.id !== 'string' || typeof p.nome !== 'string' || typeof p.atividade !== 'string') continue
      const nome = p.nome.trim().slice(0,160), atividade = p.atividade.trim().slice(0,80)
      if (!nome || !atividade) continue
      const beneficiarioId = typeof p.beneficiarioId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(p.beneficiarioId) ? p.beneficiarioId : null
      const chave = normalizar(atividade) + ':' + normalizar(nome)
      const duplicado = resultado.findIndex(r => r.id === p.id || (beneficiarioId && r.beneficiarioId === beneficiarioId) || normalizar(r.atividade) + ':' + normalizar(r.nome) === chave)
      if (duplicado >= 0) {
        const anterior = resultado[duplicado]
        if (!anterior.beneficiarioId && beneficiarioId) resultado[duplicado] = {...anterior, beneficiarioId}
        continue
      }
      resultado.push({id:p.id, nome, atividade, beneficiarioId})
    }
  }
  return resultado
}
