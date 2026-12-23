import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { collection, deleteDoc, doc, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import {
  LuArrowLeft, LuCalendarDays, LuCheck, LuEllipsis, LuFileText,
  LuFlag, LuInbox, LuMailCheck, LuPhone, LuReply, LuSearch, LuEye, LuTrash2, LuUsers,
} from 'react-icons/lu';
import { db } from '../../config/firebase';
import { formatDate, registrationStatus, type AgreementFields } from '../../charter';
import { GuestLink } from './CustomerMail';
import MailPreview from './MailPreview';
import { isDelivery, kinds, sources, topic, useInquiries, type Inquiry } from './inbox';
import './InquiryInbox.css';

const legacyTabs: Record<string, string> = {
  charters: 'charterInquiries', lessons: 'lessonInquiries', inquiries: 'contactMessages',
};
const filters = ['All', 'New', 'Flagged'] as const;
type Draft = {
  text: string;
  sentText?: string;
};

function timestamp(value: Inquiry['createdAt'], detailed = false) {
  if (!value) return '';
  const date = value.toDate();
  const today = date.toDateString() === new Date().toDateString();
  return date.toLocaleString('en-US', {
    ...(!today || detailed ? { month: 'short', day: 'numeric' } as const : {}),
    ...(today || detailed ? { hour: 'numeric', minute: '2-digit' } as const : {}),
    ...(date.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } as const : {}),
  });
}

function AgreementAction({ inquiryId }: { inquiryId: string }) {
  const [record, setRecord] = useState<{
    id: string; status: string; guestEmail: string; linkToken?: string; emailedAt?: unknown; fields: AgreementFields;
  } | null>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const related = query(collection(db, 'charterRegistrations'), where('inquiryId', '==', inquiryId));
    return onSnapshot(related, snapshot => {
      const latest = [...snapshot.docs].sort((a, b) =>
        (b.data().updatedAt?.toMillis() || 0) - (a.data().updatedAt?.toMillis() || 0))[0];
      const data = latest?.data();
      setRecord(data ? {
        id: latest.id, status: registrationStatus(data), guestEmail: data.guestEmail,
        linkToken: data.linkToken, emailedAt: data.emailedAt, fields: data.lockedFields || {},
      } : null);
    }, () => setFailed(true));
  }, [inquiryId]);
  if (failed) return <Link to="?tab=charters&view=registrations">Check agreements in Charters</Link>;
  if (record === undefined) return <span role="status">Checking agreement…</span>;
  const path = !record ? `/admin/charter-form/new?inquiryId=${encodeURIComponent(inquiryId)}`
    : record.status === 'completed' ? `?tab=charters&view=registrations&registration=${record.id}`
    : `/admin/charter-form/${record.id}`;
  return (
    <div className="inbox-agreement">
      <Link to={path}><LuFileText />
        {!record ? 'Create agreement' : record.status === 'draft' ? 'Continue draft'
          : record.status === 'completed' ? 'View submission' : 'Edit agreement'}
      </Link>
      {record?.status === 'sent' && (
        <GuestLink key={record.id} id={record.id} fields={record.fields} email={record.guestEmail}
          token={record.linkToken} emailed={!!record.emailedAt} />
      )}
    </div>
  );
}

