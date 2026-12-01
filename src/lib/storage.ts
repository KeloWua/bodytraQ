// Almacenamiento de imagenes: OPFS (Origin Private File System) unicamente.
//
// Decision del usuario (setup.md): las imagenes viven en OPFS, el sistema de
// archivos privado del navegador. NO hay fallback a IndexedDB ni a memoria:
// si OPFS no existe en este navegador, las fotos NO se guardan y la app lo
// dice claramente en lugar de aparentar persistencia.

let cachedSupport: boolean | null = null;
let cachedReason = "";

// Motivo del ultimo chequeo (vacio si OPFS funciona). Solo informativo.
export function opfsReason(): string {
  return cachedReason;
}

// Chequeo NO mutante: no crea ni escribe ni borra archivos. Comprueba que
// existe la API, que el directorio raiz se abre y que el navegador sabe
// escribir (createWritable). Guarda el motivo para mostrarlo al usuario.
export async function opfsSupported(): Promise<boolean> {
  if (cachedSupport !== null) return cachedSupport;
  cachedSupport = false;
  if (typeof navigator === "undefined" || !navigator.storage?.getDirectory) {
    cachedReason = "sin-api";
    return false;
  }
  try {
    await navigator.storage.getDirectory();
  } catch (e) {
    cachedReason = "error-directorio:" + ((e as Error)?.name ?? "desconocido");
    return false;
  }
  if (
    typeof FileSystemFileHandle === "undefined" ||
    typeof FileSystemFileHandle.prototype.createWritable !== "function"
  ) {
    cachedReason = "sin-escritura";
    return false;
  }
  cachedReason = "";
  cachedSupport = true;
  return true;
}

async function rootDir(): Promise<FileSystemDirectoryHandle> {
  return navigator.storage.getDirectory();
}

export async function saveBlob(path: string, blob: Blob): Promise<void> {
  const dir = await rootDir();
  const handle = await dir.getFileHandle(path, { create: true });
  const w = await handle.createWritable();
  await w.write(blob);
  await w.close();
}

export async function readBlob(path: string): Promise<Blob | null> {
  try {
    const dir = await rootDir();
    const handle = await dir.getFileHandle(path);
    return await handle.getFile();
  } catch {
    return null;
  }
}

export async function deleteBlob(path: string): Promise<void> {
  try {
    const dir = await rootDir();
    await dir.removeEntry(path);
  } catch {
    // No existe: nada que borrar.
  }
}

export async function listPaths(): Promise<string[]> {
  const out: string[] = [];
  // TS no tipa aun las iteraciones del File System Access API.
  const dir = (await rootDir()) as FileSystemDirectoryHandle & {
    keys(): AsyncIterableIterator<string>;
  };
  for await (const key of dir.keys()) out.push(key);
  return out;
}

export interface Quota {
  usage: number;
  quota: number;
}

export async function storageEstimate(): Promise<Quota | null> {
  try {
    const e = await navigator.storage.estimate();
    if (e.usage === undefined || e.quota === undefined) return null;
    return { usage: e.usage, quota: e.quota };
  } catch {
    return null;
  }
}

// Pide al navegador que NO borre los datos de la app cuando falte espacio.
// Chrome lo concede a PWAs instaladas o muy usadas; Safari protege mejor las
// apps anadidas a la pantalla de inicio. Devuelve si quedo persistente.
export async function requestPersistence(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function isPersisted(): Promise<boolean | null> {
  try {
    return navigator.storage?.persisted ? await navigator.storage.persisted() : null;
  } catch {
    return null;
  }
}

// Cache de object URLs por path para no releer OPFS en cada render.
const urlCache = new Map<string, string>();

export async function objectUrl(path: string): Promise<string | null> {
  const hit = urlCache.get(path);
  if (hit) return hit;
  const raw = await readBlob(path);
  if (!raw) return null;
  // Descifrado transparente cuando la proteccion esta activa (importacion
  // diferida para no crear ciclo de modulos en frio).
  const { unsealBlob } = await import("./crypto");
  const blob = await unsealBlob(raw);
  if (!blob) return null; // cifrado y sin sesion: la UI muestra la pantalla de bloqueo
  const url = URL.createObjectURL(blob);
  urlCache.set(path, url);
  return url;
}

// Al bloquear o recifrar: suelta las URLs en memoria de fotos descifradas.
export function clearUrlCache(): void {
  for (const url of urlCache.values()) URL.revokeObjectURL(url);
  urlCache.clear();
}

export function revokeUrl(path: string): void {
  const hit = urlCache.get(path);
  if (hit) {
    URL.revokeObjectURL(hit);
    urlCache.delete(path);
  }
}

// Recuperacion de arranque: borra archivos de OPFS que ninguna fila de fotos
// referencia (restos de un guardado interrumpido a mitad). El guardado escribe
// primero los archivos y despues la fila en Dexie; si algo falla entre medias,
// el archivo quedaria huerfano y esta pasada lo limpia. No es una transaccion
// atomica: es escritura ordenada + limpieza de huerfanos.
// Que archivos son huerfanos (sin fila en la base de datos) y se pueden borrar.
// Salvaguarda: si la base de datos no referencia NINGUN archivo pero hay
// fotos en disco, lo mas probable es que se haya perdido la base de datos, no
// que todo sean huerfanos: no se borra nada, los archivos son lo unico que queda.
export function orphansToDelete(paths: string[], referencedPaths: Set<string>): string[] {
  if (referencedPaths.size === 0 && paths.length > 0) return [];
  return paths.filter((p) => !referencedPaths.has(p));
}

export async function sweepOrphans(referencedPaths: Set<string>): Promise<number> {
  let removed = 0;
  try {
    for (const p of orphansToDelete(await listPaths(), referencedPaths)) {
      await deleteBlob(p);
      removed += 1;
    }
  } catch {
    // Si el listado falla, no borramos nada por precaucion.
    return removed;
  }
  return removed;
}
