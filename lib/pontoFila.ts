// Batidas feitas sem internet, guardadas neste celular até serem enviadas. A foto fica junto.
export type BatidaGuardada = { chave: string; usuario_id: string; feita_em: number; lat: number | null; lng: number | null; precisao: number | null; foto: Blob | null; justificativa: string; teste: boolean; erro?: string }
const BANCO = 'atlas-ponto', LOJA = 'batidas'
function abrir(): Promise<IDBDatabase> {
  return new Promise((ok, erro) => { const r = indexedDB.open(BANCO, 1); r.onupgradeneeded = () => r.result.createObjectStore(LOJA, { keyPath: 'chave' }); r.onsuccess = () => ok(r.result); r.onerror = () => erro(r.error) })
}
async function usar<T>(modo: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const b = await abrir()
  // Só confirma quando a gravação terminou de verdade no aparelho.
  try { return await new Promise<T>((ok, erro) => { const t = b.transaction(LOJA, modo), r = f(t.objectStore(LOJA)); t.oncomplete = () => ok(r.result); t.onerror = () => erro(t.error); t.onabort = () => erro(t.error) }) } finally { b.close() }
}
export const guardarBatida = (x: BatidaGuardada) => usar('readwrite', s => s.put(x))
export const tirarBatida = (chave: string) => usar('readwrite', s => s.delete(chave))
export const listarBatidas = async () => (await usar<BatidaGuardada[]>('readonly', s => s.getAll())).sort((a, b) => a.feita_em - b.feita_em)

const ULTIMO = 'ponto_ultimo_v1'
export function lerUltimo<T>(): T | null { try { return JSON.parse(localStorage.getItem(ULTIMO) || 'null') } catch { return null } }
export function gravarUltimo(v: unknown) { try { if (v) localStorage.setItem(ULTIMO, JSON.stringify(v)); else localStorage.removeItem(ULTIMO) } catch {} }
export const temPontoGuardado = () => { try { return !!localStorage.getItem(ULTIMO) } catch { return false } }
