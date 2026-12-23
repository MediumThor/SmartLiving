import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { LuArrowDown, LuArrowRight, LuArrowUpRight, LuLeaf, LuSailboat, LuUsers } from 'react-icons/lu';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { readCrop, type PhotoCrop } from '../photoCrop';
import PhotoImage from '../components/PhotoImage';
import './Page.css';
import './About.css';

const fallbackPhoto = '/b71621_b470c1b9ebf6400eac8a60817fb5682a~mv2.avif';

const interests = [
  { path: '/sailing', title: 'Sailing', Icon: LuSailboat, text: 'Come aboard for a charter or take the helm in a sailing lesson.' },
  { path: '/leadership', title: 'Leadership', Icon: LuUsers, text: 'Work with me one-on-one or bring your team together for a workshop.' },
  { path: '/wellness', title: 'Wellness', Icon: LuLeaf, text: 'Explore the everyday choices my family makes for our health and home.' },
];

function AboutPhoto() {
  const [headshot, setHeadshot] = useState<{ url: string; crop?: PhotoCrop }>();

  useEffect(() => {
    const loadHeadshot = async () => {
      try {
        const docRef = doc(db, 'headshots', 'main');
        const snap = await getDoc(docRef);
        const data = snap.data();
        if (typeof data?.url === 'string' && data.url.trim()) {
          setHeadshot({ url: data.url.trim(), crop: readCrop(data.crop) });
        }
      } catch (error) {
        console.error('Error loading headshot for About page:', error);
      }
    };

    loadHeadshot();
  }, []);

  return (
    <div className="about-portrait">
      <PhotoImage
        src={headshot?.url ?? fallbackPhoto}
        crop={headshot?.crop}
        alt={headshot ? 'Brian Kendzor' : 'A sailboat on open water'}
        fetchPriority="high"
        onError={() => setHeadshot(undefined)}
      />
    </div>
  );
}

const About = () => (
  <div className="page-container about-page">
    <header className="about-intro">
      <div className="about-intro-copy">
        <div className="hero-byline">
          <svg width="42" height="16" viewBox="0 0 42 16" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <path d="M1 6 Q6 1 11 6 T21 6 T31 6 T41 6 M1 12 Q6 7 11 12 T21 12 T31 12 T41 12" />
          </svg>
          About me
        </div>
        <h1>Hi, I’m <em>Brian Kendzor.</em></h1>
        <p>
          I’m a sailing instructor and leadership coach. Smart Living brings together
          what I’ve learned on the water, at work, and at home.
        </p>
        <div className="hero-actions">
          <Link to="/connect">Let’s connect <LuArrowRight aria-hidden="true" /></Link>
          <Link to="#story">My story <LuArrowDown aria-hidden="true" /></Link>
        </div>
      </div>
      <AboutPhoto />
    </header>

    <div className="about-body">
      <section className="about-story" id="story" aria-labelledby="story-title">
        <div className="about-story-copy">
          <h2 id="story-title">What the water <em>taught me</em></h2>
          <p>
            On a sailboat, you can feel the moment a crew starts working together.
            Someone spots a change in the wind, someone trims a sail, and the boat
            finds its balance.
          </p>
          <p>
            That’s what I look for when I coach a team, too. Who’s noticing what’s
            changing? Who needs a chance to speak up? When I teach, I want everyone
            to feel ready to take the helm.
          </p>
          <p>
            At home, Smart Living means making room for the things I care about:
            time with family, looking after my health, and getting back out on the water.
          </p>
          <Link className="about-link" to="/blog">Read my stories <LuArrowRight aria-hidden="true" /></Link>
        </div>
        <figure className="about-commitment">
          <img src="/sailing.jpg" loading="lazy" alt="A group of sailboats underway" />
          <figcaption>
            <span>My commitment</span>
            <p>To enhance the lives of those we touch by helping people reach their goals.</p>
          </figcaption>
        </figure>
      </section>

      <section className="about-interests" aria-labelledby="interests-title">
        <div className="about-interests-heading">
          <h2 id="interests-title">Explore <em>Smart Living</em></h2>
          <Link className="about-link" to="/resources">All resources <LuArrowRight aria-hidden="true" /></Link>
        </div>
        <div className="about-links">
          {interests.map(({ path, title, text, Icon }) => (
            <Link key={path} to={path}>
              <h3><Icon aria-hidden="true" />{title}<LuArrowUpRight aria-hidden="true" /></h3>
              <p>{text}</p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  </div>
);

export default About;

