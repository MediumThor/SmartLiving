import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { FiAnchor, FiArrowLeft, FiArrowRight, FiCalendar, FiChevronDown, FiDollarSign, FiMail, FiUser, FiX } from 'react-icons/fi';
import { doc, getDoc, runTransaction, collection, serverTimestamp } from 'firebase/firestore';
import { db } from '../config/firebase';
import { addOnKeys, addOnLabels, charterTypes, checkInNote, formatDate, formatTime, money, priceLines, readAddOns, registrationStatus, totals } from '../charter';
import type { AddOns, AgreementFields } from '../charter';
import { bookingRequest, timeZones } from '../lessons';
import { GuestLink } from '../components/admin/CustomerMail';
import './CharterFormEditor.css';

const initial = {
  charterStartDate: '', charterStartTime: '', charterEndDate: '', charterEndTime: '',
  charterType: '', partySize: 1, location: '', timeZone: 'America/Tortola',
  fullName: '', preferredName: '', email: '', phone: '', address: '',
  agreementDateText: '', chartererName: '', companyName: 'Captain Brian Kendzor',
  yachtModel: '', yachtName: '', charterFee: 0, depositDue: 0, otherAdditions: 0, addOns: {} as AddOns,
};
type Fields = typeof initial;
type SaveAction = 'draft' | 'link' | 'preview';

function newAgreement() {
  const now = new Date();
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  return { ...initial, agreementDateText: today };
}

function sameDay(type: string) {
  return ['Sunset Sail', 'Half-Day', 'Full-Day'].includes(type);
}

function PriceInput({ id, label, amount, onChange }: {
  id: string; label: string; amount: number; onChange: (amount: number) => void;
}) {
  return (
    <label>
      {label}
      <span className="agreement-money">
        <span aria-hidden="true">$</span>
        <input id={id} type="number" inputMode="decimal" min="0" step="0.01" placeholder="0.00"
          defaultValue={amount || ''} onChange={e => onChange(Number(e.target.value))} />
      </span>
    </label>
  );
}

