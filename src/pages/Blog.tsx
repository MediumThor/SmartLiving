import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { LuArrowLeft, LuArrowRight, LuClock } from 'react-icons/lu';
import DOMPurify from 'dompurify';
import { collection, getDocs, query, where, type Timestamp } from 'firebase/firestore';
import { db } from '../config/firebase';
import { TopicHero } from '../components/TopicPage';
import './Blog.css';

interface BlogPost {
  id: string;
  title: string;
  content: string;
  excerpt?: string;
  author?: string;
  createdAt?: Timestamp;
  publishedOn?: Timestamp;
  imageUrl?: string;
}

function postDate(post: BlogPost) {
  return (post.publishedOn ?? post.createdAt)?.toDate?.();
}

function prepareStory(post: BlogPost) {
  const html = DOMPurify.sanitize(post.content || '', {
    ALLOWED_TAGS: ['a', 'p', 'br', 'strong', 'em', 'b', 'i', 'ul', 'ol', 'li', 'h2', 'h3', 'blockquote', 'div', 'img'],
    ALLOWED_ATTR: ['href', 'src', 'alt', 'title'],
  });
  const preview = new DOMParser().parseFromString(html.replace(/<[^>]+>/g, ' '), 'text/html');
  const words = preview.body.textContent.trim().split(/\s+/);
  const excerpt = post.excerpt?.trim() || words.slice(0, 46).join(' ') + (words.length > 46 ? '…' : '');
  return { ...post, html, excerpt, minutes: Math.max(1, Math.ceil(words.length / 220)) };
}

type Story = ReturnType<typeof prepareStory>;

function StoryMeta({ post }: { post: Story }) {
  const date = postDate(post);
  // The editor stores the signed-in account email, not necessarily an author's name.
  const author = post.author?.trim();
  return (
    <div className="blog-post-meta">
      {date && <time dateTime={date.toISOString()}>{date.toLocaleDateString('en-US', { dateStyle: 'long' })}</time>}
      {author && author !== 'Unknown' && !author.includes('@') && <span>By {author}</span>}
      <span><LuClock aria-hidden="true" /> {post.minutes} min read</span>
    </div>
  );
}

function StoryCover({ src }: { src?: string }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return null;
  return <img className="story-image" src={src} alt="" loading="lazy" onError={() => setFailed(true)} />;
}

function StoryPreview({ post }: { post: Story }) {
  return (
    <article className="blog-post-card">
      <StoryCover src={post.imageUrl} />
      <div className="blog-post-content">
        <StoryMeta post={post} />
        <h3>{post.title}</h3>
        <p>{post.excerpt}</p>
        <Link className="action" to={`?story=${encodeURIComponent(post.id)}`} aria-label={`Read ${post.title}`}>
          Read story <LuArrowRight aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
}

function StoryReader({ post }: { post: Story }) {
  useEffect(() => {
    document.title = `${post.title} | Smart Living`;
  }, [post.title]);

  return (
    <article>
      <h1>{post.title}</h1>
      <StoryMeta post={post} />
      <StoryCover src={post.imageUrl} />
      <div className="blog-post-body" dangerouslySetInnerHTML={{ __html: post.html }} />
      <div className="topic-links">
        <Link to="/blog#stories"><LuArrowLeft aria-hidden="true" /> All stories</Link>
        <Link to="/connect">Ask Brian <LuArrowRight aria-hidden="true" /></Link>
      </div>
    </article>
  );
}

function Blog() {
  const [params] = useSearchParams();
  const storyId = params.get('story');
  const [posts, setPosts] = useState<Story[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    if (status !== 'loading') return;
    let active = true;
    const published = query(collection(db, 'blogPosts'), where('published', '==', true));
    getDocs(published).then(snapshot => {
      if (!active) return;
      const stories = snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as BlogPost));
      stories.sort((a, b) => (postDate(b)?.getTime() ?? 0) - (postDate(a)?.getTime() ?? 0));
      setPosts(stories.map(prepareStory));
      setStatus('ready');
    }).catch(() => {
      if (active) setStatus('error');
    });
    return () => { active = false; };
  }, [status]);

  const feedback = status === 'loading' ? <p role="status">Loading stories…</p> : status === 'error' ? (
    <div role="alert">
      <p>We couldn’t load the stories right now.</p>
      <button className="action" onClick={() => setStatus('loading')}>Try again</button>
    </div>
  ) : null;

  if (storyId) {
    const story = posts.find(post => post.id === storyId);
    return (
      <div className="page-container story-reader">
        <div className="topic-links">
          <Link to="/blog#stories"><LuArrowLeft aria-hidden="true" /> All stories</Link>
        </div>
        {feedback ?? (story ? <StoryReader key={story.id} post={story} /> : <h1>Story not found</h1>)}
      </div>
    );
  }

  return (
    <div className="page-container topic-page blog-page">
      <TopicHero
        image="/journal.jpg"
        title={<>Blog &amp; <em>stories</em></>}
        intro="Stories from the water, reflections on leading a team and reading I’ve found useful for everyday life."
        explore={{ href: '#stories', label: 'Read stories' }}
        contact={{ href: '/connect', label: 'Ask Brian' }}
      />
      <div className="topic-body">
        <section id="stories" aria-labelledby="stories-title">
          <h2 id="stories-title">Latest <em>stories</em></h2>
          {feedback}
          {status === 'ready' && !posts.length && <p>There are no stories yet. Check back soon.</p>}
          {posts.map(post => <StoryPreview key={post.id} post={post} />)}
        </section>
      </div>
    </div>
  );
}

export default Blog;
