"use client";

import { useEffect, useRef, useState } from "react";
import type { CheckIn, Settings } from "@/lib/db";
import { coverPhotos } from "@/lib/db";
import { objectUrl } from "@/lib/storage";
import { kgToLb } from "@/lib/utils";

// Tira de miniaturas: todas tus fechas de un vistazo. Tocar una salta a ella;
// la seleccionada se centra sola. Solo usa las miniaturas (pequeñas) y las
// carga poco a poco, de la mas reciente a la mas antigua.
export default function Filmstrip({
  checkIns,
  index,
  viewOrder,
  settings,
  onIndex,
  refreshKey,
}: {
  checkIns: CheckIn[];
  index: number;
  viewOrder: string[];
  settings: Settings;
  onIndex: (i: number) => void;
  refreshKey: number;
}) {
  const [thumbs, setThumbs] = useState<Map<string, string>>(new Map());
  const selRef = useRef<HTMLButtonElement | null>(null);
  const viewKey = viewOrder.join(",");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const covers = await coverPhotos(viewKey ? viewKey.split(",") : []);
      const next = new Map<string, string>();
      const ordered = [...checkIns].reverse();
      for (const c of ordered) {
        const p = covers.get(c.id);
        if (!p) continue;
        const u = await objectUrl(p.thumb_path);
        if (cancelled) return;
        if (u) {
          next.set(c.id, u);
          // Pinta por tandas para que las primeras aparezcan enseguida.
          if (next.size % 8 === 1) setThumbs(new Map(next));
        }
      }
      if (!cancelled) setThumbs(next);
    })();
    return () => {
      cancelled = true;
    };
  }, [checkIns, viewKey, refreshKey]);

  useEffect(() => {
    selRef.current?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [index, checkIns.length]);

  if (checkIns.length < 2) return null;

  return (
    <nav
      aria-label="Tus fechas"
      // El swipe del timeline no debe dispararse al deslizar la tira.
      onPointerDown={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
      className="flex gap-2 overflow-x-auto px-4 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {checkIns.map((c, i) => {
        const url = thumbs.get(c.id);
        const sel = i === index;
        const [, m, d] = c.date.split("-").map(Number);
        const label = new Date(2000, m - 1, d).toLocaleDateString("es-ES", { day: "numeric", month: "short" }).replace(".", "");
        const w = c.weight_kg != null && settings.show_weight
          ? settings.weight_unit === "lb" ? kgToLb(c.weight_kg) : c.weight_kg
          : null;
        return (
          <button
            key={c.id}
            ref={sel ? selRef : undefined}
            onClick={() => onIndex(i)}
            aria-current={sel ? "date" : undefined}
            aria-label={`Ir al registro del ${label}`}
            className="group flex w-14 shrink-0 flex-col items-center gap-1"
          >
            <span
              className={`relative block aspect-[3/4] w-full overflow-hidden rounded-xl bg-zinc-900 transition ${
                sel ? "ring-2 ring-accent" : "opacity-60 ring-1 ring-white/10 group-active:scale-95"
              }`}
            >
              {url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={url} alt="" className="h-full w-full object-cover" draggable={false} />
              ) : (
                <span className="flex h-full items-center justify-center text-[10px] text-zinc-600">
                  {w != null ? w.toLocaleString("es-ES") : "—"}
                </span>
              )}
            </span>
            <span className={`text-[10px] leading-none tabular-nums ${sel ? "font-semibold text-zinc-100" : "text-zinc-500"}`}>
              {label}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
