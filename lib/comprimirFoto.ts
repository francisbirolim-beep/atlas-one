// Reduz a foto no navegador (lado maior 1800 px, JPEG) antes de enviar.
// Se o navegador não conseguir abrir a imagem, devolve o arquivo original.
export async function comprimirFoto(arquivo: File, ladoMaximo = 1800): Promise<Blob> {
  if (typeof document === 'undefined' || !arquivo.type.startsWith('image/')) return arquivo
  const url = URL.createObjectURL(arquivo)
  try {
    const img = await new Promise<HTMLImageElement>((ok, falha) => {
      const i = new Image()
      i.onload = () => ok(i)
      i.onerror = () => falha(new Error('imagem'))
      i.src = url
    })
    const escala = Math.min(1, ladoMaximo / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(img.naturalWidth * escala))
    canvas.height = Math.max(1, Math.round(img.naturalHeight * escala))
    const ctx = canvas.getContext('2d')
    if (!ctx) return arquivo
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    for (const qualidade of [0.85, 0.7, 0.55]) {
      const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', qualidade))
      if (blob && blob.size <= 2.5 * 1024 * 1024) return blob
    }
    return arquivo.size <= 8 * 1024 * 1024 ? arquivo : (await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', 0.4))) || arquivo
  } catch {
    return arquivo
  } finally {
    URL.revokeObjectURL(url)
  }
}

// Envia a foto do cheque e devolve o caminho salvo no bucket privado.
export async function enviarFotoCheque(arquivo: File, lado: 'frente' | 'verso' | 'boleto', token: string): Promise<string> {
  const blob = await comprimirFoto(arquivo)
  const form = new FormData()
  const tipo = blob.type || arquivo.type || 'image/jpeg'
  form.append('arquivo', new File([blob], `${lado}.${tipo === 'application/pdf' ? 'pdf' : tipo === 'image/png' ? 'png' : tipo === 'image/webp' ? 'webp' : 'jpg'}`, { type: tipo }))
  form.append('lado', lado)
  const r = await fetch('/api/financeiro/cheques/foto', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form })
  const j = await r.json().catch(() => ({}))
  if (!r.ok || !j.path) throw new Error(j.error || 'Não foi possível enviar a foto.')
  return j.path as string
}
