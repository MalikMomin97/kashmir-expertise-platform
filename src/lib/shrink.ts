const EDGE = 2000, SMALL = 600_000;
/** Makes a large photo smaller before upload. For support tickets only: print files must stay exactly as they are. */
export async function shrinkPhoto(f: File): Promise<File> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(f.type) || f.size <= SMALL) return f;
  try {
    const img = await createImageBitmap(f), k = Math.min(1, EDGE / Math.max(img.width, img.height));
    const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); // JPG has no see-through parts
    g.drawImage(img, 0, 0, c.width, c.height); img.close();
    const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, "image/jpeg", 0.8));
    return b && b.size < f.size ? new File([b], f.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" }) : f;
  } catch { return f; } // not readable here: send it as it is
}
