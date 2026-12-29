import { lerConfiguracao, salvarConfiguracao } from './configuracoesPrecificacao'
import { DIAS_ALERTA_PADRAO } from './orcamentoPrecoAcessorio'

// De quanto em quanto tempo cada tipo de preço precisa ser conferido. Cada empresa ajusta o seu.
export type TipoPreco = 'perfil' | 'acessorio' | 'vidro'
export type PrazosPreco = Record<TipoPreco, number>
export const TIPOS_PRECO: Array<{ id: TipoPreco; label: string }> = [{ id: 'perfil', label: 'Perfil (quilo)' }, { id: 'acessorio', label: 'Acessórios' }, { id: 'vidro', label: 'Vidros' }]
const chave = (t: TipoPreco) => `preco_alerta_dias_${t}`

export async function lerPrazosPreco(): Promise<PrazosPreco> {
  const [perfil, acessorio, vidro] = await Promise.all(TIPOS_PRECO.map(async t => {
    const v = Number(await lerConfiguracao(chave(t.id)))
    return v > 0 ? v : DIAS_ALERTA_PADRAO
  }))
  return { perfil, acessorio, vidro }
}
export const salvarPrazoPreco = (tipo: TipoPreco, dias: number) => salvarConfiguracao(chave(tipo), dias)
