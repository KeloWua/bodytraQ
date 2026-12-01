"use client";

import { useState } from "react";
import { topWarning, type HealthItem } from "@/lib/dataHealth";
import { IconShield } from "./icons";

const SNOOZE_MS = 3 * 86_400_000;

function snoozed(id: string): boolean {
  try {
    const t = Number(localStorage.getItem(`bt-health-snooze-${id}`));
    return Number.isFinite(t) && Date.now() - t < SNOOZE_MS;
  } catch {
    return false;
  }
}

// Aviso discreto en Fotos: solo el riesgo mas importante para no perder las
// fotos (sin copia, iPhone sin instalar...). Se puede posponer 3 dias.
export default function HealthBanner({ items, onOpen }: { items: HealthItem[] | null; onOpen: () => void }) {
  const [, force] = useState(0);
  const warn = items ? topWarning(items) : null;
  if (!warn || snoozed(warn.id)) return null;
  return (
    <div role="status" className="mx-3 mt-3 flex items-start gap-3 rounded-2xl bg-amber-500/10 p-3 ring-1 ring-amber-500/30">
      <IconShield className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-zinc-100">{warn.title}</p>
        <p className="mt-0.5 line-clamp-2 text-xs leading-relaxed text-zinc-400">{warn.text}</p>
        <div className="mt-2 flex gap-2">
          <button
            onClick={onOpen}
            className="min-h-11 rounded-full bg-accent px-4 text-xs font-bold text-on-accent transition active:scale-95"
          >
            {warn.id === "backup" ? "Hacer copia" : "Ver cómo"}
          </button>
          <button
            onClick={() => {
              try {
                localStorage.setItem(`bt-health-snooze-${warn.id}`, String(Date.now()));
              } catch {}
              force((n) => n + 1);
            }}
            className="min-h-11 rounded-full px-3 text-xs font-medium text-zinc-400"
          >
            Más tarde
          </button>
        </div>
      </div>
    </div>
  );
}
