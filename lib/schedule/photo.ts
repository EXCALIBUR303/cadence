/** Client-only: turn a picked/taken timetable photo into a modest JPEG for Trace mode. */

export const MAX_PHOTO_BYTES = 25 * 1024 * 1024;
const MAX_WIDTH = 2200;

export class PhotoError extends Error {}

export interface TracePhoto {
  blob: Blob;
  /** height / width */
  aspect: number;
}

export async function prepareTracePhoto(file: File): Promise<TracePhoto> {
  if (!file.type.startsWith("image/")) throw new PhotoError("That isn’t an image. Choose a photo or screenshot of your timetable.");
  if (file.size > MAX_PHOTO_BYTES) throw new PhotoError("That photo is over 25 MB. Try a smaller one or a screenshot.");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new PhotoError("This browser can’t read that image. Try a JPEG or PNG.");
  }
  try {
    const scale = Math.min(1, MAX_WIDTH / bitmap.width);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new PhotoError("Couldn’t prepare the photo.");
    ctx.fillStyle = "#fff"; // transparent PNGs → white, so ink stays readable
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.86));
    if (!blob) throw new PhotoError("Couldn’t prepare the photo.");
    return { blob, aspect: canvas.height / canvas.width };
  } finally {
    bitmap.close();
  }
}
