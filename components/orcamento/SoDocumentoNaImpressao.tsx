'use client'
import { useEffect } from 'react'

/** Na impressão sai só o elemento .documento-impresso, sem menu, topo ou botões, e em quantas páginas precisar. A tela fica clara enquanto o documento está aberto: papel não tem tema escuro. */
export default function SoDocumentoNaImpressao({ paisagem }: { paisagem?: boolean }) {
  useEffect(() => {
    const raiz = document.documentElement; let tema = raiz.dataset.atlasTheme
    const clarear = () => { if (raiz.dataset.atlasTheme !== 'claro') { tema = raiz.dataset.atlasTheme; raiz.dataset.atlasTheme = 'claro'; raiz.style.colorScheme = 'light' } }
    clarear(); const vigia = new MutationObserver(clarear); vigia.observe(raiz, { attributes: true, attributeFilter: ['data-atlas-theme'] })
    return () => { vigia.disconnect(); if (tema) { raiz.dataset.atlasTheme = tema; raiz.style.colorScheme = tema === 'escuro' ? 'dark' : 'light' } }
  }, [])
  return <style>{`
@page { size: A4 ${paisagem ? 'landscape' : 'portrait'}; margin: 10mm 13mm; }
@media print {
  html, body { background: #fff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body *:not(:has(.documento-impresso)):not(.documento-impresso):not(.documento-impresso *) { display: none !important; }
  body *:has(.documento-impresso) { display: block !important; position: static !important; width: auto !important; max-width: none !important; height: auto !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; overflow: visible !important; background: #fff !important; transform: none !important; }
  .documento-impresso { max-width: none !important; margin: 0 !important; padding: 0 !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; background: #fff !important; color: #0f172a !important; }
  .documento-impresso .nao-imprimir { display: none !important; }
  .quebra-evitar { break-inside: avoid; }
}`}</style>
}
