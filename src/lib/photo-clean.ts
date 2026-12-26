import { cleanPhotoSize } from "./photo-retention";

/**
 * Redraws a photo in the browser so that only its pixels are uploaded:
 * location, camera, date and every other piece of metadata stay on the device.
 * Throws when the photo cannot be redrawn, so an original is never uploaded.
 */
export async function stripPhotoMetadata(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("This photo could not be prepared for upload."));
      image.src = url;
    });
    const { width, height } = cleanPhotoSize(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This photo could not be prepared for upload.");
    // The browser applies the photo's rotation here, so it stays upright.
    context.drawImage(image, 0, 0, width, height);
    const type = file.type === "image/png" ? "image/png" : "image/jpeg";
    const clean = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.92));
    canvas.width = 0;
    canvas.height = 0;
    if (!clean || clean.size === 0 || (clean.type !== "image/png" && clean.type !== "image/jpeg")) {
      throw new Error("This photo could not be prepared for upload.");
    }
    return clean;
  } finally {
    URL.revokeObjectURL(url);
  }
}
