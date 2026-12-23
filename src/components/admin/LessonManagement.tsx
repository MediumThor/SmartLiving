import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  LuArrowLeft, LuCalendarDays, LuCheck, LuChevronRight, LuCopy, LuInbox, LuMail,
  LuPlus, LuRefreshCw, LuSearch, LuTrash2, LuUsers,
} from 'react-icons/lu';
import { formatDate, formatTime, money } from '../../charter';
import {
  courses, getLessons, lessonLink, localZone, saveLesson, timeZones,
  type Lesson, type Student,
} from '../../lessons';
import MailPreview from './MailPreview';
import './LessonManagement.css';

type Records = Awaited<ReturnType<typeof getLessons>>;
type Inquiry = NonNullable<Records['inquiry']>;
const statuses = { pending: 'Pending', confirmed: 'Confirmed', completed: 'Completed', cancelled: 'Cancelled' };
const statusOptions = Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>);
const active = (lesson: Lesson) => lesson.status === 'pending' || lesson.status === 'confirmed';
const emailKey = (email: string) => email.trim().toLowerCase();
const message = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Please try again.';
const cents = (value: number) => Math.round((value || 0) * 100);
const due = (amount: number, paid: number) => Math.max(0, cents(amount) - cents(paid)) / 100;
const dates = (lesson: Lesson) => lesson.startDate === lesson.endDate ? formatDate(lesson.startDate)
  : `${formatDate(lesson.startDate)} – ${formatDate(lesson.endDate)}`;
const hours = (lesson: Lesson) => `${formatTime(lesson.startTime)} – ${formatTime(lesson.endTime)}`;

