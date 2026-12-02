# Decisiones

Registro corto de decisiones para no volver a discutirlas. La más reciente va arriba.

## 2026-12-02 — Compartir y timelapse

- **Todo se compone en el dispositivo** (canvas + MediaRecorder). Sin servidores ni librerías externas, compatible con la CSP. Solo sale lo que el usuario envía con el menú Compartir del sistema, o lo que guarda.
- **Datos opcionales:** fecha, semana, peso, cambio desde el inicio y marca. **El peso y el cambio van apagados por defecto** por ser datos sensibles. La elección se recuerda (`bt-share-opts`).
- **Tapar cara:** pixela la franja superior con altura ajustable. Se usa pixelado y no `ctx.filter` porque este no funciona en todos los Safari.
- **Timelapse:** MP4 si el navegador lo permite (si no, WebM), a 720×960, con fundido. Solo hay 2 fotogramas en memoria a la vez para que funcione con cientos de registros en el móvil.

## 2026-12-02 — Inicio más visual

- **Cabecera de Fotos:** fecha en grande, «Semana N» del seguimiento y el peso con su cambio respecto al registro anterior y desde el inicio. Los cambios se muestran neutros (sin verde/rojo): bajar no siempre es el objetivo.
- **Tira de miniaturas** con todas las fechas (foto de la primera vista). Se cargan solo miniaturas, de la más reciente a la más antigua.
- **«Antes y ahora»** al abrir Evolución: primera y última foto de la primera vista con fotos en 2 registros o más.
- **Aviso de copia en una línea.** La explicación completa sigue en Ajustes.
- **Números con coma decimal** (es-ES) en toda la app.

## 2026-12-01 — Datos a salvo, análisis y consejos

- **"Tus datos a salvo"** en Ajustes: integridad, copia, instalación, protección contra borrado y bloqueo, cada uno explicado. En Fotos solo se muestra el aviso más importante, y se puede posponer 3 días.
- **Recordatorio de copia** a los 14 días. La fecha de la última copia se guarda en `meta` (id `backup`).
- **Integridad:** si una foto registrada no tiene su archivo, se avisa y se propone importar la copia. Nunca se borra el registro automáticamente.
- **El barrido de huérfanos no borra nada** si la base de datos no referencia ningún archivo (probable pérdida de la base de datos).
- **Análisis:** tendencia con media de 7 días (solo peso, con 4 o más registros), ritmo semanal por regresión (3 o más registros en 10 o más días), constancia y cambios de medidas. Consejos según los propios datos, con aviso de que son orientativos y no consejo médico.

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
