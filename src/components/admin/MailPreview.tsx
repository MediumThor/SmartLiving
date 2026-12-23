import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { LuMail, LuPrinter, LuReceiptText, LuSend, LuX } from 'react-icons/lu';
import { customerEmail, previewId } from '../../../functions/customerEmail.js';
import { invoiceEmail, type Invoice } from '../../../functions/charterInvoice.js';
import { invoiceDocument } from './charterPrint';
import type { Source } from './inbox';
import type { AgreementFields } from '../../charter';
import type { Lesson } from '../../lessons';
import './MailPreview.css';

type Target = { id: string; email: string } & (
  | { source: Source; original?: string; reply: string; edit: (value: string) => void }
  | { source: 'charterRegistrations'; fields: AgreementFields; link: string }
  | { source: 'charterInvoice'; invoice: Invoice }
  | { source: 'lessons'; fields: Lesson & { name: string }; link: string; studentId: string; token: string }
);

export default function MailPreview({ target, close, sent }: {
  target: Target; close: () => void; sent: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const printFrame = useRef<HTMLIFrameElement>(null);
  const [printReady, setPrintReady] = useState(false);
  const [composing, setComposing] = useState(false);
  const [note, setNote] = useState('');
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const reply = 'reply' in target;
  const message = reply ? target.reply : note;
  const invoice = target.source === 'charterInvoice' ? target.invoice : null;
  const mail = target.source === 'charterInvoice' ? invoiceEmail(target.invoice, message) : customerEmail({ ...target, message });
  const lesson = target.source === 'lessons';
  const action = reply ? 'Send reply' : lesson ? 'Send waiver' : invoice ? 'Send invoice' : 'Send agreement';

  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);

  async function send() {
    if (sending || invoice?.problem || (reply && !message.trim())) return;
    setSending(true);
    setError('');
    try {
      const submit = httpsCallable(getFunctions(), lesson ? 'sendLessonInvite' : 'sendCustomerMail');
      await submit({
        id: target.id, source: target.source, email: target.email, message: message.trim(),
        ...(lesson && { studentId: target.studentId, token: target.token }),
        requestId, previewId: await previewId(mail),
      });
      sent();
      close();
    } catch (err) {
      const code = (err as { code?: string }).code;
      setError(code === 'functions/failed-precondition' ? 'The saved details changed. Refresh and preview again.'
        : code === 'functions/permission-denied' ? 'You need operator access to send email.'
        : 'Sending wasn’t confirmed. Check your email service before retrying.');
    } finally {
      setSending(false);
    }
  }

  if (invoice && !composing) return createPortal(
    <dialog ref={dialog} className="mail-preview invoice-preview" aria-labelledby="invoice-heading"
      onCancel={event => { event.preventDefault(); close(); }}>
      <header>
        <LuReceiptText aria-hidden />
        <h2 id="invoice-heading">Invoice preview</h2>
        <button type="button" aria-label="Close invoice preview" onClick={close}><LuX /></button>
      </header>
      <iframe title="Printable charter invoice" ref={printFrame} sandbox="allow-same-origin allow-modals"
        srcDoc={invoiceDocument(invoice)} onLoad={() => setPrintReady(true)} />
      <footer key="invoice-actions">
        {invoice.problem && <p role="status">{invoice.problem}</p>}
        <button type="button" disabled={!printReady} onClick={() => printFrame.current?.contentWindow?.print()}>
          <LuPrinter /> Print / Save PDF
        </button>
        <button type="button" className="mail-confirm" disabled={!!invoice.problem} onClick={() => setComposing(true)}>
          <LuMail /> Email invoice
        </button>
      </footer>
    </dialog>, document.body,
  );

  return createPortal(
    <dialog ref={dialog} className="mail-preview" aria-labelledby="mail-preview-heading"
      onCancel={event => { event.preventDefault(); if (!sending) close(); }}>
      <header>
        <LuMail aria-hidden />
        <h2 id="mail-preview-heading">{invoice ? 'Email invoice' : 'Email preview'}</h2>
        <button type="button" aria-label="Close email preview" disabled={sending} onClick={close}><LuX /></button>
      </header>
      <div className="mail-preview-body">
        <div className="mail-preview-compose">
          <dl>
            <dt>From</dt><dd>Captain Brian Kendzor</dd>
            <dt>To</dt><dd>{mail.to}</dd>
            <dt>Subject</dt><dd>{mail.subject}</dd>
          </dl>
          <label>{reply ? 'Your reply' : 'Personal note (optional)'}
            <textarea value={message} maxLength={reply ? 5000 : 1500} disabled={sending} rows={reply ? 7 : 4}
              placeholder={reply ? 'Write your message…' : 'Add a few words after the greeting…'}
              onChange={event => {
                const value = event.target.value;
                if (reply) target.edit(value);
                else setNote(value);
                setRequestId(crypto.randomUUID());
                setError('');
              }} />
          </label>
          <p>{reply ? 'Your signature and their original message are included. No booking link is attached.'
            : invoice ? 'The itemized invoice is in the email body. No agreement link or private guest notes are included.'
            : 'The button opens their private form. The link closes after submission.'}</p>
        </div>
        <iframe title="Customer email preview" sandbox="" referrerPolicy="no-referrer" srcDoc={mail.html} />
      </div>
      <footer key="email-actions">
        {error && <p role="alert">{error} {reply &&
          <a href={`mailto:${encodeURIComponent(mail.to)}?subject=${encodeURIComponent(mail.subject)}&body=${encodeURIComponent(mail.text)}`}>Open in your mail app</a>}</p>}
        <button type="button" disabled={sending} onClick={() => {
          if (!invoice) return close();
          setPrintReady(false);
          setComposing(false);
        }}>{reply ? 'Back to reply' : invoice ? 'Back to invoice' : 'Cancel'}</button>
        <button type="button" className="mail-confirm" disabled={sending || (reply && !message.trim())}
          onClick={event => {
            // A double-click on "Email invoice" must not also confirm the send.
            if (event.detail <= 1) void send();
          }}>
          <LuSend /> {sending ? 'Sending…' : action}
        </button>
      </footer>
    </dialog>, document.body,
  );
}
