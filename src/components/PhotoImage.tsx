import type { ComponentPropsWithoutRef } from 'react';
import type { PhotoCrop } from '../photoCrop';
import './PhotoImage.css';

type Props = ComponentPropsWithoutRef<'img'> & { crop?: PhotoCrop; fit?: 'cover' | 'contain' };

export default function PhotoImage({ crop, fit = 'cover', className, hidden, ...image }: Props) {
  if (!crop) return <img className={className} hidden={hidden} {...image} />;

  // Fit the selected rectangle first, then position the original inside it.
  // No canvas pixel access or cross-origin permission is needed for linked photos.
  const { aspect, selection: { x, y, width, height } } = crop;
  const frameWidth = `${fit === 'contain' ? 'min' : 'max'}(100cqw, ${100 * aspect}cqh)`;
  return (
    <span className={`crop-viewport ${className ?? ''}`} hidden={hidden}>
      <span className="crop-frame" style={{ width: frameWidth, aspectRatio: aspect }}>
        <img {...image} style={{
          width: `${10000 / width}%`, height: `${10000 / height}%`,
          left: `${-100 * x / width}%`, top: `${-100 * y / height}%`,
        }} />
      </span>
    </span>
  );
}
