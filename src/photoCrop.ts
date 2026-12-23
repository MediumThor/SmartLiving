import type { PercentCrop } from 'react-image-crop';

export const shapes = {
  Free: undefined,
  Square: 1,
  Wide: 16 / 9,
  Portrait: 4 / 5,
};
export type Shape = keyof typeof shapes;
export type PhotoCrop = { selection: PercentCrop; shape: Shape; aspect: number };

// Older placements have no crop. Never let malformed metadata hide a valid photo.
export function readCrop(value: unknown): PhotoCrop | undefined {
  if (!value || typeof value !== 'object') return;
  const { selection, shape, aspect } = value as PhotoCrop;
  if (selection?.unit !== '%' || !Object.hasOwn(shapes, shape)) return;
  const { x, y, width, height } = selection;
  if (![x, y, width, height, aspect].every(Number.isFinite) ||
      x < 0 || y < 0 || width <= 0 || height <= 0 || aspect <= 0 ||
      x + width > 100.001 || y + height > 100.001) return;
  return { selection: { unit: '%', x, y, width, height }, shape, aspect };
}
