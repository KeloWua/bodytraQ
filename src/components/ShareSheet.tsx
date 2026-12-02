"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { CheckIn, Photo, Settings, ViewProfile } from "@/lib/db";
import { photosForView } from "@/lib/db";
import { objectUrl } from "@/lib/storage";
import {
  DEFAULT_SHARE,
  canvasToBlob,
  captionFor,
  loadImage,
  recordTimelapse,
  renderCard,
  saveFile,
  shareOrSave,
  videoMime,
  type Panel,
  type ShareOptions,
} from "@/lib/share";
import { IconDownload, IconFilm, IconShare, IconShield, IconX } from "./icons";

export type ShareMode = "foto" | "antes" | "timelapse";

const OPTS_KEY = "bt-share-opts";
const SPEEDS = [
  { label: "Rápido", ms: 400 },
  { label: "Normal", ms: 700 },
  { label: "Lento", ms: 1100 },
];

function readOpts(): ShareOptions {
  try {
    return { ...DEFAULT_SHARE, ...JSON.parse(localStorage.getItem(OPTS_KEY) ?? "{}") };
  } catch {
    return DEFAULT_SHARE;
  }
}

function shortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });
}

// Compartir: foto suelta, antes/ahora o timelapse, con los datos que TU eliges.
// Todo se compone en el dispositivo; solo sale si pulsas Compartir.
export default function ShareSheet({
  views,
  checkIns,
  settings,
  initialMode = "foto",
  initialIndex,
  onClose,
}: {
  views: ViewProfile[];
  checkIns: CheckIn[];
  settings: Settings;
  initialMode?: ShareMode;
  initialIndex?: number;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<ShareMode>(initialMode);
  const [viewId, setViewId] = useState(views[0]?.id ?? "");
  const [photos, setPhotos] = useState<Map<string, Photo> | null>(null);
  const [opts, setOpts] = useState<ShareOptions>(readOpts);
  const [idx, setIdx] = useState<number | null>(null);
  const [idxA, setIdxA] = useState<number | null>(null);
  const [idxB, setIdxB] = useState<number | null>(null);
  const [speed, setSpeed] = useState(700);
  const [preview, setPreview] = useState<{ url: string; blob: Blob; name: string } | null>(null);
  const [video, setVideo] = useState<{ url: string; blob: Blob; name: string } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const imgCache = useRef(new Map<string, HTMLImageElement>());

  useEffect(() => {
    try {
      localStorage.setItem(OPTS_KEY, JSON.stringify(opts));
    } catch {}
  }, [opts]);

  useEffect(() => {
    let cancelled = false;
    setPhotos(null);
    void photosForView(viewId).then((m) => !cancelled && setPhotos(m));
    return () => {
      cancelled = true;
    };
  }, [viewId]);

  // Indices (del timeline) que tienen foto en la vista elegida.
  const available = useMemo(
    () => (photos ? checkIns.map((c, i) => (photos.has(c.id) ? i : -1)).filter((i) => i >= 0) : []),
    [photos, checkIns],
  );

  useEffect(() => {
    if (!available.length) return;
    const pick = (i: number | null | undefined, fb: number) => (i != null && available.includes(i) ? i : fb);
    setIdx((v) => pick(v ?? initialIndex, available[available.length - 1]));
    setIdxA((v) => pick(v, available[0]));
    setIdxB((v) => pick(v ?? initialIndex, available[available.length - 1]));
  }, [available, initialIndex]);

  async function panelFor(i: number, label?: string, cache = true): Promise<Panel | null> {
    const c = checkIns[i];
    const p = c && photos?.get(c.id);
    if (!p) return null;
    let img = imgCache.current.get(p.display_path);
    if (!img) {
      const url = await objectUrl(p.display_path);
      if (!url) return null;
      img = await loadImage(url);
      if (cache) imgCache.current.set(p.display_path, img);
    }
    return { img, photo: p, caption: captionFor(checkIns, i, opts, settings.weight_unit), label };
  }

  // Vista previa de foto / antes-ahora: se rehace al cambiar cualquier opcion.
  useEffect(() => {
    if (mode === "timelapse" || !photos) return;
    let cancelled = false;
    (async () => {
      const panels =
        mode === "foto"
          ? [idx != null ? await panelFor(idx) : null]
          : [idxA != null ? await panelFor(idxA, "ANTES") : null, idxB != null ? await panelFor(idxB, "AHORA") : null];
      if (cancelled) return;
      if (panels.some((p) => !p)) {
        const wanted = mode === "foto" ? [idx] : [idxA, idxB];
        if (wanted.every((i) => i != null)) setMsg("No se encuentra el archivo de esa foto en este dispositivo.");
        return;
      }
      setMsg(null);
      const blob = await canvasToBlob(renderCard(panels as Panel[], opts));
      if (cancelled) return;
      const date = checkIns[(mode === "foto" ? idx : idxB) ?? 0]?.date ?? "";
      setPreview((old) => {
        if (old) URL.revokeObjectURL(old.url);
        return {
          url: URL.createObjectURL(blob),
          blob,
          name: mode === "foto" ? `progreso-${date}.jpg` : `antes-ahora-${date}.jpg`,
        };
      });
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, photos, idx, idxA, idxB, opts]);

  // Si cambian opciones o vista, el video hecho ya no corresponde.
  useEffect(() => {
    setVideo((v) => {
      if (v) URL.revokeObjectURL(v.url);
      return null;
    });
  }, [opts, viewId, speed]);

  async function makeVideo() {
    setMsg(null);
    setProgress(0);
    try {
      const { blob, ext } = await recordTimelapse(available.length, (k) => panelFor(available[k], undefined, false), opts, {
        holdMs: speed,
        onProgress: setProgress,
      });
      setVideo({ url: URL.createObjectURL(blob), blob, name: `timelapse-${checkIns[available[available.length - 1]].date}.${ext}` });
    } catch (e) {
      setMsg((e as Error).message || "No se pudo crear el vídeo.");
    } finally {
      setProgress(null);
    }
  }

  async function doShare(file: { blob: Blob; name: string }) {
    const r = await shareOrSave(file.blob, file.name);
    if (r === "saved") setMsg("Guardado en Descargas.");
  }

  const toggle = (k: keyof ShareOptions) => setOpts((o) => ({ ...o, [k]: !o[k] }));
  const canVideo = typeof window !== "undefined" && !!videoMime();
  const current = mode === "timelapse" ? video : preview;
  const notEnough = photos && (mode === "foto" ? available.length < 1 : available.length < 2);

  const dateSelect = (value: number | null, set: (n: number) => void, label: string) => (
    <label className="flex min-w-0 flex-1 flex-col gap-1 text-[11px] font-medium text-zinc-400">
      {label}
      <select
        value={value ?? ""}
        onChange={(e) => set(Number(e.target.value))}
        className="min-h-11 rounded-xl bg-zinc-800 px-3 text-sm text-zinc-100 ring-1 ring-white/10"
      >
        {available.map((i) => (
          <option key={i} value={i}>
            {shortDate(checkIns[i].date)}
          </option>
        ))}
      </select>
    </label>
  );

  const chip = (k: keyof ShareOptions, label: string) => (
    <button
      key={k}
      onClick={() => toggle(k)}
      aria-pressed={!!opts[k]}
      className={`min-h-10 rounded-full px-3.5 text-xs font-semibold transition active:scale-95 ${
        opts[k] ? "bg-accent text-on-accent" : "bg-zinc-800 text-zinc-400 ring-1 ring-white/10"
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-zinc-950">
      <header className="flex items-center justify-between px-4 pt-4 pb-2">
        <h2 className="text-lg font-bold tracking-tight">Compartir</h2>
        <button onClick={onClose} aria-label="Cerrar" className="flex h-11 w-11 items-center justify-center rounded-full bg-zinc-900 ring-1 ring-white/10">
          <IconX className="h-5 w-5" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-4 pb-4">
        <div className="mb-3 flex rounded-full bg-zinc-900 p-1 ring-1 ring-white/10">
          {(
            [
              ["foto", "Foto"],
              ["antes", "Antes / ahora"],
              ["timelapse", "Timelapse"],
            ] as const
          ).map(([m, l]) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`min-h-10 flex-1 rounded-full text-xs font-semibold transition ${mode === m ? "bg-accent text-on-accent" : "text-zinc-400"}`}
            >
              {l}
            </button>
          ))}
        </div>

        {views.length > 1 && (
          <div className="mb-3 flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
            {views.map((v) => (
              <button
                key={v.id}
                onClick={() => setViewId(v.id)}
                className={`min-h-9 shrink-0 rounded-full px-3 text-xs font-medium ${
                  viewId === v.id ? "bg-zinc-100 text-zinc-950" : "bg-zinc-900 text-zinc-400 ring-1 ring-white/10"
                }`}
              >
                {v.name}
              </button>
            ))}
          </div>
        )}

        {notEnough ? (
          <p className="rounded-2xl bg-zinc-900 p-4 text-sm text-zinc-400 ring-1 ring-white/10">
            {mode === "foto" ? "Esta vista aún no tiene fotos." : "Necesitas fotos de esta vista en al menos 2 fechas."}
          </p>
        ) : (
          <>
            {mode === "foto" && <div className="mb-3 flex">{dateSelect(idx, setIdx, "Fecha")}</div>}
            {mode === "antes" && (
              <div className="mb-3 flex gap-2">
                {dateSelect(idxA, setIdxA, "Antes")}
                {dateSelect(idxB, setIdxB, "Ahora")}
              </div>
            )}
            {mode === "timelapse" && (
              <div className="mb-3 flex items-center gap-2">
                <span className="text-xs text-zinc-400">{available.length} fotos ·</span>
                {SPEEDS.map((s) => (
                  <button
                    key={s.ms}
                    onClick={() => setSpeed(s.ms)}
                    className={`min-h-9 rounded-full px-3 text-xs font-medium ${
                      speed === s.ms ? "bg-zinc-100 text-zinc-950" : "bg-zinc-900 text-zinc-400 ring-1 ring-white/10"
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            )}

            <p className="mb-1.5 text-[11px] font-medium text-zinc-400">Qué se ve</p>
            <div className="mb-3 flex flex-wrap gap-1.5">
              {chip("date", "Fecha")}
              {chip("weight", "Peso")}
              {chip("change", "Cambio")}
              {chip("week", "Semana")}
              {chip("brand", "BodyTRAQ")}
              {chip("hideFace", "Tapar cara")}
            </div>
            {opts.hideFace && (
              <label className="mb-3 flex items-center gap-3 text-xs text-zinc-400">
                Zona tapada
                <input
                  type="range"
                  min={10}
                  max={45}
                  value={Math.round(opts.faceCut * 100)}
                  onChange={(e) => setOpts((o) => ({ ...o, faceCut: Number(e.target.value) / 100 }))}
                  className="flex-1 accent-[var(--color-accent)]"
                />
              </label>
            )}

            <div className="mx-auto max-w-sm">
              {mode === "timelapse" ? (
                video ? (
                  <video src={video.url} controls autoPlay loop muted playsInline className="w-full rounded-2xl ring-1 ring-white/10" />
                ) : (
                  <div className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-3 rounded-2xl bg-zinc-900 p-6 text-center ring-1 ring-white/10">
                    <IconFilm className="h-10 w-10 text-accent" />
                    {progress != null ? (
                      <>
                        <p className="text-sm font-medium">Creando vídeo… {Math.round(progress * 100)} %</p>
                        <div className="h-1.5 w-40 overflow-hidden rounded-full bg-zinc-800">
                          <div className="h-full bg-accent" style={{ width: `${progress * 100}%` }} />
                        </div>
                      </>
                    ) : canVideo ? (
                      <>
                        <p className="text-sm text-zinc-400">Todas tus fotos de esta vista, una tras otra, con fundido.</p>
                        <button
                          onClick={() => void makeVideo()}
                          className="min-h-11 rounded-full bg-accent px-6 text-sm font-bold text-on-accent active:scale-95"
                        >
                          Crear vídeo
                        </button>
                      </>
                    ) : (
                      <p className="text-sm text-zinc-400">Este navegador no puede crear vídeos. Prueba con Chrome o Safari actualizados.</p>
                    )}
                  </div>
                )
              ) : preview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={preview.url} alt="Vista previa" className="w-full rounded-2xl ring-1 ring-white/10" />
              ) : (
                <div className="aspect-[3/4] w-full animate-pulse rounded-2xl bg-zinc-900" />
              )}
            </div>
          </>
        )}

        <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-zinc-500">
          <IconShield className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          Se crea en tu móvil. Solo sale de aquí si tú lo envías.
        </p>
        {msg && <p className="mt-2 text-xs text-accent">{msg}</p>}
      </div>

      <footer className="flex gap-2 border-t border-white/5 px-4 py-3">
        <button
          disabled={!current}
          onClick={() => current && saveFile(current.blob, current.name)}
          className="flex min-h-12 items-center gap-2 rounded-full bg-zinc-900 px-5 text-sm font-semibold text-zinc-200 ring-1 ring-white/10 disabled:opacity-40"
        >
          <IconDownload className="h-4 w-4" />
          Guardar
        </button>
        <button
          disabled={!current}
          onClick={() => current && void doShare(current)}
          className="flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-accent text-sm font-bold text-on-accent disabled:opacity-40"
        >
          <IconShare className="h-4 w-4" />
          Compartir
        </button>
      </footer>
    </div>
  );
}
