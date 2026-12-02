import { describe, it, expect, vi } from "vitest";
import type { CheckIn } from "../src/lib/db";
import { trendLine, weeklyRate, consistency, measureChanges, buildTips } from "../src/lib/insights";
import { dataHealth, topWarning } from "../src/lib/dataHealth";
import { markBackupDone, lastBackupAt } from "../src/lib/backup";

function ci(date: string, weight_kg: number | null, extra: Partial<CheckIn> = {}): CheckIn {
  return {
    id: date, date, active_key: date, weight_kg, notes: "",
    created_at: "", updated_at: "", deleted_at: null, ...extra,
  } as CheckIn;
}

describe("analisis", () => {
  it("tendencia: media de los ultimos 7 dias", () => {
    const t = trendLine([
      { date: "2026-01-01", value: 80 },
      { date: "2026-01-03", value: 82 },
      { date: "2026-01-09", value: 78 },
    ]);
    expect(t.map((p) => p.value)).toEqual([80, 81, 80]); // el 9 promedia el 3 y el 9
  });

  it("ritmo semanal: necesita 3 registros en 10+ dias", () => {
    expect(weeklyRate([{ date: "2026-01-01", value: 80 }, { date: "2026-01-20", value: 78 }])).toBeNull();
    const r = weeklyRate([
      { date: "2026-01-01", value: 80 },
      { date: "2026-01-08", value: 79.5 },
      { date: "2026-01-15", value: 79 },
    ]);
    expect(r).toBeCloseTo(-0.5, 2);
  });

  it("constancia", () => {
    const c = consistency(["2026-01-01", "2026-01-04", "2026-01-11"], "2026-01-21");
    expect(c).toEqual({ total: 3, last30: 3, daysSinceLast: 10, medianGap: 5 });
  });

  it("cambios de medidas solo con 2+ registros", () => {
    const m = measureChanges([ci("2026-01-01", 80, { waist_cm: 90 }), ci("2026-02-01", 80, { waist_cm: 87.5 })]);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ key: "waist_cm", delta: -2.5, days: 31 });
  });
});

describe("consejos", () => {
  it("detecta saltos normales de agua y recomposicion", () => {
    const data = [
      ci("2026-01-01", 80, { waist_cm: 90 }),
      ci("2026-01-02", 81.2),
      ci("2026-01-15", 80.2),
      ci("2026-02-01", 80.3, { waist_cm: 88 }),
    ];
    const ids = buildTips(data, "2026-02-02", 10).map((t) => t.id);
    expect(ids).toContain("noise");
    expect(ids).toContain("recomp");
    expect(ids).not.toContain("gap");
  });

  it("avisa de huecos largos y de ritmo muy rapido", () => {
    const data = [ci("2026-01-01", 80), ci("2026-01-08", 78.8), ci("2026-01-15", 77.6)];
    const ids = buildTips(data, "2026-01-30", 10).map((t) => t.id);
    expect(ids[0]).toBe("gap");
    expect(ids).toContain("fast");
  });

  it("siempre devuelve como maximo `max` consejos", () => {
    expect(buildTips([], "2026-01-01", 2).length).toBeLessThanOrEqual(2);
  });
});

describe("tus datos a salvo", () => {
  const base = {
    photoCount: 5, lastBackupAt: null, now: new Date("2026-03-01T12:00:00Z"),
    installed: true, persisted: true, protection: true, isIOS: false,
  };

  it("sin copia con fotos es el aviso principal", () => {
    expect(topWarning(dataHealth(base))?.id).toBe("backup");
  });

  it("copia reciente: todo en verde, sin aviso", () => {
    const items = dataHealth({ ...base, lastBackupAt: "2026-02-25T10:00:00Z" });
    expect(items.every((i) => i.status === "ok")).toBe(true);
    expect(topWarning(items)).toBeNull();
  });

  it("copia vieja e iPhone sin instalar avisan", () => {
    const items = dataHealth({ ...base, lastBackupAt: "2026-02-01T10:00:00Z", installed: false, isIOS: true });
    expect(items.find((i) => i.id === "backup")?.status).toBe("warn");
    expect(items.find((i) => i.id === "install")?.status).toBe("warn");
  });

  it("guarda y lee la fecha de la ultima copia", async () => {
    expect(await lastBackupAt()).toBeNull();
    await markBackupDone("2026-03-01T00:00:00.000Z");
    expect(await lastBackupAt()).toBe("2026-03-01T00:00:00.000Z");
  });
});

describe("integridad", () => {
  it("fotos sin archivo son el aviso mas importante", () => {
    const items = dataHealth({
      photoCount: 3, lastBackupAt: null, now: new Date(), installed: false,
      persisted: false, protection: false, isIOS: true, missingPhotos: 2,
    });
    expect(topWarning(items)?.id).toBe("integrity");
    expect(topWarning(items)?.title).toMatch(/2 fotos/);
  });

  it("el barrido no borra nada si la base de datos no referencia ningun archivo", async () => {
    const { orphansToDelete } = await vi.importActual<typeof import("../src/lib/storage")>("../src/lib/storage");
    expect(orphansToDelete(["a.jpg", "b.jpg"], new Set())).toEqual([]);
    expect(orphansToDelete(["a.jpg", "b.jpg"], new Set(["a.jpg"]))).toEqual(["b.jpg"]);
  });
});

describe("contexto del registro", () => {
  it("semana, cambio vs anterior con peso y vs inicio", async () => {
    const { checkInContext, fmtDelta } = await import("../src/lib/insights");
    const data = [ci("2026-01-01", 84), ci("2026-01-05", null), ci("2026-01-10", 83.2), ci("2026-01-20", 82.9)];
    expect(checkInContext(data, 0)).toEqual({ week: 1, daysFromStart: 0, weightDeltaPrev: null, weightDeltaStart: null });
    expect(checkInContext(data, 2)).toMatchObject({ week: 2, weightDeltaPrev: -0.8, weightDeltaStart: -0.8 });
    expect(checkInContext(data, 3)).toMatchObject({ week: 3, daysFromStart: 19, weightDeltaPrev: -0.3, weightDeltaStart: -1.1 });
    expect(checkInContext(data, 1)).toMatchObject({ weightDeltaPrev: null, weightDeltaStart: null });
    expect([fmtDelta(-1.1), fmtDelta(0.4), fmtDelta(0.01)]).toEqual(["−1,1", "+0,4", "±0"]);
  });
});

describe("compartir: texto de la imagen", () => {
  it("solo muestra lo que eliges; el peso va apagado por defecto", async () => {
    const { captionFor, DEFAULT_SHARE } = await import("../src/lib/share");
    const data = [ci("2026-01-01", 84), ci("2026-01-20", 82.9)];
    const def = captionFor(data, 1, DEFAULT_SHARE, "kg");
    expect(def.main).toBeNull();
    expect(def.details.join(" | ")).toMatch(/20 ene 2026 \| Semana 3/);
    const all = captionFor(data, 1, { ...DEFAULT_SHARE, weight: true, change: true, date: false, week: false }, "kg");
    expect(all).toEqual({ main: "82,9 kg", details: ["−1,1 kg desde el inicio"] });
    const none = captionFor(data, 1, { ...DEFAULT_SHARE, date: false, week: false }, "kg");
    expect(none).toEqual({ main: null, details: [] });
  });
});
