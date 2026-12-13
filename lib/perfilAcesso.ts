// Perfis: master (tudo, inclusive excluir/configurar), acesso_total (gerente: ver/editar tudo, sem excluir/configurar), funcionario.
export type PerfilRole = 'master' | 'acesso_total' | 'funcionario'
type ComRole = string | null | undefined | { role?: string | null }
const r = (v: ComRole) => (v && typeof v === 'object' ? v.role : v)
/** Somente o Master: exclusão, configurações, usuários/perfis, integrações. */
export const ehMaster = (v: ComRole) => r(v) === 'master'
/** Master ou Acesso total: pode ver e editar todas as áreas operacionais. */
export const temAcessoTotal = (v: ComRole) => r(v) === 'master' || r(v) === 'acesso_total'
