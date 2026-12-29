// Lista leve para a busca do topo. Uma carga por minuto, no máximo, por aba: digitar filtra na memória e não consulta o banco.
// Nunca trazer aqui itens, anexos ou o conteúdo do W.Vetro: baixar o orçamento inteiro a cada letra já travou o banco (29/12/2026).
import { supabase } from '@/lib/supabase'

const CLIENTE = 'id,nome,apelido,cidade,bairro,cep,endereco,cpf_cnpj,whatsapp,telefone,email'
const ORCAMENTO = 'id,numero,cliente_nome,cidade,cliente_whatsapp,criado_por_nome,valor_estimado,updated_at'
const MEDICAO = 'id,cliente_nome,cidade,bairro,endereco,cep'
const PAGINA = 1000, LIMITE = 10_000, VALE_MS = 60_000
export type ListaBusca = { clientes: any[]; orcamentos: any[]; medicoes: any[]; falhas: number }

async function tudo(tabela: string, colunas: string) {
  const linhas: any[] = []
  for (let i = 0; i < LIMITE; i += PAGINA) {
    let q = supabase.from(tabela).select(colunas).order('created_at', { ascending: false }).order('id').range(i, i + PAGINA - 1)
    if (tabela === 'clientes') q = q.eq('ativo', true)
    const { data, error } = await q
    if (error) throw error
    linhas.push(...(data || []))
    if ((data || []).length < PAGINA) break
  }
  return linhas
}
let guardada: { em: number; lista: ListaBusca } | null = null, andando: Promise<ListaBusca> | null = null

/** Várias letras digitadas juntas esperam a mesma consulta. Lista incompleta não fica guardada. */
export function listaDaBusca(): Promise<ListaBusca> {
  if (guardada && Date.now() - guardada.em < VALE_MS) return Promise.resolve(guardada.lista)
  if (!andando) andando = Promise.allSettled([tudo('clientes', CLIENTE), tudo('orcamentos', ORCAMENTO), tudo('medicoes_finais', MEDICAO)]).then(r => {
    const [clientes, orcamentos, medicoes] = r.map(x => x.status === 'fulfilled' ? x.value : [])
    const lista = { clientes, orcamentos, medicoes, falhas: r.filter(x => x.status === 'rejected').length }
    if (!lista.falhas) guardada = { em: Date.now(), lista }
    return lista
  }).finally(() => { andando = null })
  return andando
}
/** Ao sair ou trocar de usuário a lista não pode ficar na memória. */
export function esquecerListaDaBusca() { guardada = null }
