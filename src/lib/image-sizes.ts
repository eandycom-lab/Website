import { readdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

export type ImageSize = { width: number; height: number };

let cache: Promise<Record<string, ImageSize>> | undefined;

/**
 * Liest einmalig die Maße aller Bilder unter public/images/ aus.
 * Schlüssel ist der öffentliche Pfad, z. B. "/images/foo.webp".
 * Damit bekommen <img>-Tags width/height und der Browser reserviert
 * den Platz vorab (kein Layout-Shift / CLS).
 */
export function getImageSizes(): Promise<Record<string, ImageSize>> {
  cache ??= (async () => {
    const dir = path.join(process.cwd(), "public", "images");
    const map: Record<string, ImageSize> = {};
    const files = await readdir(dir).catch(() => [] as string[]);
    await Promise.all(
      files
        .filter((f) => /\.(webp|png|jpe?g|avif)$/i.test(f))
        .map(async (f) => {
          try {
            const { width, height } = await sharp(path.join(dir, f)).metadata();
            if (width && height) map[`/images/${f}`] = { width, height };
          } catch {
            /* Bild nicht lesbar: ohne Maße ausliefern */
          }
        }),
    );
    return map;
  })();
  return cache;
}

/** Gibt { width, height } für einen öffentlichen Bildpfad zurück, sonst {}. */
export function sizeOf(sizes: Record<string, ImageSize>, src?: string): Partial<ImageSize> {
  if (!src) return {};
  return sizes[src.split("?")[0]] ?? {};
}
