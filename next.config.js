/** @type {import('next').NextConfig} */
const nextConfig = {
  images: { unoptimized: true },
  // Versão publicada, para o navegador saber quando há atualização. Fora da Vercel fica vazia e nada recarrega.
  env: { NEXT_PUBLIC_ATLAS_VERSAO: process.env.VERCEL_GIT_COMMIT_SHA || '' }
}
module.exports = nextConfig
