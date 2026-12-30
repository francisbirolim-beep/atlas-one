'use client'
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { abreDosDoisLados, aparenciaDoVidro, corDoAluminio, destinosAbertos, type Peca3D } from '@/lib/porta3d'

type Estado = 'fechada' | 'esquerda' | 'direita'
export default function Porta3D({ peca }: { peca: Peca3D }) {
  const caixa = useRef<HTMLDivElement>(null), estado = useRef<Estado>('fechada'), [aberta, setAberta] = useState<Estado>('fechada'), [falhou, setFalhou] = useState(false), dois = abreDosDoisLados(peca)
  const mudar = (e: Estado) => { estado.current = e; setAberta(e) }
  useEffect(() => {
    const el = caixa.current; if (!el) return
    let r: THREE.WebGLRenderer
    try { r = new THREE.WebGLRenderer({ antialias: true }) } catch { setFalhou(true); return }
    const L = peca.largura / 1000, A = peca.altura / 1000, cena = new THREE.Scene(); cena.background = new THREE.Color('#e9eef1')
    r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); r.shadowMap.enabled = true; r.domElement.style.touchAction = 'none'; el.appendChild(r.domElement)
    const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 100), controles = new OrbitControls(camera, r.domElement), piso = peca.janela ? 1 : 0, centro = new THREE.Vector3(0, piso + A / 2, 0)
    cena.add(new THREE.HemisphereLight('#ffffff', '#b9b2a6', 1.7)); const sol = new THREE.DirectionalLight('#ffffff', 2.2); sol.position.set(L, A * 2 + 2, 4); sol.castShadow = true; sol.shadow.mapSize.set(1024, 1024); Object.assign(sol.shadow.camera, { left: -L - 2, right: L + 2, top: A + 3, bottom: -2 }); cena.add(sol)
    const aluminio = new THREE.MeshStandardMaterial({ color: corDoAluminio(peca.cor), metalness: 0.35, roughness: 0.5 }), av = aparenciaDoVidro(peca.vidro), vidro = new THREE.MeshPhysicalMaterial({ color: av.cor, transparent: true, opacity: av.opacidade, roughness: 0.12, metalness: 0, side: THREE.DoubleSide, depthWrite: false })
    const parede = new THREE.MeshStandardMaterial({ color: '#f7f4ee', roughness: 0.95 }), chao = new THREE.MeshStandardMaterial({ color: '#cdc6ba', roughness: 0.9 }), pessoa = new THREE.MeshStandardMaterial({ color: '#7b8794', roughness: 0.9 })
    const bloco = (pai: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = m !== vidro && m !== parede; o.receiveShadow = true; pai.add(o); return o }
    const n = peca.folhas, passo = 0.045, fundo = passo * n + 0.03, m = 0.05, lateral = 1.5, alto = piso + A + 0.5
    bloco(cena, lateral, alto, fundo, -L / 2 - lateral / 2, alto / 2, 0, parede); bloco(cena, lateral, alto, fundo, L / 2 + lateral / 2, alto / 2, 0, parede); bloco(cena, L, 0.5, fundo, 0, piso + A + 0.25, 0, parede); if (piso) bloco(cena, L, piso, fundo, 0, piso / 2, 0, parede)
    const base = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), chao); base.rotation.x = -Math.PI / 2; base.position.y = -0.002; base.receiveShadow = true; cena.add(base)
    for (const s of [-1, 1]) bloco(cena, m, A, fundo + 0.01, s * (L / 2 - m / 2), piso + A / 2, 0, aluminio); bloco(cena, L, m, fundo + 0.01, 0, piso + A - m / 2, 0, aluminio); bloco(cena, L, m * 0.6, fundo + 0.01, 0, piso + m * 0.3, 0, aluminio)
    const b = peca.bandeira / 1000, util = A - b
    if (b > 0) { bloco(cena, L, m, fundo + 0.01, 0, piso + util, 0, aluminio); bloco(cena, L - 2 * m, b - m, 0.008, 0, piso + util + b / 2, 0, vidro) }
    const w = (L - 2 * m) / n, sobra = n > 1 ? 0.04 : 0, posX = (i: number) => -L / 2 + m + w * (i + 0.5), h = util - m - (b > 0 ? 0 : m * 0.4), p = 0.06, baixo = piso + m * 0.6
    const folhas = Array.from({ length: n }, (_, i) => {
      const g = new THREE.Group(), z = (i - (n - 1) / 2) * passo, lw = w + sobra, e = 0.032; g.position.set(posX(i), 0, z)
      for (const s of [-1, 1]) bloco(g, p, h, e, s * (lw / 2 - p / 2), baixo + h / 2, 0, aluminio); bloco(g, lw, p, e, 0, baixo + h - p / 2, 0, aluminio); bloco(g, lw, p * 1.4, e, 0, baixo + p * 0.7, 0, aluminio)
      if (peca.travessa) bloco(g, lw, p, e, 0, piso + peca.travessa / 1000, 0, aluminio); bloco(g, lw - 2 * p, h - 2.4 * p, 0.008, 0, baixo + h / 2 + p * 0.2, 0, vidro)
      cena.add(g); return g
    })
    // Pessoa de 1,70 m ao lado, para dar noção do tamanho.
    const gente = new THREE.Group(), corpo = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 1.02, 6, 16), pessoa), cabeca = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 16), pessoa); corpo.position.y = 0.7; corpo.scale.z = 0.65; cabeca.position.y = 1.58; for (const x of [corpo, cabeca]) { x.castShadow = true; gente.add(x) }; gente.position.set(-L / 2 - 0.55, 0, 0.75); cena.add(gente)
    controles.target.copy(centro); controles.enablePan = false; controles.enableDamping = true; controles.maxPolarAngle = Math.PI / 2 - 0.02
    const longe = () => { const t = Math.tan(camera.fov * Math.PI / 360); return Math.max((Math.max(piso + A, 1.75) * 0.62) / t, (L / 2 + 0.75) / (t * camera.aspect)) + 0.6 }
    const medir = () => { const W = el.clientWidth || 1, H = el.clientHeight || 1; r.setSize(W, H); camera.aspect = W / H; camera.updateProjectionMatrix(); const d = longe(); controles.minDistance = d * 0.35; controles.maxDistance = d * 1.8; return d }
    const d0 = medir(); camera.position.set(d0 * 0.3, centro.y + d0 * 0.12, d0 * 0.95)
    const olho = new ResizeObserver(() => { medir() }); olho.observe(el)
    let mexeu = false, x0 = 0, y0 = 0; const raio = new THREE.Raycaster()
    const desce = (e: PointerEvent) => { mexeu = true; x0 = e.clientX; y0 = e.clientY }
    const sobe = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - x0, e.clientY - y0) > 8) return
      const q = r.domElement.getBoundingClientRect(); raio.setFromCamera(new THREE.Vector2((e.clientX - q.left) / q.width * 2 - 1, -(e.clientY - q.top) / q.height * 2 + 1), camera)
      const toque = raio.intersectObjects(folhas, true)[0]; if (toque) mudar(estado.current !== 'fechada' ? 'fechada' : toque.point.x > 0 ? 'direita' : 'esquerda')
    }
    r.domElement.addEventListener('pointerdown', desce); r.domElement.addEventListener('pointerup', sobe)
    const parado = window.matchMedia('(prefers-reduced-motion: reduce)').matches, inicio = performance.now(); let quadro = 0, antes = inicio
    const desenhar = (t: number) => {
      quadro = requestAnimationFrame(desenhar); const dt = Math.min(0.05, (t - antes) / 1000); antes = t
      const alvo = estado.current === 'fechada' ? null : destinosAbertos(peca, estado.current); folhas.forEach((g, i) => { const x = posX(alvo ? alvo[i] : i); g.position.x = parado ? x : g.position.x + (x - g.position.x) * (1 - Math.exp(-4 * dt)) })
      if (!mexeu && !parado) { const a = 0.3 + Math.sin((t - inicio) / 3000) * 0.4, d = longe(); camera.position.set(Math.sin(a) * d, centro.y + d * 0.12, Math.cos(a) * d) }
      controles.update(); r.render(cena, camera)
    }
    quadro = requestAnimationFrame(desenhar)
    return () => { cancelAnimationFrame(quadro); olho.disconnect(); r.domElement.removeEventListener('pointerdown', desce); r.domElement.removeEventListener('pointerup', sobe); controles.dispose(); cena.traverse(o => { const x = o as THREE.Mesh; x.geometry?.dispose() }); for (const x of [aluminio, vidro, parede, chao, pessoa]) x.dispose(); r.dispose(); r.domElement.remove() }
  }, [peca])
  const botao = 'min-h-12 flex-1 rounded-xl px-4 text-base font-bold'
  if (falhou) return <p className="m-auto max-w-sm p-6 text-center">Este aparelho não consegue mostrar o 3D. Tente abrir em outro celular ou computador.</p>
  return <><div ref={caixa} role="img" aria-label="Peça em 3D. Arraste para girar e toque para abrir ou fechar." className="min-h-0 flex-1 overflow-hidden" /><div className="mx-auto flex w-full max-w-lg gap-2 p-3">{aberta !== 'fechada' ? <button type="button" onClick={() => mudar('fechada')} className={`${botao} bg-slate-900 text-white`}>Fechar</button> : dois ? <><button type="button" onClick={() => mudar('esquerda')} className={`${botao} bg-slate-900 text-white`}>← Abrir</button><button type="button" onClick={() => mudar('direita')} className={`${botao} bg-slate-900 text-white`}>Abrir →</button></> : <button type="button" onClick={() => mudar('direita')} className={`${botao} bg-slate-900 text-white`}>Abrir</button>}</div></>
}
