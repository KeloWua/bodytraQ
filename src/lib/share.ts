// Compartir: compone imagenes y timelapses EN EL DISPOSITIVO con un lienzo.
// Nada se sube a ningun sitio: el resultado es un archivo que tu decides
// enviar (menu Compartir del sistema) o guardar.

import type { CheckIn, Photo } from "./db";
import { checkInContext, fmtDelta } from "./insights";
import { kgToLb } from "./utils";

export interface ShareOptions {
  date: boolean;
  weight: boolean;
  change: boolean; // cambio desde el inicio
  week: boolean;
  brand: boolean;
  hideFace: boolean;
  faceCut: number; // fraccion superior del marco que se pixela (0.1 a 0.45)
}

export const DEFAULT_SHARE: ShareOptions = {
  date: true,
  weight: false, // el peso es dato sensible: lo activas tu
  change: false,
  week: true,
  brand: true,
  hideFace: false,
  faceCut: 0.22,
};

export interface Caption {
  main: string | null; // linea grande
  details: string[]; // linea pequena
}

function longDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" }).replace(".", "");
}

const num = (n: number) => n.toLocaleString("es-ES", { maximumFractionDigits: 1 });

// Texto de un registro segun lo que el usuario elige mostrar. Pura (testeable).
export function captionFor(checkIns: CheckIn[], index: number, o: ShareOptions, unit: "kg" | "lb"): Caption {
  const c = checkIns[index];
  if (!c) return { main: null, details: [] };
  const ctx = checkInContext(checkIns, index);
  const u = (kg: number) => (unit === "lb" ? kgToLb(kg) : kg);
  const main = o.weight && c.weight_kg != null ? `${num(u(c.weight_kg))} ${unit}` : null;
  const details: string[] = [];
  if (o.date) details.push(longDate(c.date));
  if (o.week && ctx) details.push(`Semana ${ctx.week}`);
  if (o.change && ctx?.weightDeltaStart != null) details.push(`${fmtDelta(u(ctx.weightDeltaStart))} ${unit} desde el inicio`);
  return { main, details };
}

export function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error("imagen"));
    img.src = url;
  });
}

// Misma matematica que AlignedPhoto: cubrir el marco 3:4 y aplicar
// translate -> rotate -> scale con pivote en el centro.
export function drawAligned(
  g: CanvasRenderingContext2D,
  img: HTMLImageElement,
  p: Pick<Photo, "width" | "height" | "scale" | "rotation" | "offset_x" | "offset_y">,
  x: number,
  y: number,
  W: number,
  H: number,
) {
  const ratio = p.width / p.height;
  const w = ratio > 0.75 ? H * ratio : W;
  const h = ratio > 0.75 ? H : W / ratio;
  g.save();
  g.beginPath();
  g.rect(x, y, W, H);
  g.clip();
  g.fillStyle = "#171615";
  g.fillRect(x, y, W, H);
  g.translate(x + W / 2 + p.offset_x * W, y + H / 2 + p.offset_y * H);
  g.rotate((p.rotation * Math.PI) / 180);
  g.scale(p.scale, p.scale);
  g.drawImage(img, -w / 2, -h / 2, w, h);
  g.restore();
}

// Tapar la cara: pixela la franja superior del marco (funciona en todos los
// navegadores, sin depender de ctx.filter).
export function pixelateTop(g: CanvasRenderingContext2D, x: number, y: number, W: number, H: number, frac: number) {
  const bandH = Math.round(H * frac);
  if (bandH <= 0) return;
  const block = Math.max(12, Math.round(W / 14));
  const small = document.createElement("canvas");
  small.width = Math.max(1, Math.round(W / block));
  small.height = Math.max(1, Math.round(bandH / block));
  const s = small.getContext("2d")!;
  s.drawImage(g.canvas, x, y, W, bandH, 0, 0, small.width, small.height);
  g.save();
  g.imageSmoothingEnabled = false;
  g.drawImage(small, 0, 0, small.width, small.height, x, y, W, bandH);
  g.restore();
}

const FONT = "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";

