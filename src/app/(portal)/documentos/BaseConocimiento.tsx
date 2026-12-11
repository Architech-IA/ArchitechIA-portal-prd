'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { FileText, Share2 } from 'lucide-react'
import { useSession } from 'next-auth/react'
import DocumentosView from './DocumentosView'
import GrafoView from '../graph/GrafoView'

// Base de conocimiento: documentos del repositorio y el grafo de notas, en pestañas (?tab=grafo).
export default function BaseConocimiento() {
  const router = useRouter()
  const sp = useSearchParams()
  // El grafo era solo para SUPERADMIN (/graph en proxy.ts): la pestaña conserva esa regla
  const { data: sesion } = useSession()
  const verGrafo = (sesion?.user as { role?: string } | undefined)?.role === 'SUPERADMIN'
  const tab = verGrafo && sp.get('tab') === 'grafo' ? 'grafo' : 'documentos'
  const ir = (t: 'documentos' | 'grafo') => router.push(t === 'grafo' ? '/documentos?tab=grafo' : '/documentos', { scroll: false })
  const boton = (t: 'documentos' | 'grafo', etiqueta: string, Icono: typeof FileText) => (
    <button key={t} onClick={() => ir(t)} className="flex items-center gap-1.5 text-[12px] px-3 py-1.5 rounded-lg transition-colors"
      style={{ background: tab === t ? 'rgba(249,115,22,0.15)' : 'transparent', border: `1px solid ${tab === t ? 'rgba(249,115,22,0.4)' : 'rgba(255,255,255,0.08)'}`, color: tab === t ? '#fdba74' : '#cbd5e1', fontWeight: tab === t ? 600 : 400 }}>
      <Icono size={13} /> {etiqueta}
    </button>
  )
  return (
    <div className="flex flex-col min-h-0 h-full">
      <div className="flex items-center gap-2 px-4 md:px-6 pt-4">
        {boton('documentos', 'Documentos', FileText)}
        {verGrafo && boton('grafo', 'Grafo', Share2)}
      </div>
      {tab === 'grafo'
        ? <div className="m-4 md:mx-6 rounded-2xl overflow-hidden" style={{ height: 'calc(100vh - 150px)', border: '1px solid rgba(255,255,255,0.08)' }}><GrafoView /></div>
        : <DocumentosView />}
    </div>
  )
}
