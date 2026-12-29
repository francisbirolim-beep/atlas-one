// Rua e bairro a partir do GPS, para a pessoa e o RH reconhecerem o lugar. Vai só a coordenada, sem nome nem empresa.
// É uma ajuda de leitura: quem decide se está no local é a distância calculada no banco.
export async function enderecoDoGps(lat: number | null, lng: number | null, prazo = 4000): Promise<string | null> {
  if (lat === null || lng === null || !(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) return null
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&accept-language=pt-BR&lat=${lat.toFixed(5)}&lon=${lng.toFixed(5)}`, { headers: { 'User-Agent': 'Atlas-One/1.0 (registro de ponto)', Accept: 'application/json' }, signal: AbortSignal.timeout(prazo), next: { revalidate: 86400 } } as RequestInit)
    return r.ok ? textoEndereco((await r.json())?.address) : null
  } catch { return null }
}
export function textoEndereco(a: Record<string, string> | undefined): string | null {
  if (!a) return null
  const rua = a.road || a.pedestrian || a.residential, bairro = a.neighbourhood || a.quarter || a.suburb || a.city_district, cidade = a.city || a.town || a.village || a.municipality
  return [rua && (a.house_number ? `${rua}, ${a.house_number}` : rua), bairro !== rua ? bairro : '', cidade, /^\d{5}-?\d{3}$/.test(a.postcode || '') ? 'CEP aproximado ' + a.postcode.replace(/^(\d{5})-?(\d{3})$/, '$1-$2') : ''].filter(Boolean).join(' · ').slice(0, 200) || null
}
