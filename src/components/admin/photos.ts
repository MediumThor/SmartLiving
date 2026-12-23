import {
  collection, deleteDoc, deleteField, doc, onSnapshot, orderBy, query, runTransaction,
  serverTimestamp, setDoc, updateDoc, type DocumentSnapshot,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, getStorage, ref, uploadBytesResumable } from 'firebase/storage';
import { db } from '../../config/firebase';
import { readCrop, type PhotoCrop } from '../../photoCrop';
import { defaultCoverUrl, homeCoverId } from '../../slideshow';

export const albums = {
  homeSlideshowImages: { label: 'Home slideshow', page: '/' },
  slideshowImages: { label: 'Charters slideshow', page: '/charters' },
  headshots: { label: 'About portrait', page: '/about' },
  images: { label: 'Saved photos', page: null },
};
export type Album = keyof typeof albums;
export const albumKeys = Object.keys(albums) as Album[];
export type Photo = { id: string; album: Album; name: string; url: string; date: number; crop?: PhotoCrop };

export const defaultHomeCover: Photo = {
  id: homeCoverId, album: 'homeSlideshowImages', name: 'Sailboat', url: defaultCoverUrl, date: 0,
};

export function isHomeCover(photo?: Photo) {
  return photo?.album === 'homeSlideshowImages' && photo.id === homeCoverId;
}

export function watchPhotos(album: Album, receive: (photos: Photo[]) => void, fail: () => void) {
  function photo(snapshot: DocumentSnapshot): Photo {
    const data = snapshot.data()!;
    return {
      id: snapshot.id, album, name: data.name || 'Untitled photo', url: data.url || '',
      crop: readCrop(data.crop),
      date: (data.createdAt ?? data.updatedAt ?? data.uploadedAt)?.toMillis?.() ?? 0,
    };
  }
  if (album === 'headshots') {
    return onSnapshot(doc(db, album, 'main'), snapshot => {
      receive(snapshot.exists() ? [photo(snapshot)] : []);
    }, fail);
  }
  const source = collection(db, album);
  const photos = album === 'images' ? source : query(source, orderBy('createdAt', 'desc'));
  return onSnapshot(photos, snapshot => {
    const items = snapshot.docs.map(photo);
    if (album !== 'homeSlideshowImages') return receive(items);
    const cover = items.find(isHomeCover) ?? defaultHomeCover;
    receive([cover, ...items.filter(item => !isHomeCover(item))]);
  }, fail);
}

export function removePhoto(photo: Photo) {
  // The same URL can be in a post or another slideshow. Only remove this placement.
  return deleteDoc(doc(db, photo.album, photo.id));
}

export function savePhoto(album: Album, name: string, url: string, current?: Photo, crop?: PhotoCrop) {
  if (current && isHomeCover(current)) {
    return setDoc(doc(db, current.album, homeCoverId), {
      name, url, createdAt: serverTimestamp(), ...(crop && { crop }),
    });
  }
  if (current?.album === album && album !== 'headshots') {
    // Editing in place preserves the original slide order.
    return updateDoc(doc(db, album, current.id), { name, url, crop: crop ?? deleteField() });
  }
  const portrait = album === 'headshots';
  const target = portrait ? doc(db, album, 'main') : doc(collection(db, album));
  const metadata = portrait ? { updatedAt: serverTimestamp() }
    : album === 'images' ? { uploadedAt: serverTimestamp(), uploadedBy: 'admin' }
      : { createdAt: serverTimestamp() };
  const data = { name, url, ...metadata, ...(crop || portrait ? { crop: crop ?? deleteField() } : {}) };
  if (!current || current.album === album) return setDoc(target, data, { merge: portrait });

  // Move only this placement. Other uses of the same image keep their own crops.
  const source = doc(db, current.album, current.id);
  return runTransaction(db, async transaction => {
    const original = await transaction.get(source);
    if (!original.exists() || original.data().url !== current.url) {
      throw new Error('The original photo has been removed or replaced.');
    }
    transaction.set(target, data, { merge: portrait });
    transaction.delete(source);
  });
}

export async function uploadPhoto(
  file: File, signal: AbortSignal, progress: (percent: number) => void,
  publish: (url: string) => Promise<void>,
) {
  const path = `site-photos/${crypto.randomUUID()}.${file.type.split('/')[1]}`;
  const target = ref(getStorage(), path);
  const task = uploadBytesResumable(target, file);
  const cancel = () => task.cancel();
  signal.addEventListener('abort', cancel);
  task.on('state_changed', state => progress(Math.floor(100 * state.bytesTransferred / state.totalBytes)));
  try {
    await task;
    try {
      const url = await getDownloadURL(target);
      signal.throwIfAborted();
      await publish(url);
    } catch (error) {
      // Only this freshly uploaded file is safe to clean up.
      await deleteObject(target).catch(() => {});
      throw error;
    }
  } finally {
    signal.removeEventListener('abort', cancel);
  }
}
