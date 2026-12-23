import { useRef, useState } from 'react';
import { LuRotateCcw, LuX } from 'react-icons/lu';
import { ReactCrop, centerCrop, makeAspectCrop, type PercentCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { renderPhoto } from './photoProcessing';
import type { Album } from './photos';
import { shapes, type Shape, type PhotoCrop } from '../../photoCrop';

interface Props {
  url: string;
  album: Album | '';
  previous?: PhotoCrop;
  cancel: () => void;
  apply: (result: { crop: PhotoCrop; file?: File }) => void;
}

function centered(image: HTMLImageElement, shape: Shape): PercentCrop {
  const { naturalWidth: width, naturalHeight: height } = image;
  const aspect = shapes[shape];
  if (!aspect) return { unit: '%', x: 5, y: 5, width: 90, height: 90 };
  const size = width / height > aspect ? { height: 100 } : { width: 100 };
  return centerCrop(makeAspectCrop({ unit: '%', ...size }, aspect, width, height), width, height);
}

export default function PhotoCropper({ url, album, previous, cancel, apply }: Props) {
  const image = useRef<HTMLImageElement>(null);
  const preset = album === 'headshots' ? 'Square'
    : album === 'homeSlideshowImages' || album === 'slideshowImages' ? 'Wide' : 'Free';
  const [shape, setShape] = useState<Shape>(previous?.shape ?? preset);
  const [selection, setSelection] = useState(previous?.selection);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed' | 'applying'>('loading');

  function selectShape(next: Shape) {
    setShape(next);
    if (image.current) setSelection(centered(image.current, next));
  }

  async function finish() {
    if (!image.current || !selection || status !== 'ready') return;
    const { naturalWidth, naturalHeight } = image.current;
    const aspect = (naturalWidth * selection.width) / (naturalHeight * selection.height);
    const crop = { selection, shape, aspect };
    if (!url.startsWith('blob:')) return apply({ crop });

    // For a local upload, only send pixels inside the selected frame.
    setStatus('applying');
    try {
      const file = await renderPhoto(image.current, selection);
      if (image.current) apply({ file, crop });
    } catch {
      setStatus('failed');
    }
  }

  const circle = album === 'headshots' && shape === 'Square';
  return (
    <div className="photo-cropper">
      <div className="photo-dialog-title">
        <h2 id="photo-title">Crop photo</h2>
        <button autoFocus type="button" aria-label="Cancel crop" onClick={cancel}><LuX /></button>
      </div>
      {status === 'failed' ? (
        <p role="alert" className="photo-error">
          {url.startsWith('blob:') ? 'Couldn’t crop this photo. Try a smaller image.'
            : 'Couldn’t load this photo. Check the image link and try again.'}
        </p>
      ) : <>
        <p>Drag the frame to move it. Drag a corner to resize it.</p>
        <div className="photo-sources" role="group" aria-label="Crop shape">
          {(Object.keys(shapes) as Shape[]).map(option => (
            <button type="button" key={option} disabled={status !== 'ready'} aria-pressed={shape === option}
              onClick={() => selectShape(option)}>
              {option === 'Square' && album === 'headshots' ? 'Circle' : option}
            </button>
          ))}
        </div>
        <div className="photo-crop-stage">
          {status === 'loading' && <span role="status">Loading photo…</span>}
          <ReactCrop crop={selection} onChange={(_, percent) => setSelection(percent)}
            aspect={shapes[shape]} circularCrop={circle} ruleOfThirds={!circle}
            keepSelection minWidth={18} minHeight={18} disabled={status !== 'ready'}>
            <img ref={image} src={url} alt="Select the area to keep"
              onLoad={event => {
                setSelection(previous?.selection ?? centered(event.currentTarget, shape));
                setStatus('ready');
              }}
              onError={() => setStatus('failed')} />
          </ReactCrop>
        </div>
      </>}
      <div className="photo-dialog-actions">
        {status === 'ready' && <button type="button" className="photo-reset" onClick={() => selectShape(preset)}>
          <LuRotateCcw /> Reset
        </button>}
        <button type="button" className="photo-link" onClick={cancel}>Cancel</button>
        <button type="button" className="photo-primary" onClick={finish}
          disabled={status !== 'ready' || !selection?.width || !selection.height}>
          {status === 'applying' ? 'Cropping…' : 'Apply crop'}
        </button>
      </div>
    </div>
  );
}
