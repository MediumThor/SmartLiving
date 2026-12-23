import {
  collection, deleteDoc, deleteField, doc, onSnapshot, orderBy, query,
  serverTimestamp, setDoc, updateDoc, type DocumentSnapshot,
} from 'firebase/firestore';
import { deleteObject, getDownloadURL, getStorage, ref, uploadBytesResumable } from 'firebase/storage';
import { db } from '../../config/firebase';
import { readCrop, type PhotoCrop } from '../../photoCrop';

export const albums = {
  homeSlideshowImages: { label: 'Home slideshow', page: '/' },
  slideshowImages: { label: 'Charters slideshow', page: '/charters' },
  headshots: { label: 'About portrait', page: '/about' },
  images: { label: 'Saved photos', page: null },
};
export type Album = keyof typeof albums;
export const albumKeys = Object.keys(albums) as Album[];
export type Photo = { id: string; album: Album; name: string; url: string; date: number; crop?: PhotoCrop };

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
  return onSnapshot(photos, snapshot => receive(snapshot.docs.map(photo)), fail);
}

export function removePhoto(photo: Photo) {
  // The same URL can be in a post or another slideshow. Only remove this placement.
  return deleteDoc(doc(db, photo.album, photo.id));
}

export function savePhoto(album: Album, name: string, url: string, current?: Photo, crop?: PhotoCrop) {
  // Replacing a placement or choosing "Use original" must also clear any old crop.
  const data = { name, url, ...(crop || current || album === 'headshots' ? { crop: crop ?? deleteField() } : {}) };
  if (album === 'headshots') {
    return setDoc(doc(db, album, 'main'), { ...data, updatedAt: serverTimestamp() }, { merge: true });
  }
  if (current) {
    // Preserve the original timestamp (and therefore slide order) when replacing a photo.
    return updateDoc(doc(db, album, current.id), data);
  }
  const metadata = album === 'images'
    ? { uploadedAt: serverTimestamp(), uploadedBy: 'admin' }
    : { createdAt: serverTimestamp() };
  return setDoc(doc(collection(db, album)), { ...data, ...metadata });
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
