import { useEffect, useState } from "react";
import { api } from "./api.js";
import Dashboard from "./Dashboard.jsx";
import campus from "./assets/campus.jpg";

const USER_ICON = "M12 12a4 4 0 100-8 4 4 0 000 8zM4 20c0-4 4-6 8-6s8 2 8 6z";
const LOCK_ICON = "M7 10V8a5 5 0 0110 0v2h1v10H6V10zm2 0h6V8a3 3 0 00-6 0z";
const Glyph = ({ d }) => <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={d} /></svg>;

export default function App() {
  const [user, setUser] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (sessionStorage.getItem("token")) api("/auth/me").then(setUser).catch(logout);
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

  if (user?.role === "admin") return <Dashboard user={user} onLogout={logout} />;

  return (
    <main className="login">
      <div className="login-card">
        <div className="login-art">
          <figure><img src={campus} alt="University of Layyah main building" /></figure>
          <i className="drop one" /><i className="drop two" />
        </div>
        <section className="login-form">
          <h1>{user ? `Hello, ${user.name}` : "User Login"}</h1>
          <p>{user ? `The ${user.role} screen is not available yet.` : "University of Layyah Bus Tracking"}</p>
          {user ? (
            <button className="submit" onClick={logout}>Log out</button>
          ) : (
            <form onSubmit={login}>
              <div className="field">
                <Glyph d={USER_ICON} />
                <input name="email" type="email" placeholder="Email" aria-label="Email" autoComplete="username" required />
              </div>
              <div className="field">
                <Glyph d={LOCK_ICON} />
                <input name="password" type={show ? "text" : "password"} placeholder="Password" aria-label="Password" autoComplete="current-password" required />
                <button type="button" onClick={() => setShow(!show)}>{show ? "Hide" : "Show"}</button>
              </div>
              {error && <p className="error" role="alert">{error}</p>}
              <button className="submit" disabled={busy}>{busy ? "LOGGING IN…" : "LOGIN"}</button>
              <small>Trouble signing in? Contact the transport administrator.</small>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
