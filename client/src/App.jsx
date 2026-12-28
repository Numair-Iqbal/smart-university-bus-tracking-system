import { useEffect, useState } from "react";

const ROLE_NAMES = { admin: "Admin", driver: "Driver", student: "Student" };

export default function App() {
  const [user, setUser] = useState(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // After a page refresh, check whether the saved token still works
  useEffect(() => {
    const token = sessionStorage.getItem("token");
    if (!token) return;
    fetch("/api/auth/me", { headers: { Authorization: `Bearer ${token}` } })
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then(setUser)
      .catch(() => sessionStorage.removeItem("token"));
  }, []);

  async function login(event) {
    event.preventDefault(); // stop the browser from reloading the page
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Server is not responding. Try again.");
      sessionStorage.setItem("token", data.token);
      setUser(data.user);
      setPassword("");
    } catch (err) {
      setError(err instanceof TypeError ? "Cannot reach the server. Check your connection." : err.message);
    } finally {
      setBusy(false);
    }
  }

  function logout() {
    sessionStorage.removeItem("token");
    setUser(null);
  }

  return (
    <main className="card">
      <div className="route-line" aria-hidden="true"><span /><span /><span /></div>
      <h1>University Bus Tracking</h1>
      <p className="muted">University of Layyah</p>

      {user ? (
        <>
          <p>
            Signed in as <strong>{user.name}</strong> ({ROLE_NAMES[user.role]})
          </p>
          <button onClick={logout}>Log out</button>
        </>
      ) : (
        <form onSubmit={login}>
          <label>
            Email
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
          </label>
          <label>
            Password
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
          </label>
          {error && <p className="error" role="alert">{error}</p>}
          <button disabled={busy}>{busy ? "Logging in…" : "Log in"}</button>
        </form>
      )}
    </main>
  );
}