import { describe, it, expect } from "vitest";
import db, { ensureSeed, upsertCheckIn, listCheckIns } from "../src/lib/db";
import {
  enableProtection,
  lock,
  unlock,
  changePassword,
  disableProtection,
  unsealBlob,
  WrongPasswordError,
  hasSession,
} from "../src/lib/crypto";
import { addPhoto, files, text } from "./helpers";

async function setup() {
  await ensureSeed();
  const view = (await db.view_profiles.toArray())[0];
  const c = await upsertCheckIn("2026-03-01", 80, "nota privada");
  const p = await addPhoto(c.id, view.id, "cuerpo");
  return { c, p };
}

describe("proteccion con contrasena", () => {
  it("cifra fotos y notas en reposo y solo las abre con la contrasena", async () => {
    const { c, p } = await setup();
    await enableProtection("correcta-123");

    const raw = await db.check_ins.get(c.id);
    expect(raw!.notes.startsWith("BTQ1:")).toBe(true);
    expect(raw!.notes).not.toContain("privada");
    const stored = await text(files.get(p.display_path));
    expect(stored.startsWith("BTQ1")).toBe(true);
    expect(stored).not.toContain("FAKEJPEG");

    lock();
    expect(hasSession()).toBe(false);
    expect(await unsealBlob(files.get(p.display_path)!)).toBeNull();
    await expect(unlock("mala")).rejects.toBeInstanceOf(WrongPasswordError);

    await unlock("correcta-123");
    expect(await text(await unsealBlob(files.get(p.display_path)!))).toBe("FAKEJPEG-cuerpo");
    expect((await listCheckIns())[0].notes).toBe("nota privada");
  });

  it("las fotos nuevas con la app desbloqueada se guardan cifradas", async () => {
    await ensureSeed();
    await enableProtection("pw-1234567");
    const view = (await db.view_profiles.toArray())[0];
    const c = await upsertCheckIn("2026-03-02", null, "");
    const p = await addPhoto(c.id, view.id, "nueva");
    expect(await text(files.get(p.thumb_path))).not.toContain("FAKEJPEG");
  });

  it("cambiar contrasena: la vieja deja de funcionar", async () => {
    await setup();
    await enableProtection("vieja-123");
    await changePassword("vieja-123", "nueva-456");
    lock();
    await expect(unlock("vieja-123")).rejects.toBeInstanceOf(WrongPasswordError);
    await unlock("nueva-456");
  });

  it("desactivar devuelve todo en claro", async () => {
    const { p } = await setup();
    await enableProtection("pw-abcdefg");
    await disableProtection("pw-abcdefg");
    expect(await text(files.get(p.display_path))).toBe("FAKEJPEG-cuerpo");
  });
});
