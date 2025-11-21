import { useEffect, useMemo, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import NotificationToggle from './NotificationToggle.jsx';
import NotificationTestButton from './NotificationTestButton.jsx';
import NotificationCenter from './NotificationCenter.jsx';

const readAuth = () => {
  if (typeof window === 'undefined') {
    return { token: null, role: null };
  }

  const token = localStorage.getItem('authToken');
  const rawUser = localStorage.getItem('authUser');

  if (!token) {
    return { token: null, role: null };
  }

  try {
    const parsed = rawUser ? JSON.parse(rawUser) : null;
    return { token, role: parsed?.role ?? null, name: parsed?.name ?? null };
  } catch (error) {
    console.warn('Unable to parse stored auth user:', error);
    return { token, role: null };
  }
};

const linkBaseClass = 'rounded-lg px-3 py-2 text-sm font-semibold transition-colors duration-150';

const getLinkClass = (isActive) => {
  if (isActive) {
    return `${linkBaseClass} bg-primary/20 text-primary`; 
  }

  return `${linkBaseClass} text-slate-200 hover:text-primary hover:bg-slate-800/60`;
};

const NAV_ITEMS = [
  { label: 'Report', to: '/report', roles: ['citizen'] },
  { label: 'Map', to: '/map', roles: ['citizen', 'admin'] },
  { label: 'Leaderboard', to: '/leaderboard', roles: ['citizen', 'admin'] },
  { label: 'Dashboard', to: '/dashboard', roles: ['admin'] },
  { label: 'Analytics', to: '/analytics', roles: ['admin'] }
];

function Navbar() {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [auth, setAuth] = useState(() => readAuth());

  useEffect(() => {
    const handleAuthChange = () => {
      setAuth(readAuth());
    };

    window.addEventListener('storage', handleAuthChange);
    window.addEventListener('auth-change', handleAuthChange);

    return () => {
      window.removeEventListener('storage', handleAuthChange);
      window.removeEventListener('auth-change', handleAuthChange);
    };
  }, []);

  const navLinks = useMemo(() => {
    if (!auth.token) {
      return [
        { label: 'Login', to: '/login', type: 'link' },
        { label: 'Register', to: '/register', type: 'link' }
      ];
    }

    const filtered = NAV_ITEMS.filter((item) => item.roles.includes(auth.role));

    return [
      ...filtered.map((item) => ({ ...item, type: 'link' })),
      { label: 'Profile', to: '/profile', type: 'link', roles: ['citizen', 'admin'] },
      { label: 'Logout', type: 'button' }
    ];
  }, [auth]);

  const handleLogout = () => {
    localStorage.removeItem('authToken');
    localStorage.removeItem('authUser');
    window.dispatchEvent(new Event('auth-change'));
    setIsOpen(false);
    navigate('/login', { replace: true });
  };

  const brandInitials = auth.role === 'admin' ? 'CO' : 'CIR';

  return (
    <header className="sticky top-0 z-50 border-b border-slate-800 bg-slate-900/80 backdrop-blur shadow-md">
      <nav className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="rounded-lg bg-primary/10 p-2 shadow-md">
            <span className="text-lg font-semibold text-primary">{brandInitials}</span>
          </div>
          <div className="flex flex-col leading-tight">
            <span className="text-lg font-semibold tracking-tight text-slate-100">
              Civic Issue Reporter
            </span>
            {auth.name && (
              <span className="text-xs text-slate-400">Signed in as {auth.name}</span>
            )}
          </div>
        </div>

        <div className="hidden items-center gap-3 lg:flex">
          {auth.token && (
            <>
              <NotificationCenter />
              <NotificationToggle />
              <NotificationTestButton />
            </>
          )}
          {navLinks.map((item) =>
            item.type === 'button' ? (
              <button
                key={item.label}
                type="button"
                onClick={handleLogout}
                className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-slate-950 shadow-md transition hover:bg-primary-dark"
              >
                {item.label}
              </button>
            ) : (
              <NavLink
                key={item.label}
                to={item.to}
                className={({ isActive }) => getLinkClass(isActive)}
              >
                {item.label}
              </NavLink>
            )
          )}
        </div>

        <button
          type="button"
          className="rounded-lg border border-slate-700 p-2 text-slate-200 transition hover:border-primary hover:text-primary lg:hidden"
          aria-label="Toggle navigation"
          onClick={() => setIsOpen((prev) => !prev)}
        >
          <svg
            className="h-5 w-5"
            xmlns="http://www.w3.org/2000/svg"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            {isOpen ? (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M6 18L18 6M6 6l12 12" />
            ) : (
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M3.75 7.5h16.5M3.75 12h16.5M3.75 16.5h16.5" />
            )}
          </svg>
        </button>
      </nav>

      {isOpen && (
        <div className="border-t border-slate-800 bg-slate-900/95 px-6 py-4 shadow-md lg:hidden">
          <div className="flex flex-col gap-3 text-sm">
            {auth.token && (
              <div className="flex flex-wrap gap-2 pb-2 border-b border-slate-800">
                <NotificationCenter />
                <NotificationToggle />
              </div>
            )}
            {navLinks.map((item) =>
              item.type === 'button' ? (
                <button
                  key={item.label}
                  type="button"
                  onClick={handleLogout}
                  className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-slate-950 shadow-md transition hover:bg-primary-dark"
                >
                  {item.label}
                </button>
              ) : (
                <NavLink
                  key={item.label}
                  to={item.to}
                  className={({ isActive }) => getLinkClass(isActive)}
                  onClick={() => setIsOpen(false)}
                >
                  {item.label}
                </NavLink>
              )
            )}
          </div>
        </div>
      )}
    </header>
  );
}

export default Navbar;
