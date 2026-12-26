import { badgeImageProblem } from "./club-identity";

/** Edge of the stored badge image, in pixels. */
const BADGE_EDGE = 256;

/**
 * Prepares the owner's image as a badge: the centre square, redrawn at a small
 * size. Redrawing leaves location, camera and all other metadata on the
 * device. Throws when the image cannot be used, so an original is never uploaded.
 */
export async function prepareBadgeImage(file: File): Promise<Blob> {
  const problem = badgeImageProblem(file);
  if (problem) throw new Error(problem);
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.decoding = "async";
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("This image could not be read. Choose another one."));
      image.src = url;
    });
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    if (side < 1) throw new Error("This image could not be read. Choose another one.");
    const canvas = document.createElement("canvas");
    canvas.width = BADGE_EDGE;
    canvas.height = BADGE_EDGE;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This image could not be read. Choose another one.");
    context.imageSmoothingQuality = "high";
    context.drawImage(
      image,
      (image.naturalWidth - side) / 2,
      (image.naturalHeight - side) / 2,
      side,
      side,
      0,
      0,
      BADGE_EDGE,
      BADGE_EDGE,
    );
    const clean = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    canvas.width = 0;
    canvas.height = 0;
    if (!clean || clean.size === 0 || clean.type !== "image/png") {
      throw new Error("This image could not be read. Choose another one.");
    }
    return clean;
  } finally {
    URL.revokeObjectURL(url);
  }
}
