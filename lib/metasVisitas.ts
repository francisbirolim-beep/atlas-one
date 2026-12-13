const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
function metros(a: { la: number; lo: number }, b: { la: number; lo: number }) {
  const R = 6371000, rad = (x: number) => (x * Math.PI) / 180, dLa = rad(b.la - a.la), dLo = rad(b.lo - a.lo)
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(rad(a.la)) * Math.cos(rad(b.la)) * Math.sin(dLo / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}
// Duplicadas: mesmo vendedor, mesmo dia, a menos de 30 m ou com o mesmo endereço. Vale a primeira registrada.
export function visitasDuplicadas(rows: { id: string; vendedor: string; dia: string; criado: string; lat: number | null; lon: number | null; endereco: string }[]) {
  const dup = new Set<string>()
  const ordenadas = [...rows].sort((a, b) => a.criado.localeCompare(b.criado))
  const mantidas: typeof rows = []
  for (const v of ordenadas) {
    const igual = mantidas.find(m => m.vendedor === v.vendedor && m.dia === v.dia && (
      (m.lat !== null && m.lon !== null && v.lat !== null && v.lon !== null && metros({ la: m.lat, lo: m.lon }, { la: v.lat, lo: v.lon }) < 30) ||
      (!!norm(m.endereco) && norm(m.endereco).length > 8 && norm(m.endereco) === norm(v.endereco))))
    if (igual) dup.add(v.id); else mantidas.push(v)
  }
  return dup
}
