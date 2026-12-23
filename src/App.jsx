import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import { getDailyAdvice } from './advice'
import WishJar from './WishJar'
import WishBurner from './WishBurner'
import './App.css'

const fmtDay = (start, n) => {
  const d = new Date(start + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}

/* ---------- page frame (header, status strip, sidebar, log, footer) ---------- */
function Frame({ session, status, burnId, onSignOut, children }) {
  const [guideOpen, setGuideOpen] = useState(false)
  const s = status && status.state !== 'none' && status.state !== 'error' ? status : null
  const done = s ? s.done_days : []
  const completed = s?.state === 'completed'
  const day = s ? s.day : 0
  const log = s ? [...done].reverse().slice(0, 3) : []

  const chipClass = (n) => {
    if (n === 13) return completed ? 'chip done' : day >= 13 ? 'chip now' : 'chip'
    if (done.includes(n)) return 'chip done'
    if (s && !completed && n === day) return 'chip now'
    return 'chip'
  }

  return (
    <div className="wrap">
      <div className="top">
        <span className="top-meta">NEW YEAR EDITION</span>
        {session && <button className="link" onClick={onSignOut}>SIGN OUT</button>}
      </div>

      <div className="hero">
        <div className="logo">
          13 WISHES
          <small>A NEW YEAR RITUAL</small>
        </div>
        <div className="hero-wm" aria-hidden="true">
          <b>13</b>
          <span>THIRTEEN ENTER<br />ONE REMAINS</span>
        </div>
        <div className="tag">
          MAKE
          <span>IT REAL</span>
        </div>
      </div>

      <div className="nav">
        <div className="nav-items">
          <span>RITUAL: <b>{!s ? 'NOT STARTED' : completed ? 'COMPLETE' : 'ACTIVE'}</b></span>
          <span>DAY: <b>{!s ? '-' : completed ? '13' : day < 1 ? 'STARTS TOMORROW' : `${Math.min(day, 12)} OF 12`}</b></span>
          <span>WISHES LEFT: <b>{s ? s.wishes_left : 13}</b></span>
        </div>
        <span className="nav-pill">
          OPENS: <b>00:05 {s?.timezone === 'Asia/Kolkata' || !s ? 'IST' : ''}</b>
        </span>
      </div>

      <div className="body">
        <div className="side">
          <div className="panel">
            <div className="ph">RITUAL PATH</div>
            <div className="chips">
              {Array.from({ length: 13 }, (_, i) => i + 1).map((n) => (
                <div key={n} className={chipClass(n)}>{n}</div>
              ))}
            </div>
            <div className="legend">Dark = done &middot; Outlined = today</div>
            <div className="panel-lip" />
          </div>

          <div className="panel">
            <div className="ph">SPOTLIGHT</div>
            <div className="spot-wrap">
              <p className="spot">
                {s
                  ? `Your ritual began on ${fmtDay(s.start_date, 0)}. You will never be told which wish left.`
                  : 'Write thirteen wishes. One leaves each day. One remains.'}
              </p>
              <button
                type="button"
                className="spot-toggle"
                aria-expanded={guideOpen}
                aria-controls="spot-guide"
                onClick={() => setGuideOpen((o) => !o)}
              >
                <span>HOW IT WORKS</span>
                <span className="spot-caret" aria-hidden="true" />
              </button>
              <div id="spot-guide" className={`spot-more ${guideOpen ? 'is-open' : ''}`} aria-hidden={!guideOpen}>
                <div>
                  <ol className="spot-steps">
                    <li><b>Sign in</b> with your email and the 6-digit code we send you.</li>
                    <li><b>Write 13 wishes</b>, one at a time. Press Enter to fold each one into the jar.</li>
                    <li><b>Begin the ritual.</b> Your wishes are sealed. You cannot read them again.</li>
                    <li><b>Each day opens at 00:05 IST.</b> Press Fulfil My Wish once to burn one random wish. You are never told which.</li>
                    <li><b>Forget a day?</b> One wish still leaves on its own when that day closes.</li>
                    <li><b>After 12 days,</b> one wish remains. On day 13 it is emailed to you. It is yours to make real.</li>
                  </ol>
                </div>
              </div>
            </div>
            <div className="panel-lip" />
          </div>

          <WishBurner burnTrigger={burnId} />
        </div>

        <div className="main">
          {children}
          <div className="panel">
            <div className="ph">RITUAL LOG</div>
            <div className="log-list">
              {log.length === 0 && (
                <div className="log">
                  <b>-</b>
                  <span>Nothing yet. Your first day opens after you begin.</span>
                </div>
              )}
              {log.map((n) => (
                <div className="log" key={n}>
                  <b>{fmtDay(s.start_date, n)}</b>
                  <span>A wish was fulfilled</span>
                </div>
              ))}
            </div>
            <div className="panel-lip has-meta">
              <span>DAILY RELEASE 00:05 &rsaquo;</span>
            </div>
          </div>
        </div>
      </div>

      <div className="foot">
        <span>&copy;2026 13 WISHES &middot; ALL RIGHTS RESERVED</span>
        <span className="foot-right">
          <span>FEEL THE RITUAL</span>
          <span className="foot-badge" aria-hidden="true" />
        </span>
      </div>
    </div>
  )
}

/* ---------- login: email, then 6-digit code ---------- */
function Login() {
  const [step, setStep] = useState('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  async function sendCode(e) {
    e.preventDefault()
    setBusy(true); setMsg('')
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(), options: { shouldCreateUser: true },
    })
    setBusy(false)
    if (error) setMsg(error.message)
    else setStep('code')
  }

  async function verify(e) {
    e.preventDefault()
    setBusy(true); setMsg('')
    const token = code.trim()
    let { error } = await supabase.auth.verifyOtp({ email: email.trim(), token, type: 'email' })
    if (error) {
      const retry = await supabase.auth.verifyOtp({ email: email.trim(), token, type: 'signup' })
      error = retry.error
    }
    setBusy(false)
    if (error) setMsg('That code is wrong or has expired. Check the newest email, or request a new code.')
  }

  return (
    <div className="panel panel-main">
      <div className="ph">WELCOME TO 13 WISHES</div>
      <div className="content">
        <div className="copy">
          <h2>{step === 'email' ? 'Sign in with your email' : 'Enter your code'}</h2>
          <p>
            Between one year and the next, there is a quiet stretch where anything still feels
            possible. Write thirteen wishes. Each day one quietly steps aside, and you are never
            told which. Only one remains, and it will find its way to your inbox.
          </p>
          {step === 'email' ? (
            <form onSubmit={sendCode}>
              <label className="lbl" htmlFor="email">EMAIL ADDRESS</label>
              <input id="email" className="field" type="email" required autoComplete="email"
                value={email} onChange={(e) => setEmail(e.target.value)} />
              <button className="gbtn" disabled={busy}>{busy ? 'SENDING...' : 'SEND CODE'}</button>
            </form>
          ) : (
            <form onSubmit={verify}>
              <label className="lbl" htmlFor="code">6-DIGIT CODE SENT TO {email.toUpperCase()}</label>
              <input id="code" className="field" inputMode="numeric" autoComplete="one-time-code"
                required maxLength={10} value={code} onChange={(e) => setCode(e.target.value)} />
              <button className="gbtn" disabled={busy}>{busy ? 'CHECKING...' : 'ENTER'}</button>
              <button type="button" className="link dark" onClick={() => { setStep('email'); setCode(''); setMsg('') }}>
                Use a different email
              </button>
            </form>
          )}
          {msg && <p className="msg" role="alert">{msg}</p>}
        </div>
        <WishJar count={13} caption="13 WISHES · NEW YEAR RITUAL" />
      </div>
      <div className="panel-lip" />
    </div>
  )
}

