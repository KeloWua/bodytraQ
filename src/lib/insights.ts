// Analisis de los datos de uno mismo: funciones puras (sin base de datos ni
// navegador) para poder probarlas con tests. Nada de esto es consejo medico:
// son lecturas de tus propios numeros y buenas practicas generales.

import type { CheckIn } from "./db";
import { MEASUREMENT_FIELDS, type MeasurementKey } from "./utils";

export interface Point {
  date: string; // YYYY-MM-DD
  value: number;
}

const DAY = 86_400_000;

export function dateMs(iso: string): number {
  return Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
}

export function daysBetween(a: string, b: string): number {
  return Math.round((dateMs(b) - dateMs(a)) / DAY);
}

// Tendencia: media de los registros de los ultimos 7 dias (incluido el dia).
// Suaviza las subidas y bajadas de agua/comida sin inventar datos.
export function trendLine(points: Point[], windowDays = 7): Point[] {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  return sorted.map((p, i) => {
    let sum = 0;
    let n = 0;
    for (let j = i; j >= 0 && daysBetween(sorted[j].date, p.date) < windowDays; j--) {
      sum += sorted[j].value;
      n++;
    }
    return { date: p.date, value: Math.round((sum / n) * 100) / 100 };
  });
}

// Ritmo semanal por regresion lineal en los ultimos `days` dias. Necesita al
// menos 3 registros que cubran 10 dias o mas; si no, no hay ritmo fiable.
export function weeklyRate(points: Point[], days = 28): number | null {
  if (points.length === 0) return null;
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  const last = sorted[sorted.length - 1].date;
  const win = sorted.filter((p) => daysBetween(p.date, last) <= days);
  if (win.length < 3 || daysBetween(win[0].date, last) < 10) return null;
  const xs = win.map((p) => daysBetween(win[0].date, p.date));
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = win.reduce((a, p) => a + p.value, 0) / win.length;
  let num = 0;
  let den = 0;
  xs.forEach((x, i) => {
    num += (x - mx) * (win[i].value - my);
    den += (x - mx) ** 2;
  });
  if (den === 0) return null;
  return Math.round((num / den) * 7 * 100) / 100;
}

export interface Consistency {
  total: number;
  last30: number;
  daysSinceLast: number | null;
  medianGap: number | null; // dias tipicos entre registros
}

export function consistency(dates: string[], today: string): Consistency {
  const sorted = [...new Set(dates)].sort();
  const gaps: number[] = [];
  for (let i = 1; i < sorted.length; i++) gaps.push(daysBetween(sorted[i - 1], sorted[i]));
  gaps.sort((a, b) => a - b);
  const medianGap =
    gaps.length === 0
      ? null
      : gaps.length % 2
        ? gaps[(gaps.length - 1) / 2]
        : (gaps[gaps.length / 2 - 1] + gaps[gaps.length / 2]) / 2;
  return {
    total: sorted.length,
    last30: sorted.filter((d) => daysBetween(d, today) < 30 && daysBetween(d, today) >= 0).length,
    daysSinceLast: sorted.length ? daysBetween(sorted[sorted.length - 1], today) : null,
    medianGap,
  };
}

export interface MeasureChange {
  key: MeasurementKey;
  label: string;
  first: number;
  last: number;
  delta: number;
  days: number;
}

// Cambio de cada medida entre su primer y su ultimo registro (si hay 2+).
export function measureChanges(checkIns: CheckIn[]): MeasureChange[] {
  const sorted = [...checkIns].sort((a, b) => a.date.localeCompare(b.date));
  const out: MeasureChange[] = [];
  for (const f of MEASUREMENT_FIELDS) {
    const vals = sorted.filter((c) => c[f.key] != null);
    if (vals.length < 2) continue;
    const a = vals[0];
    const b = vals[vals.length - 1];
    out.push({
      key: f.key,
      label: f.label,
      first: a[f.key]!,
      last: b[f.key]!,
      delta: Math.round((b[f.key]! - a[f.key]!) * 10) / 10,
      days: daysBetween(a.date, b.date),
    });
  }
  return out;
}

export interface Tip {
  id: string;
  title: string;
  text: string;
}

