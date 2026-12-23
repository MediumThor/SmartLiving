import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LuArrowRight, LuBedDouble, LuCompass, LuPlus, LuUtensils, LuWaves } from 'react-icons/lu';
import { TopicHero } from '../components/TopicPage';
import ImageSlideshow from '../components/ImageSlideshow';
import CharterInquiryForm from '../components/CharterInquiryForm';
import { checkInNote } from '../charter';
import './Charters.css';

const itinerary = [
  {
    title: 'Marina Cay',
    image: '/marina-cay.jpg',
    description: 'Practice tacking, sail trim and crew-overboard drills, then try maneuvering under power and navigating by sight. We’ll anchor off the east end of Tortola, where you can snorkel the reef at Marina Cay.',
  },
  {
    title: 'North Sound, Virgin Gorda',
    image: '/north-sound.jpg',
    description: 'Sail up to Leverick Bay in the North Sound of Virgin Gorda. Head ashore for water sports or a walk through the resort, then settle in aboard the yacht to watch the sun go down.',
  },
  {
    title: 'Anegada',
    image: '/anegada.jpg',
    description: 'Put your navigation skills to work on the approach to this low, reef-ringed island. Snorkel the reef, walk the white sand or find a hammock under the sea grape trees before dinner on the beach.',
  },
  {
    title: 'Cane Garden Bay',
    image: '/cane-garden-bay.jpg',
    description: 'A long broad reach brings us back to Tortola and into Cane Garden Bay. We’ll anchor off a palm-lined beach with time to swim and explore the little community ashore.',
  },
  {
    title: 'Norman Island',
    image: '/norman-island.jpg',
    description: 'Spend the day snorkeling around Norman Island. Afterward, head over to the floating bar, the Willie T, or stay aboard and enjoy a quiet evening in the sheltered harbor.',
  },
];

const aboard = [
  { Icon: LuBedDouble, title: 'Your cabin', text: 'Spend six nights aboard a performance sailing yacht in a queen cabin with storage, a private bathroom and a shower.' },
  { Icon: LuCompass, title: 'Your crew', text: 'Sail with a USCG captain and ASA-certified instructors. Optional coaching in sail trim, steering and navigation is included.' },
  { Icon: LuUtensils, title: 'Meals on board', text: 'Breakfast, lunch and drinking water are included. Dinners ashore, drinks and nightlife are at your own expense.' },
  { Icon: LuWaves, title: 'At anchor', text: 'Snorkel gear, stand-up paddleboards, shallow-dive scuba equipment and Starlink internet are available.' },
];

const questions = [
  {
    title: 'When are payments due?',
    answer: 'A 50% deposit is due when you book. The remaining balance is due 60 days before departure.',
  },
  {
    title: 'What’s the cancellation policy?',
    answer: (
      <ul>
        <li><strong>60 or more days before departure:</strong> Give written notice to cancel or reschedule. All payments are refunded minus 50% of the initial deposit.</li>
        <li><strong>30–60 days before departure:</strong> All payments are refunded minus the full deposit.</li>
        <li><strong>Within the final 30 days:</strong> Bookings are non-cancellable and non-refundable.</li>
      </ul>
    ),
  },
  {
    title: 'How many guests can come aboard?',
    answer: 'Our catamarans have three or four cabins. One is reserved for the crew, leaving room for four to six guests at double occupancy.',
  },
  {
    title: 'Can I book on my own?',
    answer: 'Yes. You can share a cabin with another solo guest or pay a supplement of about 70% of the double-occupancy fee for your own cabin. Please contact me before booking solo.',
  },
  {
    title: 'Do I have to help sail the boat?',
    answer: 'Only if you’re taking a class during the charter. Sailing is an active experience, but we accommodate all fitness levels. You’re welcome to learn alongside the crew or just enjoy the ride.',
  },
  {
    title: 'Which meals are included?',
    answer: 'We provide breakfast, lunch and drinking water on board. Plan to cover your own dinners, drinks and nights out.',
  },
];

