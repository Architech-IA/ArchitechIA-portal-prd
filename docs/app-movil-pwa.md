# App móvil del portal (PWA) — 02/12/2026

App instalable en iPhone (y Android) sobre el portal, sin App Store ni cuenta de Apple.

## Instalar
Safari → `https://portal.architechia.co/m` → Compartir → **Añadir a pantalla de inicio**. Abre a pantalla completa en `/m`.
(Las notificaciones push de una PWA en iPhone solo funcionan instalada así, iOS 16.4+; aún no están implementadas.)

## Qué trae (solo lectura)
Barra inferior con 4 pestañas, datos de `GET /api/dashboard/personal` (sesión del portal, misma que el escritorio):
- **Inicio:** contadores (tareas abiertas, en progreso, reuniones a 14 días, leads), valor del pipeline, próxima reunión y tareas en progreso.
- **Tareas:** backlog asignado al usuario (prioridad, estado, puntos, solución; toca para ver la descripción).
- **Agenda:** reuniones de los próximos 14 días agrupadas por día, con botón «Unirse».
- **Leads:** leads asignados con valor estimado.
- Enlace «Abrir el portal completo». Se actualiza al volver a la app.

## Piezas
- `src/app/manifest.ts` (manifiesto, `start_url=/m`), iconos en `public/pwa/` (generados con sharp desde `public/icon.png`).
- `src/app/layout.tsx`: `viewport` con `viewportFit: cover`, `themeColor`, icono de Apple.
- `src/app/m/` (`layout.tsx`, `page.tsx`, `MobileApp.tsx`): pantalla móvil con zona segura (`env(safe-area-inset-*)`).
- `public/sw.js` + `public/m-offline.html`: service worker mínimo; los datos siempre van a la red y solo se muestra un aviso si no hay conexión al abrir.
- `src/proxy.ts`: `/manifest.webmanifest`, `/sw.js`, `/pwa/`, `/m-offline.html` como rutas públicas (sin eso redirigían a /login). `/m` sigue protegida.

## Decisiones y límites
- Solo lectura a propósito: `PUT /api/backlog/[id]` reescribe campos que esta pantalla no trae (p. ej. `fechaEjecucion`); cambiar estados desde el móvil requiere un endpoint parcial.
- Login con Google/Zoho dentro de la app instalada: no probado en un iPhone real.
- Probado: manifiesto, iconos y rutas (200), `/m` sin sesión redirige a login, y `/m` con el usuario `agente-qa` a 390×844 sin errores de consola (datos en cero porque ese usuario no tiene tareas). Herramienta: `/root/pw/capturar_movil.js` en la KVM4.
- Siguiente paso si hace falta App Store/push fiables: envolver con Capacitor (cuenta Apple Developer + Mac o compilación en la nube).
