import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import DOMPurify from 'dompurify';
import {
  LuArrowLeft, LuCheck, LuChevronRight, LuEye, LuInbox, LuPlus, LuReceiptText,
  LuRefreshCw, LuSearch, LuSend, LuShipWheel, LuTrash2, LuX,
} from 'react-icons/lu';
import { formatDate, money } from '../../charter';
import { bookingRequest, localZone, timeZones } from '../../lessons';
import './LessonManagement.css';
import './DeliveryManagement.css';

const statuses = { pending: 'Pending', confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled' };
const options = Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>);
type Receipt = { revision: number; sentAt: string; to: string };
type Preview = { previewId: string; to: string; subject: string; html: string };
type Charge = { description: string; amount: number };
interface Delivery {
  id: string;
  revision: number;
  inquiryId: string | null;
  status: keyof typeof statuses;
  name: string;
  email: string;
  phone: string;
  vessel: string;
  pickup: string;
  destination: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  timeZone: string;
  charges: Charge[];
  paid: number;
  instructions: string;
  dueDate: string;
  invoiceNumber?: string;
  lastInvoice?: Receipt;
}
type Inquiry = Pick<Delivery, 'id' | 'name' | 'email' | 'phone'> &
  Partial<Pick<Delivery, 'vessel' | 'pickup' | 'destination' | 'startDate' | 'endDate'>> & { message: string };
type Records = { deliveries: Delivery[]; inquiry?: Inquiry };

function newDelivery(inquiry?: Inquiry): Delivery {
  return {
    id: crypto.randomUUID(), revision: 0, inquiryId: inquiry?.id ?? null, status: 'pending',
    name: inquiry?.name ?? '', email: inquiry?.email ?? '', phone: inquiry?.phone ?? '',
    vessel: inquiry?.vessel ?? '', pickup: inquiry?.pickup ?? '', destination: inquiry?.destination ?? '',
    startDate: inquiry?.startDate ?? '', endDate: inquiry?.endDate ?? '',
    startTime: '09:00', endTime: '17:00', timeZone: localZone,
    charges: [{ description: 'Boat delivery', amount: 0 }], paid: 0, instructions: '', dueDate: '',
  };
}

function amounts({ charges, paid }: Delivery) {
  const total = charges.reduce((sum, line) => sum + Math.round((line.amount || 0) * 100), 0);
  return { total: total / 100, balance: (total - Math.round((paid || 0) * 100)) / 100 };
}