/* ---------- enter 13 wishes: jar starts empty and fills 1 -> 13 on Enter ---------- */
function Wishes({ onStarted }) {
  const [list, setList] = useState(Array(13).fill(''))
  const [i, setI] = useState(0)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const areaRef = useRef(null)
  const review = i === 13
  const set = (v) => setList((l) => l.map((x, k) => (k === i ? v : x)))

  useEffect(() => {
    if (!review) areaRef.current?.focus()
  }, [i, review])

  function next(e) {
    e.preventDefault()
    if (list[i].trim()) setI(i + 1)
  }

  function onWishKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      if (list[i].trim()) setI(i + 1)
    }
  }

  async function begin() {
    setBusy(true); setMsg('')
    const { error } = await supabase.rpc('start_ritual', {
      p_wishes: list.map((w) => w.trim()), p_timezone: 'Asia/Kolkata',
    })
    setBusy(false)
    if (error) {
      if (error.message.includes('already_started')) onStarted()
      else if (error.message.includes('email_not_verified')) setMsg('Your email is not verified yet. Sign in again with a code.')
      else setMsg('Something went wrong. Check that all 13 wishes are filled in and try again.')
    } else onStarted()
  }

  return (
    <div className="panel panel-main">
      <div className="ph">{review ? 'READY TO BEGIN' : `WISH ${i + 1} OF 13`}</div>
      <div className="content">
        <div className="copy">
          {!review ? (
            <form onSubmit={next}>
              <h2>Wish {i + 1}</h2>
              <p>Write one wish and press Enter to fold and drop it into the jar.</p>
              <label className="lbl" htmlFor="wish">YOUR WISH</label>
              <textarea
                ref={areaRef}
                id="wish"
                className="field area"
                rows={5}
                maxLength={280}
                autoFocus
                value={list[i]}
                onChange={(e) => set(e.target.value)}
                onKeyDown={onWishKeyDown}
              />
              <div className="count">
                <span>Press Enter to add</span>
                <span>{list[i].length} / 280</span>
              </div>
              <div className="btns">
                {i > 0 && <button type="button" className="gbtn alt" onClick={() => setI(i - 1)}>BACK</button>}
                <button className="gbtn" disabled={!list[i].trim()}>{i === 12 ? 'FINISH' : 'NEXT'}</button>
              </div>
            </form>
          ) : (
            <>
              <h2>All thirteen are folded inside</h2>
              <p>
                Once you begin, your wishes are sealed. You will not be able to read them again,
                and one will leave each day starting tomorrow at 00:05. Only the last one is sent to you.
              </p>
              <div className="btns">
                <button className="gbtn alt" onClick={() => setI(12)} disabled={busy}>BACK</button>
                <button className="gbtn" onClick={begin} disabled={busy}>{busy ? 'BEGINNING...' : 'BEGIN THE RITUAL'}</button>
              </div>
              {msg && <p className="msg" role="alert">{msg}</p>}
            </>
          )}
        </div>
        <WishJar
          count={i}
          caption={i === 0 ? 'JAR IS EMPTY · 0 OF 13' : review ? 'ALL 13 FOLDED INSIDE' : `${i} OF 13 IN THE JAR`}
        />
      </div>
      <div className="panel-lip" />
    </div>
  )
}

