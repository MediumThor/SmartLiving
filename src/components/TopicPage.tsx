import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LuArrowDown, LuArrowRight, LuPlus } from 'react-icons/lu';
import '../pages/Page.css';
import '../pages/Home.css';
import './TopicPage.css';

type TopicHeroProps = {
  image: string;
  title: ReactNode;
  intro: string;
  explore: { href: string; label: string };
  contact: { href: string; label: string };
};

export function TopicHero({ image, title, intro, explore, contact }: TopicHeroProps) {
  return (
    <header className="topic-hero">
      <img src={image} fetchPriority="high" alt="" />
      <div className="hero-copy">
        <div className="hero-byline">
          <svg width="42" height="16" viewBox="0 0 42 16" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
            <path d="M1 6 Q6 1 11 6 T21 6 T31 6 T41 6 M1 12 Q6 7 11 12 T21 12 T31 12 T41 12" />
          </svg>
          With Brian Kendzor
        </div>
        <h1>{title}</h1>
        <p>{intro}</p>
        <div className="hero-actions">
          <Link to={explore.href}>{explore.label} <LuArrowDown aria-hidden="true" /></Link>
          <Link to={contact.href}>{contact.label} <LuArrowRight aria-hidden="true" /></Link>
        </div>
      </div>
    </header>
  );
}

type Card = { image: string; title: string; text: string };

export function TopicCards({ items }: { items: Card[] }) {
  return (
    <div className="topic-cards">
      {items.map(({ image, title, text }) => (
        <article key={title}>
          <img src={image} alt="" loading="lazy" />
          <div>
            <h3>{title}</h3>
            <p>{text}</p>
          </div>
        </article>
      ))}
    </div>
  );
}

export function TopicDetails({ items }: { items: { title: string; text: string }[] }) {
  return (
    <div className="topic-details">
      {items.map(({ title, text }, index) => (
        <details key={title} open={index === 0}>
          <summary>{title} <LuPlus aria-hidden="true" /></summary>
          <p>{text}</p>
        </details>
      ))}
    </div>
  );
}
