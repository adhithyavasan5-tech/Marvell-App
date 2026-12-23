import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { Session } from '@supabase/supabase-js'
import { ArrowLeft, Eye, EyeOff, Shield, UserRound, LockKeyhole, CircleHelp, FileText, LogOut, Heart, ListVideo } from 'lucide-react'
import { db } from './db'
import marvelverseLogo from './marvelverse-logo.png'
import { createProfileAvatarSignedUrl, PROFILE_AVATAR_UPDATED, resolveProfileAvatar } from './profile-avatar'

const questions = [
  { title: 'Log in', subtitle: 'Enter your credentials to access your Marvel universe.', submit: 'Log in' },
  { title: 'Create new account', subtitle: 'Build your place in the Marvelverse.', submit: 'Create account' },
]

function AuthFrame({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return <section className="account-page"><div className="account-panel"><Link to="/" className="account-brand"><img src={marvelverseLogo} alt="MARVELVERSE" /></Link><div className="account-rule" />
    <h1>{title}</h1><p className="account-subtitle">{subtitle}</p>{children}</div></section>
}
function Field({ label, children }: { label: string; children: ReactNode }) { return <label className="account-field"><span>{label}</span>{children}</label> }
function PasswordInput({ label, value, onChange, autoComplete }: { label: string; value: string; onChange: (v: string) => void; autoComplete: string }) {
  const [show, setShow] = useState(false)
  return <Field label={label}><span className="account-password"><input required type={show ? 'text' : 'password'} value={value} onChange={e => onChange(e.target.value)} autoComplete={autoComplete} /><button type="button" className="account-eye" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? <EyeOff /> : <Eye />}</button></span></Field>
}
function Feedback({ text, kind = 'error' }: { text: string; kind?: 'error' | 'success' }) { return text ? <p className={`account-feedback ${kind}`} role="status">{text}</p> : null }
async function makeAvatarWebp(source: File) {
  const bitmap = await createImageBitmap(source)
  try {
    for (const maxSide of [1800, 1400, 1000]) {
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Your browser could not prepare this image.')
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      for (const quality of [.84, .72, .6]) {
        const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error('Your browser could not convert this image to WEBP.')), 'image/webp', quality))
        if (blob.size <= 5 * 1024 * 1024) return new File([blob], 'avatar.webp', { type: 'image/webp', lastModified: Date.now() })
      }
    }
    throw new Error('The resized image is still larger than the 5 MB Storage limit.')
  } finally { bitmap.close() }
}

export function Login() {
  const navigate = useNavigate(), [email, setEmail] = useState(''), [password, setPassword] = useState(''), [busy, setBusy] = useState(false), [message, setMessage] = useState('')
  async function submit(e: FormEvent) { e.preventDefault(); setBusy(true); setMessage(''); const { error } = await db.auth.signInWithPassword({ email, password }); setBusy(false); if (error) setMessage(error.message); else navigate('/') }
  return <AuthFrame title="Welcome back" subtitle={questions[0].subtitle}><form className="account-form" onSubmit={submit}><Field label="Email address"><input required type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></Field><PasswordInput label="Password" value={password} onChange={setPassword} autoComplete="current-password" /><div className="account-form-meta"><Link to="/forgot-password">Forgot password?</Link></div><Feedback text={message} /><button className="account-primary" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button></form><p className="account-switch">Don’t have an account? <Link to="/signup">Sign up</Link></p></AuthFrame>
}

