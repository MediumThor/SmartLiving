import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LuAnchor, LuArrowRight, LuCompass, LuMap, LuMoon, LuSailboat, LuWaves } from 'react-icons/lu';
import { TopicDetails, TopicHero } from '../components/TopicPage';
import LessonInquiryModal from '../components/LessonInquiryModal';
import courses from '../../functions/courses.json';
import './Lessons.css';

const details: Record<string, {
  Icon: typeof LuSailboat;
  description: string;
  prerequisites: string;
  boat?: string;
}> = {
  '101': {
    Icon: LuSailboat,
    description: 'Get to know the parts of a sailboat, learn the language of sailing and practice steering and trimming the sails.',
    prerequisites: '',
    boat: '28–31 ft sloop',
  },
  '103/104': {
    Icon: LuCompass,
    description: 'Plan a coastal cruise, read the weather and practice docking, anchoring and managing onboard systems.',
    prerequisites: '101',
    boat: '35–45 ft sloop',
  },
  '118': {
    Icon: LuAnchor,
    description: 'Bring a boat alongside the dock under power. Practice steering, handling lines and giving clear directions to your crew.',
    prerequisites: '',
    boat: '30–40 ft sloop',
  },
  '114': {
    Icon: LuWaves,
    description: 'Learn how two hulls change the way a boat handles. Practice maneuvering a cruising catamaran under sail and power.',
    prerequisites: '101, 103, 104',
    boat: '35–45 ft catamaran',
  },
  '105': {
    Icon: LuMap,
    description: 'Learn to read a nautical chart, plot a course and track your position along the coast.',
    prerequisites: '101, 103, 104',
  },
  '106': {
    Icon: LuMoon,
    description: 'Take your cruising skills beyond daylight hours. Practice overnight sailing, navigation and advanced seamanship.',
    prerequisites: '101, 103, 104, 105',
    boat: '35–45 ft sloop',
  },
};

const catalog = courses.map(course => {
  const [code, ...title] = course.name.split(' ');
  return { ...course, code, title: title.join(' '), ...details[code] };
});

const levels = ['All courses', 'Beginner', 'Experienced'] as const;

const guidance = [
  {
    title: 'I’ve never sailed. Where should I start?',
    text: 'Start with Basic Keelboat (ASA 101) to learn how a sailboat works and take the helm. If you just want to practice getting in and out of a slip, Docking Endorsement (ASA 118) also has no prerequisites.',
  },
  {
    title: 'I want to skipper a charter. What comes next?',
    text: 'After ASA 101, Coastal Bareboat Cruising (ASA 103/104) covers the skills you’ll use on a coastal trip. If you plan to sail a catamaran, follow it with Cruising Catamaran (ASA 114).',
  },
  {
    title: 'Can I study navigation from home?',
    text: 'Yes. Coastal Navigation (ASA 105) is online. Once you have ASA 101, 103, 104 and 105, you can put those skills to work on an overnight sail in Advanced Cruising & Seamanship (ASA 106).',
  },
];

export default function Lessons() {
  const [level, setLevel] = useState<typeof levels[number]>('All courses');
  const [selectedLesson, setSelectedLesson] = useState('');
  const visibleCourses = catalog.filter(course =>
    level === 'All courses' || level === (course.prerequisites ? 'Experienced' : 'Beginner')
  );

  return (
    <div className="page-container topic-page lessons-page">
      <TopicHero
        image="/sailing-crew.jpg"
        title={<>Sailing lessons <em>for every level.</em></>}
        intro="From your first turn at the helm to an overnight passage, I’ll help you practice the skills you need for your next sail."
        explore={{ href: '#courses', label: 'View courses' }}
        contact={{ href: '#course-guide', label: 'Help me choose' }}
      />
      <div className="topic-body">
        <section id="courses" aria-labelledby="courses-title">
          <div className="aisle-heading">
            <h2 id="courses-title">Sailing <em>courses</em></h2>
            <div className="aisle-picker" role="group" aria-label="Filter by experience">
              {levels.map(option => (
                <button key={option} type="button" aria-pressed={level === option}
                  onClick={() => setLevel(option)}>
                  {option}
                </button>
              ))}
            </div>
          </div>
          <p className="lesson-formats">
            On the water, you’ll learn in groups of three to five with an ASA-certified instructor.
            Weekend dates are available, and the ASA book and fees are included.
          </p>
          <div className="course-catalog-grid" data-filtered={level !== 'All courses'}>
            {visibleCourses.map(({ code, name, title, Icon, description, price, days, prerequisites, boat }) => (
              <article className="course-card" key={code}>
                <div className="lesson-rate">
                  <span><Icon aria-hidden="true" /> ASA {code}</span>
                  <strong>${price}</strong>
                </div>
                <h3>{title}</h3>
                <p>{description}</p>
                <dl>
                  <div>
                    <dt>Format</dt>
                    <dd>{boat ? `${days} days · ${boat}` : 'Online'}</dd>
                  </div>
                  {!boat && <div><dt>Private class</dt><dd>Call to schedule</dd></div>}
                  <div>
                    <dt>Prerequisites</dt>
                    <dd>{prerequisites ? `ASA ${prerequisites}` : 'None'}</dd>
                  </div>
                </dl>
                <button type="button" className="action" aria-label={`Ask about ${name}`}
                  onClick={() => setSelectedLesson(name)}>
                  Ask about this course <LuArrowRight aria-hidden="true" />
                </button>
              </article>
            ))}
          </div>
        </section>
        <section id="course-guide" className="topic-guide" aria-labelledby="course-guide-title">
          <div>
            <h2 id="course-guide-title">Where to <em>start</em></h2>
            <p>Tell me what you’ve sailed before and what you’d like to do next. I’ll help you choose a course.</p>
            <div className="topic-links">
              <Link to="/connect?topic=lessons">Ask Brian <LuArrowRight aria-hidden="true" /></Link>
              <Link to="/charters">Explore charters <LuArrowRight aria-hidden="true" /></Link>
            </div>
          </div>
          <TopicDetails items={guidance} />
        </section>
      </div>
      {selectedLesson && (
        <LessonInquiryModal lessonType={selectedLesson} onClose={() => setSelectedLesson('')} />
      )}
    </div>
  );
}