/* ---------- daily ritual: jar + "FULFIL MY WISH" button underneath ---------- */
function Ritual({ status, userId, onChange, onFulfilBurn }) {
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [releasedFrom, setReleasedFrom] = useState(null)

  const locked = status.day < 1
  const done = status.today_done
  const advice = getDailyAdvice(`${userId || 'ritual'}:${status.start_date || ''}`, Math.max(0, status.day))

  // Drop one folded piece immediately on RPC success without flickering when status refreshes
  const jarCount =
    releasedFrom !== null && status.wishes_left === releasedFrom
      ? Math.max(0, status.wishes_left - 1)
      : status.wishes_left

  async function fulfil() {
  if (busy || done || locked) return
  setBusy(true); setMsg('')
  const { data, error } = await supabase.rpc('fulfil_today')
  if (error) {
    setMsg('Could not fulfil today\u2019s wish. Please try again.')
  } else {
    if (data?.result === 'removed') {
      setReleasedFrom(status.wishes_left)
      onFulfilBurn()
    }
    await onChange()
  }
  setBusy(false)
}

  return (
    <div className="panel panel-main">
      <div className="ph">TODAY&rsquo;S WISH</div>
      <div className="content">
        <div className="copy">
          <h2>{locked ? 'Your ritual begins tomorrow' : done ? 'Today\u2019s wish is fulfilled' : `Day ${status.day} is open`}</h2>
          <blockquote className="advice">
            <span className="advice-lbl">{locked ? 'NOTE FOR THE EVE' : `DAY ${status.day} NOTE`}</span>
            {advice}
          </blockquote>
          <p>
            {locked
              ? 'Come back tomorrow after 00:05 and press Fulfil My Wish below the jar to let the first wish go.'
              : done
                ? 'Come back after 00:05 and the next day opens. By day 13, only one wish remains.'
                : 'Press Fulfil My Wish below the jar to release one folded wish into the flames. If you forget, it leaves on its own at 00:05.'}
          </p>
          {msg && <p className="msg" role="alert">{msg}</p>}
        </div>
        <WishJar
          count={jarCount}
          caption={`${jarCount} ${jarCount === 1 ? 'WISH' : 'WISHES'} IN JAR`}
        >
          <button
            type="button"
            className="gbtn jar-btn"
            onClick={fulfil}
            disabled={busy || done || locked}
          >
            {locked
              ? 'OPENS AT 00:05'
              : busy
                ? 'RELEASING...'
                : done
                  ? 'WISH FULFILLED'
                  : 'FULFIL MY WISH'}
          </button>
        </WishJar>
      </div>
      <div className="panel-lip" />
    </div>
  )
}

