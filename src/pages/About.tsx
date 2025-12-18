import { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../config/firebase';
import './Page.css';

const About = () => {
  const [headshotUrl, setHeadshotUrl] = useState<string>('/b71621_b470c1b9ebf6400eac8a60817fb5682a~mv2.avif');

  useEffect(() => {
    const loadHeadshot = async () => {
      try {
        const docRef = doc(db, 'headshots', 'main');
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          const data = snap.data() as { url?: string };
          if (data.url && data.url.trim()) {
            setHeadshotUrl(data.url.trim());
          }
        }
      } catch (error) {
        console.error('Error loading headshot for About page:', error);
      }
    };

    loadHeadshot();

    const handleScroll = () => {
      const scrolled = window.pageYOffset;
      const parallaxElements = document.querySelectorAll('.parallax');
      parallaxElements.forEach((element) => {
        const speed = element.getAttribute('data-speed') || '0.5';
        const yPos = -(scrolled * parseFloat(speed));
        (element as HTMLElement).style.transform = `translateY(${yPos}px)`;
      });
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <div className="page-container">
      {/* Parallax Hero Section */}
      <section className="parallax-hero">
        <div 
          className="parallax-hero-image parallax" 
          data-speed="0.4"
          style={{
            backgroundImage: 'url(https://i.imgur.com/XLzJg2p.jpeg)'
          }}
        >
          <div className="parallax-overlay">
            <h1>About Me</h1>
          </div>
        </div>
      </section>

      <div className="page-content">
        <div className="content-section">
          <p className="lead">
            Welcome to my personal website. Here you'll learn about my journey, my passions, 
            and my commitment to Smart Living.
          </p>
        </div>

        <div className="about-headshot">
          <img src={headshotUrl} alt="Headshot" />
        </div>

        {/* Three Column Section */}
        <div className="three-column-section">
          <div className="column-card">
            <div className="column-image">
              <img 
                src="https://i.imgur.com/BFx6of7.jpeg" 
                alt="Leadership" 
              />
            </div>
            <h2>My Journey</h2>
            <p>
              Through years of experience in leadership, wellness, and sailing, I've developed 
              a philosophy of Smart Living that encompasses all aspects of a fulfilling life.
            </p>
          </div>
          <div className="column-card">
            <div className="column-image">
              <img 
                src="https://i.imgur.com/jQCgoOP.jpeg" 
                alt="Smart Living" 
              />
            </div>
            <h2>Smart Living Philosophy</h2>
            <p>
              Smart Living is about making intentional choices that enhance your quality of life. 
              It's about finding balance between work and play, health and indulgence.
            </p>
          </div>
          <div className="column-card">
            <div className="column-image">
              <img 
                src="https://i.imgur.com/RNqfHZB.jpeg" 
                alt="Resources" 
              />
            </div>
            <h2>What You'll Find</h2>
            <p>
              Explore wellness resources, leadership principles, sailing adventures, and curated 
              tools to support your journey toward Smart Living.
            </p>
          </div>
        </div>

        <div className="content-section">
          <h2>My Commitment</h2>
          <p>
            TO ENHANCE THE LIVES OF THOSE WE TOUCH BY HELPING PEOPLE REACH THEIR GOALS.
          </p>
        </div>
      </div>
    </div>
  );
};

export default About;

