import { useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { collection, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../config/firebase';
import './LessonInquiryModal.css';

interface LessonInquiryModalProps {
  onClose: () => void;
  lessonType: string;
}

interface FormData {
  name: string;
  email: string;
  phone: string;
  message: string;
}

const LessonInquiryModal = ({ onClose, lessonType }: LessonInquiryModalProps) => {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  const [formData, setFormData] = useState<FormData>({
    name: '',
    email: '',
    phone: '',
    message: '',
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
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
      await addDoc(collection(db, 'lessonInquiries'), {
        name: formData.name.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        lessonType: lessonType,
        message: formData.message.trim(),
        status: 'new',
        createdAt: serverTimestamp(),
      });

      setSubmitStatus('success');
    } catch (error) {
      console.error('Error submitting lesson inquiry:', error);
      setSubmitStatus('error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <dialog className="lesson-modal" ref={dialog} aria-labelledby="lesson-title" onCancel={onClose}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
        <div className="lesson-modal-header">
          <h2 id="lesson-title">{lessonType}</h2>
          <button className="lesson-modal-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        <div className="lesson-modal-body">
          {submitStatus === 'success' ? (
            <div className="form-message success" role="status">
              Thanks for your inquiry! I’ll get back to you soon.
            </div>
          ) : (
          <form onSubmit={handleSubmit} className="lesson-inquiry-form public-form">
            <div className="form-group full-row">
              <label htmlFor="name">Name *</label>
              <input
                type="text"
                id="name"
                name="name"
                value={formData.name}
                onChange={handleChange}
                required
                placeholder="Your name"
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
                placeholder="your.email@example.com"
              />
            </div>

            <div className="form-group">
              <label htmlFor="phone">Phone</label>
              <input
                type="tel"
                id="phone"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                placeholder="Optional"
              />
            </div>

            <div className="form-group full-row">
              <label htmlFor="message">Message *</label>
              <textarea
                id="message"
                name="message"
                value={formData.message}
                onChange={handleChange}
                required
                rows={4}
                placeholder="Tell me about your sailing experience and what you'd like to learn..."
              />
            </div>

            {submitStatus === 'error' && (
              <div className="form-message error" role="alert">
                There was an error submitting your form. Please try again.
              </div>
            )}

            <div className="lesson-modal-actions full-row">
              <button type="button" onClick={onClose} className="action cancel">
                Cancel
              </button>
              <button type="submit" className="action" disabled={isSubmitting}>
                {isSubmitting ? 'Submitting...' : 'Submit Inquiry'}
              </button>
            </div>
          </form>
          )}
        </div>
    </dialog>
  );
};

export default LessonInquiryModal;

