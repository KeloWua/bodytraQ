"use client";

import { useEffect, useState } from "react";
import type { CheckIn, Photo, Settings, ViewProfile } from "@/lib/db";
import { firstAndLastPhotos } from "@/lib/db";
import { objectUrl } from "@/lib/storage";
import { daysBetween, fmtDelta } from "@/lib/insights";
import { kgToLb } from "@/lib/utils";
import AlignedPhoto from "./AlignedPhoto";
import { IconCompare, IconFilm, IconShare } from "./icons";

type Side = { photo: Photo; checkIn: CheckIn; url: string | null };

function short(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "2-digit" }).replace(".", "");
}

function span(days: number): string {
  if (days < 14) return `${days} días`;
  if (days < 60) return `${Math.round(days / 7)} semanas`;
  const months = Math.round(days / 30.4);
  return `${months} mes${months === 1 ? "" : "es"}`;
}

// Lo primero que ves en Evolucion: tu primera foto junto a la ultima, con el
// tiempo transcurrido y el cambio de peso. Tocar abre el comparador completo.
export default function BeforeAfter({
  checkIns,
  views,
  settings,
  onCompare,
  onShare,
}: {
  checkIns: CheckIn[];
  views: ViewProfile[];
  settings: Settings;
  onCompare: () => void;
  onShare: (mode: "antes" | "timelapse") => void;
}) {
  const [data, setData] = useState<{ viewName: string; a: Side; b: Side } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const r = await firstAndLastPhotos(views.map((v) => v.id), checkIns);
      if (!r) return void (!cancelled && setData(null));
      const [ua, ub] = await Promise.all([objectUrl(r.first.photo.display_path), objectUrl(r.last.photo.display_path)]);
      if (cancelled) return;
      setData({
        viewName: views.find((v) => v.id === r.viewId)?.name ?? "",
        a: { ...r.first, url: ua },
        b: { ...r.last, url: ub },
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [checkIns, views]);

  if (!data) return null;
  const days = daysBetween(data.a.checkIn.date, data.b.checkIn.date);
  const wa = data.a.checkIn.weight_kg;
  const wb = data.b.checkIn.weight_kg;
  const toUnit = (kg: number) => (settings.weight_unit === "lb" ? kgToLb(kg) : kg);
  const wDelta = settings.show_weight && wa != null && wb != null ? toUnit(Math.round((wb - wa) * 10) / 10) : null;

  const side = (s: Side, label: string) => (
    <figure className="min-w-0">
      <AlignedPhoto
        srcUrl={s.url}
        transform={{
          width: s.photo.width,
          height: s.photo.height,
          scale: s.photo.scale,
          rotation: s.photo.rotation,
          offset_x: s.photo.offset_x,
          offset_y: s.photo.offset_y,
        }}
        showGuides={false}
        badges={
          <span className="absolute top-2 left-2 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-white uppercase backdrop-blur-sm">
            {label}
          </span>
        }
      />
      <figcaption className="mt-1.5 text-center text-[11px] text-zinc-400 tabular-nums">{short(s.checkIn.date)}</figcaption>
    </figure>
  );

  return (
    <section className="mb-6 rounded-3xl bg-zinc-900/70 p-3 ring-1 ring-white/10">
      <div className="mb-3 flex items-end justify-between gap-2 px-1">
        <div>
          <p className="text-[11px] font-semibold tracking-widest text-accent uppercase">Antes y ahora · {data.viewName}</p>
          <p className="mt-0.5 text-lg font-bold tracking-tight">
            {span(days)}
            {wDelta != null && (
              <span className="ml-2 text-sm font-semibold text-zinc-300 tabular-nums">
                {fmtDelta(wDelta)} {settings.weight_unit}
              </span>
            )}
          </p>
        </div>
        <button
          onClick={onCompare}
          className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-accent px-4 text-xs font-bold text-on-accent transition active:scale-95"
        >
          <IconCompare className="h-4 w-4" />
          Comparar
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {side(data.a, "Antes")}
        {side(data.b, "Ahora")}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          onClick={() => onShare("timelapse")}
          className="flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-zinc-800 text-xs font-semibold text-zinc-100 ring-1 ring-white/10 transition active:scale-95"
        >
          <IconFilm className="h-4 w-4" />
          Timelapse
        </button>
        <button
          onClick={() => onShare("antes")}
          className="flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-zinc-800 text-xs font-semibold text-zinc-100 ring-1 ring-white/10 transition active:scale-95"
        >
          <IconShare className="h-4 w-4" />
          Compartir
        </button>
      </div>
    </section>
  );
}
