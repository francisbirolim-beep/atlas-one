// Endereço e movimento da peça em 3D. O link leva só medida e aparência: nada de preço, cliente ou número do orçamento.
import { croquiCorrer } from './croquiCorrer'
import { corDoItem, nomeDoItem } from './orcamentoProposta'
import { chaveCor } from './orcamentoCor'

export type Peca3D = { folhas: number; largura: number; altura: number; montagem: string; cor: string; vidro: string; travessa: number; bandeira: number; janela: boolean }
const n = (v: unknown, min: number, max: number, p = 0) => { const x = Math.round(Number(String(v ?? '').replace(',', '.'))); return Number.isFinite(x) && x >= min && x <= max ? x : p }

/** Só peças de correr retas têm 3D por enquanto. */
export function linkDa3D(item: any, i: number, orcamento: any, origem: string): string | null {
  const nome = `${nomeDoItem(item, i)} ${item?.configuracao_nome || ''}`, v = item?.variaveis || {}, montagem = String(v.montagem || '')
  const folhas = n(parseInt(String(item?.folhas || v.numero_folhas || v.folhas || (nome.match(/(\d+)\s*folh/i) || [])[1] || ''), 10), 1, 8), l = n(item?.largura_mm, 300, 20000), a = n(item?.altura_mm, 300, 8000)
  if (!/correr/i.test(nome) || montagem.startsWith('canto') || !folhas || !l || !a) return null
  const q = new URLSearchParams({ f: String(folhas), l: String(l), a: String(a) })
  if (montagem) q.set('m', montagem); q.set('c', chaveCor(corDoItem(item, orcamento)).slice(0, 24)); q.set('v', String(v.vidro || '').toLowerCase().replace(/[^a-z]+/g, ' ').trim().split(' ')[0] || 'incolor')
  if (v.usa_travessa === 'sim' && n(v.altura_travessa_mm, 1, a)) q.set('t', String(n(v.altura_travessa_mm, 1, a))); if (v.usa_bandeira === 'sim' && n(v.altura_bandeira_mm, 1, a)) q.set('b', String(n(v.altura_bandeira_mm, 1, a)))
  if (/janela/i.test(nome)) q.set('j', '1')
  return `${origem}/ver-3d?${q}`
}
export function lerPeca(q: { get(k: string): string | null }): Peca3D | null {
  const folhas = n(q.get('f'), 1, 8), largura = n(q.get('l'), 300, 20000), altura = n(q.get('a'), 300, 8000); if (!folhas || !largura || !altura) return null
  return { folhas, largura, altura, montagem: String(q.get('m') || 'todas_moveis').replace(/[^a-z_]/g, ''), cor: chaveCor(q.get('c')).slice(0, 24), vidro: chaveCor(q.get('v')).slice(0, 24), travessa: n(q.get('t'), 1, altura), bandeira: n(q.get('b'), 1, altura), janela: q.get('j') === '1' }
}

/** Para onde vai cada folha (posição de 0 a n-1). Folha fixa não sai do lugar. */
export function destinosAbertos(p: Pick<Peca3D, 'folhas' | 'montagem'>, lado: 'esquerda' | 'direita'): number[] {
  const f = croquiCorrer(p.folhas, 0, 0, p.montagem).folhas.map(x => x.movimento), u = f.length - 1, fixas = f.flatMap((m, i) => m === 'fixa' ? [i] : [])
  return f.map((m, i) => {
    if (m === 'fixa') return i
    const para = m === 'esquerda' ? 'esquerda' : m === 'direita' ? 'direita' : f.includes('esquerda') ? (i <= u / 2 ? 'esquerda' : 'direita') : lado
    if (!fixas.length) return para === 'esquerda' ? 0 : u
    const antes = fixas.filter(x => x < i).pop(), depois = fixas.find(x => x > i)
    return (para === 'esquerda' ? antes ?? depois : depois ?? antes) ?? i
  })
}
export const abreDosDoisLados = (p: Pick<Peca3D, 'folhas' | 'montagem'>) => destinosAbertos(p, 'esquerda').join() !== destinosAbertos(p, 'direita').join()

const CORES: [RegExp, string][] = [[/branc/, '#f4f4f2'], [/pret/, '#1b1c1e'], [/amadeirad|madeira|nogueira|carvalho|cerejeira|imbuia|ipe|freijo|mogno/, '#8a5a34'], [/bronze|marrom/, '#4a3426'], [/champ|dourad|ouro/, '#c8ab74'], [/grafit|chumbo|cinza/, '#55595e'], [/verde/, '#2f5a45'], [/azul/, '#2b4a78'], [/natural|fosco|anod|prata/, '#b9bcc0']]
export const corDoAluminio = (cor: string) => (CORES.find(([r]) => r.test(cor)) || [null, '#9a9ea3'])[1] as string
export const aparenciaDoVidro = (v: string) => /jatead|acidat|leitos|mini ?boreal|canelad|pontilhad|boreal|fantasia/.test(v) ? { cor: '#eef4f4', opacidade: 0.82 } : /fume/.test(v) ? { cor: '#3c4145', opacidade: 0.6 } : /verde/.test(v) ? { cor: '#7fae96', opacidade: 0.45 } : /bronze/.test(v) ? { cor: '#7a5a42', opacidade: 0.55 } : /espelh|refletiv/.test(v) ? { cor: '#8fa3b0', opacidade: 0.75 } : { cor: '#bcd9e6', opacidade: 0.28 }
