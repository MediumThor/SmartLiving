import { useEffect, useRef, useState, type FormEvent } from 'react';
import { LuCloudUpload, LuCrop, LuRotateCcw, LuTrash2, LuX } from 'react-icons/lu';
import { albums, defaultHomeCover, isHomeCover, removePhoto, savePhoto, uploadPhoto, type Album, type Photo } from './photos';
import { maxInputMB, preparePhoto } from './photoProcessing';
import type { PhotoCrop } from '../../photoCrop';
import PhotoImage from '../PhotoImage';
import PhotoCropper from './PhotoCropper';

interface Props {
  current?: Photo;
  photos: Photo[];
  available: Album[];
  initialAlbum?: Album;
  close: () => void;
  done: (album: Album, message: string) => void;
}

const sources = ['Upload', 'Image link', 'Use existing'] as const;
type Source = typeof sources[number];
type Edit = { crop?: PhotoCrop; file?: File };

function usePreview() {
  const [preview, setPreview] = useState<{ file: File; url: string }>();
  useEffect(() => () => {
    if (preview) URL.revokeObjectURL(preview.url);
  }, [preview]);

  function update(file?: File) {
    setPreview(file && { file, url: URL.createObjectURL(file) });
  }
  return [preview, update] as const;
}

export default function PhotoEditor({ current, photos, available, initialAlbum, close, done }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const upload = useRef<AbortController | null>(null);
  const [album, setAlbum] = useState<Album | ''>(current?.album ?? initialAlbum ?? '');
  const [source, setSource] = useState<Source>(current ? 'Image link' : 'Upload');
  const [local, setLocal] = usePreview();
  const [preparing, setPreparing] = useState(false);
  const [cropping, setCropping] = useState(false);
  const [edits, setEdits] = useState<Partial<Record<Source, Edit>>>({ 'Image link': { crop: current?.crop } });
  const [stillFrame, setStillFrame] = useState(false);
  const originalLink = new URL(defaultHomeCover.url, window.location.origin).href;
  const [link, setLink] = useState(current?.url === defaultHomeCover.url ? originalLink : current?.url ?? '');
  const [existing, setExisting] = useState<Photo>();
  const [name, setName] = useState(current?.name ?? '');
  const [loaded, setLoaded] = useState('');
  const [broken, setBroken] = useState('');
  const [error, setError] = useState('');
  const [removing, setRemoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number>();

  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => {
      modal.close();
      upload.current?.abort();
    };
  }, []);

  const cover = isHomeCover(current);
  const selectedUrl = source === 'Upload' ? local?.url ?? '' : source === 'Image link' ? link.trim() : existing?.url ?? '';
  const url = selectedUrl === originalLink ? defaultHomeCover.url : selectedUrl;
  const crop = edits[source]?.crop;
  const uploadFile = source === 'Upload' ? edits.Upload?.file ?? local?.file : undefined;
  const valid = uploadFile ? Boolean(url) : url === defaultHomeCover.url || /^https?:\/\/\S+$/i.test(url);
  const count = photos.filter(photo => photo.album === album).length;
  const moving = current && current.album !== album;
  const saved = album === 'images';
  const portrait = album === 'headshots';
  const replacing = portrait && count > 0;
  const duplicate = !saved && !portrait && photos.some(item =>
    item.album === album && item.url === url && (moving || item.id !== current?.id));
  const ready = !preparing && album && available.includes(album) && name.trim() && valid && loaded === url && broken !== url && !duplicate;

  function setEdit(edit?: Edit) {
    setEdits(previous => ({ ...previous, [source]: edit }));
    setError('');
  }

  async function chooseFile(files: FileList) {
    if (!files.length || preparing) return;
    const next = files[0];
    setEdit();
    setLocal(undefined);
    setStillFrame(false);
    if (files.length > 1) return setError('Choose one photo at a time.');
    if (next.size > maxInputMB * 1024 * 1024) return setError(`Choose a photo up to ${maxInputMB} MB.`);
    setPreparing(true);
    try {
      const file = await preparePhoto(next);
      if (!dialog.current?.open) return;
      setLocal(file);
      setStillFrame(/image\/(gif|tiff)/i.test(next.type) || /\.(gif|tiff?)$/i.test(next.name));
      if (!current || !name.trim()) setName(next.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
    } catch {
      setError('Couldn’t open that file. For a RAW or unsupported photo, export it as a JPEG or PNG first.');
    } finally {
      setPreparing(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!album || busy || cropping || (!removing && !ready)) return;
    if (!navigator.onLine) return setError('You’re offline. Reconnect and try again.');
    setBusy(true);
    setError('');
    const destination = album;
    const publish = (photoUrl: string) => {
      setProgress(undefined);
      return savePhoto(destination, name.trim(), photoUrl, current, uploadFile ? undefined : crop);
    };
    try {
      if (removing && current) {
        await removePhoto(current);
        done(current.album, cover ? 'Original home cover restored' : `Removed from ${albums[current.album].label}`);
        return;
      }
      if (uploadFile) {
        upload.current = new AbortController();
        setProgress(0);
        await uploadPhoto(uploadFile, upload.current.signal, setProgress, publish);
      } else {
        await publish(url);
      }
      done(album, moving ? `Moved to ${albums[album].label}` : saved ? 'Photo saved' : `${albums[album].label} updated`);
    } catch (reason) {
      const { code, status } = reason as { code?: string; status?: number };
      if (upload.current?.signal.aborted) setError('Upload canceled.');
      else if (code === 'storage/bucket-not-found' || code === 'storage/no-default-bucket'
        || (code === 'storage/unknown' && status === 404)) {
        setError('The photo storage bucket was not found. Check Firebase Storage setup or use Image link.');
      } else if (code === 'storage/unauthenticated') {
        setError('Sign in again before uploading a photo.');
      } else if (code === 'storage/unauthorized') {
        setError('Firebase Storage denied this upload. Check your operator access and the Storage rules.');
      } else if (code === 'storage/retry-limit-exceeded') {
        setError('The upload timed out. Check your connection and try again, or use Image link.');
      } else if (code?.startsWith('storage/')) setError(`Upload failed (${code}). Try again or use Image link.`);
      else if (moving) setError('Couldn’t move this photo. Reopen it and try again.');
      else setError('Couldn’t save this change. Check your connection and try again.');
    } finally {
      upload.current = null;
      setProgress(undefined);
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} className={`photo-dialog${cropping ? ' is-cropping' : ''}`} aria-labelledby="photo-title"
      onCancel={event => {
        event.preventDefault();
        if (cropping) setCropping(false);
        else if (!busy) close();
      }}>
      {cropping ? (
        <PhotoCropper url={url} album={album} previous={crop}
          cancel={() => setCropping(false)}
          apply={result => { setEdit(result); setCropping(false); }} />
      ) : <form onSubmit={submit}>
        <div className="photo-dialog-title">
          <h2 id="photo-title">{cover ? (removing ? 'Restore original cover?' : 'Edit home cover')
            : removing ? 'Remove photo?' : current ? 'Edit photo' : 'Add photo'}</h2>
          <button type="button" aria-label="Close" disabled={busy} onClick={close}><LuX /></button>
        </div>
        {removing && cover ? (
          <p>The original sailboat photo will be first on the homepage again. The other slides won’t change.</p>
        ) : removing && current ? (
          <p>Remove “{current.name}” from {albums[current.album].label}?
            {!saved && count === 1 && ' The website will show its default images again.'}
            {' '}Other uses of this photo won’t change.</p>
        ) : (
          <fieldset disabled={busy || preparing}>
            {!cover && <label>Where should it go?
              <select value={album} required onChange={event => {
                setAlbum(event.target.value as Album);
                setError('');
              }}>
                <option value="" disabled>Choose a location</option>
                {available.map(key => <option key={key} value={key}>{albums[key].label}</option>)}
              </select>
            </label>}
            {album && <p className="photo-hint">
              {cover ? 'This photo appears first on the homepage. You can restore the original sailboat photo at any time.'
                : moving ? `Saving moves this photo from ${albums[current.album].label} to ${albums[album].label}.${replacing ? ' This replaces the current portrait.' : ''}`
                : saved ? 'Saved for later. Existing posts and slideshows won’t change.'
                : portrait ? 'This replaces the portrait on the About page.'
                : current ? 'Changes go live immediately. The slide stays in the same position.'
                : album === 'homeSlideshowImages' ? 'Custom slides follow the Home cover photo and replace the other default slides.'
                : count ? 'This will be the first slide visitors see.'
                : 'This photo will replace the full set of default slides.'}
            </p>}
            <div className="photo-sources" role="group" aria-label="Photo source">
              {sources.map(item => (
                <button key={item} type="button" aria-pressed={source === item}
                  onClick={() => {
                    setSource(item);
                    setError('');
                  }}>{item}</button>
              ))}
            </div>
            {source === 'Upload' && <>
              <input ref={fileInput} hidden type="file" accept="image/*,.heic,.heif,.tif,.tiff"
                onChange={event => {
                  if (event.target.files) chooseFile(event.target.files);
                  event.target.value = '';
                }} />
              <button className="photo-drop" type="button" onClick={() => fileInput.current?.click()}
                onDragOver={event => event.preventDefault()}
                onDrop={event => {
                  event.preventDefault();
                  if (!busy) chooseFile(event.dataTransfer.files);
                }}>
                <LuCloudUpload />
                {preparing ? <span role="status">Preparing your photo…</span>
                  : local ? 'Choose another photo' : 'Choose a photo or drop it here'}
                {!local && !preparing && <span>JPG, HEIC, PNG, WebP, TIFF and more · up to {maxInputMB} MB</span>}
              </button>
              {stillFrame && <p className="photo-hint">Only the first frame or page is saved as a still photo.</p>}
            </>}
            {source === 'Image link' && <label>Image link
              <input type="url" placeholder="https://…" value={link} required
                onChange={event => { setEdit(); setLink(event.target.value); setBroken(''); setLoaded(''); }} />
            </label>}
            {source === 'Use existing' && (
              photos.length ? <div className="photo-picker">
                {photos.map(photo => (
                  <button key={`${photo.album}/${photo.id}`} type="button" title={photo.name}
                    aria-pressed={photo.album === existing?.album && photo.id === existing.id} onClick={() => {
                      setEdit({ crop: photo.crop });
                      setExisting(photo);
                      setName(photo.name);
                    }}>
                    <PhotoImage loading="lazy" src={photo.url} crop={photo.crop} alt={photo.name} />
                  </button>
                ))}
              </div> : <p>No photos yet. Upload a photo or paste a link.</p>
            )}
            {valid && <PhotoImage className={`photo-preview${portrait ? ' portrait' : ''}`} key={url} src={url}
              crop={crop} fit={portrait ? 'cover' : 'contain'}
              hidden={broken === url} alt="Photo preview" onLoad={() => { setLoaded(url); setBroken(''); }}
              onError={() => setBroken(url)} />}
            {valid && loaded === url && broken !== url && (
              <div className="photo-crop-actions">
                <button type="button" onClick={() => { setError(''); setCropping(true); }}>
                  <LuCrop /> {crop ? 'Adjust crop' : 'Crop photo'}
                </button>
                {crop && <button type="button" onClick={() => setEdit()}>Use original</button>}
              </div>
            )}
            {url && (!valid || broken === url) && (
              <p role="alert" className="photo-error">Can’t preview this image. Try another file or a direct image link.</p>
            )}
            {duplicate && <p role="alert" className="photo-error">This photo is already in that slideshow.</p>}
            <label>Photo name
              <input required placeholder="e.g. Morning on the bay" value={name}
                onChange={event => setName(event.target.value)} />
            </label>
          </fieldset>
        )}
        {error && <p className="photo-error" role="alert">{error}</p>}
        {progress !== undefined && <progress aria-label="Upload progress" value={progress} max="100" />}
        <div className="photo-dialog-actions">
          {current && current !== defaultHomeCover && !moving && !removing &&
            <button type="button" className={cover ? 'photo-link' : 'photo-remove'} disabled={busy || preparing}
              onClick={() => { setError(''); setRemoving(true); }}>
              {cover ? <><LuRotateCcw /> Restore original</> : <><LuTrash2 /> Remove</>}
            </button>}
          <button type="button" className="photo-link" disabled={busy && progress === undefined}
            onClick={() => {
              if (busy) upload.current?.abort();
              else if (removing) { setRemoving(false); setError(''); }
              else close();
            }}>Cancel</button>
          <button className={removing && !cover ? 'photo-danger' : 'photo-primary'} type="submit"
            disabled={busy || (!removing && !ready)}>
            {busy ? (progress !== undefined ? `${progress}% uploaded` : 'Saving…')
              : removing ? (cover ? 'Restore original' : 'Remove photo') : moving && replacing ? 'Move and replace' : current ? 'Save changes' : saved ? 'Save photo'
              : replacing ? 'Replace portrait' : 'Publish photo'}
          </button>
        </div>
      </form>}
    </dialog>
  );
}