export default function DeliveryManagement() {
  const [params, setParams] = useSearchParams();
  const inquiryId = params.get('inquiry');
  const id = params.get('delivery');
  const [result, setResult] = useState<{ records?: Records; error?: string; inquiryId: string | null }>();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const ready = result && (!inquiryId || result.inquiryId === inquiryId);
  useEffect(() => {
    if (ready) return;
    let active = true;
    bookingRequest<Records>('listDeliveries', { inquiryId }).then(records => {
      if (active) setResult({ records, inquiryId });
    }).catch(error => {
      if (active) setResult({ error: error.message, inquiryId });
    });
    return () => { active = false; };
  }, [ready, inquiryId]);

  const refresh = () => setResult(undefined);
  const back = () => setParams({ tab: 'deliveries' });
  if (!ready) return <p role="status">Loading deliveries…</p>;
  if (!result.records) return <div className="lesson-admin lm-bar">
    <p role="alert">{result.error}</p><button onClick={refresh}>Retry</button>
    {inquiryId && <button onClick={back}>All deliveries</button>}
  </div>;
  const { deliveries, inquiry } = result.records;
  const existing = deliveries.find(item => inquiryId ? item.inquiryId === inquiryId : item.id === id);
  if (id && !existing) return <div className="lesson-admin lm-bar">
    <p role="alert">Delivery not found.</p><button onClick={back}>All deliveries</button>
  </div>;
  if (existing || inquiryId || params.has('new')) {
    return <DeliveryEditor key={existing?.id ?? inquiryId ?? 'new'} saved={existing}
      inquiry={inquiryId ? inquiry : undefined} back={back} refresh={refresh}
      onSave={saved => {
        setResult({ records: { deliveries: [saved, ...deliveries.filter(d => d.id !== saved.id)] }, inquiryId: null });
        if (id !== saved.id) setParams({ tab: 'deliveries', delivery: saved.id }, { replace: true });
      }} />;
  }
  const needle = search.toLowerCase().trim();
  const matches = deliveries.filter(item => (!status || item.status === status) &&
    [item.name, item.email, item.vessel, item.pickup, item.destination, item.startDate, item.invoiceNumber]
      .some(value => value?.toLowerCase().includes(needle)))
    .sort((a, b) => (a.startDate + a.startTime).localeCompare(b.startDate + b.startTime));
  return <div className="lesson-admin">
    <header className="lm-bar lm-heading">
      <h1>Deliveries</h1>
      <Link to="?tab=inbox&kind=subject:Boat%20Deliveries" title="Delivery inbox" aria-label="Delivery inbox">
        <LuInbox /><span>Delivery inbox</span>
      </Link>
      <button onClick={refresh} aria-label="Refresh deliveries"><LuRefreshCw /></button>
      <Link className="lm-primary" to="?tab=deliveries&new=1"><LuPlus /> New delivery</Link>
    </header>
    <section className="lm-panel" aria-label="Boat deliveries">
      <div className="lm-bar lm-tools">
        <label><LuSearch /><input type="search" aria-label="Search deliveries" placeholder="Search customers, boats, ports or invoices"
          value={search} onChange={e => setSearch(e.target.value)} /></label>
        <select aria-label="Delivery status" value={status} onChange={e => setStatus(e.target.value)}>
          <option value="">All statuses</option>{options}
        </select>
      </div>
      {matches.map(item => {
        const { total, balance } = amounts(item);
        return <Link className="lm-row" key={item.id} to={`?tab=deliveries&delivery=${item.id}`}>
          <span><strong>{item.pickup} → {item.destination}</strong>{item.vessel}</span>
          <span><strong>{item.name}</strong>{formatDate(item.startDate)}
            {item.endDate !== item.startDate && ` – ${formatDate(item.endDate)}`}</span>
          <span><strong>{!total ? 'Unpriced' : balance ? `${money(balance)} due` : 'Paid in full'}</strong>
            {!item.lastInvoice ? 'Not invoiced' : item.lastInvoice.revision === item.revision ? 'Invoice sent' : 'Updated since sent'}</span>
          <span className={`lm-status lm-${item.status}`}>{statuses[item.status]}</span><LuChevronRight />
        </Link>;
      })}
      {!matches.length && <div className="lm-empty">
        <LuShipWheel /><h2>{deliveries.length ? 'No matching deliveries' : 'No deliveries yet'}</h2>
        {deliveries.length ? <button onClick={() => { setSearch(''); setStatus(''); }}>Clear filters</button>
          : <Link to="?tab=deliveries&new=1"><LuPlus /> Schedule a delivery</Link>}
      </div>}
    </section>
  </div>;
}