export function Signup() {
  const navigate = useNavigate(), [username, setUsername] = useState(''), [email, setEmail] = useState(''), [password, setPassword] = useState(''), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [success, setSuccess] = useState(false)
  async function submit(e: FormEvent) { e.preventDefault(); setBusy(true); setMessage(''); const { data, error } = await db.auth.signUp({ email, password, options: { data: { username } } }); setBusy(false); if (error) setMessage(error.message); else if (data.session) navigate('/'); else { setSuccess(true); setMessage('Account created. Check your email to confirm your address, then log in.') } }
  return <AuthFrame title={questions[1].title} subtitle={questions[1].subtitle}><form className="account-form" onSubmit={submit}><Field label="Username"><input required minLength={2} maxLength={40} value={username} onChange={e => setUsername(e.target.value)} autoComplete="username" /></Field><Field label="Email address"><input required type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></Field><PasswordInput label="Password" value={password} onChange={setPassword} autoComplete="new-password" /><p className="account-hint">Use at least 8 characters. Your email is used to sign in and recover access.</p><Feedback text={message} kind={success ? 'success' : 'error'} /><button className="account-primary" disabled={busy}>{busy ? 'Creating account…' : questions[1].submit}</button></form><p className="account-switch">Already registered? <Link to="/login">Log in</Link></p></AuthFrame>
}

