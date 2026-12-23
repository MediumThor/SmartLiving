import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LuCalendarPlus, LuChevronLeft, LuChevronRight, LuCopy, LuGraduationCap, LuPlus, LuRefreshCw, LuShip, LuShipWheel, LuX } from 'react-icons/lu';
import app from '../../config/firebase';
import { bookingRequest, localZone } from '../../lessons';
import './Schedule.css';

interface Booking {
  id: string;
  uid: string;
  title: string;
  location: string;
  timeZone: string;
  start: number;
  end: number;
  kind: 'lesson' | 'charter' | 'delivery';
  status: string;
}
type Agenda = { events: Booking[]; skipped: string[]; fallbackZone: string };
type Access = { enabled: boolean; token?: string };
const registration = (id: string) => `?tab=charters&view=registrations&registration=${encodeURIComponent(id)}`;

function CalendarSubscription() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [access, setAccess] = useState<Access>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const url = access?.token ? `https://us-central1-${app.options.projectId}.cloudfunctions.net/bookingCalendar/${access.token}.ics` : '';

  async function manage(action: 'status' | 'create' | 'revoke') {
    if (access?.enabled && action !== 'status' &&
      !window.confirm('This stops updates to every calendar using your current link. Continue?')) return;
    setBusy(true);
    setMessage('');
    try {
      setAccess(await bookingRequest<Access>('manageCalendar', { action }));
      if (action === 'revoke') setMessage('Your subscription link is disabled.');
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button onClick={() => { dialog.current?.showModal(); if (!access) void manage('status'); }}>
      <LuCalendarPlus /> Apple Calendar
    </button>
    <dialog ref={dialog} aria-labelledby="calendar-title" className="schedule-dialog">
      <header>
        <h2 id="calendar-title">Apple Calendar</h2>
        <button aria-label="Close" onClick={() => dialog.current?.close()}><LuX /></button>
      </header>
      <p>Subscribe once to see lessons, charters and deliveries in Calendar. Make changes here. Apple controls how often updates appear.</p>
      <p>Anyone with this private link can see titles and times. Student details, locations and payments stay private.</p>
      {url && <>
        <a className="schedule-primary" href={url.replace('https:', 'webcal:')}>Subscribe in Apple Calendar</a>
        <p>Or copy the URL. On Mac, choose File → New Calendar Subscription. On iPhone, open Calendars → Add Calendar → Add Subscription Calendar.</p>
        <div className="schedule-url">
          <input aria-label="Private calendar link" readOnly value={url} onFocus={e => e.target.select()} />
          <button onClick={async () => {
            try { await navigator.clipboard.writeText(url); setMessage('Link copied.'); }
            catch { setMessage('Select the link and copy it manually.'); }
          }}><LuCopy /> Copy</button>
        </div>
        <p>Save this link now. It won’t be shown after you leave Schedule.</p>
      </>}
      {access?.enabled && !url && <p><strong>Link active.</strong> If you lost it, create a replacement and subscribe again.</p>}
      <footer>
        <button disabled={busy} className={access?.enabled ? '' : 'schedule-primary'}
          onClick={() => manage(access ? 'create' : 'status')}>
          {busy ? 'Working…' : !access ? 'Retry' : access.enabled ? 'Replace link' : 'Create private link'}
        </button>
        {access?.enabled && <button disabled={busy} onClick={() => manage('revoke')}>Disable link</button>}
      </footer>
      {message && <p role="status">{message}</p>}
    </dialog>
  </>;
}

function timeRange({ start, end }: Booking) {
  const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' });
  const date = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
  return `${time.format(start)} – ${date.format(start) === date.format(end) ? '' : date.format(end) + ', '}${time.format(end)}`;
}

export default function Schedule() {
  const [agenda, setAgenda] = useState<Agenda>();
  const [error, setError] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [month, setMonth] = useState(() => new Date());
  const [day, setDay] = useState<number>();
  useEffect(() => {
    let active = true;
    bookingRequest<Agenda>('getSchedule').then(result => {
      if (active) setAgenda(result);
    }).catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [refresh]);
  const date = (n: number) => new Date(month.getFullYear(), month.getMonth(), n);
  const length = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const title = month.toLocaleDateString('en-US', { year: 'numeric', month: 'long' });
  const today = new Date().toDateString();
  const events = agenda?.events.filter(event => event.start < date(length + 1).getTime() && event.end > date(1).getTime()) ?? [];
  const onDay = (n: number) => events.filter(event => event.start < date(n + 1).getTime() && event.end > date(n).getTime());
  const visible = day ? onDay(day) : events;
  function move(offset: number) {
    setDay(undefined);
    setMonth(offset ? new Date(month.getFullYear(), month.getMonth() + offset, 1) : new Date());
  }
  return <section className="booking-schedule">
    <header>
      <h1>Schedule</h1>
      <CalendarSubscription />
      <Link className="schedule-primary" to="?tab=deliveries&new=1"><LuPlus /> New delivery</Link>
      <Link className="schedule-primary" to="?tab=lessons&new=1"><LuPlus /> New lesson</Link>
    </header>
    <div className="schedule-content">
      <section className="schedule-month" aria-label="Month">
        <header>
          <button aria-label="Previous month" onClick={() => move(-1)}><LuChevronLeft /></button>
          <h2>{title}</h2>
          <button aria-label="Next month" onClick={() => move(1)}><LuChevronRight /></button>
        </header>
        <div className="schedule-days">
          {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(d => <span key={d}>{d}</span>)}
          {Array.from({ length }, (_, i) => {
            const n = i + 1;
            const bookings = onDay(n);
            return <button key={n} style={!i ? { gridColumnStart: date(1).getDay() + 1 } : undefined}
              aria-label={`${date(n).toDateString()}, ${bookings.length} bookings`} aria-pressed={day === n}
              aria-current={date(n).toDateString() === today ? 'date' : undefined}
              onClick={() => setDay(day === n ? undefined : n)}>
              {n}
              <span>{bookings.some(e => e.kind === 'lesson') && <i />}{bookings.some(e => e.kind === 'charter') && <i className="trip" />}
                {bookings.some(e => e.kind === 'delivery') && <i className="delivery" />}</span>
            </button>;
          })}
        </div>
        <footer><i /> Lesson <i className="trip" /> Charter <i className="delivery" /> Delivery
          <button onClick={() => move(0)}>Today</button></footer>
      </section>
      <section className="schedule-agenda" aria-label="Agenda">
        <header>
          <div>
            <h2>{day ? date(day).toLocaleDateString('en-US', { dateStyle: 'long' }) : 'Month overview'}</h2>
            <p>Times in {localZone}</p>
          </div>
          {day && <button onClick={() => setDay(undefined)}>Show month</button>}
          <button aria-label="Refresh schedule" disabled={!agenda && !error}
            onClick={() => { setAgenda(undefined); setError(''); setRefresh(n => n + 1); }}><LuRefreshCw /></button>
        </header>
        {error ? <p role="alert">{error}</p> : !agenda ? <p role="status">Loading schedule…</p> :
          !visible.length ? <p>No bookings {day ? 'on this day' : 'this month'}.</p> :
            visible.map(event => <Link key={event.uid} className={`schedule-event ${event.kind}`}
              to={event.kind === 'charter' ? registration(event.id) : `?tab=${event.kind === 'delivery' ? 'deliveries' : 'lessons'}&${event.kind}=${event.id}`}>
              <time dateTime={new Date(event.start).toISOString()}>
                {new Date(event.start).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
              </time>
              <div>
                <strong>{event.kind === 'lesson' ? <LuGraduationCap /> : event.kind === 'delivery' ? <LuShipWheel /> : <LuShip />}{event.title}</strong>
                <p>{timeRange(event)} · {event.status === 'sent' ? 'Awaiting guest' : event.kind === 'charter' ? 'Registered' : event.status}</p>
                {event.location && <p>{event.location}</p>}
              </div>
              <LuChevronRight />
            </Link>)}
      </section>
    </div>
    {agenda && <footer>
      <p>Lessons and deliveries reserve time even when pending. Draft charters and cancelled bookings don’t. Older charters without a time zone use {agenda.fallbackZone}.</p>
      {agenda.skipped.length > 0 && <p role="alert">Missing or invalid dates — not checked for conflicts: {agenda.skipped.map((id, i) =>
        <Link key={id} to={registration(id)}>Charter {i + 1} </Link>)}</p>}
    </footer>}
  </section>;
}
