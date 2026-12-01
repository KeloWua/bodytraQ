"use client";

import { useCallback, useEffect, useState } from "react";
import db from "./db";
import { lastBackupAt } from "./backup";
import { protectionEnabled } from "./crypto";
import { isPersisted, listPaths } from "./storage";
import { isInstalled, isIOS } from "./env";
import { dataHealth, type HealthItem } from "./dataHealth";

// Estado de "Tus datos a salvo". `refresh` tras exportar, importar o
// cambiar la seguridad.
export function useDataHealth(deps: unknown[] = []) {
  const [items, setItems] = useState<HealthItem[] | null>(null);
  const [lastBackup, setLastBackup] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const [active, files, last, persisted, protection] = await Promise.all([
      db.photos.filter((p) => !p.deleted_at).toArray(),
      listPaths().catch(() => null),
      lastBackupAt(),
      isPersisted(),
      protectionEnabled(),
    ]);
    const onDisk = files ? new Set(files) : null;
    const missingPhotos = onDisk ? active.filter((p) => !onDisk.has(p.display_path)).length : 0;
    const photoCount = active.length;
    setLastBackup(last);
    setItems(
      dataHealth({
        photoCount,
        lastBackupAt: last,
        now: new Date(),
        installed: isInstalled(),
        persisted,
        protection,
        isIOS: isIOS(),
        missingPhotos,
      }),
    );
  }, []);

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh, ...deps]);

  return { items, lastBackup, refresh };
}
