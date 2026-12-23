import type { AgreementFields, GuestAnswers } from '../../charter';
import type { Timestamp } from 'firebase/firestore';
import { useState, useEffect, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  LuArrowLeft, LuCalendarDays, LuChevronDown, LuChevronRight, LuEllipsis, LuFileText,
  LuInbox, LuMail, LuMapPin, LuPencil, LuPhone, LuPlus, LuPrinter, LuReceiptText, LuRefreshCw,
  LuSearch, LuShip, LuTrash2, LuUsers,
} from 'react-icons/lu';
import { collection, getDocs, query, orderBy, doc, deleteDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { GuestLink } from './CustomerMail';
import { formatDate, formatTime, money, priceLines, registrationStatus } from '../../charter';
import { printTrip } from './charterPrint';
import { charterInvoice, type Invoice } from '../../../functions/charterInvoice.js';
import MailPreview from './MailPreview';
import './InquiryInbox.css';
import './CharterManagement.css';

interface CharterInquiry {
  id: string;
  name: string;
  email: string;
  phone: string;
  charterDate: string;
  charterType?: string;
  lastReply?: string;
  partySize: number;
  message: string;
  createdAt: Timestamp;
  status: 'new' | 'contacted' | 'attn' | 'form-sent' | 'completed';
}

export interface CharterRegistration {
  id: string;
  inquiryId?: string;
  guestEmail: string;
  lockedFields: AgreementFields;
  guestData: GuestAnswers;
  status: 'draft' | 'sent' | 'completed';
  createdAt: Timestamp;
  updatedAt: Timestamp;
  linkToken?: string;
  emailedAt?: unknown;
  invoiceEmailedAt?: Timestamp | Date;
  adminSummary?: string;
}

interface CustomerSummary {
  id: string;
  email: string;
  name?: string;
  inquiries: CharterInquiry[];
  registrations: CharterRegistration[];
}

function displayDate(value: Timestamp | Date | number | string) {
  if (!value) return 'Not recorded';
  const date = typeof value === 'number' || typeof value === 'string' ? new Date(value)
    : value instanceof Date ? value : value.toDate();
  return date.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function trip(reg: CharterRegistration) {
  const locked = reg.lockedFields || {};
  const guest = reg.guestData || {};
  const status = registrationStatus(reg);
  const size = locked.partySize || guest.partySize || 1;
  return {
    name: guest.fullName || locked.chartererName || locked.fullName || '',
    email: guest.email || locked.email || reg.guestEmail || '',
    phone: String(guest.phone || locked.phone || ''),
    start: locked.charterStartDate || locked.charterDate || locked.charterFromDate || guest.charterStartDate || guest.charterDate,
    startTime: locked.charterStartTime || locked.startTime || locked.charterFromTime || guest.charterStartTime || guest.startTime,
    end: locked.charterEndDate || guest.charterEndDate,
    endTime: locked.charterEndTime || guest.charterEndTime,
    type: locked.charterType || guest.charterType || 'Charter',
    location: locked.location || guest.location,
    party: `${size} ${size === 1 ? 'guest' : 'guests'}`,
    status,
    label: status === 'completed' ? 'Completed' : status === 'draft' ? 'Draft' : reg.emailedAt ? 'Emailed' : 'Link ready',
  };
}

function customersFor(inquiries: CharterInquiry[], registrations: CharterRegistration[]) {
  const groups = new Map<string, CustomerSummary>();
  function group(id: string, email: string, name: string) {
    const key = email.trim().toLowerCase();
    let customer = groups.get(key);
    if (!customer) {
      customer = { id, email: key, name, inquiries: [], registrations: [] };
      groups.set(key, customer);
    }
    customer.name ||= name;
    return customer;
  }
  // Use the oldest associated record for navigation, never an email address in the URL.
  for (const item of [...inquiries].reverse()) {
    if (item.email?.trim()) group(`i-${item.id}`, item.email, item.name).inquiries.unshift(item);
  }
  for (const reg of [...registrations].reverse()) {
    const { name, email } = trip(reg);
    const address = reg.guestEmail?.trim() || email.trim();
    if (address) group(`r-${reg.id}`, address, name).registrations.unshift(reg);
  }
  return [...groups.values()].sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));
}

type Records = { inquiries: CharterInquiry[]; registrations: CharterRegistration[] };