// Consejos segun TUS datos. Orden: lo mas util primero. Maximo `max`.
export function buildTips(checkIns: CheckIn[], today: string, max = 3): Tip[] {
  const tips: Tip[] = [];
  const weights: Point[] = checkIns
    .filter((c) => c.weight_kg != null)
    .map((c) => ({ date: c.date, value: c.weight_kg! }))
    .sort((a, b) => a.date.localeCompare(b.date));
  const cons = consistency(checkIns.map((c) => c.date), today);

  if (cons.daysSinceLast != null && cons.daysSinceLast >= 10) {
    tips.push({
      id: "gap",
      title: `Hace ${cons.daysSinceLast} días de tu último registro`,
      text: "Registrar cada 3–7 días, a la misma hora, da una tendencia mucho más fiable que hacerlo a ratos.",
    });
  }

  // Saltos grandes entre registros cercanos: casi siempre es agua, no grasa.
  let bigJump = false;
  for (let i = 1; i < weights.length; i++) {
    if (daysBetween(weights[i - 1].date, weights[i].date) <= 3 && Math.abs(weights[i].value - weights[i - 1].value) >= 1) {
      bigJump = true;
      break;
    }
  }
  if (bigJump) {
    tips.push({
      id: "noise",
      title: "Los saltos de peso de un día a otro son normales",
      text: "El peso puede variar 1–2 kg en pocos días por agua, sal, comida o digestión. Fíjate en la línea de tendencia, no en cada registro.",
    });
  }

  // Ritmo de bajada muy rapido (> 1 % del peso por semana).
  const rate = weeklyRate(weights);
  const lastW = weights.length ? weights[weights.length - 1].value : null;
  if (rate != null && lastW != null && rate < 0 && Math.abs(rate) / lastW > 0.01) {
    tips.push({
      id: "fast",
      title: "Estás bajando rápido",
      text: `Tu ritmo es de unos ${Math.abs(rate).toFixed(1)} kg por semana, más del 1 % de tu peso. Como referencia orientativa se suele recomendar entre el 0,5 y el 1 % semanal para conservar músculo. Si tienes dudas, consulta con un profesional.`,
    });
  }

  // Recomposicion: peso casi estable y cintura bajando.
  const waist = measureChanges(checkIns).find((m) => m.key === "waist_cm");
  if (waist && waist.delta <= -1 && waist.days >= 21 && weights.length >= 2) {
    const wFirst = weights.find((w) => w.date >= checkIns.find((c) => c.waist_cm != null)!.date) ?? weights[0];
    const wDelta = weights[weights.length - 1].value - wFirst.value;
    if (Math.abs(wDelta) < 1) {
      tips.push({
        id: "recomp",
        title: "Tu cintura baja aunque tu peso no",
        text: `Llevas ${Math.abs(waist.delta)} cm menos de cintura con el peso casi igual. Suele indicar que cambia tu composición corporal: por eso las fotos y las medidas cuentan tanto como la báscula.`,
      });
    }
  }

  if (weights.length > 0 && weights.length < 3) {
    tips.push({
      id: "more-data",
      title: "Con 3 registros verás tu ritmo semanal",
      text: "A partir de 3 pesos en al menos 10 días, BodyTRAQ calcula cuánto cambias por semana.",
    });
  }

  if (!checkIns.some((c) => MEASUREMENT_FIELDS.some((f) => c[f.key] != null)) && checkIns.length >= 2) {
    tips.push({
      id: "measures",
      title: "Prueba a medir tu cintura",
      text: "Una cinta métrica a la altura del ombligo, cada 2 semanas, detecta cambios que la báscula no ve. Añádela al editar un registro.",
    });
  }

  tips.push({
    id: "photos",
    title: "Fotos comparables",
    text: "Misma hora (mejor por la mañana), misma luz, misma distancia y postura relajada. Usa el temporizador y la foto guía para encuadrar igual cada vez.",
  });

  return tips.slice(0, max);
}

export interface CheckInContext {
  week: number; // semana del seguimiento (1 = la del primer registro)
  daysFromStart: number;
  weightDeltaPrev: number | null; // vs el registro anterior con peso
  weightDeltaStart: number | null; // vs el primer registro con peso
}

// Contexto de un registro para la cabecera de Fotos. La lista llega ordenada
// de mas antiguo a mas reciente (como en el timeline).
export function checkInContext(checkIns: CheckIn[], index: number): CheckInContext | null {
  const cur = checkIns[index];
  if (!cur || checkIns.length === 0) return null;
  const daysFromStart = Math.max(0, daysBetween(checkIns[0].date, cur.date));
  let weightDeltaPrev: number | null = null;
  let weightDeltaStart: number | null = null;
  if (cur.weight_kg != null) {
    for (let i = index - 1; i >= 0; i--) {
      const w = checkIns[i].weight_kg;
      if (w != null) {
        weightDeltaPrev = Math.round((cur.weight_kg - w) * 10) / 10;
        break;
      }
    }
    const firstIdx = checkIns.findIndex((c) => c.weight_kg != null);
    if (firstIdx >= 0 && firstIdx < index) {
      weightDeltaStart = Math.round((cur.weight_kg - checkIns[firstIdx].weight_kg!) * 10) / 10;
    }
  }
  return { week: Math.floor(daysFromStart / 7) + 1, daysFromStart, weightDeltaPrev, weightDeltaStart };
}

// "−0,4" / "+1,2" / "±0" con coma decimal, para cambios de peso o medidas.
export function fmtDelta(n: number, decimals = 1): string {
  if (Math.abs(n) < 0.05) return "±0";
  const s = Math.abs(n).toLocaleString("es-ES", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return `${n < 0 ? "−" : "+"}${s}`;
}
