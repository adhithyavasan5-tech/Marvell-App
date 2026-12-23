import { lazy, Suspense, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { configured } from './db'
import { db } from './db'
import { PROFILE_AVATAR_UPDATED, resolveProfileAvatar } from './profile-avatar'
import { EditProfile, ForgotPassword, HelpPage, LegalPage, Login, PrivacySettings, ResetPassword, SecuritySettings, Settings, Signup } from './pages'
import { Ask } from './assistant'
import { Favourites, Home, Movies, Movie, Series } from './discover'
import { Arena } from './compare'
import { Character, Characters } from './character'
import { Film, House, LogOut, Settings as SettingsIcon, Sparkles, Sun, UserRound, UsersRound } from 'lucide-react'
import './index.css'

const MyLists = lazy(() => import('./lists').then(module => ({ default: module.MyLists })))
const MyMovieList = lazy(() => import('./lists').then(module => ({ default: module.MyMovieList })))

const nav = [
  { to: '/', label: 'Home', Icon: House },
  { to: '/movies', label: 'Movies', Icon: Film },
  { to: '/ai', label: 'AI Assistant', Icon: Sparkles, featured: true },
  { to: '/characters', label: 'Characters', Icon: UsersRound },
  { to: '/settings', label: 'Settings', Icon: Sun },
]

function RoutedApp() {
  const location = useLocation()
  const [session, setSession] = useState<import('@supabase/supabase-js').Session | null>(null)
  const [sessionLoading, setSessionLoading] = useState(true)
  const [avatarUrl, setAvatarUrl] = useState('')
  const [profileOpen, setProfileOpen] = useState(false)
  useEffect(() => {
    let active = true
    db.auth.getSession().then(({ data }) => { if (active) { setSession(data.session); setSessionLoading(false) } }).catch(() => { if (active) setSessionLoading(false) })
    const { data } = db.auth.onAuthStateChange((_event, nextSession) => { setSession(nextSession); setSessionLoading(false) })
    return () => { active = false; data.subscription.unsubscribe() }
  }, [])
  useEffect(() => {
    let active = true
    async function loadAvatar() {
      if (!session?.user.id) { if (active) setAvatarUrl(''); return }
      const url = await resolveProfileAvatar(session.user.id, session.user.user_metadata?.avatar_path, session.user.user_metadata?.avatar_url)
      if (active) setAvatarUrl(url)
    }
    void loadAvatar()
    const refresh = () => { void loadAvatar() }
    window.addEventListener(PROFILE_AVATAR_UPDATED, refresh)
    const timer = window.setInterval(refresh, 55 * 60 * 1000)
    return () => { active = false; window.removeEventListener(PROFILE_AVATAR_UPDATED, refresh); window.clearInterval(timer) }
  }, [session?.user.id, session?.user.user_metadata?.avatar_path, session?.user.user_metadata?.avatar_url])
  useEffect(() => { setProfileOpen(false) }, [location.pathname])
  const publicPaths = ['/login', '/signup', '/forgot-password', '/reset-password']
  const isPublic = publicPaths.includes(location.pathname)
  if (sessionLoading) return <main className="account-page"><p className="account-hint">Restoring your session…</p></main>
  if (!session && !isPublic) return <Navigate to="/login" replace />
  if (session && (location.pathname === '/login' || location.pathname === '/signup')) return <Navigate to="/" replace />
  if (isPublic) return <main className="app-main"><Routes>
    <Route path="/login" element={<Login />} />
    <Route path="/signup" element={<Signup />} />
    <Route path="/forgot-password" element={<ForgotPassword />} />
    <Route path="/reset-password" element={<ResetPassword />} />
  </Routes></main>
  const showProfileMenu = !location.pathname.startsWith('/settings')
  const username = session?.user.user_metadata?.username ?? session?.user.user_metadata?.full_name ?? session?.user.email?.split('@')[0] ?? 'MARVELVERSE user'
  return <>
    {showProfileMenu && <div className="mv-profile">
      <button type="button" className="mv-profile-trigger" aria-label="Open profile menu" aria-expanded={profileOpen} onClick={() => setProfileOpen(open => !open)}>
        {avatarUrl ? <img src={avatarUrl} alt="" onError={() => setAvatarUrl('')} /> : <UserRound aria-hidden="true" />}
      </button>
      {profileOpen && <div className="mv-profile-menu" role="menu" aria-label="Profile menu">
        <div className="mv-profile-menu-user"><strong>{username}</strong><span>{session?.user.email}</span></div>
        <Link role="menuitem" to="/settings/profile"><UserRound size={16} />Profile / Edit Profile</Link>
        <Link role="menuitem" to="/settings"><SettingsIcon size={16} />Settings</Link>
        <button type="button" role="menuitem" onClick={() => { setProfileOpen(false); void db.auth.signOut() }}><LogOut size={16} />Logout</button>
      </div>}
    </div>}
    <nav className="mv-nav">
      {nav.map(({ to, label, Icon, featured }) => <NavLink key={to} to={to} end={to === '/'} className={featured ? 'mv-nav-featured' : undefined} aria-label={featured ? label : undefined} title={featured ? label : undefined}>
        <Icon aria-hidden="true" />{!featured && <span>{label}</span>}
      </NavLink>)}
    </nav>
    <main className="app-main">
      <div key={location.pathname} className="page-transition"><Routes location={location}>
      <Route path="/" element={<Home />} />
      <Route path="/movies" element={<div className="p-5 md:p-10"><Movies /></div>} />
      <Route path="/characters" element={<div className="p-5 md:p-10"><Characters /></div>} />
      <Route path="/movies/:id" element={<Movie />} />
      <Route path="/series/:id" element={<Series />} />
      <Route path="/characters/:id" element={<Character />} />
      <Route path="/compare" element={<div className="p-5 md:p-10"><Arena /></div>} />
      <Route path="/ai" element={<div className="ai-page-wrap"><Ask /></div>} />
      <Route path="/settings" element={<div className="p-5 md:p-10"><Settings /></div>} />
      <Route path="/settings/favourites" element={<div className="p-5 md:p-10"><Favourites /></div>} />
      <Route path="/settings/lists" element={<Suspense fallback={<p className="p-5">Loading My Lists…</p>}><div className="p-5 md:p-10"><MyLists /></div></Suspense>} />
      <Route path="/settings/lists/:listId" element={<Suspense fallback={<p className="p-5">Loading movie list…</p>}><div className="p-5 md:p-10"><MyMovieList /></div></Suspense>} />
      <Route path="/login" element={<Login />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/settings/profile" element={<div className="p-5 md:p-10"><EditProfile /></div>} />
      <Route path="/settings/security" element={<div className="p-5 md:p-10"><SecuritySettings /></div>} />
      <Route path="/settings/privacy" element={<div className="p-5 md:p-10"><PrivacySettings /></div>} />
      <Route path="/help" element={<div className="p-5 md:p-10"><HelpPage /></div>} />
      <Route path="/legal" element={<div className="p-5 md:p-10"><LegalPage /></div>} />
      <Route path="*" element={<p>Page not found.</p>} />
      </Routes></div>
      <footer className="app-footer">Unofficial fan project, not affiliated with Marvel. This product uses the TMDB API but is not endorsed or certified by TMDB.</footer>
    </main>
  </>
}

function App() {
  if (!configured) return <p className="p-8">Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to apps/web/.env, then restart.</p>
  return <BrowserRouter><RoutedApp /></BrowserRouter>
}
createRoot(document.getElementById('root')!).render(<App />)
