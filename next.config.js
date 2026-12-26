/** @type {import('next').NextConfig} */
const nextConfig = {
  // Testador do fluxo completo: banco em memória com arquivos próprios, que não podem ser empacotados.
  experimental: { serverComponentsExternalPackages: ['@electric-sql/pglite'], outputFileTracingIncludes: { '/api/testes': ['./node_modules/@electric-sql/pglite/dist/*.{js,cjs,wasm,data}'] } },
  images: { unoptimized: true },
  // Versão publicada, para o navegador saber quando há atualização. Fora da Vercel fica vazia e nada recarrega.
  env: { NEXT_PUBLIC_ATLAS_VERSAO: process.env.VERCEL_GIT_COMMIT_SHA || '' }
}
module.exports = nextConfig
