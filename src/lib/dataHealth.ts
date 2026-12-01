// "Tus datos a salvo": comprobaciones que explican, en lenguaje claro, que
// protege las fotos y que falta. Puras para poder probarlas.

export type HealthStatus = "ok" | "warn" | "info";

export interface HealthItem {
  id: "integrity" | "backup" | "install" | "persist" | "lock";
  status: HealthStatus;
  title: string;
  text: string;
}

export interface HealthInput {
  photoCount: number;
  lastBackupAt: string | null; // ISO
  now: Date;
  installed: boolean; // abierta como app (pantalla de inicio)
  persisted: boolean | null; // null = el navegador no lo dice
  protection: boolean;
  isIOS: boolean;
  missingPhotos?: number; // fotos registradas cuyo archivo no esta en el dispositivo
}

export const BACKUP_EVERY_DAYS = 14;

export function daysSince(iso: string | null, now: Date): number | null {
  if (!iso) return null;
  return Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000);
}

export function dataHealth(i: HealthInput): HealthItem[] {
  const items: HealthItem[] = [];
  const since = daysSince(i.lastBackupAt, i.now);

  if (i.missingPhotos && i.missingPhotos > 0) {
    items.push({
      id: "integrity",
      status: "warn",
      title: `${i.missingPhotos} foto${i.missingPhotos > 1 ? "s" : ""} no se encuentra${i.missingPhotos > 1 ? "n" : ""} en este dispositivo`,
      text: "Sus datos siguen registrados pero el archivo de la imagen ha desaparecido (el navegador pudo borrarlo). Importa tu última copia en Ajustes → Copia de seguridad para recuperarlas. BodyTRAQ no borrará esos registros.",
    });
  }

  if (i.photoCount === 0) {
    items.push({ id: "backup", status: "info", title: "Copia de seguridad", text: "Cuando tengas fotos, exporta una copia de vez en cuando." });
  } else if (since == null) {
    items.push({
      id: "backup",
      status: "warn",
      title: "Aún no tienes ninguna copia",
      text: "Tus fotos solo están en este dispositivo. Si se pierde, se rompe o el navegador borra los datos, no hay forma de recuperarlas. Exporta una copia y guárdala en tu PC o en tu nube (va cifrada).",
    });
  } else if (since >= BACKUP_EVERY_DAYS) {
    items.push({
      id: "backup",
      status: "warn",
      title: `Última copia hace ${since} días`,
      text: "Las fotos nuevas desde entonces solo están en este dispositivo. Exporta una copia nueva.",
    });
  } else {
    items.push({
      id: "backup",
      status: "ok",
      title: since === 0 ? "Copia hecha hoy" : `Última copia hace ${since} día${since === 1 ? "" : "s"}`,
      text: "Guarda el ZIP fuera del móvil (PC, Drive, iCloud). Si algo falla, lo importas y vuelve todo.",
    });
  }

  if (i.installed) {
    items.push({ id: "install", status: "ok", title: "App instalada", text: "Usas BodyTRAQ desde la pantalla de inicio: es lo más estable." });
  } else {
    items.push({
      id: "install",
      status: i.isIOS ? "warn" : "info",
      title: "Instálala en la pantalla de inicio",
      text: i.isIOS
        ? "En iPhone, Safari puede borrar los datos de webs que no visitas en unos días. Instalada no pasa. Safari → botón Compartir → «Añadir a pantalla de inicio». Ojo: la app instalada empieza vacía; exporta aquí e importa allí."
        : "Menú del navegador (⋮) → «Instalar app» o «Añadir a pantalla de inicio». Abre más rápido y el navegador protege mejor sus datos.",
    });
  }

  if (i.persisted === true) {
    items.push({ id: "persist", status: "ok", title: "Protegido contra borrado", text: "El navegador no borrará estos datos aunque falte espacio." });
  } else {
    items.push({
      id: "persist",
      status: i.photoCount > 0 ? "warn" : "info",
      title: "Sin protección contra borrado",
      text: "Si el dispositivo se queda sin espacio, el navegador podría borrar estos datos. Suele activarse sola al instalar la app y usarla a menudo. Mientras tanto, las copias son tu seguro.",
    });
  }

  items.push(
    i.protection
      ? { id: "lock", status: "ok", title: "Bloqueo con contraseña activo", text: "Fotos y notas están cifradas en el dispositivo y en las copias." }
      : {
          id: "lock",
          status: "info",
          title: "Bloqueo con contraseña desactivado",
          text: "Cualquiera con tu móvil desbloqueado podría abrir la app. Actívalo en Seguridad si lo compartes o lo prestas.",
        },
  );

  return items;
}

// El aviso de la pantalla de Fotos: solo lo mas importante, uno a la vez.
export function topWarning(items: HealthItem[]): HealthItem | null {
  const order: HealthItem["id"][] = ["integrity", "backup", "install", "persist"];
  for (const id of order) {
    const it = items.find((x) => x.id === id && x.status === "warn");
    if (it) return it;
  }
  return null;
}
