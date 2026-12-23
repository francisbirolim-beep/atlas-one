// Banco em memória com a mesma "conversa" do cliente Supabase usado pelo Atlas.
// O testador roda o código real do orçamento em cima dele: NADA é gravado no banco de produção.
import { randomUUID } from 'node:crypto'

type Linha = Record<string, any>
export function criarBanco(inicial: Record<string, Linha[] | null | undefined> = {}) {
  const tabelas: Record<string, Linha[]> = {}
  for (const [nome, linhas] of Object.entries(inicial)) tabelas[nome] = (linhas || []).map(l => structuredClone(l))
  const tabela = (nome: string) => (tabelas[nome] ||= [])

  function consulta(nome: string) {
    const filtros: Array<(l: Linha) => boolean> = []
    let acao = 'select', dados: any = null, faixa: [number, number] | null = null, limite: number | null = null, unico: string | null = null, retornar = false
    const ordem: Array<[string, boolean]> = []
    const valor = (linha: Linha, campo: string) => {
      const [rel, col] = campo.split('.')
      if (!col) return linha[campo]
      // Única relação usada pelo orçamento: cortes -> barras.
      if (rel === 'pacote_tecnico_barras') return tabela(rel).find(b => b.id === linha.barra_id)?.[col]
      throw new Error(`Banco de teste: relação "${rel}" não prevista`)
    }
    const lista = (v: any): string[] => Array.isArray(v) ? v.map(String) : String(v).replace(/^\(|\)$/g, '').split(',')
    const api: any = {
      select() { if (acao !== 'select') retornar = true; return api },
      insert(d: any) { acao = 'insert'; dados = d; return api },
      update(d: any) { acao = 'update'; dados = d; return api },
      delete() { acao = 'delete'; return api },
      eq(c: string, v: any) { filtros.push(l => valor(l, c) === v); return api },
      neq(c: string, v: any) { filtros.push(l => valor(l, c) !== v); return api },
      in(c: string, v: any) { const s = new Set(lista(v)); filtros.push(l => s.has(String(valor(l, c)))); return api },
      not(c: string, op: string, v: any) {
        if (op === 'is' && v === null) filtros.push(l => valor(l, c) != null)
        else if (op === 'in') { const s = new Set(lista(v)); filtros.push(l => !s.has(String(valor(l, c)))) }
        else throw new Error(`Banco de teste: filtro not.${op} não previsto`)
        return api
      },
      gte(c: string, v: any) { filtros.push(l => valor(l, c) != null && valor(l, c) >= v); return api },
      lte(c: string, v: any) { filtros.push(l => valor(l, c) != null && valor(l, c) <= v); return api },
      lt(c: string, v: any) { filtros.push(l => valor(l, c) != null && valor(l, c) < v); return api },
      is(c: string, v: any) { filtros.push(l => (valor(l, c) ?? null) === v); return api },
      // Só o formato que o Atlas usa no fluxo de caixa: and(campo.gte.x,campo.lte.y),and(...)
      or(texto: string) {
        const grupos = [...texto.matchAll(/and\(([^)]*)\)/g)].map(g => g[1].split(',').map(t => {
          const m = t.match(/^(\w+)\.(gte|lte|eq)\.(.+)$/)
          if (!m) throw new Error(`Banco de teste: filtro or "${t}" não previsto`)
          return m
        }))
        if (!grupos.length) throw new Error(`Banco de teste: filtro or "${texto}" não previsto`)
        filtros.push(l => grupos.some(g => g.every(([, c, op, v]: string[]) => l[c] != null && (op === 'eq' ? String(l[c]) === v : op === 'gte' ? l[c] >= v : l[c] <= v))))
        return api
      },
      order(c: string, o: { ascending?: boolean } = {}) { ordem.push([c, o.ascending !== false]); return api },
      range(a: number, b: number) { faixa = [a, b]; return api },
      limit(n: number) { limite = n; return api },
      single() { unico = 'single'; return api },
      maybeSingle() { unico = 'maybe'; return api },
      then(ok: any, falha: any) { return Promise.resolve().then(executar).then(ok, falha) },
    }
    function executar() {
      let linhas: Linha[]
      if (acao === 'insert') {
        linhas = (Array.isArray(dados) ? dados : [dados]).map(d => ({ id: randomUUID(), created_at: new Date().toISOString(), ...structuredClone(d) }))
        tabela(nome).push(...linhas)
        if (!retornar) return { data: null, error: null }
      } else {
        linhas = tabela(nome).filter(l => filtros.every(f => f(l)))
        if (acao === 'update') linhas.forEach(l => Object.assign(l, structuredClone(dados)))
        if (acao === 'delete') { const s = new Set(linhas); tabelas[nome] = tabela(nome).filter(l => !s.has(l)) }
        if (acao !== 'select' && !retornar) return { data: null, error: null }
      }
      linhas = [...linhas].sort((a, b) => {
        for (const [c, asc] of ordem) {
          if (a[c] === b[c]) continue
          const r = a[c] == null ? 1 : b[c] == null ? -1 : a[c] < b[c] ? -1 : 1
          return asc ? r : -r
        }
        return 0
      })
      if (faixa) linhas = linhas.slice(faixa[0], faixa[1] + 1)
      if (limite != null) linhas = linhas.slice(0, limite)
      const copia = structuredClone(linhas)
      if (unico === 'single' && copia.length !== 1) return { data: null, error: { message: `esperava 1 linha em ${nome}, veio ${copia.length}` } }
      if (unico) return { data: copia[0] ?? null, error: null }
      return { data: copia, error: null }
    }
    return api
  }
  return {
    tabelas,
    cliente: {
      from: consulta,
      rpc: async (nome: string) => { throw new Error(`Banco de teste: função ${nome} não prevista`) },
      auth: { getSession: async () => ({ data: { session: { access_token: 'teste', user: { id: 'testador' } } } }) },
    },
  }
}
