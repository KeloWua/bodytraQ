import { savePhoto } from "../src/lib/photos";
import type { Photo } from "../src/lib/db";

export const files = (globalThis as unknown as { __files: Map<string, Blob> }).__files;

// "Foto" sintetica: bytes conocidos, sin imagen real.
export function fakeJpeg(tag: string): Blob {
  return new Blob([`FAKEJPEG-${tag}`], { type: "image/jpeg" });
}

export async function addPhoto(checkInId: string, viewId: string, tag: string): Promise<Photo> {
  return savePhoto(checkInId, viewId, {
    display: fakeJpeg(tag),
    thumb: fakeJpeg(tag + "-thumb"),
    original: null,
    width: 900,
    height: 1200,
    scale: 1.2,
    rotation: -3,
    offset_x: 0.05,
    offset_y: -0.1,
  });
}

export async function text(b: Blob | null | undefined): Promise<string> {
  return b ? new TextDecoder().decode(await b.arrayBuffer()) : "";
}
