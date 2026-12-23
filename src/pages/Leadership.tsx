import { Link } from 'react-router-dom';
import { LuArrowRight } from 'react-icons/lu';
import { TopicCards, TopicDetails, TopicHero } from '../components/TopicPage';

const formats = [
  {
    title: 'One-on-one coaching',
    image: '/coaching.jpg',
    text: 'Bring a decision you’re weighing or a conversation you’ve been putting off. We’ll work through your options and practice what to say.',
  },
  {
    title: 'Team sessions',
    image: '/leadership.jpg',
    text: 'When a small team keeps hitting the same snag, we’ll map out where work gets stuck and agree on who takes the next step.',
  },
  {
    title: 'Workshops',
    image: '/workshop.jpg',
    text: 'Bring a group together to practice a skill like giving feedback. I’ll guide the discussion and help everyone choose something to try at work.',
  },
];

const skills = [
  {
    title: 'Self-awareness',
    text: 'Think back to a moment when someone challenged your decision. What did you do first? We’ll look at how your response shaped the conversation and what you could try next time.',
  },
  {
    title: 'Clear communication',
    text: 'At the end of your next meeting, ask two people what they think happens next. If their answers differ, use that moment to agree on the goal, the owner and the deadline.',
  },
  {
    title: 'Adaptability',
    text: 'When a plan stops working, ask your team what’s changed since you made it. Pick one adjustment together and set a date to check whether it helped.',
  },
];

const contact = '/connect?topic=leadership';

const Leadership = () => (
  <div className="page-container topic-page">
    <TopicHero
      image="/team-session.jpg"
      title={<>Leadership <em>with intention.</em></>}
      intro="I coach individuals and teams through the moments that test trust, from giving honest feedback to making a tough call together."
      explore={{ href: '#coaching', label: 'Explore coaching' }}
      contact={{ href: contact, label: 'Let’s connect' }}
    />
    <div className="topic-body">
      <section id="coaching" aria-labelledby="coaching-title">
        <h2 id="coaching-title">Ways to <em>work together</em></h2>
        <TopicCards items={formats} />
      </section>
      <section className="topic-guide" aria-labelledby="skills-title">
        <div>
          <h2 id="skills-title">Leadership <em>in practice</em></h2>
          <p>
            Whether you’re managing your first direct report, running a business
            or leading a community project, try one of these questions with your team this week.
          </p>
          <div className="topic-links">
            <Link to="/about">Meet Brian <LuArrowRight aria-hidden="true" /></Link>
          </div>
        </div>
        <TopicDetails items={skills} />
      </section>
      <section className="topic-banner" aria-labelledby="leadership-contact-title">
        <div>
          <h2 id="leadership-contact-title">What’s on <em>your mind?</em></h2>
          <p>Tell me about a challenge you’re facing and what you’d like to change. We’ll decide together where to start.</p>
        </div>
        <div className="hero-actions">
          <Link to={contact}>Start a conversation <LuArrowRight aria-hidden="true" /></Link>
        </div>
      </section>
    </div>
  </div>
);

export default Leadership;
