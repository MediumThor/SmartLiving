import { useEffect, useState } from 'react';
import {
  LuArrowUpRight, LuCheck, LuCopy, LuFolder, LuHouse, LuImageOff, LuImages,
  LuPencil, LuPlus, LuSailboat, LuSearch, LuUserRound, LuX,
} from 'react-icons/lu';
import { albumKeys, albums, isHomeCover, watchPhotos, type Album, type Photo } from './photos';
import PhotoImage from '../PhotoImage';
import PhotoEditor from './PhotoEditor';
import './ImageLibrary.css';

const icons = {
  homeSlideshowImages: LuHouse, slideshowImages: LuSailboat, headshots: LuUserRound, images: LuFolder,
};
const filters = ['all', ...albumKeys] as const;
type Filter = typeof filters[number];
type Results = Partial<Record<Album, Photo[] | 'error'>>;

function Thumbnail({ photo }: { photo: Photo }) {
  const [broken, setBroken] = useState(false);
  return broken || !photo.url
    ? <span className="photo-broken"><LuImageOff /> Image unavailable</span>
    : <PhotoImage loading="lazy" src={photo.url} crop={photo.crop} alt={photo.name} onError={() => setBroken(true)} />;
}

export default function ImageLibrary() {
  const [results, setResults] = useState<Results>({});
  const [attempt, setAttempt] = useState(0);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [editor, setEditor] = useState<{ photo?: Photo } | null>(null);
  const [notice, setNotice] = useState('');
  const [copyError, setCopyError] = useState(false);

  useEffect(() => {
    const unsubscribe = albumKeys.map(album => {
      const update = (photos: Photo[] | 'error') => {
        setResults(previous => ({ ...previous, [album]: photos }));
      };
      return watchPhotos(album, update, () => update('error'));
    });
    return () => unsubscribe.forEach(stop => stop());
  }, [attempt]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 4500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const loading = albumKeys.some(key => !results[key]);
  const failed = albumKeys.filter(key => results[key] === 'error');
  const photos = albumKeys.flatMap(key => {
    const items = results[key];
    return Array.isArray(items) ? items : [];
  }).sort((a, b) => b.date - a.date);
  const available = albumKeys.filter(key => Array.isArray(results[key]));
  const albumPhotos = filter === 'all' ? photos : results[filter];
  const selected = Array.isArray(albumPhotos) ? albumPhotos : [];
  const visible = selected.filter(photo => photo.name.toLowerCase().includes(search.trim().toLowerCase()));
  const unavailable = filter === 'all' ? !available.length : !available.includes(filter);
  const portrait = photos.find(photo => photo.album === 'headshots');
  const page = filter !== 'all' && albums[filter].page;
  const locations = filters.map(key => {
    const items = key === 'all' ? (loading || failed.length ? undefined : photos) : results[key];
    return {
      key, label: key === 'all' ? 'All photos' : albums[key].label,
      count: Array.isArray(items) ? items.length : undefined,
    };
  });

  function select(value: Filter) {
    setFilter(value);
    setSearch('');
  }

  async function copy(photo: Photo) {
    try {
      await navigator.clipboard.writeText(new URL(photo.url, window.location.origin).href);
      setCopyError(false);
      setNotice(photo.crop ? 'Original photo link copied' : 'Photo link copied');
    } catch {
      setCopyError(true);
      setNotice('Couldn’t copy. Open Edit to select the image link.');
    }
  }

  return (
    <section className="photo-manager">
      <div className="photo-heading">
        <div>
          <h1>Website photos</h1>
          <p>Manage your slideshows, About portrait and saved photos.</p>
        </div>
        <button className="photo-primary" disabled={unavailable}
          onClick={() => setEditor({ photo: filter === 'headshots' ? portrait : undefined })}>
          {filter === 'headshots' && portrait ? <><LuPencil /> Edit portrait</> : <><LuPlus /> Add photo</>}
        </button>
      </div>

      <div className="photo-filters" role="group" aria-label="Filter by location">
        {locations.map(({ key, label, count }) => (
          <button key={key} aria-pressed={filter === key} onClick={() => select(key)}>
            {label}
            {count !== undefined && <span>{count}</span>}
          </button>
        ))}
      </div>
      <select className="photo-location" aria-label="Filter by location" value={filter}
        onChange={event => select(event.target.value as Filter)}>
        {locations.map(({ key, label, count }) => (
          <option key={key} value={key}>{label}{count !== undefined ? ` (${count})` : ''}</option>
        ))}
      </select>

      {failed.length > 0 && (
        <div role="alert" className="photo-error">
          Couldn’t load: {failed.map(key => albums[key].label).join(', ')}.
          <button className="photo-link" onClick={() => { setResults({}); setAttempt(attempt + 1); }}>Try again</button>
        </div>
      )}

      <div className="photo-tools">
        <label className="photo-search">
          <LuSearch />
          <input type="search" placeholder="Search by name" aria-label="Search by name"
            value={search} onChange={event => setSearch(event.target.value)} />
        </label>
        {page ? <a href={page} target="_blank" rel="noopener noreferrer">View page <LuArrowUpRight /></a>
          : <span>{filter === 'images' ? 'For reuse in posts and slideshows' : 'Newest first'}</span>}
      </div>

      {loading && <p role="status">Loading photos…</p>}
      {!loading && !unavailable && !visible.length && (
        <div className="photo-empty">
          <LuImages />
          <h2>{search.trim() ? 'No matching photos' : 'No custom photos yet'}</h2>
          {search.trim()
            ? <button className="photo-link" onClick={() => setSearch('')}>Clear search</button>
            : <p>{filter === 'images' ? 'Save a photo here to use it later. It won’t be published.'
              : 'The website uses its default images until you add a photo.'}</p>}
        </div>
      )}
      <div className="photo-grid">
        {visible.map(photo => {
          const Icon = icons[photo.album];
          return (
            <article className="photo-card" key={`${photo.album}/${photo.id}`}>
              <button className="photo-thumbnail" onClick={() => setEditor({ photo })} aria-label={`Preview ${photo.name}`}>
                <Thumbnail key={photo.url} photo={photo} />
              </button>
              <div className="photo-details">
                <h2 title={photo.name}>{photo.name}</h2>
                <span><Icon /> {isHomeCover(photo) ? 'Home cover · First slide' : albums[photo.album].label}</span>
              </div>
              <div className="photo-actions">
                <button onClick={() => setEditor({ photo })} aria-label={`Edit ${photo.name}`}><LuPencil /> Edit</button>
                <button onClick={() => copy(photo)} aria-label={`Copy ${photo.crop ? 'original ' : ''}link for ${photo.name}`}>
                  <LuCopy /> {photo.crop ? 'Copy original' : 'Copy link'}
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {notice && <div className="photo-notice" role="status">
        {!copyError && <LuCheck />} {notice}
        <button aria-label="Dismiss" onClick={() => setNotice('')}><LuX /></button>
      </div>}
      {editor && (
        <PhotoEditor current={editor.photo} photos={photos} available={available}
          initialAlbum={filter === 'all' ? undefined : filter}
          close={() => setEditor(null)}
          done={(album, message) => {
            setEditor(null);
            select(filter === 'all' ? 'all' : album);
            setCopyError(false);
            setNotice(message);
          }} />
      )}
    </section>
  );
}
