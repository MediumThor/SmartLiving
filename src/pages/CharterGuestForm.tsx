import { useState, useEffect } from 'react';
import { useParams, useLocation } from 'react-router-dom';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { checkInNote, formatDate, formatTime, money, priceLines } from '../charter';
import type { AgreementFields } from '../charter';
import './CharterGuestForm.css';

type Agreement = { lockedFields: AgreementFields; revision: string };
const emptyGuest = {
  fullName: '', email: '', phone: '', address: '', allergies: '', medical: '', experience: '',
  emgName: '', emgPhone: '', emgRelation: '', agreePolicies: false, agreeWaiver: false,
  photoConsent: false, guests: [] as string[], notes: '',
};

export default function CharterGuestForm() {
  const { pathname, hash } = useLocation();
  return <Registration key={pathname + hash} />;
}

function Registration() {
  const { id } = useParams();
  const { hash, search } = useLocation();
  const token = hash.slice(1);
  const [agreement, setAgreement] = useState<Agreement>();
  const [formData, setFormData] = useState(emptyGuest);
  const [failed, setFailed] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [waiverOpen, setWaiverOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const load = httpsCallable<{ id?: string; token: string }, Agreement>(getFunctions(), 'openAgreement');
    load({ id, token }).then(({ data }) => {
      if (!active) return;
      const fields = data.lockedFields;
      setFormData({
        ...emptyGuest, fullName: fields.fullName || fields.chartererName || '',
        email: fields.email || '', phone: fields.phone || '', address: fields.address || '',
      });
      setAgreement(data);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [id, token]);

  useEffect(() => {
    if (agreement && new URLSearchParams(search).get('print') === '1') window.print();
  }, [agreement, search]);

  function handleChange<K extends keyof typeof emptyGuest>(key: K, value: typeof emptyGuest[K]) {
    setFormData(prev => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!agreement || submitting) return;
    if (!formData.fullName.trim() || !formData.emgName.trim()) {
      setError('Please enter your name and your emergency contact’s name.');
      return;
    }
    if ([formData.phone, formData.emgPhone].some(phone => phone.replace(/\D/g, '').length < 10)) {
      setError('Please enter at least 10 digits for both phone numbers.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await httpsCallable(getFunctions(), 'submitAgreement')({ id, token, revision: agreement.revision, guest: formData });
      setSubmitted(true);
      window.scrollTo({ top: 0, behavior: 'instant' });
    } catch (err) {
      const code = (err as { code?: string }).code;
      setError(code === 'functions/failed-precondition'
        ? 'This agreement has changed or closed. Reload to review the latest version before submitting.'
        : code === 'functions/invalid-argument' ? 'Check your contact details, guest names and notes, then try again.'
        : 'We couldn’t confirm your submission. Please try again or contact Brian.');
    } finally {
      setSubmitting(false);
    }
  }

  if (failed || submitted) return (
    <div className="charter-guest-form">
      <div className="success-message">
        <h1>{submitted ? 'Registration received' : 'Agreement unavailable'}</h1>
        <p>{submitted ? 'Thank you! Brian has your registration and will be in touch to confirm your booking.'
          : 'This link may be incomplete or already submitted. Try opening the full link again or contact Brian.'}</p>
        <a href="mailto:healthywealthyandwise@briankendzor.com">Email Brian</a>
      </div>
    </div>
  );
  if (!agreement) return <div role="status" className="loading">Loading agreement…</div>;
  const { lockedFields } = agreement;
  const partySize = lockedFields.partySize || 1;
  const lines = priceLines(lockedFields);
  return (
    <div className="charter-guest-form">
      <header className="form-header">
        <h1>Your charter agreement</h1>
        <p>Review your trip and price, then complete your registration below.</p>
      </header>
      <section className="trip-review">
        <h2>Charter details</h2>
        <p>{[lockedFields.charterType, lockedFields.yachtName, lockedFields.yachtModel,
          `${partySize} ${partySize === 1 ? 'guest' : 'guests'}`].filter(Boolean).join(' · ')}</p>
        <dl>
          <div><dt>Start</dt><dd>{formatDate(lockedFields.charterStartDate)} · {formatTime(lockedFields.charterStartTime)}</dd></div>
          <div><dt>End</dt><dd>{formatDate(lockedFields.charterEndDate)} · {formatTime(lockedFields.charterEndTime)}</dd></div>
        </dl>
        <p>{lockedFields.location} · {lockedFields.timeZone || 'Local time'}</p>
        {lockedFields.charterType === 'Six-Day' && <p className="boarding-note">{checkInNote}</p>}
        <h2>Pricing <small>USD</small></h2>
        <dl>
          {lines.map(({ label, amount }) => <div key={label}><dt>{label}</dt><dd>{amount ? money(amount) : 'Included'}</dd></div>)}
          <div className="trip-total"><dt>Total</dt><dd>{money(lockedFields.totalAmount ?? 0)}</dd></div>
          <div><dt>Deposit due</dt><dd>{money(lockedFields.depositDue ?? 0)}</dd></div>
          <div><dt>Balance after deposit</dt><dd>{money(lockedFields.balanceDue ?? 0)}</dd></div>
        </dl>
        <p>{[lockedFields.companyName, lockedFields.chartererName, lockedFields.agreementDateText && formatDate(lockedFields.agreementDateText)].filter(Boolean).join(' · ')}</p>
        <p>Need a change? <a href="mailto:healthywealthyandwise@briankendzor.com">Email Brian</a> before submitting.</p>
      </section>
      <form onSubmit={handleSubmit} className="guest-form">
        {/* Lead Guest */}
        <fieldset className="form-section">
          <legend>Lead Guest (Primary Contact)</legend>
          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="fullName">Full Name *</label>
              <input
                id="fullName"
                type="text"
                value={formData.fullName || ''}
                onChange={(e) => handleChange('fullName', e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="email">Email *</label>
              <input
                id="email"
                type="email"
                value={lockedFields.email || formData.email || ''}
                onChange={(e) => handleChange('email', e.target.value)}
                disabled={!!lockedFields.email}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="phone">Phone *</label>
              <input
                id="phone"
                type="tel"
                value={formData.phone || ''}
                onChange={(e) => handleChange('phone', e.target.value)}
                required
              />
            </div>
            <div className="form-group full-width">
              <label htmlFor="address">Mailing Address</label>
              <input
                id="address"
                type="text"
                value={formData.address || ''}
                onChange={(e) => handleChange('address', e.target.value)}
                placeholder="Enter your mailing address"
                autoComplete="off"
              />
            </div>
          </div>
        </fieldset>

        {partySize > 1 && (
          <fieldset className="form-section">
            <legend>Additional guests</legend>
            <p>Include the age of any guest under 18.</p>
            <div className="form-grid">
              {Array.from({ length: partySize - 1 }, (_, index) => (
                <div key={index} className="form-group">
                  <label htmlFor={`guest-${index}`}>Guest {index + 2}</label>
                  <input id={`guest-${index}`} value={formData.guests[index] || ''} maxLength={160}
                    onChange={e => {
                      const guests = [...formData.guests];
                      guests[index] = e.target.value;
                      handleChange('guests', guests);
                    }} />
                </div>
              ))}
            </div>
          </fieldset>
        )}
        {/* Safety & Health */}
        <fieldset className="form-section">
          <legend>Safety & Health</legend>
          <div className="form-grid">
            <div className="form-group full-width">
              <label htmlFor="allergies">Dietary Restrictions / Allergies</label>
              <textarea
                id="allergies" maxLength={4000}
                value={formData.allergies || ''}
                onChange={(e) => handleChange('allergies', e.target.value)}
                rows={3}
              />
            </div>
            <div className="form-group full-width">
              <label htmlFor="medical">Relevant Medical Notes</label>
              <textarea
                id="medical" maxLength={4000}
                value={formData.medical || ''}
                onChange={(e) => handleChange('medical', e.target.value)}
                rows={3}
              />
            </div>
            <div className="form-group">
              <label htmlFor="experience">Sailing Experience *</label>
              <select
                id="experience"
                value={formData.experience || ''}
                onChange={(e) => handleChange('experience', e.target.value)}
                required
              >
                <option value="">Select...</option>
                <option>First time</option>
                <option>Some experience</option>
                <option>Experienced sailor</option>
              </select>
            </div>
          
         
          </div>
        </fieldset>

        {/* Emergency Contact */}
        <fieldset className="form-section">
          <legend>Emergency Contact</legend>
          <div className="form-grid">
            <div className="form-group">
              <label htmlFor="emgName">Name *</label>
              <input
                id="emgName"
                type="text"
                value={formData.emgName || ''}
                onChange={(e) => handleChange('emgName', e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="emgPhone">Phone *</label>
              <input
                id="emgPhone"
                type="tel"
                value={formData.emgPhone || ''}
                onChange={(e) => handleChange('emgPhone', e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label htmlFor="emgRelation">Relationship</label>
              <input
                id="emgRelation"
                type="text"
                value={formData.emgRelation || ''}
                onChange={(e) => handleChange('emgRelation', e.target.value)}
              />
            </div>
          </div>
        </fieldset>

        {/* Terms & Conditions & Liability Waiver */}
        <fieldset className="form-section">
          <legend>Terms & Conditions & Liability Waiver</legend>
          
          {/* Terms & Conditions Dropdown */}
          <div className="form-group">
            <button
              type="button"
              className="dropdown-button"
              aria-expanded={termsOpen}
              onClick={() => setTermsOpen(!termsOpen)}
              style={{
                width: '100%',
                padding: '12px 16px',
                backgroundColor: '#f8f9fa',
                border: '1px solid #ddd',
                borderRadius: '4px',
                cursor: 'pointer',
                textAlign: 'left',
                fontSize: '1rem',
                fontWeight: '500',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                color: '#000'
              }}
            >
              <span>Terms & Conditions</span>
              <span>{termsOpen ? '▲' : '▼'}</span>
            </button>
            {termsOpen && (
              <div className="terms-content" style={{
                marginTop: '12px',
                padding: '16px',
                backgroundColor: '#f8f9fa',
                border: '1px solid #ddd',
                borderRadius: '4px',
                lineHeight: '1.6'
              }}>
                <p><strong>Weather:</strong> The captain may cancel or reschedule for unsafe conditions (e.g., high winds, lightning, mechanical issues). If the captain cancels, guests may reschedule or receive a full refund of any deposit.</p>
                <p><strong>Refund policy:</strong> Trip insurance is strongly advised. If forgoing the purchase of trip insurance, no portion of the charter fee paid herein is refundable unless the Charterer provides the Company at least sixty (60) days' written notice prior to the start date of the charter of their intention to cancel. At sixty (60) days out, there will be the option of a refund of the deposit less a $500.00 cancellation fee and any credit card fees charged to the Company. Within the sixty (60) days period prior to the charter start, should the Company be able to rebook the Yacht for the same charter dates under such terms and conditions at least as favorable to the Company as those set forth herein, there will be a $500.00 cancellation fee withheld. If payments were made by PayPal, there will be a 3% credit card processing fee withheld from the decided refund.</p>
                <p><strong>Lateness:</strong> Trips depart on time. Late arrivals may reduce time on the water. No refunds for lost time due to late arrival.</p>
                <p><strong>Alcohol:</strong> Moderate consumption permitted at captain's discretion. Excessive intoxication as determined by the Captain is grounds for trip termination without refund.</p>
                <p><strong>Children:</strong> Minors must be accompanied by a parent or guardian. Coast Guard–approved PFDs required for children as per local law.</p>
              </div>
            )}
          </div>

          {/* Liability Waiver Dropdown */}
          <div className="form-group">
            <button
              type="button"
              className="dropdown-button"
              aria-expanded={waiverOpen}
              onClick={() => setWaiverOpen(!waiverOpen)}
              style={{
                width: '100%',
                padding: '12px 16px',
                backgroundColor: '#f8f9fa',
                border: '1px solid #ddd',
                borderRadius: '4px',
                cursor: 'pointer',
                textAlign: 'left',
                fontSize: '1rem',
                fontWeight: '500',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                color: '#000'
              }}
            >
              <span>Liability Waiver</span>
              <span>{waiverOpen ? '▲' : '▼'}</span>
            </button>
            {waiverOpen && (
              <div className="waiver-content" style={{
                marginTop: '12px',
                padding: '16px',
                backgroundColor: '#f8f9fa',
                border: '1px solid #ddd',
                borderRadius: '4px',
                lineHeight: '1.6'
              }}>
                <p>I, the undersigned, understand that boating involves inherent risks including but not limited to slips, falls, motion-related injuries, changing weather and sea conditions, and equipment malfunction. I agree to follow all safety instructions from the captain and crew. I voluntarily assume all risks and release the vessel, captain, and crew from liability for injury, loss, or damage, except in cases of gross negligence or willful misconduct. I confirm that I am physically able to participate in the activity described.</p>
              </div>
            )}
          </div>

          {/* Acknowledgment Statement */}
          <div className="form-group" style={{ marginTop: '24px' }}>
            <p style={{ marginBottom: '16px', fontWeight: '500' }}>
              By submitting this agreement and the deposit, I acknowledge that I have read and agree to:
            </p>
            <div className="checkbox-group" style={{ marginBottom: '12px' }}>
            <label>
              <input
                type="checkbox"
                checked={formData.agreePolicies || false}
                onChange={(e) => handleChange('agreePolicies', e.target.checked)}
                required
              />
                The Terms & Conditions stated within *
            </label>
          </div>
            <div className="checkbox-group" style={{ marginBottom: '12px' }}>
            <label>
              <input
                type="checkbox"
                checked={formData.agreeWaiver || false}
                onChange={(e) => handleChange('agreeWaiver', e.target.checked)}
                required
              />
                The Liability Waiver *
            </label>
          </div>
            <div className="checkbox-group">
            <label>
              <input
                type="checkbox"
                checked={formData.photoConsent || false}
                onChange={(e) => handleChange('photoConsent', e.target.checked)}
              />
                And I consent to reasonable use of photos/video from this charter for marketing and storytelling.
            </label>
            </div>
          </div>
        </fieldset>

        {/* Notes */}
        <fieldset className="form-section">
          <legend>Notes / Special Requests</legend>
          <div className="form-group">
            <textarea
              aria-label="Special requests" maxLength={4000}
              value={formData.notes || ''}
              onChange={(e) => handleChange('notes', e.target.value)}
              rows={4}
              placeholder="Birthday, proposal, special requests, etc."
            />
          </div>
        </fieldset>

        {error && <p role="alert">{error}</p>}
        <div className="form-actions">
          <button type="submit" className="action" disabled={submitting}>
            {submitting ? 'Submitting...' : 'Submit registration to Brian'}
          </button>
        </div>
      </form>
    </div>
  );
}

