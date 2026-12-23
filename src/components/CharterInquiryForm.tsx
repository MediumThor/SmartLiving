import { useState } from 'react';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../config/firebase';
import { charterTypes, checkInNote } from '../charter';
import './CharterInquiryForm.css';

const CharterInquiryForm = () => {
  const today = new Date();
  const localDate = new Date(today.getTime() - today.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    charterType: '',
    charterDate: '',
    partySize: '1',
    message: ''
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [failed, setFailed] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    e.target.setCustomValidity(e.target.required && value && !value.trim() ? 'Please enter more than spaces.' : '');
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFailed(false);

    try {
      const inquiryData = {
        name: formData.name.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        charterType: formData.charterType,
        charterDate: formData.charterDate,
        partySize: Number(formData.partySize),
        message: formData.message.trim(),
        status: 'new',
        createdAt: serverTimestamp()
      };

      await addDoc(collection(db, 'charterInquiries'), inquiryData);

      setSubmitted(true);
      setFormData({
        name: '',
        email: '',
        phone: '',
        charterType: '',
        charterDate: '',
        partySize: '1',
        message: ''
      });
    } catch {
      setFailed(true);
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="inquiry-success" role="status">
        <h3>Thank You!</h3>
        <p>Your charter inquiry has been submitted successfully. We'll get back to you soon!</p>
        <button onClick={() => setSubmitted(false)} className="action">
          Submit Another Inquiry
        </button>
      </div>
    );
  }

  return (
    <form className="charter-inquiry-form public-form" onSubmit={handleSubmit}>

      <div className="form-group">
        <label htmlFor="name">Full Name *</label>
        <input
          type="text"
          id="name"
          name="name"
          value={formData.name}
          onChange={handleChange}
          required
        />
      </div>

      <div className="form-group">
        <label htmlFor="email">Email *</label>
        <input
          type="email"
          id="email"
          name="email"
          value={formData.email}
          onChange={handleChange}
          required
        />
      </div>

      <div className="form-group">
        <label htmlFor="phone">Phone *</label>
        <input
          type="tel"
          id="phone"
          name="phone"
          value={formData.phone}
          onChange={handleChange}
          placeholder="+1 555 555 5555"
          required
        />
      </div>

      <div className="form-group">
        <label htmlFor="charterType">Charter type</label>
        <select id="charterType" name="charterType" value={formData.charterType} onChange={handleChange}>
          <option value="">Not sure yet</option>
          {charterTypes.map(type => <option key={type}>{type}</option>)}
        </select>
        {formData.charterType === 'Six-Day' && <p>{checkInNote}</p>}
      </div>

      <div className="charter-row">
        <div className="form-group">
          <label htmlFor="charterDate">Preferred Charter Date *</label>
          <input
            type="date"
            min={localDate}
            id="charterDate"
            name="charterDate"
            value={formData.charterDate}
            onChange={handleChange}
            required
          />
        </div>

        <div className="form-group">
          <label htmlFor="partySize">Number of Guests *</label>
          <input
            type="number"
            id="partySize"
            name="partySize"
            value={formData.partySize}
            onChange={handleChange}
            min="1"
            max="14"
            required
          />
        </div>
      </div>

      <div className="form-group">
        <label htmlFor="message">Message / Special Requests</label>
        <textarea
          id="message"
          name="message"
          value={formData.message}
          onChange={handleChange}
          rows={4}
          placeholder="Tell us about your group, any special occasions, or questions you have..."
        />
      </div>

      {failed && (
        <div role="alert" className="form-message error">
          We couldn’t send your inquiry. Please try again or <a href="mailto:healthywealthyandwise@briankendzor.com">email Brian</a>.
        </div>
      )}
      <button type="submit" className="action" disabled={submitting}>
        {submitting ? 'Submitting...' : 'Submit Inquiry'}
      </button>
    </form>
  );
};

export default CharterInquiryForm;