export default function CharterManagement() {
  const [records, setRecords] = useState<Records>();
  const [attempt, setAttempt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      getDocs(query(collection(db, 'charterInquiries'), orderBy('createdAt', 'desc'))),
      getDocs(collection(db, 'charterRegistrations')),
    ]).then(([messages, forms]) => {
      if (!active) return;
      const inquiries = messages.docs.map(row => ({ ...row.data(), id: row.id })) as CharterInquiry[];
      const registrations = forms.docs.map(row => ({ ...row.data(), id: row.id })) as CharterRegistration[];
      registrations.sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));
      setRecords({ inquiries, registrations });
    }).catch(() => { if (active) setFailed(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt]);

  function refresh() {
    setFailed(false);
    setLoading(true);
    setAttempt(n => n + 1);
  }

  if (!records) return <div className="inbox inbox-empty">{loading
    ? <p role="status">Loading charters…</p>
    : <p role="alert">Couldn’t load charters. <button onClick={refresh}>Retry</button></p>}</div>;

  return <CharterWorkspace {...records} loading={loading} failed={failed} refresh={refresh}
    change={(id, patch) => setRecords(previous => previous && ({
      ...previous,
      registrations: patch
        ? previous.registrations.map(reg => reg.id === id ? { ...reg, ...patch } : reg)
        : previous.registrations.filter(reg => reg.id !== id),
    }))} />;
}

type Change = (id: string, patch: Partial<CharterRegistration> | null) => void;
type View = 'registrations' | 'customers';

export function CharterWorkspace({ inquiries, registrations, loading, failed, refresh, change }: Records & {
  loading: boolean; failed: boolean; refresh: () => void; change: Change;
}) {
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const customers = customersFor(inquiries, registrations);
  const viewingCustomers = params.get('view') === 'customers';
  const view = viewingCustomers ? 'customers' : 'registrations';
  const key = params.get(viewingCustomers ? 'customer' : 'registration');
  const needle = search.trim().toLowerCase();
  const matches = (...fields: (string | undefined)[]) =>
    !needle || fields.some(field => String(field ?? '').toLowerCase().includes(needle));
  const forms = registrations.filter(reg => {
    const info = trip(reg);
    return (!status || info.status === status) && matches(info.name, info.email, info.phone, info.type,
      info.start, formatDate(info.start), info.location, reg.lockedFields?.yachtName);
  });
  const contacts = customers.filter(person => matches(person.name, person.email,
    ...person.inquiries.map(item => item.phone), ...person.registrations.map(reg => trip(reg).phone)));
  const selected = viewingCustomers ? undefined : key ? registrations.find(reg => reg.id === key) : forms[0];
  const customer = !viewingCustomers ? undefined : key ? customers.find(person => person.id === key) : contacts[0];
  const reading = key && (selected || customer);

  function choose(id?: string, next: View = view) {
    if (next !== view) {
      setSearch('');
      setStatus('');
    }
    setParams({ tab: 'charters', view: next, ...(id && { [next === 'customers' ? 'customer' : 'registration']: id }) },
      { replace: next === view && !!key });
  }

  return (
    <div className={`inbox charter-workspace${reading ? ' is-reading' : ''}`}>
      <header className="inbox-heading">
        <h1>Charters</h1>
        <Link className="charter-inbox" title="Charter inbox" to="?tab=inbox&kind=charterInquiries"><LuInbox /> Charter inbox</Link>
        <button className="inbox-icon" title="Refresh charters" aria-label="Refresh charters" disabled={loading} onClick={refresh}>
          <LuRefreshCw />
        </button>
        <Link className="charter-new" aria-label="New registration" to="/admin/charter-form/new">
          <LuPlus /> <span>New<span> registration</span></span>
        </Link>
      </header>
      {failed && <p role="alert">Couldn’t refresh charters. <button onClick={refresh}>Retry</button></p>}
      {key && !reading && <p role="alert">This record is no longer available. <button onClick={() => choose()}>Back to {view}</button></p>}
      <div className="inbox-shell">
        <section className="inbox-list" aria-label="Charter records">
          <div className="inbox-tools">
            <label><LuSearch /><input type="search" aria-label={`Search ${view}`} placeholder={`Search ${view}`}
              value={search} onChange={event => { setSearch(event.target.value); if (key) choose(); }} /></label>
            <div>
              <button aria-pressed={!viewingCustomers} onClick={() => choose(undefined, 'registrations')}>Registrations {registrations.length}</button>
              <button aria-pressed={viewingCustomers} onClick={() => choose(undefined, 'customers')}>Customers {customers.length}</button>
            </div>
            {!viewingCustomers && <select aria-label="Registration status" value={status}
              onChange={event => { setStatus(event.target.value); if (key) choose(); }}>
              <option value="">All statuses</option>
              <option value="draft">Drafts</option>
              <option value="sent">Awaiting guest</option>
              <option value="completed">Completed</option>
            </select>}
          </div>
          <div className="inbox-rows" key={view + search + status} aria-busy={loading}>
            {viewingCustomers ? contacts.map(person => (
              <button key={person.id} className="inbox-row" aria-current={customer === person || undefined} onClick={() => choose(person.id)}>
                <strong>{person.name || person.email}</strong>
                {person.name && <span className="inbox-snippet">{person.email}</span>}
                <span className="inbox-type">
                  {person.registrations.length} {person.registrations.length === 1 ? 'registration' : 'registrations'}
                  {' · '}{person.inquiries.length} {person.inquiries.length === 1 ? 'inquiry' : 'inquiries'}
                </span>
              </button>
            )) : forms.map(reg => {
              const info = trip(reg);
              return <button key={reg.id} className="inbox-row" aria-current={selected === reg || undefined} onClick={() => choose(reg.id)}>
                <span className="inbox-line">
                  <strong>{info.name || info.email || 'Unnamed guest'}</strong>
                  <span className={`charter-status ${info.status}`}>{info.label}</span>
                </span>
                <span className="inbox-type">{info.start ? formatDate(info.start) : 'Date not set'}</span>
                <span className="inbox-snippet">{info.type} · {info.party}</span>
              </button>;
            })}
            {!(viewingCustomers ? contacts : forms).length && <p className="inbox-empty">
              {search || status ? `No matching ${view}.` : `No ${view} yet.`}
            </p>}
          </div>
        </section>
        {selected || customer ? (
          <article key={`${view}:${selected?.id ?? customer?.id}`} className="inbox-reader">
            <button className="inbox-back" onClick={() => choose()}><LuArrowLeft /> {viewingCustomers ? 'Customers' : 'Registrations'}</button>
            {selected && <Registration reg={selected} change={change} close={() => choose()}
              draft={drafts[selected.id]} edit={text => setDrafts(prev => ({ ...prev, [selected.id]: text }))} />}
            {customer && <Customer person={customer} open={id => choose(id, 'registrations')} />}
          </article>
        ) : <div className="inbox-placeholder"><LuShip /><p>{viewingCustomers ? 'Select a customer to see their history.' : 'Select a registration to see trip details.'}</p></div>}
      </div>
    </div>
  );
}

