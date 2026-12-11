import { redirect } from 'next/navigation';

// Workflows vive dentro de Oficina (Trabajo › Workflows). Se conserva esta ruta para enlaces viejos.
export default function WorkflowsRedirect() {
  redirect('/oficina?view=workflows');
}
