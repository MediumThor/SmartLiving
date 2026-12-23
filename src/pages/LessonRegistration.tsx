import { useEffect, useRef, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { formatDate, formatTime, money } from '../charter';
import './LessonRegistration.css';

type Invitation = { id: string; token: string };
type Lesson = {
  revision: number;
  course: string;
  startDate: string;
  endDate: string;
  startTime: string;
  endTime: string;
  timeZone: string;
  location: string;
  price: number;
  deposit: number;
  name: string;
  email: string;
  phone: string;
  waiver: string;
};

const messages = {
  closed: ['Registration unavailable', 'This link may be incomplete, closed or already used. Open the full link in your latest email or contact Brian.'],
  changed: ['Registration has changed', 'Reload to review the latest lesson details and waiver before signing. If registration has closed, contact Brian.'],
  error: ['Couldn’t open registration', 'Please try again. If you still can’t open your registration, contact Brian.'],
  submitted: ['Registration received', 'Thank you! Brian has received your registration and signed waiver.'],
};

const contact = <a href="mailto:healthywealthyandwise@briankendzor.com">Email Brian</a>;

function Notice({ status }: { status: keyof typeof messages }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  const [title, text] = messages[status];
  return (
    <section className="lesson-notice">
      <h1 ref={heading} tabIndex={-1}>{title}</h1>
      <p>{text}</p>
      {(status === 'error' || status === 'changed') && (
        <button className="action" type="button" onClick={() => window.location.reload()}>
          {status === 'changed' ? 'Reload registration' : 'Try again'}
        </button>
      )}
      {contact}
    </section>
  );
}

export default function LessonRegistration() {
  const { id } = useParams();
  const { hash, pathname } = useLocation();
  const token = hash.slice(1);
  return (
    <div className="lesson-registration">
      {id && token
        ? <Registration key={pathname + hash} id={id} token={token} />
        : <Notice status="closed" />}
    </div>
  );
}

function isClosed(code?: string) {
  return ['functions/not-found', 'functions/permission-denied', 'functions/unauthenticated',
    'functions/already-exists'].includes(code ?? '');
}

function Registration({ id, token }: Invitation) {
  const [state, setState] = useState<Lesson | 'loading' | keyof typeof messages>('loading');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function open() {
      try {
        const load = httpsCallable<Invitation, Lesson>(getFunctions(), 'openLessonRegistration');
        const { data } = await load({ id, token });
        if (active) setState(data.waiver?.trim() ? data : 'error');
      } catch (err) {
        const code = (err as { code?: string }).code;
        if (active) setState(isClosed(code) || code === 'functions/failed-precondition'
          || code === 'functions/invalid-argument' ? 'closed' : 'error');
      }
    }
    void open();
    return () => { active = false; };
  }, [id, token]);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (typeof state === 'string' || submitting) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const value = (name: string) => String(fields.get(name) ?? '').trim();
    for (const field of form.elements) {
      if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) continue;
      if (!field.value.trim()) field.setCustomValidity('Please fill out this field.');
      else if (field.maxLength >= 0 && field.value.length > field.maxLength) {
        field.setCustomValidity(`Enter no more than ${field.maxLength} characters.`);
      } else if (field.type === 'tel' && field.value.replace(/\D/g, '').length < 10) {
        field.setCustomValidity('Enter at least 10 digits.');
      }
    }
    if (!form.reportValidity() || !fields.has('agree')) return;

    setError('');
    setSubmitting(true);
    try {
      const payload = {
        id, token, revision: state.revision, signature: value('signature'), phone: value('phone'),
        emergencyName: value('emergencyName'), emergencyPhone: value('emergencyPhone'),
        experience: value('experience'), agree: true,
      };
      const send = httpsCallable<typeof payload, { submitted: true }>(getFunctions(), 'submitLessonRegistration');
      const { data } = await send(payload);
      if (data.submitted) setState('submitted');
      else setError('We couldn’t confirm your registration. Please contact Brian.');
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (isClosed(code)) setState('closed');
      else if (code === 'functions/failed-precondition' || code === 'functions/aborted') setState('changed');
      else setError(code === 'functions/invalid-argument'
        ? 'Check your contact details, experience and signature, then try again.'
        : 'We couldn’t confirm your registration. Please try again or contact Brian.');
    } finally {
      setSubmitting(false);
    }
  }

  if (state === 'loading') return <p className="lesson-notice" role="status">Loading registration…</p>;
  if (typeof state === 'string') return <Notice status={state} />;
  const multipleDays = state.startDate !== state.endDate;
  return (
    <>
      <header>
        <h1>Lesson registration</h1>
        <p>Review your sailing lesson, complete your details and sign the waiver.</p>
      </header>
      <section aria-labelledby="lesson-course">
        <h2 id="lesson-course">{state.course}</h2>
        <dl>
          <div><dt>Student</dt><dd>{state.name}<br />{state.email}</dd></div>
          <div>
            <dt>{multipleDays ? 'Dates' : 'Date'}</dt>
            <dd>{formatDate(state.startDate)}{multipleDays && ` through ${formatDate(state.endDate)}`}</dd>
          </div>
          <div>
            <dt>{multipleDays ? 'Each day' : 'Time'}</dt>
            <dd>{formatTime(state.startTime)} – {formatTime(state.endTime)} ({state.timeZone})</dd>
          </div>
          <div><dt>Location</dt><dd>{state.location}</dd></div>
          <div className="lesson-price"><dt>Price per student</dt><dd>{money(state.price)} USD</dd></div>
          <div><dt>Deposit</dt><dd>{money(state.deposit)} USD</dd></div>
        </dl>
        <p>No payment is collected here. Need a change? {contact} before signing.</p>
      </section>
      <form onSubmit={submit} autoComplete="off" onInput={event => {
        const field = event.target;
        if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.setCustomValidity('');
      }}>
        <fieldset disabled={submitting}>
          <legend>Your details</legend>
          <p>All fields are required. Include at least 10 digits in each phone number.</p>
          <label>Your phone number
            <input name="phone" type="tel" defaultValue={state.phone} maxLength={60} required />
          </label>
          <label>Sailing experience
            <textarea name="experience" rows={3} maxLength={200} required aria-describedby="experience-hint" />
          </label>
          <p id="experience-hint">Up to 200 characters. If you’re new to sailing, enter “First time”.</p>
        </fieldset>
        <fieldset disabled={submitting}>
          <legend>Emergency contact</legend>
          <div className="lesson-contact">
            <label>Contact name<input name="emergencyName" required /></label>
            <label>Contact phone number<input name="emergencyPhone" type="tel" maxLength={60} required /></label>
          </div>
        </fieldset>
        <fieldset disabled={submitting}>
          <legend>Liability waiver</legend>
          <div className="lesson-waiver">{state.waiver}</div>
          <label className="lesson-consent">
            <input name="agree" type="checkbox" required />
            I have read and agree to the waiver above.
          </label>
          <label>Signature (type your full name)
            <input name="signature" required />
          </label>
        </fieldset>
        {error && <p role="alert">{error}</p>}
        <button className="action" type="submit" disabled={submitting}>
          {submitting ? 'Submitting…' : 'Submit registration'}
        </button>
      </form>
    </>
  );
}
