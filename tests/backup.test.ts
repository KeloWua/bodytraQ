import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import db, { ensureSeed, upsertCheckIn, listCheckIns } from "../src/lib/db";
import { exportBackup, importBackup } from "../src/lib/backup";
import { enableProtection, lock, unlock, unsealBlob } from "../src/lib/crypto";
import { addPhoto, files, text } from "./helpers";

async function seed() {
  await ensureSeed();
  const views = await db.view_profiles.toArray();
  const a = await upsertCheckIn("2026-01-01", 82.5, "inicio", undefined, { waist_cm: 90 });
  const b = await upsertCheckIn("2026-01-05", 81.9, "");
  await addPhoto(a.id, views[0].id, "a0");
  await addPhoto(b.id, views[0].id, "b0");
  await addPhoto(b.id, views[1 % views.length].id, "b1");
}

async function snapshot() {
  const photos = (await db.photos.toArray()).sort((x, y) => x.id.localeCompare(y.id));
  const blobs: Record<string, string> = {};
  for (const p of photos) blobs[p.display_path] = await text(files.get(p.display_path));
  return {
    checkIns: (await db.check_ins.toArray()).sort((x, y) => x.date.localeCompare(y.date)),
    photos,
    views: await db.view_profiles.toArray(),
    blobs,
  };
}

async function wipe() {
  await Promise.all(db.tables.map((t) => t.clear()));
  files.clear();
}

describe("copia de seguridad", () => {
  it("exportar -> borrar todo -> importar deja exactamente lo mismo", async () => {
    await seed();
    const before = await snapshot();
    const { blob } = await exportBackup();
    await wipe();
    const res = await importBackup(new File([blob], "copia.zip"));
    expect(res.ok).toBe(true);
    expect(await snapshot()).toEqual(before);
  });

  it("copia cifrada: viaja cifrada y se abre con su contrasena", async () => {
    await seed();
    await enableProtection("clave-copia");
    const { blob } = await exportBackup();
    await wipe();
    lock();
    expect((await importBackup(new File([blob], "c.zip"))).ok).toBe(true);
    const p = (await db.photos.toArray())[0];
    expect(await text(files.get(p.display_path))).not.toContain("FAKEJPEG");
    await unlock("clave-copia");
    expect(await text(await unsealBlob(files.get(p.display_path)!))).toMatch(/FAKEJPEG/);
    expect((await listCheckIns()).find((c) => c.date === "2026-01-01")!.notes).toBe("inicio");
  });

  it("sin bloqueo activo, la copia con contrasena no contiene nada legible", async () => {
    await seed();
    const { blob } = await exportBackup({ password: "solo-la-copia" });
    const zip = await JSZip.loadAsync(blob);
    for (const name of Object.keys(zip.files)) {
      if (zip.files[name].dir) continue;
      const content = await zip.files[name].async("string");
      expect(content).not.toContain("FAKEJPEG");
      expect(content).not.toContain("inicio");
    }
    // Los datos locales siguen en claro y sin proteccion
    expect(await text(files.get((await db.photos.toArray())[0].display_path))).toMatch(/FAKEJPEG/);

    await wipe();
    expect((await importBackup(new File([blob], "c.zip"))).ok).toBe(true);
    await expect(unlock("otra")).rejects.toThrow();
    await unlock("solo-la-copia");
    const p = (await db.photos.toArray())[0];
    expect(await text(await unsealBlob(files.get(p.display_path)!))).toMatch(/FAKEJPEG/);
    expect((await listCheckIns()).find((c) => c.date === "2026-01-01")!.notes).toBe("inicio");
  });

  it("rechaza un ZIP al que le falta una foto sin tocar los datos actuales", async () => {
    await seed();
    const { blob } = await exportBackup();
    const zip = await JSZip.loadAsync(blob);
    const victim = Object.keys(zip.files).find((n) => n.startsWith("files/") && !zip.files[n].dir)!;
    zip.remove(victim);
    const broken = await zip.generateAsync({ type: "blob" });
    const before = await snapshot();
    const res = await importBackup(new File([broken], "rota.zip"));
    expect(res.ok).toBe(false);
    expect(await snapshot()).toEqual(before);
  });
});
