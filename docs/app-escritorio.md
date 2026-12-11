# App de escritorio del portal (Electron) — 10/12/2026

App de Windows que abre el portal de producción en su propia ventana. No tiene una copia del portal: todo lo que se despliega en el portal aparece en la app sin reinstalar.

## Por qué Electron
Comparamos las opciones en esta PC, con arranque en caliente:

- **Electron:** ~725 ms. Fue la más rápida y estable; es el mismo enfoque que usan Claude Desktop, T3 Code y Codex.
- **Edge en modo app:** el mismo motor, pero sin barra propia ni bandeja.
- **Tauri (WebView2):** más liviano en disco, pero no fue más rápido.

## Código fuente e instalador
- **Fuente:** `C:\Users\ACER\Documents\ArchiTechIA-Desktop\` en la PC del usuario. **Todavía no está en ningún repositorio.**
- **Instaladores NSIS:** en `dist\`, de unos 116 MB. La versión vigente es **0.3.2**. No están firmados, así que Windows SmartScreen avisa al instalar.
- **Compilar:** `npx electron-builder --win nsis`. Si falta el binario de Electron, antes hay que correr `node node_modules/electron/install.js`.

## Piezas
- **`main.js`:**
  - Ventana sin marco (`titleBarStyle: 'hidden'`, `titleBarOverlay` de 36 px, color `#0a0a18`).
  - El portal se carga en un `WebContentsView` (partición `persist:portal`) por debajo de la barra.
  - Una sola instancia, ícono en la bandeja y enlaces `architechia://`.
  - Se quita "Electron" del user-agent.
  - La navegación solo se permite al portal, a Google y a Zoho (para el inicio de sesión).
  - A cada petición al portal se le añade la cabecera `X-ArchiTechIA-Desktop: <versión>`.
- **Barra de título** (`titlebar.html`, `titlebar.js`, `preload-barra.js`):
  - Logo, atrás, adelante, recargar e inicio.
  - Título de la sección actual.
  - Botón **Buscar** (Ctrl K) y **campana** con el contador de no leídas.
  - Los botones de minimizar, maximizar y cerrar los dibuja Windows.
- **`preload-portal.js`:** expone `window.architechiaDesktop`, que el portal usa para enviar a la barra el número de notificaciones y el título.
- **Ícono:** `build/icon.png`. Es el águila de `file.png` recortada sin el texto y con fondo transparente.

## Cómo cambia el portal dentro de la app
Cuando llega la cabecera `X-ArchiTechIA-Desktop`, `src/app/(portal)/layout.tsx` activa la propiedad `escritorio`:

- **`TopBar`:** desaparecen la fecha, la búsqueda, la pantalla completa y la campana, porque ya están en la barra de la app.
  - Solo queda una franja compacta de 40 px en las páginas que tienen acciones propias o un botón de volver.
  - El panel de notificaciones se abre arriba a la derecha.
- **Barra de la app → portal:** la búsqueda y la campana se comunican con los eventos `open-global-search` y `architechia:notificaciones`.
- **Sidebar** (`PortalLayoutClient.tsx`): sin logo y sin la franja de cabecera.
  - El botón `>>`/`<<` del menú sirve para expandir y para colapsar.
- **En el navegador web todo sigue igual.**

Commits: `006db4b`, `7c49957` y `f0fd373`.

## Actualizaciones
- **Cambios del portal:** aparecen solos, porque la app carga producción.
- **Cambios de la app en sí** (barra, ícono, Electron): hay que reinstalar.
  - Se cierra la app desde la bandeja con **Salir** y se ejecuta el instalador nuevo.
  - Más adelante se podría usar `electron-updater` publicando los instaladores en la KVM4.

## Pendiente
- Pasar la fuente a un repositorio (por ejemplo `desktop/` dentro del portal).
- Probar con una sesión real dentro de la app: inicio de sesión con Google y Zoho, búsqueda y campana.
- Firma de código y actualización automática.
