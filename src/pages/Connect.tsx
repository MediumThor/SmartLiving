import { useLayoutEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { LuMail, LuX } from 'react-icons/lu';
import ContactForm from '../components/ContactForm';
import './Connect.css';

const ConnectModal = ({ onClose }: { onClose: () => void }) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const [params] = useSearchParams();
  const topic = params.get('topic');
  const subject = topic === 'survey' ? 'Request Survey'
    : topic === 'lessons' ? 'Sailing Lessons'
    : topic === 'leadership' ? 'Leadership & Coaching'
    : topic === 'wellness' ? 'Wellness & Smart Living' : 'General Question';

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog ref={dialog} className="connect-modal" aria-labelledby="connect-title"
      onCancel={onClose}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          onClose();
        }
      }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="connect-panel">
        <header>
          <h2 id="connect-title">Let’s <em>connect</em></h2>
          <button type="button" onClick={onClose} aria-label="Close">
            <LuX aria-hidden="true" />
          </button>
        </header>
        <ContactForm key={subject} subject={subject}>
          <a className="connect-email" href="mailto:healthywealthyandwise@briankendzor.com">
            <LuMail aria-hidden="true" /> Email me directly
          </a>
        </ContactForm>
      </div>
    </dialog>
  );
};

export default ConnectModal;

