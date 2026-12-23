import { useState } from 'react';
import { LuCheck, LuCopy, LuExternalLink, LuMail } from 'react-icons/lu';
import { guestLink, type AgreementFields } from '../../charter';
import MailPreview from './MailPreview';
import './CustomerMail.css';

export function GuestLink({ id, token, email, fields, emailed, preview, onClose, onSent }: {
  id: string; token?: string; email: string; fields: AgreementFields; emailed?: boolean;
  preview?: boolean; onClose?: () => void; onSent?: () => void;
}) {
  const link = guestLink(id, token);
  const [status, setStatus] = useState('');
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setManual(false);
      setStatus('Link copied.');
    } catch {
      setManual(true);
      setStatus('Select the link and copy it manually.');
    }
  }
  return (
    <section className="customer-mail" aria-label="Share agreement">
      <strong>{emailed ? <><LuCheck /> Agreement emailed</> : 'Guest agreement ready'}</strong>
      <p>Private registration link for {email}. It closes after submission.</p>
      <div>
        <button type="button" disabled={!email} onClick={() => setOpen(true)}>
          <LuMail /> {emailed ? 'Preview & resend' : 'Preview email'}
        </button>
        <button type="button" onClick={copy}><LuCopy /> Copy link</button>
        <a href={link} target="_blank" rel="noreferrer">Guest view <LuExternalLink /></a>
      </div>
      {manual && <input aria-label="Guest link" readOnly value={link} onFocus={e => e.target.select()} />}
      <span role="status">{status}</span>
      {(open || preview) && <MailPreview target={{ source: 'charterRegistrations', id, email, fields, link }}
        close={() => { setOpen(false); onClose?.(); }}
        sent={() => { onSent?.(); setStatus(`Agreement sent to ${email}.`); }} />}
    </section>
  );
}