function Conversation({ item, draft, change, close, pin, remove, deleting }: {
  item: Inquiry;
  draft?: Draft;
  change: (draft: Draft) => void;
  close: () => void;
  pin: () => void;
  remove: () => void;
  deleting: boolean;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const confirmation = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    // Some browsers blur the summary without focusing the clicked menu button.
    function dismissOutside(event: Event) {
      if (menu.current?.open && !event.composedPath().includes(menu.current)) {
        menu.current.open = false;
      }
    }
    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('focusin', dismissOutside);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside);
      document.removeEventListener('focusin', dismissOutside);
    };
  }, []);
  const [preview, setPreview] = useState(false);
  const flagged = item.status === 'attn';
  const reviewed = item.source === 'charterInquiries' ? 'contacted' : 'read';
  const recipient = item.name?.trim().split(/\s+/)[0];
  const templates: Record<string, string> = {
    'Acknowledge inquiry': 'Thanks for reaching out! I received your inquiry and will follow up with you shortly.',
    ...(item.charterDate ? {
      'Check flexibility': `Thanks for your interest! I’ll check availability for ${formatDate(item.charterDate)}. Would other dates work for you if needed?`,
    } : {
      'Ask about dates': 'Thanks for your interest! What dates work best for you?',
    }),
    'Arrange a call': `I’d be happy to talk through the details. What’s a good time${item.phone ? '' : ' and number'} to reach you?`,
  };
  function edit(text: string) {
    change({ text });
  }
  async function manage(action: 'flag' | 'review') {
    if (menu.current) menu.current.open = false;
    setError('');
    setBusy(true);
    try {
      const ref = doc(db, item.source, item.id);
      await updateDoc(ref, { status: action === 'flag' && !flagged ? 'attn' : reviewed });
    } catch {
      setError('Could not update this inquiry. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  const lastReply = draft?.sentText || item.lastReply;
  return (
    <article className="inbox-reader" aria-label={`Inquiry from ${item.name}`}>
      <button className="inbox-back" onClick={close}><LuArrowLeft /> Inbox</button>
      <header className="inbox-sender">
        <div className="inbox-avatar" aria-hidden="true">
          {(item.name || item.email).trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()}
        </div>
        <div className="inbox-contact">
          <h2>{item.name || 'Website visitor'}</h2>
          <span>{item.email}</span>
          {item.phone && <a href={`tel:${item.phone.replace(/[^\d+]/g, '')}`}><LuPhone /> {item.phone}</a>}
        </div>
        {!['form-sent', 'completed'].includes(item.status || '') && (
          <button className="inbox-icon" title={flagged ? 'Remove flag' : 'Flag for follow-up'}
            aria-label="Flag for follow-up" aria-pressed={flagged} disabled={busy}
            onClick={() => manage('flag')}><LuFlag fill={flagged ? 'currentColor' : 'none'} /></button>
        )}
        <details className="inbox-more" ref={menu}
          onKeyDown={e => { if (e.key === 'Escape') e.currentTarget.open = false; }}>
          <summary aria-label="More actions" className="inbox-icon"><LuEllipsis /></summary>
          <div>
            {item.status === 'new' && <button disabled={busy} onClick={() => manage('review')}><LuMailCheck /> Mark reviewed</button>}
            <button disabled={busy || deleting} onClick={() => {
              if (menu.current) menu.current.open = false;
              confirmation.current?.showModal();
            }}><LuTrash2 /> Delete inquiry</button>
          </div>
        </details>
      </header>
      <dialog ref={confirmation} className="inbox-delete" aria-labelledby="delete-title" aria-describedby="delete-description">
        <h2 id="delete-title">Delete inquiry?</h2>
        <p id="delete-description">This will permanently delete the inquiry from <strong>{item.name || item.email}</strong>. This cannot be undone.</p>
        <div>
          <button type="button" onClick={() => confirmation.current?.close()}>Cancel</button>
          <button type="button" onClick={() => {
            confirmation.current?.close();
            remove();
          }}><LuTrash2 /> Delete inquiry</button>
        </div>
      </dialog>
      {error && <p role="alert">{error}</p>}
      <section className="inbox-message">
        <div className="inbox-line"><strong>{topic(item)}</strong><time>{timestamp(item.createdAt, true)}</time></div>
        {item.source === 'charterInquiries' && <div className="inbox-trip">
          {item.charterDate && <span><LuCalendarDays /> {formatDate(item.charterDate)}</span>}
          {item.partySize && <span><LuUsers /> {item.partySize} {item.partySize === 1 ? 'guest' : 'guests'}</span>}
        </div>}
        <p>{item.message || 'No additional message.'}</p>
      </section>
      {lastReply && <section className="inbox-last">
        <div className="inbox-line"><strong><LuCheck /> Your last reply</strong><time>{timestamp(item.repliedAt, true)}</time></div>
        <p>{lastReply}</p>
      </section>}
      <div className="inbox-composer" onFocus={pin}>
        <label htmlFor="reply-body"><LuReply /> Reply to {item.email}</label>
        <textarea id="reply-body" ref={field} rows={4} maxLength={5000}
          placeholder="Write a reply or choose a quick reply below…" value={draft?.text ?? ''} onChange={e => edit(e.target.value)}
          onKeyDown={e => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !e.nativeEvent.isComposing) {
              e.preventDefault();
              if (draft?.text.trim() && item.email) setPreview(true);
            }
          }} />
        <div className="inbox-line">
          <select aria-label="Quick reply" value="" disabled={!!draft?.text.trim()}
            onChange={e => {
              const text = templates[e.target.value];
              edit(`Hi${recipient ? ` ${recipient}` : ''},\n\n${text}`);
              field.current?.focus();
            }}>
            <option value="" disabled>Quick reply</option>
            {Object.keys(templates).map(label => <option key={label}>{label}</option>)}
          </select>
          <button className="inbox-send" disabled={!draft?.text.trim() || !item.email} onClick={() => setPreview(true)}>
            <LuEye /> Preview reply
          </button>
        </div>
      </div>
      {preview && draft && <MailPreview target={{ id: item.id, source: item.source, email: item.email,
        original: item.message, reply: draft.text, edit }} close={() => setPreview(false)}
        sent={() => change({ sentText: draft.text.trim(), text: '' })} />}
      {draft?.sentText && <p className="inbox-success" role="status"><LuCheck /> Reply sent to {item.email}</p>}
      {item.source === 'charterInquiries' && <AgreementAction inquiryId={item.id} />}
      {isDelivery(item) && <div className="inbox-agreement">
        <Link to={item.deliveryId ? `?tab=deliveries&delivery=${encodeURIComponent(item.deliveryId)}`
          : `?tab=deliveries&inquiry=${encodeURIComponent(item.id)}`}>
          <LuCalendarDays /> {item.deliveryId ? 'View delivery' : 'Book delivery'}
        </Link>
      </div>}
      {item.source === 'lessonInquiries' && <div className="inbox-agreement">
        <Link to={item.lessonId ? `?tab=lessons&lesson=${encodeURIComponent(item.lessonId)}`
          : `?tab=lessons&inquiry=${encodeURIComponent(item.id)}`}>
          <LuCalendarDays /> {item.lessonId ? 'View lesson' : 'Book lesson'}
        </Link>
      </div>}
    </article>
  );
}