function shade(g: CanvasRenderingContext2D, x: number, y: number, W: number, H: number) {
  const gr = g.createLinearGradient(0, y + H * 0.6, 0, y + H);
  gr.addColorStop(0, "rgba(0,0,0,0)");
  gr.addColorStop(1, "rgba(0,0,0,0.72)");
  g.fillStyle = gr;
  g.fillRect(x, y + H * 0.6, W, H * 0.4);
}

function drawCaption(g: CanvasRenderingContext2D, cap: Caption, x: number, y: number, W: number, H: number, label?: string) {
  const u = Math.max(W / 1080, 0.72); // unidad relativa al ancho (minimo legible en antes/ahora)
  const pad = 48 * u;
  if (cap.main || cap.details.length) shade(g, x, y, W, H);
  g.textBaseline = "alphabetic";
  g.fillStyle = "#fff";
  let by = y + H - pad;
  if (cap.details.length) {
    g.font = `500 ${38 * u}px ${FONT}`;
    g.fillStyle = "rgba(255,255,255,0.85)";
    g.fillText(cap.details.join("  ·  "), x + pad, by, W - pad * 2);
    by -= 58 * u;
  }
  if (cap.main) {
    g.font = `700 ${92 * u}px ${FONT}`;
    g.fillStyle = "#fff";
    g.fillText(cap.main, x + pad, by, W - pad * 2);
  }
  if (label) {
    g.font = `700 ${34 * u}px ${FONT}`;
    const tw = g.measureText(label).width;
    const bh = 60 * u;
    g.fillStyle = "rgba(0,0,0,0.55)";
    roundRect(g, x + pad, y + pad, tw + 44 * u, bh, bh / 2);
    g.fill();
    g.fillStyle = "#fff";
    g.fillText(label, x + pad + 22 * u, y + pad + bh / 2 + 12 * u);
  }
}

function drawBrand(g: CanvasRenderingContext2D, W: number, y: number, u: number) {
  g.font = `700 ${30 * u}px ${FONT}`;
  const t1 = "Body";
  const w1 = g.measureText(t1).width;
  const w2 = g.measureText("TRAQ").width;
  const x = W - 40 * u - w1 - w2;
  g.fillStyle = "rgba(255,255,255,0.9)";
  g.fillText(t1, x, y);
  g.fillStyle = "#e9d8bd";
  g.fillText("TRAQ", x + w1, y);
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export interface Panel {
  img: HTMLImageElement;
  photo: Photo;
  caption: Caption;
  label?: string;
}

// 1 panel: 1080x1440 (3:4). 2 paneles: lado a lado, 1080x720 + franja de 120.
export function renderCard(panels: Panel[], o: ShareOptions, canvas = document.createElement("canvas")): HTMLCanvasElement {
  const g = canvas.getContext("2d")!;
  if (panels.length === 1) {
    canvas.width = 1080;
    canvas.height = 1440;
    const p = panels[0];
    drawAligned(g, p.img, p.photo, 0, 0, 1080, 1440);
    if (o.hideFace) pixelateTop(g, 0, 0, 1080, 1440, o.faceCut);
    drawCaption(g, p.caption, 0, 0, 1080, 1440, p.label);
    if (o.brand) drawBrand(g, 1080, 76, 1);
    return canvas;
  }
  const band = o.brand ? 90 : 0;
  canvas.width = 1080;
  canvas.height = 720 + band;
  g.fillStyle = "#0e0d0c";
  g.fillRect(0, 0, canvas.width, canvas.height);
  panels.slice(0, 2).forEach((p, i) => {
    const x = i * 540 + (i ? 3 : 0);
    const w = 537;
    drawAligned(g, p.img, p.photo, x, 0, w, 720);
    if (o.hideFace) pixelateTop(g, x, 0, w, 720, o.faceCut);
    drawCaption(g, p.caption, x, 0, w, 720, p.label);
  });
  if (o.brand) drawBrand(g, 1080, 720 + band / 2 + 12, 1.2);
  return canvas;
}

export function canvasToBlob(c: HTMLCanvasElement, type = "image/jpeg", q = 0.9): Promise<Blob> {
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("blob"))), type, q));
}

export function videoMime(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  for (const t of ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"]) {
    if (MediaRecorder.isTypeSupported(t)) return t;
  }
  return null;
}

