"use client";

import type { HealthItem } from "@/lib/dataHealth";
import { IconAlert, IconCheck, IconInfo } from "./icons";

// Lista "Tus datos a salvo": cada punto dice en que estado esta y por que
// importa, en lenguaje claro.
export default function DataHealthCard({ items }: { items: HealthItem[] }) {
  const warns = items.filter((i) => i.status === "warn").length;
  return (
    <div>
      <p className="mb-3 text-xs leading-relaxed text-zinc-400">
        {warns === 0
          ? "Todo en orden. Tus fotos nunca salen de este dispositivo salvo en las copias que exportes tú."
          : `Hay ${warns} punto${warns > 1 ? "s" : ""} que mejorar para no perder nunca tus fotos.`}
      </p>
      <ul className="space-y-2">
        {items.map((i) => (
          <li key={i.id} className="flex gap-3 rounded-xl bg-zinc-800/60 p-3 ring-1 ring-white/5">
            <span
              className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                i.status === "ok"
                  ? "bg-emerald-500/15 text-emerald-400"
                  : i.status === "warn"
                    ? "bg-amber-500/15 text-amber-400"
                    : "bg-zinc-700 text-zinc-300"
              }`}
              aria-hidden
            >
              {i.status === "ok" ? (
                <IconCheck className="h-3.5 w-3.5" />
              ) : i.status === "warn" ? (
                <IconAlert className="h-3.5 w-3.5" />
              ) : (
                <IconInfo className="h-3.5 w-3.5" />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-zinc-100">
                <span className="sr-only">{i.status === "ok" ? "Correcto: " : i.status === "warn" ? "Atención: " : ""}</span>
                {i.title}
              </p>
              <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">{i.text}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