export function ForgotPassword() {
  const [email, setEmail] = useState(''), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [success, setSuccess] = useState(false)
  async function submit(e: FormEvent) { e.preventDefault(); setBusy(true); setMessage(''); const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/reset-password` }); setBusy(false); setSuccess(!error); setMessage(error?.message ?? 'If an account exists for that email, a password reset link is on its way.') }
  return <AuthFrame title="Forgot password" subtitle="Use the secure reset link sent to your account email."><form className="account-form" onSubmit={submit}><Field label="Email address"><input required type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></Field><Feedback text={message} kind={success ? 'success' : 'error'} /><button className="account-primary" disabled={busy}>{busy ? 'Sending…' : 'Send reset link'}</button></form><p className="account-switch"><Link to="/login">Back to log in</Link></p></AuthFrame>
}

export function ResetPassword() {
  const navigate = useNavigate(), [password, setPassword] = useState(''), [confirm, setConfirm] = useState(''), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [success, setSuccess] = useState(false)
  async function submit(e: FormEvent) { e.preventDefault(); setMessage(''); if (password.length < 8) return setMessage('Use at least 8 characters.'); if (password !== confirm) return setMessage('Passwords do not match.'); setBusy(true); const { error } = await db.auth.updateUser({ password }); setBusy(false); if (error) setMessage(error.message); else { setSuccess(true); setMessage('Password changed. You can now log in with your new password.'); setTimeout(() => navigate('/login'), 1400) } }
  return <AuthFrame title="Choose a new password" subtitle="Set a new password for your account."><form className="account-form" onSubmit={submit}><PasswordInput label="New password" value={password} onChange={setPassword} autoComplete="new-password" /><PasswordInput label="Confirm new password" value={confirm} onChange={setConfirm} autoComplete="new-password" /><Feedback text={message} kind={success ? 'success' : 'error'} /><button className="account-primary" disabled={busy}>{busy ? 'Updating…' : 'Change password'}</button></form></AuthFrame>
}

function AccountLayout({ title, description, children }: { title: string; description: string; children: ReactNode }) { return <section className="settings-page"><header className="settings-heading"><p className="settings-kicker">MARVELVERSE / ACCOUNT</p><h1>{title}</h1><p>{description}</p></header>{children}</section> }
function SettingLink({ to, icon: Icon, title, note }: { to: string; icon: typeof UserRound; title: string; note: string }) { return <Link className="settings-link" to={to}><span className="settings-link-icon"><Icon /></span><span><strong>{title}</strong><small>{note}</small></span><span className="settings-arrow">›</span></Link> }

export function Settings() {
  const [session, setSession] = useState<Session | null>(null), [loading, setLoading] = useState(true), [busy, setBusy] = useState(false), [message, setMessage] = useState('')
  const [avatarUrl, setAvatarUrl] = useState(''), [avatarFile, setAvatarFile] = useState<File | null>(null), [avatarPreview, setAvatarPreview] = useState(''), [avatarMessage, setAvatarMessage] = useState(''), [avatarSuccess, setAvatarSuccess] = useState(false)
  useEffect(() => { db.auth.getSession().then(async ({ data }) => { setSession(data.session); setLoading(false) }); const { data } = db.auth.onAuthStateChange((_event, next) => { setSession(next); setLoading(false) }); return () => data.subscription.unsubscribe() }, [])
  useEffect(() => {
    let active = true
    async function loadAvatar() {
      if (!session?.user.id) { if (active) setAvatarUrl(''); return }
      const url = await resolveProfileAvatar(session.user.id, session.user.user_metadata?.avatar_path, session.user.user_metadata?.avatar_url)
      if (active) setAvatarUrl(url)
    }
    void loadAvatar()
    return () => { active = false }
  }, [session?.user.id, session?.user.user_metadata?.avatar_path, session?.user.user_metadata?.avatar_url])
  useEffect(() => { if (!avatarFile) { setAvatarPreview(''); return } const url = URL.createObjectURL(avatarFile); setAvatarPreview(url); return () => URL.revokeObjectURL(url) }, [avatarFile])
  async function logout() { setBusy(true); const { error } = await db.auth.signOut(); setBusy(false); setMessage(error?.message ?? 'You have been logged out.') }
  function selectAvatar(file?: File) {
    setAvatarMessage(''); setAvatarSuccess(false)
    if (!file) return
    const type = file.type.toLowerCase(), name = file.name.toLowerCase()
    if (!['image/jpeg','image/jpg','image/png','image/webp'].includes(type) && !/\.(?:jpe?g|png|webp)$/.test(name)) return setAvatarMessage('Choose a JPG, JPEG, PNG or WEBP image.')
    if (file.size > 20 * 1024 * 1024) return setAvatarMessage('Choose an image smaller than 20 MB so it can be safely resized.')
    setAvatarFile(file)
  }
  async function saveAvatar() {
    if (!session || !avatarFile) return
    setBusy(true); setAvatarMessage(''); setAvatarSuccess(false)
    const { data: authData, error: authError } = await db.auth.getUser()
    if (authError || !authData.user) { setBusy(false); setAvatarMessage('Your session could not be verified. Sign in again before uploading.'); return }
    if (authData.user.id !== session.user.id) { setBusy(false); setAvatarMessage('The signed-in account changed. Refresh Settings and try again.'); return }
    let webp: File
    try { webp = await makeAvatarWebp(avatarFile) } catch (error) { setBusy(false); setAvatarMessage(error instanceof Error ? error.message : 'Could not prepare this image.'); return }
    if (webp.size > 5 * 1024 * 1024) { setBusy(false); setAvatarMessage('The converted WEBP image exceeds the 5 MB upload limit. Choose a smaller image.'); return }
    const unique = crypto.randomUUID()
    const path = `${authData.user.id}/avatar-${unique}.webp`
    const { data: profile, error: profileReadError } = await db.from('profiles').select('avatar_path').eq('id', authData.user.id).maybeSingle()
    if (profileReadError) { setBusy(false); setAvatarMessage(`Could not read your profile before upload: ${profileReadError.message}`); return }
    const previousPath = profile?.avatar_path ?? session.user.user_metadata?.avatar_path
    const { error: uploadError } = await db.storage.from('user-avatars').upload(path, webp, { upsert: false, contentType: 'image/webp', cacheControl: '3600' })
    if (uploadError) {
      setBusy(false)
      setAvatarMessage(`Upload failed (user-avatars INSERT): ${uploadError.message}`); return
    }
    const { error: profileError } = await db.from('profiles').upsert({ id: authData.user.id, avatar_path: path }, { onConflict: 'id' })
    if (profileError) { await db.storage.from('user-avatars').remove([path]); setBusy(false); setAvatarMessage(`Image uploaded, but saving profiles.avatar_path failed: ${profileError.message}`); return }
    const { error: metadataError } = await db.auth.updateUser({ data: { avatar_path: path, avatar_url: null } })
    let signedUrl: string
    try { signedUrl = await createProfileAvatarSignedUrl(authData.user.id, path) }
    catch (error) {
      const detail = error instanceof Error ? error.message : String(error)
      setBusy(false); setAvatarFile(null); setAvatarUrl(''); setAvatarSuccess(false)
      setAvatarMessage(`Image was uploaded and saved as ${path}, but preview signing failed: ${detail}. The object was kept; no duplicate was uploaded.`)
      window.dispatchEvent(new Event(PROFILE_AVATAR_UPDATED))
      return
    }
    let cleanupMessage = ''
    if (previousPath && previousPath !== path) {
      const { error: removeError } = await db.storage.from('user-avatars').remove([previousPath])
      if (removeError) cleanupMessage = ' Image updated, but the previous file could not be removed.'
    }
    setBusy(false); setAvatarUrl(signedUrl); setAvatarFile(null); setAvatarSuccess(true)
    setAvatarMessage(`Profile image updated.${cleanupMessage}${metadataError ? ` Auth metadata sync failed: ${metadataError.message}` : ''}`)
    window.dispatchEvent(new Event(PROFILE_AVATAR_UPDATED))
  }
  async function removeAvatar() {
    if (!session) return
    setBusy(true); setAvatarMessage(''); setAvatarSuccess(false)
    const { data: profile, error: profileReadError } = await db.from('profiles').select('avatar_path').eq('id', session.user.id).maybeSingle()
    if (profileReadError) { setBusy(false); setAvatarMessage(`Could not read your profile before removal: ${profileReadError.message}`); return }
    const path = profile?.avatar_path ?? session.user.user_metadata?.avatar_path
    const { error } = await db.from('profiles').upsert({ id: session.user.id, avatar_path: null }, { onConflict: 'id' })
    if (error) { setBusy(false); setAvatarMessage(`Could not clear profiles.avatar_path: ${error.message}`); return }
    const { error: metadataError } = await db.auth.updateUser({ data: { avatar_url: null, avatar_path: null } })
    let cleanupMessage = ''
    if (path) { const { error: removeError } = await db.storage.from('user-avatars').remove([path]); if (removeError) cleanupMessage = ` Profile reference cleared, but Storage cleanup failed: ${removeError.message}` }
    setBusy(false)
    if (metadataError) cleanupMessage += ` Auth metadata sync failed: ${metadataError.message}`
    setAvatarUrl(''); setAvatarFile(null); setAvatarSuccess(true); setAvatarMessage('Profile image removed.')
    if (cleanupMessage) setAvatarMessage(`Profile image removed.${cleanupMessage}`)
    window.dispatchEvent(new Event(PROFILE_AVATAR_UPDATED))
  }
  if (loading) return <AccountLayout title="Settings" description="Loading account…"><p className="account-hint">Checking your session.</p></AccountLayout>
  if (!session) return <AccountLayout title="Settings" description="Manage your account and preferences."><div className="settings-card"><p>Log in to manage your profile and password.</p><Link className="account-primary inline" to="/login">Log in</Link></div></AccountLayout>
  const metadata = session.user.user_metadata ?? {}
  const username = metadata.username ?? metadata.full_name ?? session.user.email?.split('@')[0] ?? 'MARVELVERSE user'
  return <AccountLayout title="Settings" description="Manage your account and preferences."><section className="settings-profile" aria-label="Profile summary">
    <div className="settings-profile-avatar">{(avatarPreview || avatarUrl) ? <img src={avatarPreview || avatarUrl} alt={`${username} profile`} /> : <span>{String(username).slice(0,1).toUpperCase()}</span>}</div>
    <div className="settings-profile-copy"><strong>{username}</strong><span>{session.user.email}</span></div>
    <div className="settings-profile-actions"><label className="settings-photo-button">{avatarUrl || avatarFile ? 'Change photo' : 'Add photo'}<input type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" onChange={event => selectAvatar(event.target.files?.[0])} aria-label="Choose profile photo" /></label>
      {avatarFile && <button type="button" className="settings-photo-button primary" disabled={busy} onClick={saveAvatar}>{busy ? 'Saving…' : 'Save photo'}</button>}
      {(avatarUrl || avatarFile) && <button type="button" className="settings-photo-button quiet" disabled={busy} onClick={removeAvatar}>Remove</button>}
      <Link className="settings-profile-edit" to="/settings/profile">Edit profile</Link>
    </div>
    <Feedback text={avatarMessage} kind={avatarSuccess ? 'success' : 'error'} />
  </section><div className="settings-section"><h2>Account</h2><div className="settings-list"><SettingLink to="/settings/profile" icon={UserRound} title="Edit profile" note="Update your name and email address" /><SettingLink to="/settings/security" icon={LockKeyhole} title="Security & password" note="Change your password securely" /><SettingLink to="/forgot-password" icon={LockKeyhole} title="Forgot password?" note="Reset your password using Supabase’s secure email link" /><SettingLink to="/settings/privacy" icon={Shield} title="Privacy & permissions" note="Review account and data controls" /></div></div><div className="settings-section"><h2>Your collection</h2><div className="settings-list"><SettingLink to="/settings/favourites" icon={Heart} title="Favourites" note="Your saved movies and series" /><SettingLink to="/settings/lists" icon={ListVideo} title="My Lists" note="Create and arrange personal movie collections" /></div></div><div className="settings-section"><h2>Support & about</h2><div className="settings-list"><SettingLink to="/help" icon={CircleHelp} title="Help center & FAQ" note="Get help with your account" /><SettingLink to="/legal" icon={FileText} title="Terms & privacy" note="Project and data information" /></div></div><button className="account-secondary logout-button" disabled={busy} onClick={logout}><LogOut size={17} />{busy ? 'Logging out…' : 'Log out'}</button><Feedback text={message} kind="success" /></AccountLayout>
}

export function EditProfile() {
  const [session, setSession] = useState<Session | null>(null), [name, setName] = useState(''), [email, setEmail] = useState(''), [avatarUrl, setAvatarUrl] = useState(''), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [success, setSuccess] = useState(false)
  useEffect(() => { db.auth.getSession().then(({ data }) => { const s = data.session; setSession(s); setName(s?.user.user_metadata?.full_name ?? s?.user.user_metadata?.username ?? ''); setEmail(s?.user.email ?? '') }) }, [])
  useEffect(() => { let active = true; if (session?.user.id) void resolveProfileAvatar(session.user.id, session.user.user_metadata?.avatar_path, session.user.user_metadata?.avatar_url).then(url => { if (active) setAvatarUrl(url) }); else setAvatarUrl(''); return () => { active = false } }, [session?.user.id, session?.user.user_metadata?.avatar_path, session?.user.user_metadata?.avatar_url])
  async function submit(e: FormEvent) { e.preventDefault(); if (!session) return; setBusy(true); setMessage(''); setSuccess(false); const { error: profileError } = await db.from('profiles').upsert({ id: session.user.id, username: session.user.user_metadata?.username ?? null, full_name: name.trim() }, { onConflict: 'id' }); if (profileError) { setBusy(false); setMessage(profileError.message); return } const changedEmail = email.trim() !== session.user.email; const { error } = await db.auth.updateUser({ data: { full_name: name.trim() }, ...(changedEmail ? { email: email.trim() } : {}) }); setBusy(false); setSuccess(!error); setMessage(error?.message ?? (changedEmail ? 'Profile saved. Check your new email to confirm the address change.' : 'Profile saved.')) }
  return <AccountLayout title="Edit profile" description="Update the details associated with your account."><Link to="/settings" className="settings-back"><ArrowLeft size={16} /> Settings</Link><form className="settings-card account-form" onSubmit={submit}><div className="profile-avatar">{avatarUrl ? <img src={avatarUrl} alt={`${name || email} profile`} /> : (name.trim()[0] ?? email[0] ?? 'M').toUpperCase()}</div><p className="account-hint">Manage your profile photo from Settings.</p><Field label="Full name"><input value={name} onChange={e => setName(e.target.value)} maxLength={100} autoComplete="name" /></Field><Field label="Email address"><input required type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="email" /></Field><Feedback text={message} kind={success ? 'success' : 'error'} /><button className="account-primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></form></AccountLayout>
}

export function SecuritySettings() {
  const [session, setSession] = useState<Session | null>(null), [current, setCurrent] = useState(''), [password, setPassword] = useState(''), [confirm, setConfirm] = useState(''), [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [success, setSuccess] = useState(false)
  useEffect(() => { db.auth.getSession().then(({ data }) => setSession(data.session)) }, [])
  async function submit(e: FormEvent) { e.preventDefault(); if (!session?.user.email) return setMessage('Log in again to change your password.'); if (password.length < 8) return setMessage('Use at least 8 characters.'); if (password !== confirm) return setMessage('Passwords do not match.'); setBusy(true); setMessage(''); const { error: verifyError } = await db.auth.signInWithPassword({ email: session.user.email, password: current }); if (verifyError) { setBusy(false); return setMessage('Current password is incorrect.') } const { error } = await db.auth.updateUser({ password }); setBusy(false); setSuccess(!error); setMessage(error?.message ?? 'Password updated successfully.') }
  return <AccountLayout title="Security & password" description="Verify your current password before setting a new one."><Link to="/settings" className="settings-back"><ArrowLeft size={16} /> Settings</Link><form className="settings-card account-form" onSubmit={submit}><PasswordInput label="Current password" value={current} onChange={setCurrent} autoComplete="current-password" /><PasswordInput label="New password" value={password} onChange={setPassword} autoComplete="new-password" /><PasswordInput label="Confirm new password" value={confirm} onChange={setConfirm} autoComplete="new-password" /><p className="account-hint">Recovery uses a secure link sent to your registered email. Security questions are not configured for this account system.</p><Feedback text={message} kind={success ? 'success' : 'error'} /><button className="account-primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></form></AccountLayout>
}

export function PrivacySettings() { return <AccountLayout title="Privacy & permissions" description="Controls currently available for this account."><Link to="/settings" className="settings-back"><ArrowLeft size={16} /> Settings</Link><div className="settings-card"><h2>Account data</h2><p>Your profile data is stored in your Supabase account. Profile access is restricted to the signed-in account by the project’s row-level security policy.</p><p>This app does not currently provide additional privacy toggles or permission settings.</p></div></AccountLayout> }
export function HelpPage() { return <AccountLayout title="Help center & FAQ" description="Account help for MARVELVERSE."><div className="settings-card"><h2>How do I reset my password?</h2><p>Use the <Link to="/forgot-password">Forgot password</Link> flow. Supabase sends a secure reset link to your account email.</p><h2>How do I change my email?</h2><p>Open Edit profile and save the new address. Confirm the change using the email sent to you.</p><h2>Can I add a profile photo?</h2><p>Open Settings to upload, replace, or remove your profile photo.</p></div></AccountLayout> }
export function LegalPage() { return <AccountLayout title="Terms & privacy" description="Project information."><div className="settings-card"><h2>MARVELVERSE</h2><p>This is an unofficial fan project and is not affiliated with Marvel. Movie data and images are provided through TMDB; this product is not endorsed or certified by TMDB.</p><p>Account sign-in, email verification, and password reset are handled by the configured Supabase project. This workspace does not include published Terms of Service or Privacy Policy documents.</p></div></AccountLayout> }
