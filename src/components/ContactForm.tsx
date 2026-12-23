import { useId, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { db } from '../config/firebase';
import './ContactForm.css';

const empty = {
  name: '', email: '', phone: '', message: '', vessel: '', pickup: '', destination: '', startDate: '', endDate: '',
};

const ContactForm = ({ subject = 'General Question', children }: { subject?: string; children?: ReactNode }) => {
  const id = useId();
  const [formData, setFormData] = useState({ ...empty, subject });
  const delivery = formData.subject === 'Boat Deliveries';
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setSubmitStatus('idle');
    e.target.setCustomValidity(e.target.required && value && !value.trim() ? 'Please enter more than spaces.' : '');
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitStatus('idle');

    try {
      if (delivery) {
        await httpsCallable(getFunctions(), 'submitDeliveryInquiry')(formData);
      } else {
        await addDoc(collection(db, 'contactMessages'), {
          name: formData.name.trim(),
          email: formData.email.trim(),
          phone: formData.phone.trim(),
          subject: formData.subject,
          message: formData.message.trim(),
          status: 'new',
          createdAt: serverTimestamp(),
        });
      }

      setSubmitStatus('success');
      setFormData({ ...empty, subject: delivery ? formData.subject : subject });
    } catch (error) {
      console.error('Error submitting form:', error);
      setSubmitStatus('error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="contact-form-container">
      <p className="form-description">
        {delivery ? 'Request a delivery quote. Leave dates blank if you’re flexible.'
          : 'Send me a message and I’ll get back to you as soon as I can.'}
      </p>
      
      <form onSubmit={handleSubmit} className="contact-form public-form">
        <div className="form-group">
          <label htmlFor={`${id}-name`}>Name *</label>
          <input
            type="text"
            id={`${id}-name`}
            name="name"
            maxLength={200}
            value={formData.name}
            onChange={handleChange}
            required
            placeholder="Your name"
          />
        </div>

        <div className="form-group">
          <label htmlFor={`${id}-email`}>Email *</label>
          <input
            type="email"
            id={`${id}-email`}
            name="email"
            maxLength={254}
            pattern="[^@\s,;<>]+@[^@\s,;<>]+\.[^@\s,;<>]+"
            value={formData.email}
            onChange={handleChange}
            required
            placeholder="your.email@example.com"
          />
        </div>

        <div className="form-group">
          <label htmlFor={`${id}-phone`}>Phone</label>
          <input
            type="tel"
            id={`${id}-phone`}
            name="phone"
            maxLength={60}
            value={formData.phone}
            onChange={handleChange}
            placeholder="Optional"
          />
        </div>

        {subject !== 'Boat Deliveries' && <div className="form-group">
          <label htmlFor={`${id}-subject`}>Subject *</label>
          <select
            id={`${id}-subject`}
            name="subject"
            value={formData.subject}
            onChange={handleChange}
            required
          >
            <option value="General Question">General Question</option>
            <option value="Sailing Charter Inquiry">Sailing Charter Inquiry</option>
            <option value="Sailing Lessons">Sailing Lessons</option>
            <option value="Boat Deliveries">Boat Deliveries</option>
            <option value="Request Survey">Request Wellness Survey</option>
            <option value="Leadership & Coaching">Leadership & Coaching</option>
            <option value="Wellness & Smart Living">Wellness & Smart Living</option>
            <option value="Speaking / Workshops">Speaking / Workshops</option>
            <option value="Other">Other</option>
          </select>
        </div>}

        {delivery && <>
          <div className={`form-group${subject === 'Boat Deliveries' ? '' : ' full-row'}`}>
            <label htmlFor={`${id}-vessel`}>Boat *</label>
            <input id={`${id}-vessel`} name="vessel" required maxLength={200} placeholder="Make, model, length"
              value={formData.vessel} onChange={handleChange} />
          </div>
          <div className="form-group">
            <label htmlFor={`${id}-pickup`}>Pickup port *</label>
            <input id={`${id}-pickup`} name="pickup" required maxLength={200} placeholder="Port or marina"
              value={formData.pickup} onChange={handleChange} />
          </div>
          <div className="form-group">
            <label htmlFor={`${id}-destination`}>Destination *</label>
            <input id={`${id}-destination`} name="destination" required maxLength={200} placeholder="Port or marina"
              value={formData.destination} onChange={handleChange} />
          </div>
          <div className="form-group">
            <label htmlFor={`${id}-start`}>Ready for pickup</label>
            <input type="date" id={`${id}-start`} name="startDate" value={formData.startDate} onChange={handleChange} />
          </div>
          <div className="form-group">
            <label htmlFor={`${id}-end`}>Arrive by</label>
            <input type="date" id={`${id}-end`} name="endDate" min={formData.startDate}
              value={formData.endDate} onChange={handleChange} />
          </div>
        </>}

        <div className="form-group full-row">
          <label htmlFor={`${id}-message`}>{delivery ? 'Additional details' : 'Message *'}</label>
          <textarea
            id={`${id}-message`}
            name="message"
            value={formData.message}
            onChange={handleChange}
            required={!delivery}
            maxLength={delivery ? 6000 : 8000}
            rows={delivery ? 3 : 5}
            placeholder={delivery ? 'Boat condition, equipment or timing preferences' : 'Your message...'}
          />
        </div>

        {submitStatus === 'success' && (
          <div role="status" className="form-message success">
            {delivery ? 'Inquiry sent. I’ll follow up about availability and pricing. Your dates aren’t booked yet.'
              : "Thanks for submitting! I'll get back to you soon."}
          </div>
        )}

        {submitStatus === 'error' && (
          <div role="alert" className="form-message error">
            Your message didn’t go through. Try again or <a href="mailto:healthywealthyandwise@briankendzor.com">email me directly</a>.
          </div>
        )}

        <div className="contact-actions full-row">
          <button type="submit" className="action" disabled={isSubmitting}>
            {isSubmitting ? 'Sending…' : delivery ? 'Request a delivery quote' : 'Send message'}
          </button>
          {children}
        </div>
      </form>
    </div>
  );
};

export default ContactForm;

