import { useState, useEffect } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../config/firebase';
import './CharterGuestForm.css';

interface FormData {
  [key: string]: any;
}

const CharterGuestForm = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const [lockedFields, setLockedFields] = useState<FormData>({});
  const [formData, setFormData] = useState<FormData>({ guests: ['', '', '', ''] });
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [hasPrinted, setHasPrinted] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [waiverOpen, setWaiverOpen] = useState(false);

  useEffect(() => {
    loadForm();
  }, [id]);

  // Update guests array size when partySize changes
  useEffect(() => {
    const partySize = lockedFields.partySize || formData.partySize || 1;
    const numberOfGuests = Math.max(0, partySize - 1);
    const currentGuests = Array.isArray(formData.guests) ? formData.guests : [];
    
    // Only update if array size needs to change
    if (currentGuests.length !== numberOfGuests) {
      const updatedGuests = [...currentGuests];
      // Pad or trim array to match numberOfGuests
      while (updatedGuests.length < numberOfGuests) {
        updatedGuests.push('');
      }
      if (updatedGuests.length > numberOfGuests) {
        updatedGuests.length = numberOfGuests;
      }
      setFormData(prev => ({ ...prev, guests: updatedGuests }));
    }
  }, [lockedFields.partySize, formData.partySize]);


  // If opened with ?print=1, auto-trigger browser print once the form is loaded
  useEffect(() => {
    const shouldPrint = searchParams.get('print') === '1';
    if (!loading && !submitted && shouldPrint && !hasPrinted) {
      setHasPrinted(true);
      window.print();
    }
  }, [loading, submitted, searchParams, hasPrinted]);

  const loadForm = async () => {
    if (!id) return;
    
    try {
      const formDoc = await getDoc(doc(db, 'charterRegistrations', id));
      if (formDoc.exists()) {
        const data = formDoc.data();
        const lockedFieldsData = data.lockedFields || {};
        setLockedFields(lockedFieldsData);
        const guestData = data.guestData || {};
        setFormData(prev => ({
          ...prev,
          ...guestData,
          // Pre-fill time fields from lockedFields if not already in guestData
          charterStartTime: guestData.charterStartTime || lockedFieldsData.charterStartTime || prev.charterStartTime || '',
          charterEndTime: guestData.charterEndTime || lockedFieldsData.charterEndTime || prev.charterEndTime || '',
          // Pre-fill phone from lockedFields if not already in guestData
          phone: guestData.phone || lockedFieldsData.phone || prev.phone || '',
          // Pre-fill address from lockedFields if not already in guestData
          address: guestData.address || lockedFieldsData.address || prev.address || '',
          guests: Array.isArray(guestData.guests) ? guestData.guests : [],
        }));

        // Pre-fill customer name from locked fields if available
        if (lockedFieldsData.chartererName && !guestData.fullName) {
          setFormData(prev => ({
            ...prev,
            fullName: lockedFieldsData.chartererName
          }));
        }
      } else {
        alert('Form not found');
      }
    } catch (error) {
      console.error('Error loading form:', error);
      alert('Failed to load form');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (field: string, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      // Validate required fields
      const validateRequired = (value: any, fieldName: string): string => {
        const str = String(value || '').trim();
        if (!str || str === '') {
          return `${fieldName} is required`;
        }
        // Check for placeholder/invalid values
        const invalidValues = ['none', 'n/a', 'na', 'null', 'undefined', 'none provided'];
        if (invalidValues.includes(str.toLowerCase())) {
          return `${fieldName} cannot be "${str}". Please enter a valid value.`;
        }
        return '';
      };

      // Validate phone number format (basic check)
      const validatePhone = (phone: string, fieldName: string): string => {
        const cleaned = phone.replace(/\D/g, ''); // Remove non-digits
        if (cleaned.length < 10) {
          return `${fieldName} must be a valid phone number (at least 10 digits)`;
        }
        return '';
      };

      // Collect validation errors
      const errors: string[] = [];

      // Required field validations
      const fullName = (formData.fullName || '').trim();
      if (!fullName) {
        errors.push('Full Name is required');
      }
      
      const phone = (formData.phone || '').trim();
      const phoneError = validatePhone(phone, 'Phone');
      if (phoneError) {
        errors.push(phoneError);
      }

      const email = (formData.email || lockedFields.email || '').trim();
      const emailError = validateRequired(email, 'Email');
      if (emailError) {
        errors.push(emailError);
      }

      const experience = (formData.experience || '').trim();
      if (!experience) {
        errors.push('Sailing Experience is required');
      }

      // Emergency Contact validations
      const emgName = (formData.emgName || '').trim();
      const emgNameError = validateRequired(emgName, 'Emergency Contact Name');
      if (emgNameError) {
        errors.push(emgNameError);
      }

      const emgPhone = (formData.emgPhone || '').trim();
      const emgPhoneError = validatePhone(emgPhone, 'Emergency Contact Phone');
      if (emgPhoneError) {
        errors.push(emgPhoneError);
      }

      // Charter details validations
      if (!formData.charterStartDate && !lockedFields.charterStartDate) {
        errors.push('Charter Start Date is required');
      }
      if (!formData.charterStartTime && !lockedFields.charterStartTime) {
        errors.push('Charter Start Time is required');
      }
      if (!formData.charterEndDate && !lockedFields.charterEndDate) {
        errors.push('Charter End Date is required');
      }
      if (!formData.charterEndTime && !lockedFields.charterEndTime) {
        errors.push('Charter End Time is required');
      }
      if (!formData.charterType && !lockedFields.charterType) {
        errors.push('Charter Type is required');
      }

      // Agreements validations
      if (!formData.agreePolicies) {
        errors.push('You must agree to the Terms & Conditions');
      }
      if (!formData.agreeWaiver) {
        errors.push('You must agree to the Liability Waiver');
      }

      // If there are validation errors, show them and stop submission
      if (errors.length > 0) {
        alert('Please fix the following errors:\n\n' + errors.join('\n'));
        setSubmitting(false);
        return;
      }

      // Ensure we're saving all form data, explicitly including all fields
      // Use nullish coalescing to preserve empty strings but use defaults for undefined/null
      const dataToSave: any = {
        guestData: {
          // Lead Guest fields (using validated/trimmed values)
          fullName: fullName,
          phone: phone,
          email: email,
          address: (formData.address ?? '').trim(),
          
          // Safety & Health fields
          allergies: (formData.allergies ?? '').trim(),
          medical: (formData.medical ?? '').trim(),
          experience: experience,
          nonSlip: formData.nonSlip ?? false,
          
          // Emergency Contact fields (using validated/trimmed values)
          emgName: emgName,
          emgPhone: emgPhone,
          emgRelation: (formData.emgRelation ?? '').trim(),
          
          // Agreements & Waiver
          agreePolicies: formData.agreePolicies ?? false,
          agreeWaiver: formData.agreeWaiver ?? false,
          photoConsent: formData.photoConsent ?? false,
          signature: formData.signature ?? '',
          notes: formData.notes ?? '',
          
          // Guest roster
          guests: Array.isArray(formData.guests)
            ? formData.guests.map((g: any) => (typeof g === 'string' ? g.trim() : '')).filter(Boolean)
            : [],
          
          // Charter details (use locked fields as fallback)
          charterType: formData.charterType ?? lockedFields.charterType ?? '',
          charterStartDate: formData.charterStartDate ?? lockedFields.charterStartDate ?? '',
          charterStartTime: formData.charterStartTime ?? lockedFields.charterStartTime ?? '',
          charterEndDate: formData.charterEndDate ?? lockedFields.charterEndDate ?? '',
          charterEndTime: formData.charterEndTime ?? lockedFields.charterEndTime ?? '',
          location: formData.location ?? lockedFields.location ?? '',
          partySize: formData.partySize ?? lockedFields.partySize ?? 1
        },
        status: 'completed',
        updatedAt: serverTimestamp()
      };

      console.log('Saving guest data:', dataToSave.guestData); // Debug log
      console.log('Form data state:', formData); // Debug log to see what's in formData

      await setDoc(doc(db, 'charterRegistrations', id!), dataToSave, { merge: true });

      console.log('Form submitted successfully!'); // Debug log
      setSubmitted(true);
    } catch (error) {
      console.error('Error submitting form:', error);
      alert('Failed to submit form. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="loading">Loading form...</div>;
  }

  if (submitted) {
    return (
      <div className="charter-guest-form">
        <div className="success-message">
          <h2>Thank You!</h2>
          <p>Your charter registration form has been submitted successfully.</p>
          <p>We'll be in touch soon to confirm your booking.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="charter-guest-form">
      <div className="form-header">
        <h1>Charter Guest Registration</h1>
        <p className="form-description">
          Please complete the form below. Some fields have been pre-filled by the captain and cannot be changed.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="guest-form">
        {/* Charter Details */}
        <fieldset className="form-section">
          <legend>Charter Details</legend>
          <div className="form-grid">
            <div className="form-group">
              <label>Charter Start Date *</label>
              <input
                type="date"
                value={lockedFields.charterStartDate || formData.charterStartDate || ''}
                onChange={(e) => handleChange('charterStartDate', e.target.value)}
                disabled={!!lockedFields.charterStartDate}
                required
              />
            </div>
            <div className="form-group">
              <label>Charter Start Time *</label>
              <input
                type="time"
                value={lockedFields.charterStartTime || formData.charterStartTime || ''}
                onChange={(e) => handleChange('charterStartTime', e.target.value)}
                disabled={!!lockedFields.charterStartTime}
                required
              />
            </div>
            <div className="form-group">
              <label>Charter End Date *</label>
              <input
                type="date"
                value={lockedFields.charterEndDate || formData.charterEndDate || ''}
                onChange={(e) => handleChange('charterEndDate', e.target.value)}
                disabled={!!lockedFields.charterEndDate}
                required
              />
            </div>
            <div className="form-group">
              <label>Charter End Time *</label>
              <input
                type="time"
                value={lockedFields.charterEndTime || formData.charterEndTime || ''}
                onChange={(e) => handleChange('charterEndTime', e.target.value)}
                disabled={!!lockedFields.charterEndTime}
                required
              />
            </div>
            <div className="form-group">
              <label>Charter Type *</label>
              <select
                value={lockedFields.charterType || formData.charterType || ''}
                onChange={(e) => handleChange('charterType', e.target.value)}
                disabled={!!lockedFields.charterType}
                required
              >
                <option value="">Select...</option>
                <option>Sunset Sail</option>
                <option>Half-Day</option>
                <option>Full-Day</option>
                <option>Private Lesson / Coaching</option>
                <option>Special Event</option>
                <option>Custom</option>
              </select>
            </div>
            <div className="form-group">
              <label>Number of Guests *</label>
              <input
                type="number"
                value={lockedFields.partySize || formData.partySize || ''}
                onChange={(e) => handleChange('partySize', parseInt(e.target.value) || 1)}
                disabled={!!lockedFields.partySize}
                min="1"
                max="14"
                required
              />
            </div>
            <div className="form-group full-width">
              <label>Location *</label>
              <input
                type="text"
                value={lockedFields.location || formData.location || ''}
                disabled={!!lockedFields.location}
                required
              />
            </div>
          </div>
        </fieldset>

        {/* Lead Guest */}
        <fieldset className="form-section">
          <legend>Lead Guest (Primary Contact)</legend>
          <div className="form-grid">
            <div className="form-group">
              <label>Full Name *</label>
              <input
                type="text"
                value={formData.fullName || ''}
                onChange={(e) => handleChange('fullName', e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label>Email *</label>
              <input
                type="email"
                value={lockedFields.email || formData.email || ''}
                onChange={(e) => handleChange('email', e.target.value)}
                disabled={!!lockedFields.email}
                required
              />
            </div>
            <div className="form-group">
              <label>Phone *</label>
              <input
                type="tel"
                value={lockedFields.phone || formData.phone || ''}
                onChange={(e) => handleChange('phone', e.target.value)}
                disabled={!!lockedFields.phone}
                required
              />
            </div>
            <div className="form-group full-width">
              <label>Mailing Address</label>
              <input
                type="text"
                value={formData.address || lockedFields.address || ''}
                onChange={(e) => handleChange('address', e.target.value)}
                placeholder="Enter your mailing address"
                autoComplete="off"
              />
            </div>
          </div>
        </fieldset>

        {/* Charter Agreement - Show Locked Fields */}
        {Object.keys(lockedFields).length > 0 && (
          <fieldset className="form-section locked-section">
            <legend>Charter Agreement (Pre-filled by Captain)</legend>
            <div className="locked-notice">
              The following information has been pre-filled by the captain and cannot be changed.
            </div>
            <div className="form-grid">
              {lockedFields.agreementDateText && (
                <div className="form-group">
                  <label>Agreement Date</label>
                  <input type="date" value={lockedFields.agreementDateText} disabled />
                </div>
              )}
              {lockedFields.companyName && (
                <div className="form-group">
                  <label>Company</label>
                  <input type="text" value={lockedFields.companyName} disabled />
                </div>
              )}
              {lockedFields.yachtModel && (
                <div className="form-group">
                  <label>Yacht Model</label>
                  <input type="text" value={lockedFields.yachtModel} disabled />
                </div>
              )}
              {lockedFields.yachtName && (
                <div className="form-group">
                  <label>Yacht Name</label>
                  <input type="text" value={lockedFields.yachtName} disabled />
                </div>
              )}
              {lockedFields.charterFee && (
                <div className="form-group">
                  <label>Charter Fee</label>
                  <input type="number" step="0.01" value={lockedFields.charterFee} disabled />
                </div>
              )}
              {lockedFields.visarDonation !== undefined && lockedFields.visarDonation !== 0 && (
                <div className="form-group">
                  <label>Starlink High-Speed Internet Access</label>
                  <input type="number" step="0.01" value={lockedFields.visarDonation} disabled />
                </div>
              )}
              {lockedFields.hotel !== undefined && lockedFields.hotel !== 0 && (
                <div className="form-group">
                  <label>Stand Up Paddle Boards</label>
                  <input type="number" step="0.01" value={lockedFields.hotel} disabled />
                </div>
              )}
              {lockedFields.instructorFee !== undefined && lockedFields.instructorFee !== 0 && (
                <div className="form-group">
                  <label>ASA Certification Classes</label>
                  <input type="number" step="0.01" value={lockedFields.instructorFee} disabled />
                </div>
              )}
              {lockedFields.otherAdditions !== undefined && (
                <div className="form-group">
                  <label>Other Additions</label>
                  <input type="number" step="0.01" value={lockedFields.otherAdditions} disabled />
                </div>
              )}
              {lockedFields.totalAmount && (
                <div className="form-group">
                  <label><strong>Total Amount</strong></label>
                  <input type="number" step="0.01" value={lockedFields.totalAmount} disabled className="total-amount" />
                </div>
              )}
              {lockedFields.depositDue && (
                <div className="form-group">
                  <label><strong>Deposit Due</strong></label>
                  <input type="number" step="0.01" value={lockedFields.depositDue} disabled className="deposit-amount" />
                </div>
              )}
            </div>
          </fieldset>
        )}

        {/* Guest Roster */}
        <fieldset className="form-section">
          <legend>Guest Roster</legend>
          <p className="form-description">
            List additional guests (names only). Add age if any guest is a minor.
          </p>
          <div className="form-grid">
            {(() => {
              // Get party size from formData or lockedFields, default to 1
              const partySize = lockedFields.partySize || formData.partySize || 1;
              // Number of additional guests (partySize - 1 for lead guest)
              const numberOfGuests = Math.max(0, partySize - 1);
              
              // Get current guests array, ensuring it's properly sized
              const currentGuests = Array.isArray(formData.guests) ? formData.guests : [];
              const guestsArray = currentGuests.length >= numberOfGuests 
                ? currentGuests.slice(0, numberOfGuests)
                : [...currentGuests, ...Array(numberOfGuests - currentGuests.length).fill('')];
              
              return guestsArray.map((guest, index) => (
                <div key={index} className="form-group">
                  <label>Guest {index + 1}</label>
              <input
                type="text"
                    value={guest || ''}
                onChange={(e) => {
                      const updatedGuests = [...guestsArray];
                      updatedGuests[index] = e.target.value;
                      handleChange('guests', updatedGuests);
                    }}
                    placeholder={`Guest ${index + 1} — Full name (Age)`}
              />
            </div>
              ));
            })()}
          </div>
        </fieldset>

        {/* Safety & Health */}
        <fieldset className="form-section">
          <legend>Safety & Health</legend>
          <div className="form-grid">
            <div className="form-group full-width">
              <label>Dietary Restrictions / Allergies</label>
              <textarea
                value={formData.allergies || ''}
                onChange={(e) => handleChange('allergies', e.target.value)}
                rows={3}
              />
            </div>
            <div className="form-group full-width">
              <label>Relevant Medical Notes</label>
              <textarea
                value={formData.medical || ''}
                onChange={(e) => handleChange('medical', e.target.value)}
                rows={3}
              />
            </div>
            <div className="form-group">
              <label>Sailing Experience *</label>
              <select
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
              <label>Name *</label>
              <input
                type="text"
                value={formData.emgName || ''}
                onChange={(e) => handleChange('emgName', e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label>Phone *</label>
              <input
                type="tel"
                value={formData.emgPhone || ''}
                onChange={(e) => handleChange('emgPhone', e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label>Relationship</label>
              <input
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
              value={formData.notes || ''}
              onChange={(e) => handleChange('notes', e.target.value)}
              rows={4}
              placeholder="Birthday, proposal, special requests, etc."
            />
          </div>
        </fieldset>

        <div className="form-actions">
          <button type="submit" className="btn-submit" disabled={submitting}>
            {submitting ? 'Submitting...' : 'Submit Registration'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default CharterGuestForm;

