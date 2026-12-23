import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import {
  LuArrowUpRight, LuBookOpen, LuCalendarDays, LuChevronRight, LuGraduationCap, LuImages,
  LuLogOut, LuInbox, LuMenu, LuSailboat, LuShip, LuShipWheel, LuX,
} from 'react-icons/lu';
import { useAuth } from '../contexts/AuthContext';
import { db } from '../config/firebase';
import BlogManagement from '../components/admin/BlogManagement';
import ImageLibrary from '../components/admin/ImageLibrary';
import CharterManagement from '../components/admin/CharterManagement';
import InquiryInbox from '../components/admin/InquiryInbox';
import LessonManagement from '../components/admin/LessonManagement';
import DeliveryManagement from '../components/admin/DeliveryManagement';
import Schedule from '../components/admin/Schedule';
import { sources } from '../components/admin/inbox';
import './AdminDashboard.css';

const sections = [
  { id: 'inbox', label: 'Inbox', icon: LuInbox, component: InquiryInbox },
  { id: 'charters', label: 'Charters', icon: LuShip, component: CharterManagement },
  { id: 'lessons', label: 'Lessons', icon: LuGraduationCap, component: LessonManagement },
  { id: 'deliveries', label: 'Deliveries', icon: LuShipWheel, component: DeliveryManagement },
  { id: 'schedule', label: 'Schedule', icon: LuCalendarDays, component: Schedule },
  { id: 'images', label: 'Photos', icon: LuImages, component: ImageLibrary },
  { id: 'blogs', label: 'Blog posts', icon: LuBookOpen, component: BlogManagement },
];

function InboxCounts() {
  const [counts, setCounts] = useState<Record<string, number>>({});
  useEffect(() => {
    const subscriptions = sources.map(source => onSnapshot(
      query(collection(db, source), where('status', '==', 'new')),
      snapshot => setCounts(current => ({ ...current, [source]: snapshot.size })),
      () => setCounts(current => ({ ...current, [source]: 0 })),
    ));
    return () => subscriptions.forEach(unsubscribe => unsubscribe());
  }, []);
  const count = Object.values(counts).reduce((sum, n) => sum + n, 0);
  return count > 0 && <span className="panel-counts"><span aria-label={`${count} new`}>{count}</span></span>;
}

export default function AdminDashboard() {
  const [params] = useSearchParams();
  const tab = params.get('tab');
  const active = tab === 'charters' && !params.has('view') ? sections[0] :
    sections.find(section => section.id === tab) ?? sections[0];
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoutError, setLogoutError] = useState(false);
  const { currentUser, logout } = useAuth();
  const navigate = useNavigate();

  async function signOut() {
    try {
      await logout();
      navigate('/admin/login', { replace: true });
    } catch {
      setLogoutError(true);
    }
  }

  return (
    <div className="admin-dashboard">
      <aside className="panel-sidebar" onKeyDown={event => {
        if (event.key === 'Escape') setMenuOpen(false);
      }}>
        <div className="panel-brand">
          <LuSailboat aria-hidden="true" /> Smart Living
          <button className="panel-toggle" aria-label="Control panel menu" aria-controls="panel-menu"
            aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>
            {menuOpen ? <LuX /> : <LuMenu />}
          </button>
        </div>
        <div className={`panel-menu${menuOpen ? ' is-open' : ''}`} id="panel-menu">
          <nav aria-label="Control panel">
            {['Bookings', 'Website'].map(group => (
              <div key={group}>
                <h2>{group}</h2>
                {sections.filter(section => (['images', 'blogs'].includes(section.id) ? 'Website' : 'Bookings') === group).map(section => (
                  <Link key={section.id} to={section.id === 'charters' ? '?tab=charters&view=registrations' : `?tab=${section.id}`} onClick={() => setMenuOpen(false)}
                    aria-current={active.id === section.id ? 'page' : undefined}>
                    <section.icon aria-hidden="true" /> {section.label}
                    {section.id === 'inbox' && <InboxCounts />}
                  </Link>
                ))}
              </div>
            ))}
          </nav>
          <div className="panel-user">
            <span title={currentUser?.email ?? ''}>{currentUser?.email}</span>
            <button onClick={signOut}><LuLogOut /> Sign out</button>
            {logoutError && <p role="alert">Couldn’t sign out. Please retry.</p>}
          </div>
        </div>
      </aside>
      <div className="panel-workspace">
        <header className="panel-bar">
          <div>Control panel <LuChevronRight /> <strong>{active.label}</strong></div>
          <a href="/" target="_blank" rel="noopener noreferrer">View website <LuArrowUpRight /></a>
        </header>
        <div className="panel-body">
          <active.component />
        </div>
      </div>
    </div>
  );
}