function SampleItinerary() {
  const [day, setDay] = useState(0);
  const stop = itinerary[day];
  return (
    <section id="itinerary" className="charter-route" aria-labelledby="itinerary-title">
      <div>
        <h2 id="itinerary-title">Sample <em>itinerary</em></h2>
        <p>Explore five stops in the British Virgin Islands. The route can change with the weather, local conditions and your group’s preferences.</p>
        <div className="charter-stops" role="group" aria-label="Choose a day">
          {itinerary.map(({ title }, index) => (
            <button key={title} type="button" aria-pressed={day === index} aria-controls="charter-stop"
              aria-label={`Day ${index + 1}: ${title}`} onClick={() => setDay(index)}>
              <span>Day {index + 1}</span>
              <span>{title}</span>
              <LuArrowRight aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
      <article id="charter-stop" aria-live="polite" aria-atomic="true">
        <img key={stop.image} src={stop.image} loading="lazy" alt=""
          onError={event => { event.currentTarget.hidden = true; }} />
        <div>
          <h3>{stop.title}</h3>
          <p>{stop.description}</p>
        </div>
      </article>
    </section>
  );
}

export default function Charters() {
  return (
    <div className="page-container topic-page charters-page">
      <TopicHero
        image="/harbor.jpg"
        title={<>Sailing charters <em>at your pace.</em></>}
        intro="Take the helm or relax on deck. Join me for six days on the water, whether it’s your first sail or your fiftieth."
        explore={{ href: '#on-board', label: 'Trip details' }}
        contact={{ href: '#charter-inquiry', label: 'Ask about dates' }}
      />

      <div className="topic-body">
        <section className="charter-overview" id="on-board" aria-labelledby="aboard-title">
          <ImageSlideshow />
          <div>
            <h2 id="aboard-title">Life <em>aboard</em></h2>
            <p>Choose the Great Lakes, the Caribbean, the Sea of Cortez or the Mediterranean. No sailing experience is required.</p>
            <p className="charter-price">
              From <strong>$2,400 USD</strong> per person<br />
              Six days and six nights, based on double occupancy.
            </p>
            <div className="topic-links">
              <Link to="#itinerary">See the itinerary <LuArrowRight aria-hidden="true" /></Link>
              <Link to="#charter-inquiry">Check availability <LuArrowRight aria-hidden="true" /></Link>
            </div>
          </div>
          <div className="charter-inclusions">
            {aboard.map(({ Icon, title, text }) => (
              <div key={title}>
                <h3><Icon aria-hidden="true" /> {title}</h3>
                <p>{text}</p>
              </div>
            ))}
          </div>
        </section>

        <SampleItinerary />

        <section className="topic-guide charter-faq" aria-labelledby="charter-faq-title">
          <div>
            <h2 id="charter-faq-title">Before <em>you sail</em></h2>
            <p>{checkInNote}</p>
            <div className="topic-links">
              <Link to="/about">Meet Brian <LuArrowRight aria-hidden="true" /></Link>
              <Link to="/lessons">Sailing lessons <LuArrowRight aria-hidden="true" /></Link>
            </div>
          </div>
          <div className="topic-details">
            {questions.map(({ title, answer }, index) => (
              <details key={title} open={index === 0}>
                <summary>{title} <LuPlus aria-hidden="true" /></summary>
                {typeof answer === 'string' ? <p>{answer}</p> : answer}
              </details>
            ))}
          </div>
        </section>

        <section id="charter-inquiry" aria-labelledby="charter-inquiry-title">
          <div className="charter-inquiry-copy">
            <h2 id="charter-inquiry-title">Plan <em>your charter</em></h2>
            <p>Tell me when you’d like to sail and who’s coming along. I’ll get back to you about availability and pricing.</p>
          </div>
          <CharterInquiryForm />
        </section>
      </div>
    </div>
  );
}
