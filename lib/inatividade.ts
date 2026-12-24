// Regras puras do fechamento automático por inatividade (testadas em scripts/test-inatividade.cjs).

export type ConfigSessao = {
  /** Minutos sem uso até sair do Atlas. 0 desliga. */
  minutos: number
  /** Se falso, celular e tablet não saem sozinhos (só atualizam). */
  incluirCelular: boolean
}

export const CONFIG_SESSAO_PADRAO: ConfigSessao = { minutos: 60, incluirCelular: false }
export const MINUTOS_MIN = 5
export const MINUTOS_MAX = 720
export const AVISO_MS = 2 * 60_000

export function lerConfigSessao(valor: unknown): ConfigSessao {
  let bruto: any = valor
  if (typeof valor === 'string') { try { bruto = JSON.parse(valor) } catch { bruto = null } }
  if (!bruto || typeof bruto !== 'object' || !minutosValidos(bruto.minutos)) return CONFIG_SESSAO_PADRAO
  return { minutos: bruto.minutos, incluirCelular: bruto.incluirCelular === true }
}

export function minutosValidos(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && (n === 0 || (n >= MINUTOS_MIN && n <= MINUTOS_MAX))
}

export type Decisao = 'nada' | 'avisar' | 'sair' | 'atualizar'

export function decidir(e: {
  agora: number
  ultimaAtividade: number
  config: ConfigSessao
  celular: boolean
  online: boolean
  versaoNova: boolean
  /** Digitou algo nesta tela e ainda não saiu dela. */
  digitou: boolean
}): Decisao {
  // Sem internet a pessoa não conseguiria entrar de novo (ex.: medição em obra).
  if (!e.online || e.config.minutos <= 0) return 'nada'
  const limite = e.config.minutos * 60_000
  const parado = e.agora - e.ultimaAtividade
  const sai = !e.celular || e.config.incluirCelular
  if (parado >= limite) {
    // Sair já recarrega o Atlas inteiro, então também traz a versão nova.
    if (sai) return 'sair'
    return e.versaoNova && !e.digitou ? 'atualizar' : 'nada'
  }
  return sai && parado >= limite - AVISO_MS ? 'avisar' : 'nada'
}

export function haVersaoNova(minha: string | undefined, servidor: unknown) {
  return Boolean(minha) && typeof servidor === 'string' && servidor !== '' && servidor !== minha
}