export default function InquiryInbox() {
  const { items, loading, failed, retry } = useInquiries();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<typeof filters[number]>('All');
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const kind = params.get('kind') || legacyTabs[params.get('tab') || ''] || '';
  const thread = params.get('thread');
  const needle = search.trim().toLowerCase();
  const visible = items.filter(item => {
    if (kind && (isDelivery(item) ? kind !== 'subject:Boat Deliveries'
      : item.source !== kind && !(item.source === 'contactMessages' && `subject:${item.subject}` === kind))) return false;
    if (filter === 'New' && item.status !== 'new') return false;
    if (filter === 'Flagged' && item.status !== 'attn') return false;
    return !needle || [item.name, item.email, item.phone, item.message, item.charterDate, topic(item)]
      .some(value => value?.toLowerCase().includes(needle));
  });
  const selected = thread ? items.find(item => item.key === thread) : visible[0];
  const subjects = [...new Set(items.flatMap(item => item.subject && !isDelivery(item) ? [item.subject] : []))].sort();
  const unread = items.filter(item => item.status === 'new').length;
  function choose(key?: string, nextKind = kind, replace = true) {
    setParams({ tab: 'inbox', ...(nextKind && { kind: nextKind }), ...(key && { thread: key }) }, { replace });
  }
  // Firestore can remove the conversation locally before the server accepts the delete.
  async function removeInquiry(item: Inquiry) {
    setDeleting(true);
    setDeleteError('');
    if (thread) choose();
    try {
      await deleteDoc(doc(db, item.source, item.id));
      setDrafts(current => {
        const next = { ...current };
        delete next[item.key];
        return next;
      });
    } catch {
      setDeleteError(`Could not delete the inquiry from ${item.name || item.email}. Please try again.`);
    } finally {
      setDeleting(false);
    }
  }
  if (loading) return <div className="loading" role="status">Loading inbox…</div>;
  return (
    <div className={`inbox${thread && selected ? ' is-reading' : ''}`}>
      <header className="inbox-heading">
        <h1>Inbox</h1>
        {unread > 0 && <span>{unread} new</span>}
        <select aria-label="Inquiry type" value={kind} onChange={e => choose(undefined, e.target.value)}>
          <option value="">All inquiries</option>
          <option value="subject:Boat Deliveries">Delivery</option>
          {sources.map(source => <option key={source} value={source}>{kinds[source]}</option>)}
          {subjects.length > 0 && <optgroup label="Contact subjects">
            {subjects.map(subject => <option key={subject} value={`subject:${subject}`}>{subject}</option>)}
          </optgroup>}
        </select>
      </header>
      {deleting && <p role="status">Deleting inquiry…</p>}
      {deleteError && <p role="alert">{deleteError} <button onClick={() => setDeleteError('')}>Dismiss</button></p>}
      {failed.length > 0 && <p role="alert">Couldn’t load: {failed.join(', ')}. <button onClick={retry}>Retry</button></p>}
      {thread && !selected && <p role="alert">This inquiry is no longer available. <button onClick={() => choose()}>Back to inbox</button></p>}
      <div className="inbox-shell">
        <section className="inbox-list" aria-label="Inquiries">
          <div className="inbox-tools">
            <label><LuSearch /><input type="search" placeholder="Search inquiries" aria-label="Search inquiries"
              value={search} onChange={e => { setSearch(e.target.value); if (thread) choose(); }} /></label>
            <div>{filters.map(label => (
              <button key={label} aria-pressed={filter === label} onClick={() => { setFilter(label); choose(); }}>{label}</button>
            ))}</div>
          </div>
          <div className="inbox-rows">
            {visible.map(item => (
              <button key={item.key} className="inbox-row" aria-current={selected?.key === item.key ? 'true' : undefined}
                onClick={() => choose(item.key, kind, !!thread)}>
                <span className="inbox-line">
                  {item.status === 'new' && <span className="inbox-dot" aria-label="New" />}
                  <strong>{item.name || item.email}</strong>
                  {item.status === 'attn' && <LuFlag className="inbox-flag" aria-label="Flagged" fill="currentColor" />}
                  <time>{timestamp(item.createdAt)}</time>
                </span>
                <span className="inbox-line">
                  <span className="inbox-type">{isDelivery(item) ? 'Delivery' : kinds[item.source]}</span>
                  <span className="inbox-subject">{item.charterDate ? formatDate(item.charterDate) : topic(item)}</span>
                  {drafts[item.key]?.text ? <em>Draft</em> : item.lastReply && <LuReply aria-label="Replied" />}
                </span>
                <span className="inbox-snippet">{item.message || topic(item)}</span>
              </button>
            ))}
            {!visible.length && <p className="inbox-empty">{items.length ? 'No matching inquiries.' : 'No inquiries yet.'}</p>}
          </div>
        </section>
        {selected ? <Conversation key={selected.key} item={selected} draft={drafts[selected.key]}
          remove={() => removeInquiry(selected)} deleting={deleting}
          change={draft => setDrafts(current => ({ ...current, [selected.key]: draft }))}
          pin={() => { if (!thread) choose(selected.key); }} close={() => choose()} />
          : <div className="inbox-placeholder"><LuInbox /><p>Select an inquiry to reply.</p></div>}
      </div>
    </div>
  );
}