export default function CharterFormEditor() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const inquiryId = params.get('inquiryId');
  const navigate = useNavigate();
  const [formData, setFormData] = useState(initial);
  const [status, setStatus] = useState<'draft' | 'sent' | 'completed'>('draft');
  const [token, setToken] = useState<string>();
  const [originalEmail, setOriginalEmail] = useState('');
  const [revision, setRevision] = useState(0);
  const [emailed, setEmailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<SaveAction>();
  const [savedFields, setSavedFields] = useState<AgreementFields>({});
  const [showContact, setShowContact] = useState(false);
  const [showExtras, setShowExtras] = useState(false);
  const review = useRef<HTMLDialogElement>(null);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [unavailable, setUnavailable] = useState(false);
  const completed = status === 'completed';
  const { totalAmount, balanceDue } = totals(formData);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      setUnavailable(false);
      setError('');
      setDirty(false);
      setStatus('draft');
      setShowContact(false);
      setShowExtras(false);
      setFormData(newAgreement());
      if (!id && !inquiryId) return;
      const snapshot = await getDoc(doc(db, id ? 'charterRegistrations' : 'charterInquiries', (id || inquiryId)!));
      if (!active) return;
      const data = snapshot.data();
      if (!data) throw new Error('Not found');
      if (id) {
        const locked = data.lockedFields || {};
        setSavedFields(locked);
        const addOns = readAddOns(locked);
        setFormData({ ...initial, ...locked, addOns });
        setShowContact(Boolean(locked.preferredName || locked.address));
        setShowExtras(Object.keys(addOns).length > 0);
        setStatus(registrationStatus(data));
        setToken(data.linkToken);
        setOriginalEmail(data.guestEmail || locked.email || '');
        setRevision(data.revision || 0);
        setEmailed(Boolean(data.emailedAt));
      } else {
        setFormData({
          ...newAgreement(), email: data.email || '', phone: data.phone || '', fullName: data.name || '',
          chartererName: data.name || '', charterStartDate: data.charterDate || '',
          charterEndDate: sameDay(data.charterType) ? data.charterDate || '' : '',
          charterType: data.charterType || '', partySize: data.partySize || 1,
        });
      }
    }
    load().catch(() => { if (active) setUnavailable(true); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id, inquiryId]);

  function handleChange<K extends keyof Fields>(field: K, value: Fields[K]) {
    setDirty(true);
    setError('');
    setFormData(prev => ({
      ...prev, [field]: value,
      ...(field === 'fullName' && prev.fullName === prev.chartererName ? { chartererName: String(value) } : {}),
      ...(field === 'charterStartDate' && sameDay(prev.charterType) &&
        (!prev.charterEndDate || prev.charterEndDate === prev.charterStartDate) ? { charterEndDate: String(value) } : {}),
      ...(field === 'charterType' && sameDay(String(value)) && !prev.charterEndDate ? { charterEndDate: prev.charterStartDate } : {}),
    }));
  }

  function openReview() {
    if (saving || completed) return;
    if (formData.charterEndDate < formData.charterStartDate ||
      (formData.charterEndDate === formData.charterStartDate && formData.charterEndTime <= formData.charterStartTime)) {
      setError('The charter must end after it starts.');
      document.getElementById('charterEndTime')?.focus();
      return;
    }
    if (formData.depositDue > totalAmount) {
      setError('Deposit due cannot be more than the total.');
      document.getElementById('depositDue')?.focus();
      return;
    }
    setError('');
    review.current?.showModal();
  }

  async function save(action: SaveAction) {
    if (saving || completed) return;
    const publish = action !== 'draft';
    setSaving(action);
    setError('');
    const ref = id ? doc(db, 'charterRegistrations', id) : doc(collection(db, 'charterRegistrations'));
    const fields = Object.fromEntries(Object.entries(formData).map(([key, value]) =>
      [key, typeof value === 'string' ? value.trim() : value]));
    // Migrate the two old price keys when saving, without retaining removed extras.
    delete fields.hotel;
    delete fields.visarDonation;
    const lockedFields = { ...fields, totalAmount, balanceDue };
    const email = formData.email.trim();
    let nextToken = token;
    try {
      if (publish) {
        const result = await bookingRequest<{ token: string | null }>('publishCharter', {
          id: ref.id, status: id ? status : 'new', revision, inquiryId, lockedFields,
        });
        nextToken = result.token ?? undefined;
      } else await runTransaction(db, async tx => {
        const existing = id ? (await tx.get(ref)).data() : null;
        if (id && (!existing || registrationStatus(existing) !== status || (existing.revision || 0) !== revision)) {
          throw new Error('Changed');
        }
        const data = {
          guestEmail: email, lockedFields, status: 'draft', revision: revision + 1,
          updatedAt: serverTimestamp(),
        };
        if (existing) tx.update(ref, data);
        else tx.set(ref, { ...data, inquiryId, createdAt: serverTimestamp(), guestData: {} });
      });
      setSavedFields(lockedFields);
      setEmailed(false);
      review.current?.close();
      if (!id || action === 'preview') {
        navigate(`/admin/charter-form/${ref.id}${action === 'preview' ? '?preview=email' : ''}`, { replace: true });
      }
      setToken(nextToken);
      setOriginalEmail(email);
      setRevision(revision + 1);
      setStatus(publish ? 'sent' : 'draft');
      setDirty(false);
      window.scrollTo({ top: 0, behavior: 'instant' });
    } catch (err) {
      review.current?.close();
      setError(publish && err instanceof Error ? err.message
        : 'Could not save. Refresh to check whether this agreement has already been submitted or changed.');
    } finally {
      setSaving(undefined);
    }
  }

  const dashboard = '/admin/dashboard?tab=charters&view=registrations';
  if (loading) return <div className="loading">Loading agreement…</div>;
  if (unavailable) return <p className="loading">Could not load this record. <a href={dashboard}>Back to registrations</a></p>;
  const editing = !completed && (status === 'draft' || dirty);
  const disabled = completed || Boolean(saving);
  const extras = addOnKeys.filter(key => key in formData.addOns);
  const emailChanged = status === 'sent' && formData.email.trim() !== originalEmail;

  function field(key: Exclude<keyof Fields, 'addOns' | 'charterFee' | 'depositDue' | 'otherAdditions' | 'partySize' | 'charterType'>,
    label: string, type = 'text', placeholder?: string) {
    const required = key !== 'preferredName' && key !== 'address';
    return (
      <label>
        {label}
        <input id={key} type={type} value={formData[key]} placeholder={placeholder} required={required}
          pattern={required && (type === 'text' || type === 'tel') ? '.*\\S.*' : undefined}
          min={key === 'charterEndDate' ? formData.charterStartDate : undefined}
          onChange={e => handleChange(key, e.target.value)} />
      </label>
    );
  }

  return (
    <div className="charter-form-editor">
      <header className="agreement-header">
        <Link to={dashboard}><FiArrowLeft aria-hidden /> Registrations</Link>
        <h1>Charter agreement</h1>
        <span role="status">{completed ? 'Submitted' : dirty ? 'Unsaved changes' : status === 'sent' ?
          (emailed ? 'Emailed' : 'Link ready') : id ? 'Draft saved' : 'New draft'}</span>
      </header>
      {completed && id && <p>
        <Link to={`${dashboard}&registration=${encodeURIComponent(id)}`}>View guest answers and invoice</Link>
      </p>}
      {status === 'sent' && id && !dirty &&
        <GuestLink id={id} token={token} email={originalEmail} fields={savedFields} emailed={emailed}
          preview={params.get('preview') === 'email'} onClose={() => setParams({}, { replace: true })} onSent={() => setEmailed(true)} />}

      <form autoComplete="off" onSubmit={e => { e.preventDefault(); if (editing) openReview(); }}>
        <fieldset disabled={disabled} aria-labelledby="lead-heading">
          <div className="agreement-heading">
            <h2 id="lead-heading"><FiUser aria-hidden /> Lead guest</h2>
            <button type="button" aria-expanded={showContact} onClick={() => setShowContact(!showContact)}>
              Optional details <FiChevronDown aria-hidden />
            </button>
          </div>
          <div className="agreement-row agreement-contact">
            {field('fullName', 'Full name')}
            {field('email', 'Email', 'email')}
            {field('phone', 'Phone', 'tel')}
          </div>
          {showContact && <div className="agreement-row agreement-address">
            {field('preferredName', 'Preferred name')}
            {field('address', 'Mailing address')}
          </div>}
        </fieldset>

        <fieldset disabled={disabled} aria-labelledby="trip-heading">
          <div className="agreement-heading">
            <h2 id="trip-heading"><FiCalendar aria-hidden /> Itinerary</h2>
            <span>Marina local time</span>
          </div>
          <div className="agreement-row agreement-trip">
            <label>Charter type
              <select id="charterType" value={formData.charterType} required onChange={e => handleChange('charterType', e.target.value)}>
                <option value="">Select type</option>
                {charterTypes.map(type => <option key={type}>{type}</option>)}
              </select>
            </label>
            <label>Guests
              <select id="partySize" value={formData.partySize} required onChange={e => handleChange('partySize', Number(e.target.value))}>
                {Array.from({ length: 14 }, (_, i) => <option key={i}>{i + 1}</option>)}
              </select>
            </label>
            {field('location', 'Meeting location', 'text', 'Marina, dock or address')}
          </div>
          <div className="agreement-row agreement-dates">
            {field('charterStartDate', 'Start date', 'date')}
            {field('charterStartTime', 'Start time', 'time')}
            {field('charterEndDate', 'End date', 'date')}
            {field('charterEndTime', 'End time', 'time')}
            <label className="agreement-time-zone">Marina time zone
              <select value={formData.timeZone} onChange={e => handleChange('timeZone', e.target.value)}>
                {timeZones.map(zone => <option key={zone}>{zone}</option>)}
              </select>
            </label>
          </div>
          {formData.charterType === 'Six-Day' && <p className="boarding-note">{checkInNote}</p>}
        </fieldset>

        <fieldset disabled={disabled} aria-labelledby="vessel-heading">
          <div className="agreement-heading">
            <h2 id="vessel-heading"><FiAnchor aria-hidden /> Vessel & agreement</h2>
          </div>
          <div className="agreement-row agreement-vessel">
            {field('yachtName', 'Yacht name', 'text', 'e.g. Paire De Jaques')}
            {field('yachtModel', 'Yacht model', 'text', 'e.g. Isla 40')}
          </div>
          <div className="agreement-row agreement-terms">
            {field('chartererName', 'Charterer')}
            {field('companyName', 'Company')}
            {field('agreementDateText', 'Agreement date', 'date')}
          </div>
        </fieldset>

        <fieldset disabled={disabled} aria-labelledby="pricing-heading">
          <div className="agreement-heading">
            <h2 id="pricing-heading"><FiDollarSign aria-hidden /> Pricing (USD)</h2>
            <button type="button" aria-expanded={showExtras} onClick={() => setShowExtras(!showExtras)}>
              Add-ons{extras.length > 0 && ` (${extras.length})`} <FiChevronDown aria-hidden />
            </button>
          </div>
          <div className="agreement-row agreement-prices">
            <PriceInput id="charterFee" label="Charter fee" amount={formData.charterFee} onChange={v => handleChange('charterFee', v)} />
            <PriceInput id="depositDue" label="Deposit due" amount={formData.depositDue} onChange={v => handleChange('depositDue', v)} />
            <PriceInput id="otherAdditions" label="Other charges" amount={formData.otherAdditions} onChange={v => handleChange('otherAdditions', v)} />
          </div>
          {showExtras && <div className="agreement-extras">
            <p>Choose equipment or services. Leave the price at $0 if included.</p>
            <div>
              {addOnKeys.map(key => (
                <button key={key} type="button" aria-pressed={key in formData.addOns} onClick={() => {
                  const next = { ...formData.addOns };
                  if (key in next) delete next[key];
                  else next[key] = 0;
                  handleChange('addOns', next);
                }}>{addOnLabels[key]}</button>
              ))}
            </div>
          </div>}
          {extras.length > 0 && <div className="agreement-row agreement-extra-prices">
            {extras.map(key => <PriceInput key={key} id={key} label={addOnLabels[key]} amount={formData.addOns[key] ?? 0}
              onChange={amount => handleChange('addOns', { ...formData.addOns, [key]: amount })} />)}
          </div>}
        </fieldset>

        <footer className="agreement-bar">
          {error && <p role="alert">{error}</p>}
          <div className="agreement-totals">
            <div>Total<strong>{money(totalAmount)}</strong></div>
            <div>After deposit<strong>{money(balanceDue)}</strong></div>
          </div>
          {editing && <div className="agreement-actions">
            {status === 'draft' && <button type="button" className="agreement-secondary" disabled={disabled} onClick={() => save('draft')}>
              {saving === 'draft' ? 'Saving…' : 'Save draft'}
            </button>}
            <button type="submit" disabled={disabled}>
              {status === 'sent' ? 'Review changes' : 'Review agreement'} <FiArrowRight aria-hidden />
            </button>
          </div>}
        </footer>
      </form>

      <dialog ref={review} className="agreement-review" aria-labelledby="review-heading"
        onCancel={e => { if (saving) e.preventDefault(); }}>
        <div className="agreement-heading">
          <h2 id="review-heading">Review agreement</h2>
          <button type="button" disabled={disabled} onClick={() => review.current?.close()} aria-label="Back to editing"><FiX aria-hidden /></button>
        </div>
        <div className="agreement-recipient">
          <strong>{formData.fullName}</strong>
          <span>{formData.email} · {formData.phone}</span>
        </div>
        <dl>
          <div><dt>Charter</dt><dd>{formData.charterType} · {formData.partySize} {formData.partySize === 1 ? 'guest' : 'guests'}</dd></div>
          <div><dt>Starts</dt><dd>{formatDate(formData.charterStartDate)} · {formatTime(formData.charterStartTime)}</dd></div>
          <div><dt>Ends</dt><dd>{formatDate(formData.charterEndDate)} · {formatTime(formData.charterEndTime)}</dd></div>
          <div><dt>Meet at</dt><dd>{formData.location}</dd></div>
          <div><dt>Vessel</dt><dd>{formData.yachtName} · {formData.yachtModel}</dd></div>
          <div><dt>Agreement</dt><dd>{formData.chartererName} · {formData.companyName}<br />{formatDate(formData.agreementDateText)}</dd></div>
        </dl>
        <dl>
          {priceLines(formData).map(line => <div key={line.label}><dt>{line.label}</dt><dd>{money(line.amount)}</dd></div>)}
          <div><dt>Total</dt><dd>{money(totalAmount)}</dd></div>
          <div><dt>Deposit due</dt><dd>{money(formData.depositDue)}</dd></div>
          <div><dt>After deposit</dt><dd>{money(balanceDue)}</dd></div>
        </dl>
        <p>{emailChanged ? 'Saving closes the old link and creates a new one.' :
          status === 'sent' ? 'Saving updates the existing link.' : 'Creating a link reserves this time on your schedule.'}
          {' '}No email is sent until you approve the preview.</p>
        <div className="agreement-actions">
          <button className="agreement-secondary" disabled={disabled} onClick={() => save('link')}>
            {saving === 'link' ? 'Saving…' : status === 'sent' ? 'Save without email' : 'Create link only'}
          </button>
          <button disabled={disabled} onClick={() => save('preview')}>
            <FiMail aria-hidden /> {saving === 'preview' ? 'Preparing…' : status === 'sent' ? 'Save & preview email' : 'Create link & preview email'}
          </button>
        </div>
      </dialog>
    </div>
  );
}