/* ---------- day 13: final wish is emailed ---------- */
function Final() {
  return (
    <div className="panel panel-main">
      <div className="ph">YOUR LAST WISH</div>
      <div className="content">
        <div className="copy">
          <h2>One wish remains</h2>
          <p>
            Twelve days have passed and twelve wishes have gone. The one that stayed is on its way to
            your inbox. If it does not arrive within a few minutes, check your spam folder.
          </p>
          <p>It is yours to make real.</p>
        </div>
        <WishJar count={1} glowLast caption="1 FINAL WISH REMAINS" />
      </div>
      <div className="panel-lip" />
    </div>
  )
}

export default function App() {
  const [session, setSession] = useState(undefined)
  const [status, setStatus] = useState(null)
  const [burnId, setBurnId] = useState(0)

  const triggerBurn = useCallback(() => setBurnId((n) => n + 1), [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  // App(): refresh
const refresh = useCallback(async () => {
  const { data, error } = await supabase.rpc('ritual_status')
  setStatus((prev) => (error ? prev ?? { state: 'error' } : data))
}, [])

  useEffect(() => {
    if (!session) { setStatus(null); return }
    refresh()
    const t = setInterval(refresh, 60000)
    const onVis = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onVis)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVis) }
  }, [session, refresh])

  let main
  if (session === undefined) main = <div className="panel panel-main"><div className="ph">LOADING</div></div>
  else if (!session) main = <Login />
  else if (!status) main = <div className="panel panel-main"><div className="ph">LOADING</div></div>
  // App(): add this branch before the `status.state === 'none'` line
else if (status.state === 'error') main = (
  <div className="panel panel-main">
    <div className="ph">COULD NOT LOAD</div>
    <div className="content"><div className="copy">
      <p>We couldn't load your ritual. Check your connection and refresh the page.</p>
    </div></div>
  </div>
)
  else if (status.state === 'none') main = <Wishes onStarted={refresh} />
  else if (status.state === 'completed' || status.day >= 13) main = <Final />
  else main = <Ritual status={status} userId={session.user.id} onChange={refresh} onFulfilBurn={triggerBurn} />

  return (
    <Frame session={session} status={status} burnId={burnId} onSignOut={() => supabase.auth.signOut()}>
      {main}
    </Frame>
  )
}