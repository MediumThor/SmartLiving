import type { PercentCrop } from 'react-image-crop';

const maxSide = 3200;
const maxUpload = 10 * 1024 * 1024;
export const maxInputMB = 50;

async function decodePhoto(file: File): Promise<ImageBitmap> {
  try {
    // Prefer the device decoder, including native HEIC support and EXIF orientation.
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    if (/^image\/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name)) {
      const { heicTo } = await import('heic-to/csp');
      return heicTo({ blob: file, type: 'bitmap' });
    }
    if (file.type === 'image/tiff' || /\.tiff?$/i.test(file.name)) {
      const { default: tiff } = await import('utif');
      const buffer = await file.arrayBuffer();
      const [page] = tiff.decode(buffer);
      const width = Number(page.t256);
      const height = Number(page.t257);
      if (!(width > 0 && height > 0 && width * height <= 50_000_000)) {
        throw new Error('Invalid or oversized TIFF');
      }
      tiff.decodeImage(buffer, page);
      const pixels = new Uint8ClampedArray(tiff.toRGBA8(page));
      return createImageBitmap(new ImageData(pixels, width, height));
    }
    throw new Error('Unsupported image');
  }
}

// Use the original pixel dimensions, not the size of the preview on screen.
export async function renderPhoto(
  image: ImageBitmap | HTMLImageElement, crop?: PercentCrop, format = 'image/webp',
): Promise<File> {
  const width = image instanceof HTMLImageElement ? image.naturalWidth : image.width;
  const height = image instanceof HTMLImageElement ? image.naturalHeight : image.height;
  const x = crop ? width * crop.x / 100 : 0;
  const y = crop ? height * crop.y / 100 : 0;
  const w = crop ? width * crop.width / 100 : width;
  const h = crop ? height * crop.height / 100 : height;
  if (w < 1 || h < 1) throw new Error('Empty photo');

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Photo editing unavailable');
  let scale = Math.min(1, maxSide / Math.max(w, h));
  try {
    // Some browsers encode PNG instead of WebP. Keep transparency and fit the bucket limit.
    for (let attempt = 0; attempt < 4; attempt++) {
      canvas.width = Math.max(1, Math.round(w * scale));
      canvas.height = Math.max(1, Math.round(h * scale));
      context.imageSmoothingQuality = 'high';
      context.drawImage(image, x, y, w, h, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, format, 0.92));
      if (blob && blob.size > 0 && blob.size <= maxUpload) {
        return new File([blob], `photo.${blob.type.split('/')[1]}`, { type: blob.type });
      }
      scale *= 0.7;
    }
    throw new Error('Could not resize photo');
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export async function preparePhoto(file: File) {
  const bitmap = await decodePhoto(file);
  try {
    // Export only rendered pixels, not embedded location data or the original container.
    const opaque = /^image\/(jpeg|hei[cf])/i.test(file.type);
    return await renderPhoto(bitmap, undefined, opaque ? 'image/jpeg' : 'image/webp');
  } finally {
    bitmap.close();
  }
}
