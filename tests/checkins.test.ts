import { describe, it, expect, vi, afterEach } from "vitest";
import db, {
  ensureSeed,
  upsertCheckIn,
  moveToTrash,
  restoreCheckIn,
  purgeExpired,
  listCheckIns,
  listTrashed,
  drainOutbox,
} from "../src/lib/db";
import { todayISO } from "../src/lib/utils";
import { addPhoto, files } from "./helpers";

afterEach(() => vi.useRealTimers());

describe("registros", () => {
  it("rechaza fechas futuras e invalidas", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 10, 30, 23, 59));
    await expect(upsertCheckIn("2026-12-01", 80, "")).rejects.toThrow(/futuro/);
    await expect(upsertCheckIn("2026-02-30", 80, "")).rejects.toThrow(/válida/);
    await expect(upsertCheckIn("2026-11-30", 80, "")).resolves.toMatchObject({ date: "2026-11-30" });
  });

  it("no permite dos registros el mismo dia", async () => {
    const day = todayISO();
    await upsertCheckIn(day, 80, "");
    await expect(upsertCheckIn(day, 81, "")).rejects.toThrow(/Ya tienes un registro/);
    expect(await db.check_ins.count()).toBe(1);
  });

  it("papelera: mover, restaurar con conflicto y purgar a los 30 dias", async () => {
    await ensureSeed();
    const view = (await db.view_profiles.toArray())[0];
    const c = await upsertCheckIn("2026-01-10", 80, "");
    await addPhoto(c.id, view.id, "a");
    await moveToTrash(c.id);
    expect(await listCheckIns()).toHaveLength(0);
    // Con el dia libre se puede crear otro registro en esa fecha
    const other = await upsertCheckIn("2026-01-10", 79, "");
    expect((await restoreCheckIn(c.id)).conflict).toBe(true);
    await moveToTrash(other.id);

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 29 * 86_400_000);
    expect(await purgeExpired()).toBe(0);
    vi.setSystemTime(Date.now() + 2 * 86_400_000);
    expect(await purgeExpired()).toBe(2);
    expect(await listTrashed()).toHaveLength(0);
    expect(await db.photos.count()).toBe(0);
    await drainOutbox();
    expect(files.size).toBe(0);
  });
});
