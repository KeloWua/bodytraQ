"use client";

import { useState } from "react";
import { topWarning, type HealthItem } from "@/lib/dataHealth";
import { IconX, IconShield } from "./icons";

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
// fotos (sin copia, iPhone sin instalar...), en una linea. La X lo pospone
// 3 dias; tocar el texto abre Ajustes, donde esta la explicacion completa.
export default function HealthBanner({ items, onOpen }: { items: HealthItem[] | null; onOpen: () => void }) {
  const [, force] = useState(0);
  const warn = items ? topWarning(items) : null;
  if (!warn || snoozed(warn.id)) return null;
  const snooze = () => {
    try {
      localStorage.setItem(`bt-health-snooze-${warn.id}`, String(Date.now()));
    } catch {}
    force((n) => n + 1);
  };
  return (
    <div role="status" className="mx-3 mt-3 flex items-center gap-1 rounded-full bg-amber-500/10 py-1 pr-1 pl-3 ring-1 ring-amber-500/30">
      <IconShield className="h-4 w-4 shrink-0 text-amber-400" />
      <button onClick={onOpen} className="min-h-10 min-w-0 flex-1 truncate px-1.5 text-left text-xs font-medium text-zinc-200">
        {warn.title}
      </button>
      <button
        onClick={onOpen}
        className="min-h-10 shrink-0 rounded-full bg-accent px-3.5 text-xs font-bold text-on-accent transition active:scale-95"
      >
        {warn.id === "backup" ? "Hacer copia" : "Ver"}
      </button>
      <button
        onClick={snooze}
        aria-label="Recordármelo en 3 días"
        title="Recordármelo en 3 días"
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-zinc-500 transition active:scale-95"
      >
        <IconX className="h-4 w-4" />
      </button>
    </div>
  );
}
