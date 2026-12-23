import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { LuArrowUpRight, LuChevronDown, LuMenu, LuX } from 'react-icons/lu';
import navLens from './nav-lens.svg?inline';
import './Navigation.css';

const sailingLinks = [
  ['/sailing', 'Sailing overview'],
  ['/charters', 'Charters'],
  ['/lessons', 'Lessons'],
  ['/deliveries', 'Boat deliveries'],
];

const Navigation = () => {
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [sailingOpen, setSailingOpen] = useState(false);
  const nav = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const sailingButton = useRef<HTMLButtonElement>(null);

  function close() {
    setMenuOpen(false);
    setSailingOpen(false);
  }

  useEffect(() => {
    if (!menuOpen && !sailingOpen) return;
    function outside(event: Event) {
      if (!nav.current?.contains(event.target as Node)) close();
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      if (sailingOpen) {
        setSailingOpen(false);
        sailingButton.current?.focus();
      } else {
        close();
        menuButton.current?.focus();
      }
    }
    const mobile = matchMedia('(max-width: 759px)');
    mobile.addEventListener('change', close);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      mobile.removeEventListener('change', close);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [menuOpen, sailingOpen]);

  return (
    <nav ref={nav} className="site-nav" aria-label="Main">
      <svg aria-hidden="true" width="0" height="0" style={{ position: 'absolute' }}>
        <filter id="nav-refraction" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feImage href={navLens} preserveAspectRatio="none" result="lens" />
          <feDisplacementMap in="SourceGraphic" in2="lens" scale="22" xChannelSelector="R" yChannelSelector="G" />
        </filter>
      </svg>
      <Link to="/" onClick={close} className="site-brand">
        <img src="/logo.avif" alt="Smart Living home" />
      </Link>
      <button className="menu-toggle" ref={menuButton} aria-expanded={menuOpen}
        aria-controls="site-links" aria-label={menuOpen ? 'Close menu' : 'Open menu'}
        onClick={() => menuOpen ? close() : setMenuOpen(true)}>
        {menuOpen ? <LuX /> : <LuMenu />}
      </button>
      <div className={`site-links${menuOpen ? ' open' : ''}`} id="site-links">
        <NavLink to="/" onClick={close}>Home</NavLink>
        <NavLink to="/about" onClick={close}>About</NavLink>
        <div className="sailing-nav" onBlur={event => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setSailingOpen(false);
        }}>
          <button ref={sailingButton} aria-expanded={sailingOpen} aria-controls="sailing-links"
            className={sailingLinks.some(([path]) => path === pathname) ? 'active' : ''}
            onClick={() => setSailingOpen(!sailingOpen)}>
            Sailing <LuChevronDown aria-hidden="true" />
          </button>
          <div id="sailing-links" hidden={!sailingOpen}>
            {sailingLinks.map(([to, label]) => (
              <NavLink key={to} to={to} onClick={close}>{label}</NavLink>
            ))}
          </div>
        </div>
        <NavLink to="/leadership" onClick={close}>Leadership</NavLink>
        <NavLink to="/wellness" onClick={close}>Wellness</NavLink>
        <NavLink to="/blog" onClick={close}><span>Blog<span className="blog-label-extra"> &amp; Stories</span></span></NavLink>
      </div>
      <Link className="nav-connect" to="/connect" onClick={close}>
        Connect <LuArrowUpRight aria-hidden="true" />
      </Link>
    </nav>
  );
};

export default Navigation;
