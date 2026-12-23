// atlas.gerado.js é criado por scripts/testador/gerarPacote.cjs antes do dev, do typecheck e do build.
export function criarAtlas(opcoes: {
  trocas: Record<string, unknown>
  externos?: Record<string, unknown>
  window?: unknown
  fetch?: unknown
}): (arquivo: string) => any
