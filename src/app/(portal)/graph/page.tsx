import { redirect } from 'next/navigation';

// El grafo vive dentro de Base de conocimiento (pestaña Grafo). Se conserva esta ruta para enlaces viejos.
export default function GrafoRedirect() {
  redirect('/documentos?tab=grafo');
}