function DeliveryEditor({ saved, inquiry, onSave, back, refresh }: {
  saved?: Delivery; inquiry?: Inquiry; onSave: (item: Delivery) => void; back: () => void; refresh: () => void;
}) {
  const [draft, setDraft] = useState(() => saved ?? newDelivery(inquiry));
  const [edited, setEdited] = useState(false);
  const [busy, setBusy] = useState<'save' | 'preview' | 'send'>();
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<Preview>();
  const dialog = useRef<HTMLDialogElement>(null);
  const dirty = edited || !saved;
  const { total, balance } = amounts(draft);
  const { lastInvoice, status, charges } = draft;
  const canInvoice = !dirty && status !== 'cancelled' && total > 0;
  const discard = () => !edited || window.confirm('Discard your unsaved delivery changes?');
  function patch(fields: Partial<Delivery>) {
    setEdited(true);
    setError('');
    setDraft({ ...draft, ...fields });
  }
  function updateLine(index: number, fields: Partial<Charge>) {
    patch({ charges: charges.map((line, i) => i === index ? { ...line, ...fields } : line) });
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (busy || !dirty) return;
    setBusy('save');
    setError('');
    try {
      const updated = await bookingRequest<Delivery>('saveDelivery', draft);
      setDraft(updated);
      setEdited(false);
      onSave(updated);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(undefined);
    }
  }
  async function openPreview() {
    if (busy || !canInvoice) return;
    setBusy('preview');
    setError('');
    try {
      setPreview(await bookingRequest<Preview>('previewDeliveryInvoice', { id: draft.id, revision: draft.revision }));
      dialog.current?.showModal();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(undefined);
    }
  }
  async function send() {
    if (busy || !preview || !canInvoice) return;
    setBusy('send');
    setError('');
    try {
      const receipt = await bookingRequest<Receipt>('sendDeliveryInvoice', { id: draft.id, previewId: preview.previewId });
      const updated = { ...draft, lastInvoice: receipt };
      setDraft(updated);
      onSave(updated);
      dialog.current?.close();
    } catch (err) {
      setError(`Send not confirmed. ${(err as Error).message}`);
    } finally {
      setBusy(undefined);
    }
  }

  return <div className="lesson-admin delivery-admin">
    <header className="lm-bar lm-heading">
      <button disabled={!!busy} onClick={() => { if (discard()) back(); }}><LuArrowLeft /> Deliveries</button>
      <h1>{saved ? 'Edit delivery' : 'New delivery'}</h1>
      {draft.inquiryId && <Link to={`?tab=inbox&thread=contactMessages:${draft.inquiryId}`} aria-label="View inquiry"
        onClick={e => { if (!discard()) e.preventDefault(); }}><LuInbox /><span>View inquiry</span></Link>}
      {saved && <button disabled={!!busy} aria-label="Refresh delivery" onClick={() => { if (discard()) refresh(); }}><LuRefreshCw /></button>}
    </header>
    <form onSubmit={save}>
      <fieldset disabled={!!busy}>
        {inquiry && <section className="lm-panel lm-assignment">
          <strong>Original inquiry</strong><p>{inquiry.message}</p>
        </section>}
        <section className="lm-panel lm-section">
          <div className="lm-bar"><h2><LuShipWheel /> Delivery details</h2>
            <span className={`lm-status lm-${status}`}>{statuses[status]}</span></div>
          <div className="lm-grid">
            <label className="lm-wide">Customer name
              <input required maxLength={200} value={draft.name} onChange={e => patch({ name: e.target.value })} /></label>
            <label className="lm-wide">Invoice email
              <input type="email" required maxLength={254} readOnly={!!draft.inquiryId}
                value={draft.email} onChange={e => patch({ email: e.target.value })} /></label>
            <label className="lm-wide">Phone (optional)
              <input type="tel" maxLength={60} value={draft.phone} onChange={e => patch({ phone: e.target.value })} /></label>
            <label className="lm-wide">Boat
              <input required maxLength={200} placeholder="Make, model, length" value={draft.vessel} onChange={e => patch({ vessel: e.target.value })} /></label>
            <label className="lm-wide">Pickup port
              <input required maxLength={200} value={draft.pickup} onChange={e => patch({ pickup: e.target.value })} /></label>
            <label className="lm-wide">Destination
              <input required maxLength={200} value={draft.destination} onChange={e => patch({ destination: e.target.value })} /></label>
            <label>Pickup date<input type="date" required value={draft.startDate}
              onChange={e => patch({ startDate: e.target.value, endDate: draft.endDate || e.target.value })} /></label>
            <label>Pickup time<input type="time" required value={draft.startTime} onChange={e => patch({ startTime: e.target.value })} /></label>
            <label>Arrival date<input type="date" required min={draft.startDate} value={draft.endDate} onChange={e => patch({ endDate: e.target.value })} /></label>
            <label>Arrival time<input type="time" required value={draft.endTime} onChange={e => patch({ endTime: e.target.value })} /></label>
            <label className="lm-wide">Time zone for both ports
              <select value={draft.timeZone} onChange={e => patch({ timeZone: e.target.value })}>
                {timeZones.map(zone => <option key={zone}>{zone}</option>)}
              </select></label>
            <label className="lm-wide">Status
              <select value={status} onChange={e => patch({ status: e.target.value as Delivery['status'] })}>{options}</select></label>
            <p className="lm-full">{status === 'cancelled' ? 'Cancelled deliveries don’t reserve time.' :
              'Reserves the entire trip, including overnight hours, even when pending.'}</p>
          </div>
        </section>
        <section className="lm-panel lm-section">
          <div className="lm-bar"><h2><LuReceiptText /> Invoice</h2><span>{draft.invoiceNumber}</span></div>
          {charges.map((line, index) => <div className="lm-grid delivery-line" key={index}>
            <label>Description<input required maxLength={200} placeholder="Fuel, crew or dockage" value={line.description}
              onChange={e => updateLine(index, { description: e.target.value })} /></label>
            <label>Amount ($)<input type="number" required min="0" step="0.01" inputMode="decimal"
              value={Number.isFinite(line.amount) ? line.amount : ''} onChange={e => updateLine(index, { amount: e.target.valueAsNumber })} /></label>
            <button type="button" className="lm-remove" aria-label={`Remove item ${index + 1}`} disabled={charges.length === 1}
              onClick={() => patch({ charges: charges.filter((_, i) => i !== index) })}><LuTrash2 /></button>
          </div>)}
          <button className="delivery-add" type="button" disabled={charges.length >= 20}
            onClick={() => patch({ charges: [...charges, { description: '', amount: 0 }] })}><LuPlus /> Add item</button>
          <div className="lm-grid">
            <label className="lm-wide">Total paid, including deposits ($)
              <input type="number" required min="0" step="0.01" max={total} inputMode="decimal"
                value={Number.isFinite(draft.paid) ? draft.paid : ''} onChange={e => patch({ paid: e.target.valueAsNumber })} /></label>
            <label className="lm-wide">Due date (blank for upon receipt)
              <input type="date" value={draft.dueDate} onChange={e => patch({ dueDate: e.target.value })} /></label>
            <label className="lm-full">Payment instructions
              <textarea rows={3} maxLength={2000} placeholder="Please reply to arrange payment." value={draft.instructions}
                onChange={e => patch({ instructions: e.target.value })} /></label>
          </div>
          <div className="lm-bar lm-payments">
            <span>Total <strong>{money(total)}</strong></span><span>Paid <strong>{money(draft.paid || 0)}</strong></span>
            <span>Balance due <strong>{money(balance)}</strong></span>
          </div>
          {lastInvoice && <p role="status" className="delivery-receipt">
            Invoice sent to {lastInvoice.to} · {new Date(lastInvoice.sentAt).toLocaleString()}
            {lastInvoice.revision !== draft.revision && ' · Updated since sending'}
          </p>}
        </section>
      </fieldset>
      <div className="lm-panel lm-bar lm-save">
        {error && !preview ? <p role="alert">{error}</p> : <p role="status">{dirty ? 'Save before previewing. Saving won’t send an email.'
          : status === 'cancelled' ? 'Delivery cancelled.' : !total ? 'Saved. Add a charge to invoice.'
          : lastInvoice?.revision === draft.revision ? `Invoice sent to ${lastInvoice.to}.` : 'Delivery saved.'}</p>}
        <button type="button" disabled={!!busy || !canInvoice} onClick={openPreview}>
          <LuEye />{busy === 'preview' ? 'Preparing…' : 'Preview invoice'}</button>
        <button className="lm-primary" disabled={!!busy || !dirty}><LuCheck />{busy === 'save' ? 'Saving…' : 'Save delivery'}</button>
      </div>
    </form>
    <dialog ref={dialog} className="delivery-preview" aria-labelledby="invoice-heading"
      onCancel={e => { if (busy) e.preventDefault(); }} onClose={() => { setPreview(undefined); setError(''); }}>
      <header className="lm-bar">
        <h2 id="invoice-heading">Invoice preview</h2>
        <strong className="delivery-mobile-balance">{balance ? `${money(balance)} due` : 'Paid in full'}</strong>
        <button disabled={!!busy} aria-label="Close preview" onClick={() => dialog.current?.close()}><LuX /></button>
      </header>
      {preview && <>
        <div><p>To: <strong>{preview.to}</strong></p><p>Subject: {preview.subject}</p></div>
        <section className="delivery-email" aria-label="Invoice email" tabIndex={0}
          dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(preview.html, {
            ALLOWED_TAGS: ['div', 'strong', 'h1', 'p', 'br', 'table', 'tbody', 'tr', 'td'],
            ALLOWED_ATTR: ['style'],
          }) }} />
        {error && <p role="alert">{error}</p>}
        <footer className="lm-bar">
          <button disabled={!!busy} onClick={() => dialog.current?.close()}>Back to edit</button>
          <button className="lm-primary" disabled={!!busy} onClick={send}><LuSend />
            {busy ? 'Sending…' : lastInvoice?.revision === draft.revision ? 'Resend invoice' : 'Send invoice'}
          </button>
        </footer>
      </>}
    </dialog>
  </div>;
}