// Calendar days in the lesson's time zone, independent of the operator's DST changes.
function through(start: string, days: number) {
  if (!start) return '';
  const date = new Date(`${start}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days - 1);
  return date.toISOString().slice(0, 10);
}

function newStudent(inquiry?: Inquiry): Student {
  return {
    id: crypto.randomUUID(), name: inquiry?.name ?? '', email: inquiry?.email ?? '',
    phone: inquiry?.phone ?? '', paid: 0, ...(inquiry && { inquiryId: inquiry.id }),
  };
}

function newLesson(inquiry?: Inquiry): Lesson {
  const course = courses.find(item => item.name === inquiry?.lessonType) ?? courses[0];
  return {
    id: crypto.randomUUID(), revision: 0, course: course.name, price: course.price, deposit: 0, capacity: 4,
    startDate: '', endDate: '', startTime: '09:00', endTime: '17:00', timeZone: localZone, location: '',
    status: 'pending', students: inquiry ? [newStudent(inquiry)] : [],
  };
}

export default function LessonManagement() {
  const [params, setParams] = useSearchParams();
  const inquiryId = params.get('inquiry') || undefined;
  const lessonId = params.get('lesson');
  const [result, setResult] = useState<{ records?: Records; error?: string; inquiryId?: string }>();
  const [notice, setNotice] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const ready = !!result && (!inquiryId || result.inquiryId === inquiryId);

  useEffect(() => {
    if (ready) return;
    let current = true;
    getLessons(inquiryId).then(records => {
      if (current) setResult({ records, inquiryId });
    }).catch(error => {
      if (current) setResult({ error: message(error), inquiryId });
    });
    return () => { current = false; };
  }, [inquiryId, ready]);

  function refresh() {
    setNotice('');
    setResult(undefined);
  }

  function back() {
    setNotice('');
    setParams({ tab: 'lessons' });
  }

  if (!ready || !result.records) return <div className="lesson-admin">
    {!ready ? <p role="status">Loading lessons…</p> : <div className="lm-bar">
      <p role="alert">{result.error}</p>
      <button onClick={refresh}>Retry</button>
      {inquiryId && <button onClick={back}>All lessons</button>}
    </div>}
  </div>;

  const { lessons, inquiry } = result.records;
  const ordered = [...lessons].sort((a, b) => {
    const byDate = (a.startDate + a.startTime).localeCompare(b.startDate + b.startTime);
    return Number(active(b)) - Number(active(a)) || (active(a) ? byDate : -byDate);
  });
  const existing = inquiryId
    ? lessons.find(item => item.status !== 'cancelled' && item.students.some(student => student.inquiryId === inquiryId))
    : lessons.find(item => item.id === lessonId);

  if (!existing && (inquiryId ? !inquiry : lessonId)) return <div className="lesson-admin lm-bar">
    <p role="alert">This {inquiryId ? 'inquiry' : 'lesson'} is no longer available.</p>
    <button onClick={back}>All lessons</button>
  </div>;

  if (existing || inquiryId || params.get('new') === '1') {
    return <LessonEditor key={existing?.id ?? inquiryId ?? 'new'} original={existing} lessons={ordered}
      inquiry={inquiryId && !existing ? inquiry : undefined} back={back} notice={notice} refresh={refresh}
      onSave={(saved, feedback) => {
        const updated = [saved, ...lessons.filter(item => item.id !== saved.id)];
        setResult({ records: { lessons: updated, inquiry }, inquiryId });
        setNotice(feedback);
        if (lessonId !== saved.id) setParams({ tab: 'lessons', lesson: saved.id }, { replace: true });
      }} />;
  }

  const needle = search.trim().toLowerCase();
  const matches = ordered.filter(lesson => (!status || status === lesson.status) &&
    [lesson.course, dates(lesson), lesson.startDate, lesson.location,
      ...lesson.students.flatMap(student => [student.name, student.email, student.phone])]
      .some(text => text.toLowerCase().includes(needle)));

  return <div className="lesson-admin">
    <header className="lm-bar lm-heading">
      <h1>Lessons</h1>
      <Link to="?tab=inbox&kind=lessonInquiries" aria-label="Lesson inbox" title="Lesson inbox"><LuInbox /><span>Lesson inbox</span></Link>
      <button onClick={refresh} title="Refresh lessons" aria-label="Refresh lessons"><LuRefreshCw /></button>
      <Link className="lm-primary" to="?tab=lessons&new=1"><LuPlus /> New lesson</Link>
    </header>
    <section className="lm-panel" aria-label="Lesson schedule">
      <div className="lm-bar lm-tools">
        <label><LuSearch /><input type="search" aria-label="Search lessons" placeholder="Search courses, students or locations"
          value={search} onChange={event => setSearch(event.target.value)} /></label>
        <select aria-label="Lesson status" value={status} onChange={event => setStatus(event.target.value)}>
          <option value="">All statuses</option>{statusOptions}
        </select>
      </div>
      {matches.map(lesson => <Link className="lm-row" key={lesson.id}
        to={`?tab=lessons&lesson=${encodeURIComponent(lesson.id)}`} onClick={() => setNotice('')}>
        <span><strong>{lesson.course}</strong>{lesson.location}</span>
        <span><strong>{dates(lesson)}</strong>{hours(lesson)}{lesson.startDate !== lesson.endDate && ' daily'}</span>
        <span><strong><LuUsers /> {lesson.students.length} / {lesson.capacity} seats</strong>
          <span className="lm-names">{lesson.students.map(student => student.name).join(', ') || 'No students'}</span>
        </span>
        <span className={`lm-status lm-${lesson.status}`}>{statuses[lesson.status]}</span>
        <LuChevronRight />
      </Link>)}
      {!matches.length && <div className="lm-empty">
        <LuCalendarDays />
        <h2>{lessons.length ? 'No matching lessons' : 'No lessons yet'}</h2>
        {lessons.length ? <button onClick={() => { setSearch(''); setStatus(''); }}>Clear filters</button>
          : <Link to="?tab=lessons&new=1"><LuPlus /> Schedule a lesson</Link>}
      </div>}
    </section>
  </div>;
}

const waiverFields: (keyof Lesson)[] = ['course', 'startDate', 'endDate', 'startTime', 'endTime', 'timeZone', 'location', 'price', 'deposit'];

function LessonEditor({ original, lessons, inquiry, back, onSave, notice, refresh }: {
  original?: Lesson; lessons: Lesson[]; inquiry?: Inquiry; back: () => void; notice: string;
  onSave: (saved: Lesson, feedback: string) => void; refresh: () => void;
}) {
  const [draft, setDraft] = useState(() => original ?? newLesson(inquiry));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [edited, setEdited] = useState(false);
  const saved = lessons.find(item => item.id === draft.id);
  const dirty = draft !== saved;
  const { students, capacity, price, startDate, endDate } = draft;
  const available = (capacity || 0) - students.length;
  const paid = students.reduce((sum, student) => sum + cents(student.paid), 0) / 100;
  const balance = students.reduce((sum, student) => sum + cents(due(price, student.paid)), 0) / 100;
  const needsWaiver = saved?.students.some(student => student.registration) &&
    waiverFields.some(key => saved[key] !== draft[key]);
  const matches = inquiry ? lessons.filter(lesson => active(lesson) && lesson.course === inquiry.lessonType &&
    lesson.students.length < lesson.capacity && !lesson.students.some(student => emailKey(student.email) === emailKey(inquiry.email))) : [];

  function patch(fields: Partial<Lesson>) {
    setError('');
    setEdited(true);
    setDraft({ ...draft, ...fields });
  }

  function discard() {
    return !edited || window.confirm('Discard your unsaved lesson changes?');
  }

  function assign(id: string) {
    if (!inquiry || !discard()) return;
    const selected = matches.find(item => item.id === id);
    setDraft(selected ? { ...selected, students: [...selected.students, newStudent(inquiry)] } : newLesson(inquiry));
    setEdited(false);
    setError('');
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy || !dirty) return;
    if (draft.endTime <= draft.startTime) return setError('End time must be later than start time each day.');
    if (endDate < startDate || endDate > through(startDate, 14)) return setError('Choose 1 to 14 consecutive days.');
    const emails = students.map(student => emailKey(student.email));
    if (new Set(emails).size !== students.length) return setError('Each student needs a different email address.');
    if (needsWaiver && !window.confirm('Students who already signed will need to sign again. You’ll need to send new waivers after saving. Save these changes?')) return;
    setBusy(true);
    setError('');
    try {
      const updated = await saveLesson({
        ...draft, location: draft.location.trim(),
        students: students.map(student => ({
          ...student, name: student.name.trim(), email: student.email.trim(), phone: student.phone.trim(),
        })),
      });
      setDraft(updated);
      setEdited(false);
      onSave(updated, needsWaiver ? 'Lesson saved. New signatures required.' : 'Lesson saved.');
    } catch (error) {
      setError(message(error));
    } finally {
      setBusy(false);
    }
  }

  return <form className="lesson-admin" onSubmit={submit}>
    <header className="lm-bar lm-heading">
      <button type="button" disabled={busy} onClick={() => { if (discard()) back(); }}><LuArrowLeft /> Lessons</button>
      <h1>{saved ? 'Edit lesson' : 'New lesson'}</h1>
      {saved && <button type="button" disabled={busy} title="Refresh lesson" aria-label="Refresh lesson"
        onClick={() => { if (discard()) refresh(); }}><LuRefreshCw /></button>}
    </header>
    <fieldset disabled={busy}>
      {inquiry && <div className="lm-panel lm-assignment">
        <div><strong>{inquiry.name}</strong><p>{inquiry.lessonType} inquiry · {inquiry.email}</p></div>
        <label>Assign to session
          <select value={saved?.id ?? ''} onChange={event => assign(event.target.value)}>
            <option value="">New lesson</option>
            {matches.map(item => <option value={item.id} key={item.id}>
              {dates(item)} · {hours(item)} · {item.location} · {item.capacity - item.students.length} open
            </option>)}
          </select>
        </label>
        {!matches.length && <p>No matching sessions with an available seat for this student.</p>}
      </div>}
      <section className="lm-panel lm-section">
        <div className="lm-bar"><h2><LuCalendarDays /> Session details</h2>
          <span className={`lm-status lm-${draft.status}`}>{statuses[draft.status]}</span>
        </div>
        <SessionFields lesson={draft} patch={patch} />
        {needsWaiver && <p className="lm-warning" role="status">These changes require new signatures. Send fresh waivers after saving.</p>}
      </section>
      <section className="lm-panel lm-section">
        <div className="lm-bar"><h2><LuUsers /> Students</h2>
          <span>{students.length} / {capacity || 0} enrolled · {!active(draft) ? 'Closed' : available > 0
            ? `${available} ${available === 1 ? 'seat' : 'seats'} available` : available === 0 ? 'Full' : 'Over capacity'}</span>
        </div>
        {!students.length && <p>No students enrolled.</p>}
        {students.map(student => <StudentRow key={`${student.id}:${draft.revision}`} student={student} lesson={draft}
          saved={!dirty} setBusy={setBusy}
          change={fields => patch({ students: students.map(item => item.id === student.id ? { ...student, ...fields } : item) })}
          remove={() => {
            if (student.registration) return;
            if (saved?.students.some(item => item.id === student.id) &&
              !window.confirm(`Remove ${student.name || student.email} and their payment record from this lesson when you save?`)) return;
            patch({ students: students.filter(item => item.id !== student.id) });
          }} />)}
        <div className="lm-bar lm-roster-footer">
          <button type="button" disabled={!active(draft) || !(available > 0) || students.length >= 30}
            onClick={() => patch({ students: [...students, newStudent()] })}><LuPlus /> Add student</button>
          {students.length > 0 && <span>{money(paid)} paid · <strong>{money(balance)} outstanding</strong></span>}
        </div>
      </section>
    </fieldset>
    <div className="lm-panel lm-bar lm-save">
      {error ? <p role="alert">{error}</p> : <p role="status">{!dirty ? notice :
        students.some(student => !student.registration) && active(draft) ? 'Save to share waivers.' : 'Unsaved lesson'}</p>}
      {dirty && <button type="button" disabled={busy} onClick={() => {
        if (!discard()) return;
        if (!original) return back();
        setDraft(original);
        setEdited(false);
        setError('');
      }}>Cancel</button>}
      <button type="submit" className="lm-primary" disabled={busy || !dirty}><LuCheck /> {busy && dirty ? 'Saving…' : 'Save lesson'}</button>
    </div>
  </form>;
}

function SessionFields({ lesson, patch }: { lesson: Lesson; patch: (fields: Partial<Lesson>) => void }) {
  const { startDate, endDate, startTime, endTime, timeZone, course, price, deposit, capacity } = lesson;
  const days = courses.find(item => item.name === course)?.days ?? 1;
  return <div className="lm-grid">
    <label className="lm-wide">Course
      <select required value={course} onChange={event => {
        const choice = courses.find(item => item.name === event.target.value);
        if (choice) patch({ course: choice.name, price: choice.price, endDate: through(startDate, choice.days) });
      }}>
        {courses.map(item => <option key={item.name}>{item.name}</option>)}
      </select>
    </label>
    <label>Status
      <select value={lesson.status} onChange={event => patch({ status: event.target.value as Lesson['status'] })}>{statusOptions}</select>
    </label>
    <label>Seats
      <input type="number" required min={Math.max(1, lesson.students.length)} max={30} value={capacity || ''}
        onChange={event => patch({ capacity: event.target.valueAsNumber })} />
    </label>
    <label>Start date
      <input type="date" required value={startDate} onChange={event => {
        const start = event.target.value;
        patch({ startDate: start, endDate: through(start, days) });
      }} />
    </label>
    <label>End date
      <input type="date" required min={startDate} max={through(startDate, 14)} value={endDate}
        onChange={event => patch({ endDate: event.target.value })} />
    </label>
    <label>Start time
      <input type="time" required value={startTime} onChange={event => patch({ startTime: event.target.value })} />
    </label>
    <label>End time
      <input type="time" required value={endTime} onChange={event => patch({ endTime: event.target.value })} />
    </label>
    <p className="lm-full">{startDate && endDate && endDate >= startDate && startTime && endTime
      ? `${dates(lesson)} · ${hours(lesson)}${endDate !== startDate ? ' every day, including the end date' : ''}`
      : `Meets daily through the end date. This course defaults to ${days} ${days === 1 ? 'day' : 'days'}.`}</p>
    <label className="lm-wide">Location
      <input required pattern=".*\S.*" value={lesson.location} placeholder="Marina or meeting point"
        onChange={event => patch({ location: event.target.value })} />
    </label>
    <label className="lm-wide">Time zone
      <select value={timeZone} onChange={event => patch({ timeZone: event.target.value })}>
        {timeZones.map(zone => <option key={zone}>{zone}</option>)}
      </select>
    </label>
    <Amount label="Price per student ($)" value={price} change={price => patch({ price })} />
    <Amount label="Deposit per student ($)" value={deposit} max={price} change={deposit => patch({ deposit })} />
  </div>;
}

function Amount({ label, value, max, change }: { label: string; value: number; max?: number; change: (value: number) => void }) {
  return <label className="lm-wide">{label}
    <input type="number" inputMode="decimal" min={0} max={Number.isFinite(max) ? max : undefined} step="0.01" required
      value={Number.isFinite(value) ? value : ''} onChange={event => change(event.target.valueAsNumber)} />
  </label>;
}

function StudentRow({ student, lesson, saved, change, remove, setBusy }: {
  student: Student; lesson: Lesson; saved: boolean; change: (patch: Partial<Student>) => void;
  remove: () => void; setBusy: (busy: boolean) => void;
}) {
  const { registration, name, email, phone, paid, token, emailedAt } = student;
  const [preview, setPreview] = useState(false);
  const [sentToken, setSentToken] = useState<string>();
  const [feedback, setFeedback] = useState<{ error?: boolean; text: string }>();
  const canInvite = saved && token && active(lesson) && !registration;
  const emailed = emailedAt || (token && sentToken === token);

  async function copy() {
    if (!canInvite) return;
    setBusy(true);
    setFeedback(undefined);
    try {
      await navigator.clipboard.writeText(lessonLink(lesson, student));
      setFeedback({ text: 'Waiver link copied.' });
    } catch (error) {
      setFeedback({ text: message(error), error: true });
    } finally {
      setBusy(false);
    }
  }

  return <article className="lm-student">
    <div className="lm-bar">
      <h3>{name || 'New student'}</h3>
      <span className={`lm-status ${registration ? 'lm-confirmed' : 'lm-pending'}`}>
        {registration ? 'Waiver signed' : emailed ? 'Waiver emailed' : 'Unsigned'}
      </span>
      {!registration && <button className="lm-remove" type="button" onClick={remove}
        aria-label={`Remove ${name || 'student'}`}><LuTrash2 /> Remove</button>}
    </div>
    <div className="lm-grid">
      <label className="lm-wide">Full name
        <input required pattern=".*\S.*" value={name} readOnly={!!registration} onChange={event => change({ name: event.target.value })} />
      </label>
      <label className="lm-wide">Email
        <input type="email" required value={email} readOnly={!!registration} onChange={event => change({ email: event.target.value })} />
      </label>
      <label className="lm-wide">Phone (optional)
        <input type="tel" value={phone} readOnly={!!registration} onChange={event => change({ phone: event.target.value })} />
      </label>
      <Amount label="Total paid ($)" value={paid} max={lesson.price} change={paid => change({ paid })} />
    </div>
    <div className="lm-bar lm-payments">
      <span>Deposit due <strong>{money(due(lesson.deposit, paid))}</strong></span>
      <span>Balance <strong>{money(due(lesson.price, paid))}</strong></span>
    </div>
    {registration ? <details>
      <summary>Registration &amp; signed waiver</summary>
      <dl>
        <dt>Signed by</dt><dd>{registration.signature} · {new Date(registration.signedAt).toLocaleString()}</dd>
        <dt>Phone</dt><dd>{registration.phone || 'Not provided'}</dd>
        <dt>Emergency contact</dt><dd>{registration.emergencyName} · {registration.emergencyPhone}</dd>
        <dt>Experience</dt><dd>{registration.experience || 'Not provided'}</dd>
        <dt>Waiver</dt><dd>{registration.waiver}</dd>
      </dl>
    </details> : active(lesson) && <div className="lm-bar lm-share">
      <button type="button" disabled={!canInvite} onClick={() => setPreview(true)}><LuMail />
        {emailed ? 'Preview & resend waiver' : 'Preview waiver email'}</button>
      <button type="button" disabled={!canInvite} onClick={copy}><LuCopy /> Copy link</button>
      {preview && canInvite && token && <MailPreview target={{
        source: 'lessons', id: lesson.id, studentId: student.id, token, email,
        fields: { ...lesson, name }, link: lessonLink(lesson, student),
      }} close={() => setPreview(false)} sent={() => {
        setSentToken(token);
        setFeedback({ text: `Waiver emailed to ${email}.` });
      }} />}
      {canInvite && feedback && <p role={feedback.error ? 'alert' : 'status'}>{feedback.text}</p>}
    </div>}
  </article>;
}
