# Decisiones

Registro corto de decisiones para no volver a discutirlas. La más reciente va arriba.

## 2026-12-01 — Integración y rediseño

- **Integración:** `pwa-mvp` recibe la punta `proto/var-medidas`, que ya contenía barra inferior, cámara, comparar, evolución, papelera, vistas 1–4, foto guía e importación. Se rescatan las notas en el timeline (`feat/notas-visibles-timeline` + `fix/notas-timeline-legibilidad`). Sus scripts de prueba sueltos se sustituyen por Vitest.
- **Variantes descartadas:** `proto/var-export` y `proto/var-resumen`. Ganó `var-medidas`.
- **Aparcado:** `feat/tutorial-inicial-test`. Los vídeos del tutorial no vuelven al repo, que es público.
- **`SCHEMA_VERSION`** es la versión del formato de copia, no la de Dexie. Las dos son independientes.
- **Copias siempre cifradas.** Si el bloqueo está desactivado, se pide una contraseña solo para la copia. Al importarla, la app queda protegida con esa contraseña. Coste aceptado: si se olvida, la copia no se puede abrir.
- **CSP con `connect-src 'self'`.** Ningún código puede enviar datos a otros dominios. Coste aceptado: añadir cualquier servicio externo obliga a tocar `public/_headers` a conciencia.
- **Autobloqueo** por defecto a 1 minuto (antes 5).
- **Sistema de color:** neutros cálidos y un único acento (arena en oscuro, tinta en claro) mediante los tokens `accent`, `accent-strong` y `on-accent`. La escala `zinc` se redefine en `globals.css` en lugar de renombrar 200 clases. Coste aceptado: el nombre `zinc` ya no describe el color real.
- **Líneas guía en cian** (`#3fd8ff`): es lo que mejor contrasta con la piel y con fondos variados.
