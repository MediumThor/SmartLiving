import { useEffect, useRef, useState } from 'react';
import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { LuChevronLeft, LuChevronRight, LuPause, LuPlay } from 'react-icons/lu';
import { db } from '../config/firebase';
import { readCrop, type PhotoCrop } from '../photoCrop';
import PhotoImage from './PhotoImage';
import './ImageSlideshow.css';

const defaults = ['/sailboat.jpg', '/sailing.jpg', '/welcome.avif'];

function ImageSlideshow({ home = false }: { home?: boolean }) {
  const [photos, setPhotos] = useState(new Map<string, PhotoCrop | undefined>());
  const [failed, setFailed] = useState<string[]>([]);
  const [selected, setSelected] = useState(0);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const [playing, setPlaying] = useState(() => !home && !matchMedia('(prefers-reduced-motion: reduce)').matches);
  const available = [...photos.keys()].filter(url => !failed.includes(url));
  const images = available.length
    ? [...new Set(home ? [defaults[0], ...available] : available)]
    : defaults;
  const count = images.length;
  const index = selected % count;

  useEffect(() => {
    let active = true;
    const ref = collection(db, home ? 'homeSlideshowImages' : 'slideshowImages');
    getDocs(query(ref, orderBy('createdAt', 'desc'))).then(snapshot => {
      const slides = new Map<string, PhotoCrop | undefined>();
      for (const doc of snapshot.docs) {
        const { url, crop } = doc.data();
        if (typeof url !== 'string' || !url.trim() || slides.has(url.trim())) continue;
        slides.set(url.trim(), readCrop(crop));
      }
      if (active) setPhotos(slides);
    }).catch(error => console.error('Gallery unavailable; using local photos.', error));
    return () => { active = false; };
  }, [home]);

  useEffect(() => {
    if (!playing || count < 2) return;
    const timer = setInterval(() => setSelected(i => (i + 1) % count), 6000);
    return () => clearInterval(timer);
  }, [count, playing]);

  function select(next: number) {
    setSelected((next + count) % count);
    setPlaying(false);
  }

  return (
    <div className={home ? 'gallery hero-gallery' : 'gallery charter-gallery'}
      onTouchStart={event => {
        const touch = event.touches[0];
        swipeStart.current = event.touches.length === 1 && !(event.target instanceof Element && event.target.closest('button'))
          ? { x: touch.clientX, y: touch.clientY } : null;
      }}
      onTouchCancel={() => { swipeStart.current = null; }}
      onTouchEnd={event => {
        const start = swipeStart.current;
        swipeStart.current = null;
        if (!start || count < 2) return;
        const touch = event.changedTouches[0];
        const dx = touch.clientX - start.x;
        const dy = touch.clientY - start.y;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          select(index + (dx < 0 ? 1 : -1));
        }
      }}
      role="group" aria-roledescription="carousel" aria-label={home ? 'Life on and off the water' : 'Sailing adventures'}>
      <PhotoImage key={images[index]} className="gallery-photo" src={images[index]} crop={photos.get(images[index])}
        alt="" fetchPriority={home ? 'high' : 'auto'} loading={home ? 'eager' : 'lazy'}
        onError={() => setFailed(prev => [...prev, images[index]])} />
      {count > 1 && (
        <div className="gallery-controls">
          {!home && (
            <button onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause slideshow' : 'Play slideshow'}>
              {playing ? <LuPause /> : <LuPlay />}
            </button>
          )}
          <button onClick={() => select(index - 1)} aria-label="Previous image"><LuChevronLeft /></button>
          {count <= 6 && (
            <div className="gallery-dots">
              {images.map((url, i) => (
                <button key={url} aria-label={`Show image ${i + 1} of ${count}`}
                  aria-current={i === index ? 'true' : undefined} onClick={() => select(i)} />
              ))}
            </div>
          )}
          <span className="gallery-count" aria-live={playing ? 'off' : 'polite'}>{index + 1} / {count}</span>
          <button onClick={() => select(index + 1)} aria-label="Next image"><LuChevronRight /></button>
        </div>
      )}
    </div>
  );
}

export default ImageSlideshow;
