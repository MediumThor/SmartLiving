import { BrowserRouter as Router, Link, Navigate, Outlet, Routes, Route, useLocation, useMatch, useNavigate } from 'react-router-dom';
import { useLayoutEffect, useState } from 'react';
import { AuthProvider } from './contexts/AuthContext';
import Navigation from './components/Navigation';
import Footer from './components/Footer';
import ProtectedRoute from './components/ProtectedRoute';
import Home from './pages/Home';
import About from './pages/About';
import Sailing from './pages/Sailing';
import Charters from './pages/Charters';
import Lessons from './pages/Lessons';
import LessonRegistration from './pages/LessonRegistration';
import Deliveries from './pages/Deliveries';
import Leadership from './pages/Leadership';
import Wellness from './pages/Wellness';
import ConnectModal from './pages/Connect';
import Blog from './pages/Blog';
import Resources from './pages/Resources';
import AdminLogin from './pages/AdminLogin';
import AdminDashboard from './pages/AdminDashboard';
import BlogPostEditor from './pages/BlogPostEditor';
import CharterFormEditor from './pages/CharterFormEditor';
import CharterGuestForm from './pages/CharterGuestForm';
import './App.css';

const SiteLayout = () => {
  const { pathname, hash, key } = useLocation();
  const admin = pathname === '/admin' || pathname.startsWith('/admin/');
  useLayoutEffect(() => {
    const title = document.querySelector('main h1')?.textContent;
    document.title = pathname !== '/' && title ? `${title} | Smart Living` : 'Smart Living with Brian Kendzor';
    if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView();
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [pathname, hash, key]);

  return (
    <>
      {!admin && <Navigation key={pathname} />}
      <main className={admin ? 'admin-content' : 'main-content'}><Outlet /></main>
      {!admin && <Footer />}
    </>
  );
};

function SiteRoutes() {
  const location = useLocation();
  const navigate = useNavigate();
  const connecting = useMatch('/connect');
  // Keep the originating route mounted, including its query, scroll position and form state.
  const [page, setPage] = useState(connecting ? null : location);
  if (!connecting && page !== location) setPage(location);

  function closeConnect() {
    if (page) navigate(-1);
    else navigate('/', { replace: true });
  }

  return (
    <div className="app">
      <Routes location={page ?? '/'}>
        <Route element={<SiteLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/sailing" element={<Sailing />} />
          <Route path="/charters" element={<Charters />} />
          <Route path="/lessons" element={<Lessons />} />
          <Route path="/lesson-registration/:id" element={<LessonRegistration />} />
          <Route path="/deliveries" element={<Deliveries />} />
          <Route path="/leadership" element={<Leadership />} />
          <Route path="/wellness" element={<Wellness />} />
          <Route path="/blog" element={<Blog />} />
          <Route path="/resources" element={<Resources />} />
          <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
          <Route path="/admin/login" element={<AdminLogin />} />
          <Route
            path="/admin/dashboard"
            element={
              <ProtectedRoute>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/new-post"
            element={
              <ProtectedRoute>
                <BlogPostEditor />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/edit-post/:id"
            element={
              <ProtectedRoute>
                <BlogPostEditor />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/charter-form/:id"
            element={
              <ProtectedRoute>
                <CharterFormEditor />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/charter-form/new"
            element={
              <ProtectedRoute>
                <CharterFormEditor />
              </ProtectedRoute>
            }
          />
          <Route path="/charter-form/:id" element={<CharterGuestForm />} />
          <Route path="*" element={
            <div className="page-content">
              <h1>Page not found</h1>
              <Link className="action" to="/">Return home</Link>
            </div>
          } />
        </Route>
      </Routes>
      {connecting && <ConnectModal onClose={closeConnect} />}
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <Router>
        <SiteRoutes />
      </Router>
    </AuthProvider>
  );
}

export default App;
