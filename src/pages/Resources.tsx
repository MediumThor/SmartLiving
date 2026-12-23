import { Link } from 'react-router-dom';
import { LuArrowRight, LuArrowUpRight } from 'react-icons/lu';
import { TopicHero } from '../components/TopicPage';
import './Resources.css';

const groups = [
  {
    title: 'Sailing', image: '/sailing.jpg',
    links: [
      ['Compare sailing courses', '/lessons#courses'],
      ['See a charter itinerary', '/charters#itinerary'],
      ['Plan a boat delivery', '/deliveries#delivery'],
    ],
  },
  {
    title: 'Leadership', image: '/team-session.jpg',
    links: [
      ['Compare coaching options', '/leadership#coaching'],
      ['Try a team exercise', '/leadership#skills-title'],
      ['Ask about coaching', '/connect?topic=leadership'],
    ],
  },
  {
    title: 'Everyday wellness', image: '/wellness.jpg',
    links: [
      ['Browse product aisles', '/wellness#aisles'],
      ['How the club works', '/wellness#club-title'],
      ['Ask a wellness question', '/connect?topic=wellness'],
    ],
  },
];

const Resources = () => (
  <div className="page-container topic-page resources-page">
    <TopicHero
      image="/sailboat.jpg"
      title={<>Smart Living <em>resources</em></>}
      intro="Compare sailing courses, find an exercise for your team or see what’s in the wellness shopping club."
      explore={{ href: '#directory', label: 'Browse topics' }}
      contact={{ href: '/blog', label: 'Read stories' }}
    />
    <div className="topic-body">
      <section id="directory" aria-labelledby="directory-title">
        <h2 id="directory-title">Browse by <em>topic</em></h2>
        <div className="resource-directory">
          {groups.map(({ title, image, links }) => (
            <div className="resource-group" key={title}>
              <h3><img src={image} alt="" loading="lazy" />{title}</h3>
              <ul>
                {links.map(([label, href]) => (
                  <li key={href}><Link to={href}>{label} <LuArrowRight aria-hidden="true" /></Link></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>
      <section className="topic-banner" aria-labelledby="survey-title">
        <div>
          <h2 id="survey-title">Wellness <em>survey &amp; webinar</em></h2>
          <p>Join a webinar to see how the shopping club works, or request a short survey to see if it fits your household. You may qualify for <strong>$100 in free products</strong>.</p>
        </div>
        <div className="hero-actions">
          <Link to="/connect?topic=survey">Request the survey <LuArrowRight aria-hidden="true" /></Link>
          <a href="https://tidycal.com/smartlivingtoday/smartlivingtoday">Join a webinar <LuArrowUpRight aria-hidden="true" /></a>
        </div>
      </section>
    </div>
  </div>
);

export default Resources;
