// Cópia VAZIA do banco do Atlas, dentro da memória do servidor (PGlite), com as regras e gatilhos reais.
// Some quando o teste termina: nenhum comando chega ao banco de produção.
import { randomUUID } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import esquema from './esquema.json'

export const ESQUEMA_DE = esquema.geradoEm
const PREPARO = `create role anon; create role authenticated; create role service_role; create schema private; create schema auth; create schema extensions;
create table auth.users(id uuid primary key, email text, raw_app_meta_data jsonb, raw_user_meta_data jsonb, last_sign_in_at timestamptz, banned_until timestamptz, created_at timestamptz default now());
create table auth.sessions(id uuid primary key, user_id uuid, created_at timestamptz, updated_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.role() returns text language sql stable as $$ select case when auth.uid() is null then 'service_role' else 'authenticated' end $$;
create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
set check_function_bodies = off;`
const id = (x: string) => '"' + x.replace(/"/g, '""') + '"'
const lit = (v: any): string => v == null ? 'null' : "'" + (typeof v === 'object' ? JSON.stringify(v) : String(v)).replace(/'/g, "''") + "'"
const vetor = (v: any[]) => lit('{' + v.map(x => '"' + String(x).replace(/(["\\])/g, '\\$1') + '"').join(',') + '}')

/** `migrations`: SQL ainda não publicado, aplicado inteiro sobre a cópia. */
export async function criarBancoPostgres(migrations: string[] = []) {
  const { PGlite } = await import('@electric-sql/pglite')
  const pg = await PGlite.create()
  await pg.exec(PREPARO)
  for (const etapa of JSON.parse(gunzipSync(Buffer.from(esquema.gz, 'base64')).toString()) as string[][]) {
    // Uma função pode citar tabela que ainda não existe: tenta de novo até ninguém mais avançar.
    let falta = etapa, antes = Infinity, ultimo: any = null
    while (falta.length && falta.length < antes) {
      antes = falta.length; const resto: string[] = []
      for (const comando of falta) try { await pg.exec(comando) } catch (e) { ultimo = e; resto.push(comando) }
      falta = resto
    }
    if (falta.length) throw new Error(`A cópia do banco não montou (${falta.length} regra(s)): ${ultimo?.message} em ${falta[0].slice(0, 120)}`)
  }
  await pg.exec('set check_function_bodies = on')
  for (const m of migrations) await pg.exec('begin;' + m + ';commit;')
  const colunas = new Map<string, Map<string, string>>(), argumentos = new Map<string, Map<string, string>>(), ligacoes: { de: string; coluna: string; para: string }[] = []
  for (const r of (await pg.query<any>("select table_name t, column_name c, data_type d from information_schema.columns where table_schema='public'")).rows) (colunas.get(r.t) || colunas.set(r.t, new Map()).get(r.t)!).set(r.c, r.d)
  for (const r of (await pg.query<any>("select p.proname n, a.nome, format_type(a.tipo, null) tipo from pg_proc p cross join lateral unnest(p.proargnames, p.proargtypes::oid[]) a(nome, tipo) where p.pronamespace='public'::regnamespace and a.tipo is not null")).rows) (argumentos.get(r.n) || argumentos.set(r.n, new Map()).get(r.n)!).set(r.nome, r.tipo)
  for (const r of (await pg.query<any>("select conrelid::regclass::text de, confrelid::regclass::text para, (select attname from pg_attribute where attrelid=conrelid and attnum=conkey[1]) coluna from pg_constraint where contype='f' and cardinality(conkey)=1")).rows) ligacoes.push(r)

  // Os comandos passam um por vez, como em uma conexão só.
  let fila: Promise<any> = Promise.resolve()
  const executar = (sql: string, usuario: string | null) => {
    const r = fila.then(async () => {
      await pg.exec(`select set_config('request.jwt.claim.sub', ${lit(usuario || '')}, false)`)
      return (await pg.query<any>(sql)).rows
    })
    fila = r.catch(() => undefined)
    return r
  }
  const arquivos = new Map<string, any>()

  /** Mesma "conversa" do cliente Supabase. usuario = null equivale à chave do servidor. */
  function cliente(usuario: string | null) {
    const campo = (c: string) => { const [a, ...b] = c.split(/->>?/); return b.length ? id(a) + c.slice(a.length).replace(/(->>?)([^->]+)/g, (_, s, k) => s + lit(k.trim())) : id(c.trim()) }
    const condicao = (c: string, op: string, v: any): string => {
      if (op === 'is') return `${campo(c)} is ${v === null || v === 'null' ? 'null' : v}`
      if (op === 'in') { const l = Array.isArray(v) ? v : String(v).replace(/^\(|\)$/g, '').split(',').filter(Boolean).map(x => x.replace(/^"|"$/g, '')); return l.length ? `${campo(c)} in (${l.map(lit).join(',')})` : 'false' }
      if (op === 'cs') return `${campo(c)} @> ${Array.isArray(v) ? vetor(v) : lit(v)}`
      const s = ({ eq: '=', neq: '<>', gt: '>', gte: '>=', lt: '<', lte: '<=', like: 'like', ilike: 'ilike' } as Record<string, string>)[op]
      if (!s) throw new Error(`Banco de ensaio: filtro ${op} não previsto`)
      return `${campo(c)} ${s} ${lit(op.endsWith('like') ? String(v).replace(/\*/g, '%') : v)}`
    }
    const partes = (t: string) => { const l: string[] = []; let n = 0, s = ''; for (const ch of t) { if (ch === ',' && !n) { l.push(s); s = '' } else { n += ch === '(' ? 1 : ch === ')' ? -1 : 0; s += ch } } return [...l, s].map(x => x.trim()).filter(Boolean) }
    const grupo = (t: string, liga: string): string => '(' + partes(t).map(p => {
      const g = p.match(/^(and|or)\(([\s\S]*)\)$/); if (g) return grupo(g[2], g[1])
      const m = p.match(/^([^.]+)\.(not\.)?(\w+)\.([\s\S]*)$/); if (!m) throw new Error(`Banco de ensaio: filtro "${p}" não previsto`)
      return `${m[2] ? 'not ' : ''}(${condicao(m[1], m[3], m[4])})`
    }).join(` ${liga} `) + ')'
    /** Lista de colunas do select, com tabelas ligadas: "*, itens(id,nome)". */
    const lista = (tabela: string, texto: string, al = 'p'): string => partes(texto || '*').map(p => {
      const m = p.match(/^(?:(\w+):)?(\w+)(?:!\w+)?\(([\s\S]*)\)$/)
      if (!m) { const a = p.match(/^(\w+):(.+)$/); return p === '*' ? al + '.*' : a ? `${campo(a[2])} as ${id(a[1])}` : /->/.test(p) ? `${campo(p)} as ${id(p.split(/->>?/).pop()!)}` : al + '.' + id(p) }
      const [, apelido, outra, cols] = m, nome = id(apelido || outra)
      const filho = ligacoes.find(l => l.de === outra && l.para === tabela), pai = ligacoes.find(l => l.de === tabela && l.para === outra)
      if (pai) return `(select to_jsonb(x) from (select ${lista(outra, cols, al + 'x')} from ${id(outra)} ${al}x where ${al}x.id = ${al}.${id(pai.coluna)}) x) as ${nome}`
      if (filho) return `(select coalesce(jsonb_agg(x), '[]') from (select ${lista(outra, cols, al + 'x')} from ${id(outra)} ${al}x where ${al}x.${id(filho.coluna)} = ${al}.id) x) as ${nome}`
      throw new Error(`Banco de ensaio: ligação ${tabela} → ${outra} não encontrada`)
    }).join(', ')

    function from(tabela: string) {
      const cols = colunas.get(tabela)
      let acao = 'select', dados: any = null, campos: string | null = null, onde: string[] = [], ordem: string[] = [], limite: number | null = null, pulo = 0, unico = '', contar = false, soContar = false, conflito = '', ignorar = false
      const filtro = (op: string) => (c: string, v: any) => { onde.push(condicao(c, op, v)); return api }
      const api: any = {
        select(c = '*', o: any = {}) { campos = c; contar = !!o.count; soContar = !!o.head; return api },
        insert(d: any) { acao = 'insert'; dados = d; return api }, update(d: any) { acao = 'update'; dados = d; return api }, delete() { acao = 'delete'; return api },
        upsert(d: any, o: any = {}) { acao = 'insert'; dados = d; conflito = o.onConflict || 'pk'; ignorar = !!o.ignoreDuplicates; return api },
        ...Object.fromEntries(['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'like', 'ilike', 'is', 'in'].map(o => [o, filtro(o)])), contains: filtro('cs'),
        not(c: string, op: string, v: any) { onde.push(`not (${condicao(c, op, v)})`); return api }, or(t: string) { onde.push(grupo(t, 'or')); return api }, match(o: any) { for (const k in o) filtro('eq')(k, o[k]); return api },
        order(c: string, o: any = {}) { ordem.push(`${campo(c)} ${o.ascending === false ? 'desc' : 'asc'} nulls ${o.nullsFirst ?? o.ascending === false ? 'first' : 'last'}`); return api },
        limit(n: number) { limite = n; return api }, range(a: number, b: number) { pulo = a; limite = b - a + 1; return api }, abortSignal() { return api },
        single() { unico = 'um'; return api }, maybeSingle() { unico = 'talvez'; return api },
        then(certo: any, errado: any) { return rodar().then(certo, errado) },
      }
      async function rodar() {
        try {
          if (!cols) return { data: null, error: { code: '42P01', message: `Tabela ${tabela} não existe na cópia do banco` } }
          const w = onde.length ? ' where ' + onde.join(' and ') : ''
          let base: string
          if (acao === 'select') base = `select * from ${id(tabela)}${w}${ordem.length ? ' order by ' + ordem.join(',') : ''}${limite != null ? ' limit ' + limite : ''}${pulo ? ' offset ' + pulo : ''}`
          else if (acao === 'delete') base = `delete from ${id(tabela)}${w} returning *`
          else {
            const l = (Array.isArray(dados) ? dados : [dados]).map((x: any) => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined)))
            if (!l.length) return { data: [], error: null }
            const ks = [...new Set(l.flatMap((x: any) => Object.keys(x)))], falta = ks.find(k => !cols.has(k))
            if (falta) return { data: null, error: { code: 'PGRST204', message: `A coluna ${falta} não existe em ${tabela}` } }
            const linhas = `jsonb_populate_recordset(null::${id(tabela)}, ${lit(JSON.stringify(l))}::jsonb)`
            if (acao === 'update') { if (!ks.length) base = `select * from ${id(tabela)}${w}`; else base = `update ${id(tabela)} set ${ks.map(k => `${id(k)} = (select n.${id(k)} from ${linhas} n)`).join(', ')}${w} returning *` }
            else {
              const alvo = conflito === 'pk' ? (await executar(`select string_agg(quote_ident(attname), ',') c from pg_index join pg_attribute a on a.attrelid = indrelid and a.attnum = any(indkey) where indisprimary and indrelid = ${lit(id(tabela))}::regclass`, null))[0].c : conflito
              const troca = ks.filter(k => !String(alvo).split(',').includes(k)).map(k => `${id(k)} = excluded.${id(k)}`)
              base = `insert into ${id(tabela)} (${ks.map(id).join(',')}) select ${ks.map(id).join(',')} from ${linhas}${conflito ? ` on conflict (${alvo}) do ${ignorar || !troca.length ? 'nothing' : 'update set ' + troca.join(', ')}` : ''} returning *`
            }
          }
          if (soContar) return { data: null, count: Number((await executar(`select count(*) n from (${base}) p`, usuario))[0].n), error: null }
          const sel = campos ? lista(tabela, campos) : '1 as ok'
          const r = (await executar(`with p as (${base}) select to_jsonb(x) j from p cross join lateral (select ${sel}) x`, usuario)).map((x: any) => x.j)
          if (acao !== 'select' && campos === null) return { data: null, error: null }
          if (unico === 'um' && r.length !== 1 || unico === 'talvez' && r.length > 1) return { data: null, error: { code: 'PGRST116', message: `Esperava uma linha em ${tabela}, vieram ${r.length}` } }
          return { data: unico ? r[0] ?? null : r, count: contar ? r.length : null, error: null }
        } catch (e: any) { return { data: null, error: { code: e.code || '', message: e.message, details: e.detail || null, hint: null } } }
      }
      return api
    }
    return {
      from,
      rpc(nome: string, args: Record<string, any> = {}) {
        const tipos = argumentos.get(nome)
        const corpo = async () => {
          if (!tipos && Object.keys(args).length) return { data: null, error: { code: 'PGRST202', message: `A função ${nome} não existe na cópia do banco` } }
          try {
            const r = (await executar(`select to_jsonb(r) j from public.${id(nome)}(${Object.entries(args).filter(([, v]) => v !== undefined).map(([k, v]) => `${id(k)} => ${Array.isArray(v) && tipos!.get(k)?.endsWith('[]') ? vetor(v) : lit(v)}::${tipos!.get(k) || 'text'}`).join(', ')}) r`, usuario)).map((x: any) => x.j)
            const conj = (await executar(`select bool_or(proretset) s from pg_proc where proname = ${lit(nome)} and pronamespace = 'public'::regnamespace`, null))[0].s
            return { data: conj ? r : r[0] ?? null, error: null }
          } catch (e: any) { return { data: null, error: { code: e.code || '', message: e.message, details: e.detail || null } } }
        }
        const p = corpo(); return Object.assign(p, { single: () => p.then((r: any) => ({ ...r, data: Array.isArray(r.data) ? r.data[0] : r.data })), maybeSingle: () => p.then((r: any) => ({ ...r, data: Array.isArray(r.data) ? r.data[0] ?? null : r.data })) })
      },
      auth: { getSession: async () => ({ data: { session: { access_token: usuario || 'servidor', user: { id: usuario } } }, error: null }), getUser: async (t?: string) => ({ data: { user: { id: t || usuario } }, error: null }) },
      storage: { from: (b: string) => ({ upload: async (c: string, d: any) => { arquivos.set(b + '/' + c, d); return { data: { path: c }, error: null } }, remove: async () => ({ data: [], error: null }), createSignedUrl: async (c: string) => ({ data: { signedUrl: 'https://teste.invalid/' + c }, error: null }), createSignedUrls: async (l: string[]) => ({ data: l.map(path => ({ path, signedUrl: 'https://teste.invalid/' + path })), error: null }), getPublicUrl: (c: string) => ({ data: { publicUrl: 'https://teste.invalid/' + c } }) }) },
    }
  }
  return { cliente, sql: (s: string) => executar(s, null), novoId: () => randomUUID() as string, fechar: async () => { await fila; await pg.close() } }
}