function Contact({ name, email, phone, children }: {
  name?: string; email: string; phone?: string; children?: ReactNode;
}) {
  return (
    <header className="inbox-sender">
      <div className="inbox-avatar" aria-hidden="true">
        {(name || email || 'Guest').trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()}
      </div>
      <div className="inbox-contact">
        <h2>{name || 'Guest'}</h2>
        {email && <a href={`mailto:${encodeURIComponent(email)}`}><LuMail /> {email}</a>}
        {phone && <a href={`tel:${String(phone).replace(/[^\d+]/g, '')}`}><LuPhone /> {phone}</a>}
      </div>
      {children}
    </header>
  );
}

function Registration({ reg, change, close, draft, edit }: {
  reg: CharterRegistration; change: Change; close: () => void; draft?: string; edit: (text: string) => void;
}) {
  const [pending, setPending] = useState<'save' | 'delete'>();
  const [error, setError] = useState<'save' | 'delete'>();
  const [saved, setSaved] = useState(false);
  const [invoice, setInvoice] = useState<Invoice>();
  const info = trip(reg);
  const guest = reg.guestData || {};
  const locked = reg.lockedFields || {};
  const summary = draft ?? reg.adminSummary ??
    `Charter for ${info.name || 'Guest'} on ${formatDate(info.start)} (${info.type}) with ${info.party}.`;
  const additional = Array.isArray(guest.guests) ? guest.guests.filter(Boolean) : [];
  const emergency = [guest.emgName, guest.emgRelation, guest.emgPhone].filter(Boolean).join(' · ');
  const charges = priceLines(locked);

  async function remove() {
    if (!window.confirm(`Delete the registration for ${info.name || info.email || 'this guest'}? This cannot be undone.`)) return;
    setPending('delete');
    setError(undefined);
    try {
      await deleteDoc(doc(db, 'charterRegistrations', reg.id));
      change(reg.id, null);
      close();
    } catch {
      setError('delete');
    } finally {
      setPending(undefined);
    }
  }

  async function save() {
    setPending('save');
    setError(undefined);
    setSaved(false);
    try {
      await setDoc(doc(db, 'charterRegistrations', reg.id),
        { adminSummary: summary, updatedAt: serverTimestamp() }, { merge: true });
      change(reg.id, { adminSummary: summary });
      setSaved(true);
    } catch {
      setError('save');
    } finally {
      setPending(undefined);
    }
  }

  return <>
    <Contact {...info}>
      <details className="inbox-more"
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false; }}
        onKeyDown={event => { if (event.key === 'Escape') event.currentTarget.open = false; }}>
        <summary className="inbox-icon" aria-label="More actions"><LuEllipsis /></summary>
        <div><button disabled={!!pending} onClick={remove}><LuTrash2 /> Delete registration</button></div>
      </details>
    </Contact>
    {pending === 'delete' && <p role="status">Deleting registration…</p>}
    {error === 'delete' && <p role="alert">Couldn’t delete this registration. Please try again.</p>}
    <section className="charter-trip">
      <div className="charter-trip-heading">
        <h3>{info.type}</h3>
        <div className="inbox-trip">
          <span><LuUsers /> {info.party}</span>
          {locked.yachtName && <span><LuShip /> {locked.yachtName}</span>}
          {info.location && <span><LuMapPin /> {info.location}</span>}
        </div>
        <span className={`charter-status ${info.status}`}>{info.label}</span>
      </div>
      <div className="charter-dates">
        <div>
          <span><LuCalendarDays /> Start</span>
          <strong>{info.start ? formatDate(info.start) : 'Not set'}</strong>
          {info.startTime && <time dateTime={info.startTime}>{formatTime(info.startTime)}</time>}
        </div>
        <div>
          <span><LuCalendarDays /> End</span>
          <strong>{info.end ? formatDate(info.end) : 'Not set'}</strong>
          {info.endTime && <time dateTime={info.endTime}>{formatTime(info.endTime)}</time>}
        </div>
      </div>
      <div className="charter-actions">
        {info.status !== 'completed' && <Link to={`/admin/charter-form/${reg.id}`}>
          <LuPencil /> {info.status === 'draft' ? 'Continue draft' : 'Edit agreement'}
        </Link>}
        <button onClick={() => printTrip(reg, summary)}><LuPrinter /> Print summary</button>
        <button onClick={() => setInvoice(charterInvoice(reg))}><LuReceiptText /> Generate invoice</button>
        {reg.inquiryId && <Link to={`?tab=inbox&thread=charterInquiries:${encodeURIComponent(reg.inquiryId)}`}>
          <LuInbox /> View inquiry
        </Link>}
      </div>
      {invoice && <MailPreview target={{ source: 'charterInvoice', id: reg.id, email: invoice.email, invoice }}
        close={() => setInvoice(undefined)} sent={() => change(reg.id, { invoiceEmailedAt: new Date() })} />}
      {reg.invoiceEmailedAt && <p role="status">Invoice last sent {displayDate(reg.invoiceEmailedAt)}</p>}
      {info.status === 'sent' && <GuestLink id={reg.id} token={reg.linkToken} email={reg.guestEmail} fields={locked}
        emailed={!!reg.emailedAt} onSent={() => change(reg.id, { emailedAt: true })} />}
    </section>
    <details className="charter-section" open={info.status === 'completed'}>
      <summary><LuUsers /> Guest details <LuChevronDown /></summary>
      <dl>
        {guest.address && <><dt>Address</dt><dd>{guest.address}</dd></>}
        <dt>Additional guests</dt><dd>{additional.join(', ') || 'None listed'}</dd>
        <dt>Sailing experience</dt><dd>{guest.experience || 'Not provided'}</dd>
        {guest.lifejackets && <><dt>Life jackets</dt><dd>{guest.lifejackets}</dd></>}
        <dt>Allergies</dt><dd>{guest.allergies || 'Not provided'}</dd>
        <dt>Medical notes</dt><dd>{guest.medical || 'Not provided'}</dd>
        <dt>Emergency contact</dt><dd>{emergency || 'Not provided'}</dd>
        {guest.notes && <><dt>Guest notes</dt><dd>{guest.notes}</dd></>}
      </dl>
    </details>
    <details className="charter-section">
      <summary><LuShip /> Vessel &amp; agreement <LuChevronDown /></summary>
      <dl>
        <dt>Company</dt><dd>{locked.companyName || 'Not set'}</dd>
        <dt>Charterer</dt><dd>{locked.chartererName || 'Not set'}</dd>
        <dt>Vessel</dt><dd>{[locked.yachtName, locked.yachtModel].filter(Boolean).join(' · ') || 'Not set'}</dd>
        {locked.sleepAboard !== undefined && <><dt>Sleep aboard</dt>
          <dd>{locked.sleepAboard ? [locked.sleepFromDate, locked.sleepToDate].filter(Boolean).map(formatDate).join(' – ') || 'Yes' : 'No'}</dd></>}
        <dt>Policies</dt><dd>{guest.agreePolicies ? 'Agreed' : 'Not confirmed'}</dd>
        <dt>Waiver</dt><dd>{guest.agreeWaiver ? 'Signed' : 'Not confirmed'}</dd>
        <dt>Photo consent</dt><dd>{guest.photoConsent === undefined ? 'Not provided' : guest.photoConsent ? 'Yes' : 'No'}</dd>
      </dl>
      <Link to={`/admin/charter-form/${reg.id}`}><LuFileText /> View agreement</Link>
    </details>
    <details className="charter-section">
      <summary><LuReceiptText /> Invoice summary {locked.totalAmount != null && <span>{money(locked.totalAmount)}</span>} <LuChevronDown /></summary>
      <dl>
        {charges.map(({ label, amount }) => <div key={label}><dt>{label}</dt><dd>{amount ? money(amount) : 'Included'}</dd></div>)}
        <dt>Total</dt><dd>{locked.totalAmount != null ? money(locked.totalAmount) : 'Not set'}</dd>
        {locked.depositDue != null && <><dt>Deposit due</dt><dd>{money(locked.depositDue)}</dd></>}
        {locked.balanceDue != null && <><dt>Balance after deposit</dt><dd>{money(locked.balanceDue)}</dd></>}
      </dl>
    </details>
    <div className="inbox-composer">
      <label htmlFor="trip-summary"><LuPencil /> Admin summary</label>
      <textarea id="trip-summary" rows={2} value={summary} disabled={!!pending}
        onChange={event => { edit(event.target.value); setSaved(false); }} />
      {error === 'save' && <p role="alert">Couldn’t save the summary. Please try again.</p>}
      <div className="inbox-line">
        <span role="status">{saved ? 'Summary saved' : draft !== undefined && draft !== reg.adminSummary ? 'Unsaved changes' : ''}</span>
        <button className="inbox-send" disabled={!!pending} onClick={save}>{pending === 'save' ? 'Saving…' : 'Save summary'}</button>
      </div>
    </div>
    <footer className="charter-record-times">
      <span>Created {displayDate(reg.createdAt || reg.updatedAt)}</span>
      {reg.updatedAt && <span>Updated {displayDate(reg.updatedAt)}</span>}
    </footer>
  </>;
}

