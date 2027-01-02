import { useEffect, useState } from "react";
import {
  AlertCircle,
  Bus,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  LogOut,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { api } from "./api.js";
import Dashboard from "./Dashboard.jsx";
import DriverScreen from "./DriverScreen.jsx";
import StudentScreen from "./StudentScreen.jsx";
import campus from "./assets/campus.jpg";

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(() => Boolean(sessionStorage.getItem("token")));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

  useEffect(() => {
    const token = sessionStorage.getItem("token");
    if (!token) return;
    let cancelled = false;
    api("/auth/me")
      .then((me) => {
        if (!cancelled) setUser(me);
      })
      .catch(() => {
        sessionStorage.removeItem("token");
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function logout() {
    sessionStorage.removeItem("token");
    setUser(null);
  }

  async function login(event) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.target));
    setError("");
    setBusy(true);
    try {
      const data = await api("/auth/login", "POST", form);
      sessionStorage.setItem("token", data.token);
      setUser(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (checking) {
    return (
      <main className="session-loading" aria-busy="true">
        <div className="session-card">
          <Loader2 size={24} className="spin" aria-hidden="true" />
          <p>Verifying session…</p>
        </div>
      </main>
    );
  }

  if (user?.role === "admin") return <Dashboard user={user} onLogout={logout} />;
  if (user?.role === "driver") return <DriverScreen user={user} onLogout={logout} />;
  if (user?.role === "student") return <StudentScreen user={user} onLogout={logout} />;

  return (
    <main className="login-page">
      <div className="login-shell">
        <section className="login-showcase" aria-label="University of Layyah Transport System">
          <img src={campus} alt="University of Layyah main building" className="login-photo" />
          <div className="login-scrim" aria-hidden="true" />
          <div className="login-showcase-content">
            <div className="login-brand">
              <span className="login-brand-mark">
                <Bus size={20} aria-hidden="true" />
              </span>
              <div>
                <strong>UL Bus Tracking</strong>
                <small>University of Layyah</small>
              </div>
            </div>
            <div className="login-highlights">
              <span className="login-pill">
                <ShieldCheck size={14} aria-hidden="true" />
                Transport Operations Portal
              </span>
              <h2>Smart University Bus Tracking &amp; Management</h2>
              <p>
                Centralized administration for campus fleet vehicles, route sequences, geofenced stops,
                and driver and student accounts.
              </p>
            </div>
          </div>
        </section>

        <section className="login-panel">
          {user ? (
            <div className="login-restricted">
              <span className="login-pill light">
                <ShieldCheck size={14} aria-hidden="true" />
                Signed in as {user.role}
              </span>
              <h1>Hello, {user.name}</h1>
              <p>
                The <strong>{user.role}</strong> portal is not available in this web console yet.
                Please sign in with an administrator account or contact transport administration.
              </p>
              <button type="button" className="login-submit" onClick={logout}>
                <LogOut size={16} aria-hidden="true" />
                <span>Log out</span>
              </button>
            </div>
          ) : (
            <div className="login-box">
              <div className="login-header">
                <div className="login-mobile-brand">
                  <span className="login-brand-mark sm">
                    <Bus size={16} aria-hidden="true" />
                  </span>
                  <span>University of Layyah</span>
                </div>
                <h1>Sign in</h1>
                <p>Enter your institutional credentials to access the transport portal.</p>
              </div>

              <form className="login-form-fields" onSubmit={login}>
                <label className="login-label">
                  <span>Email address</span>
                  <div className="login-input-wrap">
                    <Mail size={16} className="login-input-icon" aria-hidden="true" />
                    <input
                      name="email"
                      type="email"
                      placeholder="admin@university.edu"
                      autoComplete="username"
                      required
                    />
                  </div>
                </label>

                <label className="login-label">
                  <span>Password</span>
                  <div className="login-input-wrap">
                    <Lock size={16} className="login-input-icon" aria-hidden="true" />
                    <input
                      name="password"
                      type={show ? "text" : "password"}
                      placeholder="Enter your password"
                      autoComplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      className="login-eye-btn"
                      onClick={() => setShow((prev) => !prev)}
                      aria-label={show ? "Hide password" : "Show password"}
                      aria-pressed={show}
                    >
                      {show ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                    </button>
                  </div>
                </label>

                {error && (
                  <div className="login-error" role="alert">
                    <AlertCircle size={16} aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                )}

                <button type="submit" className="login-submit" disabled={busy}>
                  {busy && <Loader2 size={16} className="spin" aria-hidden="true" />}
                  <span>{busy ? "Signing in…" : "Sign in to portal"}</span>
                </button>
              </form>

              <p className="login-footnote">
                Trouble signing in? Contact the University of Layyah transport administrator.
              </p>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
