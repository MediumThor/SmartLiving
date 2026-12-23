import { Link } from 'react-router-dom';
import { FaFacebook, FaInstagram } from 'react-icons/fa6';
import { LuMail } from 'react-icons/lu';
import './Footer.css';

const Footer = () => (
  <footer className="site-footer">
    <div className="footer-links">
      <Link to="/"><img src="/logo.avif" alt="Smart Living home" width="155" /></Link>
      <nav aria-label="Footer">
        <Link to="/about">Meet Brian</Link>
        <Link to="/resources">Resources</Link>
        <Link to="/connect">Contact</Link>
      </nav>
      <div className="footer-social">
        <a href="https://www.instagram.com/briankendzor/" aria-label="Instagram"><FaInstagram /></a>
        <a href="https://www.facebook.com/brian.kendzor.1" aria-label="Facebook"><FaFacebook /></a>
        <a href="https://www.facebook.com/LivingSmartToday/">Smart Living on Facebook</a>
        <a href="mailto:healthywealthyandwise@briankendzor.com" aria-label="Email Brian"><LuMail /></a>
      </div>
    </div>
    <div className="footer-credit">
      <span>© {new Date().getFullYear()} Smart Living</span>
      <Link to="/admin/login">Admin sign in</Link>
    </div>
  </footer>
);

export default Footer;
