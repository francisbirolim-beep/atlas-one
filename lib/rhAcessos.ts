// Acessos liberados pelo cadastro do RH: regras puras (testadas em scripts/test-rh-acessos.cjs).
export type AcessosPessoa = {
  login: { id: string; nome: string; email: string | null; perfil: string; setores: number } | null
  ponto: { id: string; usuario_id: string; login: string | null } | null
  chat: boolean
}

/** Só funcionário tem vínculo. Prestador, terceiro e fornecedor ficam fora do ponto, da folha e do holerite. */
export const temVinculo = (tipo: string) => tipo === 'funcionario'

/** Por que ainda não dá para criar o login do Atlas. null = pode. */
export function impedeLoginAtlas(p: { tipo: string; ativo: boolean; usuario_id: string | null }): string | null {
  if (!p.ativo) return 'O cadastro está inativo.'
  if (p.usuario_id) return 'Essa pessoa já tem login no Atlas.'
  // Hoje o banco separa clientes e orçamentos por empresa, não por vendedor.
  if (!temVinculo(p.tipo)) return 'Quem não tem vínculo ainda não recebe login do Atlas, porque veria os clientes e orçamentos de todos.'
  return null
}

/** Nome usado para entrar. Sem @, que a entrada entende como e-mail. */
export function lerNomeLogin(v: unknown): string | null {
  const n = String(v ?? '').trim().replace(/\s+/g, ' ')
  return n.length >= 3 && n.length <= 60 && !n.includes('@') ? n : null
}
export const senhaLoginValida = (v: unknown): v is string => typeof v === 'string' && v.length >= 8 && v.length <= 72