function Customer({ person, open }: { person: CustomerSummary; open: (id: string) => void }) {
  const completed = person.registrations.filter(reg => registrationStatus(reg) === 'completed');
  const phone = (person.registrations[0] && trip(person.registrations[0]).phone) || person.inquiries[0]?.phone;
  return <>
    <Contact name={person.name} email={person.email} phone={phone} />
    <section className="charter-history">
      <h3>Registrations ({person.registrations.length})</h3>
      {completed.length > 0 && <button className="charter-latest" onClick={() => open(completed[0].id)}>
        <LuFileText /> Latest trip summary · {completed.length} completed
      </button>}
      {!person.registrations.length && <p>No registrations yet.</p>}
      {person.registrations.map(reg => {
        const info = trip(reg);
        return <button className="charter-related" key={reg.id} onClick={() => open(reg.id)}>
          <span>
            <strong>{info.type} · {info.start ? formatDate(info.start) : 'Date not set'}</strong>
            <span>{info.party} · Updated {displayDate(reg.updatedAt || reg.createdAt)}</span>
          </span>
          <span className={`charter-status ${info.status}`}>{info.label}</span>
          <LuChevronRight />
        </button>;
      })}
    </section>
    <section className="charter-history">
      <h3>Inquiries ({person.inquiries.length})</h3>
      {!person.inquiries.length && <p>No inquiries yet.</p>}
      {person.inquiries.map(item => <div className="inbox-message" key={item.id}>
        <div className="inbox-line"><strong>{item.charterType || 'Charter inquiry'}</strong><time>{displayDate(item.createdAt)}</time></div>
        <div className="inbox-trip">
          {item.charterDate && <span><LuCalendarDays /> {formatDate(item.charterDate)}</span>}
          {item.partySize && <span><LuUsers /> {item.partySize} {item.partySize === 1 ? 'guest' : 'guests'}</span>}
        </div>
        {item.message && <p>{item.message}</p>}
        <div className="charter-actions">
          <Link to={`?tab=inbox&thread=charterInquiries:${encodeURIComponent(item.id)}`}><LuInbox /> Reply in inbox</Link>
          <Link to={`/admin/charter-form/new?inquiryId=${encodeURIComponent(item.id)}`}><LuPlus /> Create agreement</Link>
        </div>
      </div>)}
    </section>
  </>;
}
