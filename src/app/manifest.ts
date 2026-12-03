import type { MetadataRoute } from 'next';

// Manifiesto de la app instalable (PWA). En iPhone: Safari → Compartir → «Añadir a pantalla de inicio».
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'ArchiTechIA Portal',
    short_name: 'ArchiTechIA',
    description: 'Tareas, agenda y leads del portal de ArchiTechIA',
    start_url: '/m',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#0a0a18',
    theme_color: '#0a0a18',
    lang: 'es',
    icons: [
      { src: '/pwa/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/pwa/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/pwa/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
