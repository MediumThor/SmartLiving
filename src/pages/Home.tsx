import { Link } from 'react-router-dom';
import { LuArrowDown, LuArrowRight, LuArrowUpRight, LuLeaf, LuSailboat, LuUsers } from 'react-icons/lu';
import ImageSlideshow from '../components/ImageSlideshow';
import './Home.css';

const topics = [
  { to: '/sailing', name: 'Sailing', photo: '/sailing.jpg', Icon: LuSailboat,
    description: 'Set sail on a charter, learn at the helm, or plan a boat delivery.' },
  { to: '/leadership', name: 'Leadership', photo: '/leadership.jpg', Icon: LuUsers,
    description: 'Build trust and communicate clearly with individual and team coaching.' },
  { to: '/wellness', name: 'Wellness', photo: '/welcome.avif', Icon: LuLeaf,
    description: 'Explore everyday choices for your health, your family, and your home.' },
];

const Home = () => (
  <div className="home-page">
    <section className="home-hero">
      <ImageSlideshow home />
      <div className="hero-copy">
        <div className="hero-byline">
          <svg width="42" height="16" viewBox="0 0 42 16" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <path d="M1 6 Q6 1 11 6 T21 6 T31 6 T41 6 M1 12 Q6 7 11 12 T21 12 T31 12 T41 12" />
          </svg>
          With Brian Kendzor
        </div>
        <h1>Intentional living<br /><em>on and off the water.</em></h1>
        <p>Explore sailing charters, leadership coaching, and everyday ways to care for your health.</p>
        <div className="hero-actions">
          <Link to="/charters">Explore charters <LuArrowRight aria-hidden="true" /></Link>
          <Link to="/about">Meet Brian</Link>
        </div>
      </div>
      <Link className="explore-link" to="#explore" aria-label="Scroll to explore">
        <span><LuArrowDown aria-hidden="true" /></span> Scroll to explore
      </Link>
    </section>
    <section className="topic-grid" id="explore" aria-label="Explore Smart Living">
      {topics.map(({ to, name, photo, Icon, description }) => (
        <Link key={to} to={to} className="topic">
          <img src={photo} alt="" />
          <span className="topic-icon"><Icon aria-hidden="true" /></span>
          <h2>{name} <LuArrowUpRight aria-hidden="true" /></h2>
          <p>{description}</p>
        </Link>
      ))}
    </section>
  </div>
);

export default Home;
