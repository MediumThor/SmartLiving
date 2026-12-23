import { useState } from 'react';
import { Link } from 'react-router-dom';
import { LuArrowRight, LuArrowUpRight } from 'react-icons/lu';
import { TopicCards, TopicDetails, TopicHero } from '../components/TopicPage';

const aisles = [
  {
    name: 'Food & drink',
    items: [
      { title: 'Healthy snacks', image: '/snacks.jpg', text: 'Stock the pantry with snacks to pack for school, take to work or bring aboard for a day on the water.' },
      { title: 'Coffee, tea & drinks', image: '/coffee.jpg', text: 'Choose from organic coffees, teas and other hot drinks for your morning cup.' },
      { title: 'Riverbend Ranch beef', image: '/ranch.jpg', text: 'Explore cuts of beef from Riverbend Ranch for weeknight dinners and weekends at the grill.' },
    ],
  },
  {
    name: 'Home & body',
    items: [
      { title: 'Household cleaning', image: '/cleaning.jpg', text: 'Compare ingredients in the cleaners you use on kitchen counters, bathroom surfaces and laundry.' },
      { title: 'Beauty, bath & body', image: '/skincare.jpg', text: 'Find skin care, cosmetics, hair care and everyday essentials for your bathroom shelf.' },
      { title: 'Essential oils', image: '/oils.jpg', text: 'Explore individual scents and blends, and compare the ingredients and directions for each oil.' },
    ],
  },
  {
    name: 'Health',
    items: [
      { title: 'Special dietary needs', image: '/ingredients.jpg', text: 'Look for gluten-free, soy-free or kosher options. Check each label for ingredients and allergens.' },
      { title: 'Nutrition & weight loss', image: '/fitness.jpg', text: 'Compare sports nutrition and weight management products with your routine and dietary needs in mind.' },
      { title: 'Medicine cabinet', image: '/medicine.jpg', text: 'Check your supply of first aid basics, sunscreen, insect repellent and cold and sinus remedies.' },
    ],
  },
];

const questions = [
  {
    title: 'How does the shopping club work?',
    text: 'Members shop online with The Wellness Company for more than 400 everyday products. The Marketplace also offers member discounts at other stores and service providers.',
  },
  {
    title: 'How do I compare products?',
    text: 'Start with something you buy often, like laundry detergent. Compare the labels, the amount you use per load and the cost per wash. I can walk you through the options.',
  },
  {
    title: 'Can I see the club before I decide?',
    text: 'Yes. Join a webinar for an overview or contact me to arrange a time that works for you. Bring a shopping list so we can look at the products your family actually uses.',
  },
  {
    title: 'What’s it like to work with the club?',
    text: 'I introduce people to the club and help them compare products. Ask me about the company’s support, how compensation works and how I fit this work around family time.',
  },
];

function ProductAisles() {
  const [selected, setSelected] = useState(aisles[0]);

  return (
    <section id="aisles" aria-labelledby="aisles-title">
      <div className="aisle-heading">
        <h2 id="aisles-title">Explore the <em>aisles</em></h2>
        <div className="aisle-picker" role="group" aria-label="Product categories">
          {aisles.map(aisle => (
            <button
              key={aisle.name}
              type="button"
              aria-pressed={selected === aisle}
              onClick={() => setSelected(aisle)}
            >
              {aisle.name}
            </button>
          ))}
        </div>
      </div>
      <div aria-live="polite">
        <TopicCards items={selected.items} />
      </div>
    </section>
  );
}

const Wellness = () => (
  <div className="page-container topic-page wellness-page">
    <TopicHero
      image="/wellness.jpg"
      title={<>Wellness starts <em>at home.</em></>}
      intro="My family has shopped with The Wellness Company for more than a decade. Here’s how we choose what goes in our pantry and under our sink."
      explore={{ href: '#aisles', label: 'Browse aisles' }}
      contact={{ href: '/connect?topic=survey', label: 'Request survey' }}
    />
    <div className="topic-body">
      <ProductAisles />
      <section className="topic-guide" aria-labelledby="club-title">
        <div>
          <h2 id="club-title">Is the club <em>right for you?</em></h2>
          <p>
            What would you change about your weekly shopping list? Let’s look at
            what you buy, what you spend and which ingredients matter to you.
          </p>
          <div className="topic-links">
            <Link to="/connect?topic=wellness">Contact Brian <LuArrowRight aria-hidden="true" /></Link>
            <a href="https://tidycal.com/smartlivingtoday/smartlivingtoday">
              Join a webinar <LuArrowUpRight aria-hidden="true" />
            </a>
          </div>
        </div>
        <TopicDetails items={questions} />
      </section>
      <section className="topic-banner" aria-labelledby="survey-title">
        <div>
          <h2 id="survey-title">The wellness <em>survey</em></h2>
          <p>Answer a few questions about products you use every day. You may qualify for <strong>$100 in free products</strong>.</p>
        </div>
        <div className="hero-actions">
          <Link to="/connect?topic=survey">Request the survey <LuArrowRight aria-hidden="true" /></Link>
        </div>
      </section>
    </div>
  </div>
);

export default Wellness;