// Timelapse: cada registro se ve `holdMs` con fundido de `fadeMs` al siguiente;
// el ultimo se mantiene un poco mas. Se graba en tiempo real con MediaRecorder.
// Memoria: solo hay 2 fotogramas compuestos a la vez (el actual y el
// siguiente); cada foto se carga justo antes de usarla, asi funciona igual
// con 10 que con 300 registros en un movil.
export async function recordTimelapse(
  count: number,
  getPanel: (i: number) => Promise<Panel | null>,
  o: ShareOptions,
  { holdMs = 700, fadeMs = 250, onProgress }: { holdMs?: number; fadeMs?: number; onProgress?: (f: number) => void } = {},
): Promise<{ blob: Blob; ext: string }> {
  const mime = videoMime();
  if (!mime) throw new Error("Este navegador no puede crear vídeos.");
  if (count < 1) throw new Error("No hay fotos.");
  const W = 720;
  const H = 960;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext("2d")!;

  const compose = async (i: number): Promise<HTMLCanvasElement> => {
    const c = document.createElement("canvas");
    c.width = W;
    c.height = H;
    const fg = c.getContext("2d")!;
    const p = await getPanel(i);
    if (p) {
      drawAligned(fg, p.img, p.photo, 0, 0, W, H);
      if (o.hideFace) pixelateTop(fg, 0, 0, W, H, o.faceCut);
      drawCaption(fg, p.caption, 0, 0, W, H);
    } else {
      fg.fillStyle = "#171615";
      fg.fillRect(0, 0, W, H);
    }
    if (o.brand) drawBrand(fg, W, 76 * (W / 1080), W / 1080);
    return c;
  };
  const frames = new Map<number, Promise<HTMLCanvasElement>>();
  const ready = new Map<number, HTMLCanvasElement>();
  const want = (i: number) => {
    if (i >= count || frames.has(i)) return;
    const pr = compose(i);
    frames.set(i, pr);
    void pr.then((c) => ready.set(i, c));
  };
  const keepOnly = (i: number) => {
    for (const k of [...frames.keys()]) if (k < i) {
      frames.delete(k);
      ready.delete(k);
    }
  };

  want(0);
  want(1);
  const first = await frames.get(0)!;
  if (count > 1) await frames.get(1);
  g.drawImage(first, 0, 0);

  const lastHold = 1500;
  const total = count * holdMs + lastHold;
  const stream = canvas.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((r) => (rec.onstop = () => r()));
  rec.start(250);
  // El reloj avanza solo cuando el fotograma necesario esta listo: si una
  // foto tarda en cargar, el video espera en vez de saltarsela.
  let clock = 0;
  let last = performance.now();
  await new Promise<void>((resolve) => {
    const tick = () => {
      const now = performance.now();
      const i = Math.min(count - 1, Math.floor(clock / holdMs));
      want(i + 1);
      want(i + 2);
      const cur = ready.get(i);
      const nextNeeded = i < count - 1 && clock - i * holdMs > holdMs - fadeMs;
      const next = ready.get(i + 1);
      if (cur && (!nextNeeded || next)) {
        clock += now - last;
        keepOnly(i);
        g.globalAlpha = 1;
        g.drawImage(cur, 0, 0);
        if (nextNeeded && next) {
          g.globalAlpha = Math.min(1, (clock - i * holdMs - (holdMs - fadeMs)) / fadeMs);
          g.drawImage(next, 0, 0);
          g.globalAlpha = 1;
        }
      }
      last = now;
      onProgress?.(Math.min(1, clock / total));
      if (clock >= total) return resolve();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  rec.stop();
  await done;
  stream.getTracks().forEach((tr) => tr.stop());
  const type = mime.split(";")[0];
  return { blob: new Blob(chunks, { type }), ext: type === "video/mp4" ? "mp4" : "webm" };
}

// Menu Compartir del sistema (WhatsApp, Instagram, Fotos...) si existe;
// si no, descarga el archivo.
export async function shareOrSave(blob: Blob, filename: string): Promise<"shared" | "saved" | "cancelled"> {
  const file = new File([blob], filename, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file] });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "cancelled";
    }
  }
  saveFile(blob, filename);
  return "saved";
}

export function saveFile(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
