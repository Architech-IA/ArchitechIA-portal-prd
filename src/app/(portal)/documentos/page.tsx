import { Suspense } from 'react'
import BaseConocimiento from './BaseConocimiento'

export const dynamic = 'force-dynamic'

export default function PaginaDocumentos() {
  return <Suspense><BaseConocimiento /></Suspense>
}
