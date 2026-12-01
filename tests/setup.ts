// IndexedDB falsa en memoria y OPFS sustituido por un Map: los tests prueban
// la logica de datos sin navegador. Nunca se usan fotos reales.
import "fake-indexeddb/auto";
import { vi, beforeEach } from "vitest";

const files = new Map<string, Blob>();
(globalThis as { __files?: Map<string, Blob> }).__files = files;

vi.mock("@/lib/storage", () => storageMock());
vi.mock("../src/lib/storage", () => storageMock());

function storageMock() {
  return {
    opfsReason: () => "",
    opfsSupported: async () => true,
    saveBlob: async (p: string, b: Blob) => void files.set(p, b),
    readBlob: async (p: string) => files.get(p) ?? null,
    deleteBlob: async (p: string) => void files.delete(p),
    listPaths: async () => [...files.keys()],
    storageEstimate: async () => null,
    objectUrl: async () => null,
    clearUrlCache: () => {},
    revokeUrl: () => {},
    sweepOrphans: async () => 0,
  };
}

beforeEach(async () => {
  files.clear();
  const { default: db } = await import("../src/lib/db");
  const { lock } = await import("../src/lib/crypto");
  lock();
  await Promise.all(db.tables.map((t) => t.clear()));
});
