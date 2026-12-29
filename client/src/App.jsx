import { useEffect, useState } from "react";
import { api } from "./api.js";
import Dashboard from "./Dashboard.jsx";

export default function App() {
  const [user, setUser] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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
      <h1>University Bus Tracking</h1>
      <p className="muted">University of Layyah</p>
      {user ? (
        <>
          <p>Signed in as <strong>{user.name}</strong>. The {user.role} screen is not available yet.</p>
          <button onClick={logout}>Log out</button>
        </>
      ) : (
        <form onSubmit={login}>
          <label>Email<input name="email" type="email" autoComplete="username" required /></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
          {error && <p className="error" role="alert">{error}</p>}
          <button disabled={busy}>{busy ? "Logging in…" : "Log in"}</button>
        </form>
      )}
    </main>
  );
}
