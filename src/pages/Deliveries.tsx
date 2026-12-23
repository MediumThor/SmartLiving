import { LuCalendarDays, LuMapPin, LuShipWheel } from 'react-icons/lu';
import { TopicHero } from '../components/TopicPage';
import ContactForm from '../components/ContactForm';
import './Sailing.css';

const Deliveries = () => (
  <div className="page-container topic-page deliveries-page">
    <TopicHero
      image="/at-the-helm.jpg"
      title={<>Boat deliveries <em>port to port.</em></>}
      intro="I deliver sailboats and powerboats after a purchase, ahead of a charter or when you’re moving to a new home port."
      explore={{ href: '#delivery', label: 'Plan a delivery' }}
      contact={{ href: '/about', label: 'Meet Brian' }}
    />
    <div className="topic-body">
      <section id="delivery" className="delivery-request" aria-labelledby="delivery-title">
        <div>
          <h2 id="delivery-title">Tell me about <em>your trip</em></h2>
          <p>I’ll review the route and check my availability before we settle on dates and a price.</p>
          <dl>
            <div>
              <dt><LuShipWheel aria-hidden="true" />Your boat</dt>
              <dd>What’s the make, model and length? Mention any equipment that needs attention.</dd>
            </div>
            <div>
              <dt><LuMapPin aria-hidden="true" />Pickup and destination</dt>
              <dd>Where is the boat docked now, and which port or marina should it go to?</dd>
            </div>
            <div>
              <dt><LuCalendarDays aria-hidden="true" />Delivery window</dt>
              <dd>When will the boat be ready, and is there a date it needs to arrive by?</dd>
            </div>
          </dl>
        </div>
        <ContactForm subject="Boat Deliveries" />
      </section>
    </div>
  </div>
);

export default Deliveries;

