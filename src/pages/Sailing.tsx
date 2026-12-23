import { Link } from 'react-router-dom';
import { LuArrowRight, LuArrowUpRight, LuCompass, LuSailboat, LuShipWheel } from 'react-icons/lu';
import { TopicHero } from '../components/TopicPage';
import './Sailing.css';

const options = [
  {
    name: 'Charters', path: '/charters', photo: '/harbor.jpg', Icon: LuSailboat,
    text: 'Spend six nights aboard a yacht in the Great Lakes, Caribbean, Sea of Cortez or Mediterranean.',
  },
  {
    name: 'Lessons', path: '/lessons', photo: '/sailing-crew.jpg', Icon: LuShipWheel,
    text: 'Learn the basics or practice docking, navigation and cruising with an ASA-certified instructor.',
  },
  {
    name: 'Boat deliveries', path: '/deliveries', photo: '/delivery.jpg', Icon: LuCompass,
    text: 'Arrange an insured delivery for your sailboat or powerboat, from a recent purchase to a change of home port.',
  },
];

const Sailing = () => (
  <div className="page-container topic-page sailing-page">
    <TopicHero
      image="/sailing.jpg"
      title={<>Let’s go <em>sailing.</em></>}
      intro="Join me for a charter, take the helm in a sailing lesson or get help moving your boat to a new port."
      explore={{ href: '#options', label: 'Ways to sail' }}
      contact={{ href: '/connect', label: 'Get in touch' }}
    />
    <div className="topic-body">
      <section id="options" aria-labelledby="options-title">
        <h2 id="options-title">Plan your <em>time on the water</em></h2>
        <div className="sailing-options">
          {options.map(({ name, photo, text, path, Icon }) => (
            <Link className="topic" key={path} to={path}>
              <img src={photo} alt="" loading="lazy" />
              <span className="topic-icon"><Icon aria-hidden="true" /></span>
              <h3>{name} <LuArrowUpRight aria-hidden="true" /></h3>
              <p>{text}</p>
            </Link>
          ))}
        </div>
      </section>
      <section className="topic-banner" aria-labelledby="stories-title">
        <div>
          <h2 id="stories-title">Stories <em>from the helm</em></h2>
          <p>Sailing keeps me on an even keel. I write about the patience it takes to wait for the wind, change course and trust the people around you.</p>
        </div>
        <div className="hero-actions">
          <Link to="/blog">Read my stories <LuArrowRight aria-hidden="true" /></Link>
        </div>
      </section>
    </div>
  </div>
);

export default Sailing;
