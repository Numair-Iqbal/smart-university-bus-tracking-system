import { useState } from "react";
import { api } from "./api.js";

// One reusable "form + table" block for buses, routes, stops and accounts
export default function Manage({ title, path, rows, fields, onChange, canEdit = true, extra = {}, warning = "" }) {
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const shown = rows.filter((row) =>
    fields.some((f) => String(row[f.key] ?? "").toLowerCase().includes(query.trim().toLowerCase()))
  );

  async function run(action, success) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
      await onChange();
      setMessage({ type: "success", text: success });
      return true;
    } catch (err) {
      setMessage({ type: "error", text: err.message });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function save(event) {
    event.preventDefault();
    const form = event.target;
    const body = { ...extra, ...Object.fromEntries(new FormData(form)) };
    fields.filter((f) => f.type === "number").forEach((f) => (body[f.key] = Number(body[f.key])));
    const ok = await run(
      () => api(editing ? `${path}/${editing.id}` : path, editing ? "PUT" : "POST", body),
      editing ? "Changes saved." : "Added successfully."
    );
    if (ok) {
      form.reset();
      setEditing(null);
    }
  }

  async function remove(row) {
    if (!window.confirm(`Delete this record? ${warning}`)) return;
    const ok = await run(() => api(`${path}/${row.id}`, "DELETE"), "Deleted.");
    if (ok && editing?.id === row.id) setEditing(null);
  }

  return (
    <section className="panel">
      <h2>{title}</h2>
      <form key={editing?.id ?? "new"} className="row-form" onSubmit={save}>
        {fields.map((f) => (
          <label key={f.key}>
            {f.label}
            {f.options ? (
              <select name={f.key} defaultValue={editing?.[f.key] ?? f.options[0]}>
                {f.options.map((o) => <option key={o}>{o}</option>)}
              </select>
            ) : (
              <input name={f.key} type={f.type || "text"} step="any" min={f.min} max={f.max} minLength={f.minLength}
                defaultValue={editing?.[f.key] ?? f.initial ?? ""} required />
            )}
          </label>
        ))}
        <button disabled={busy}>{editing ? "Save changes" : "Add"}</button>
        {editing && <button type="button" className="ghost" onClick={() => setEditing(null)}>Cancel</button>}
      </form>
      {message && <p className={message.type} role="status">{message.text}</p>}

      {rows.length === 0 ? (
        <p className="muted">No records yet. Use the form above to add one.</p>
      ) : (
        <>
        <input className="search" type="search" placeholder={`Search ${title.toLowerCase()}`} aria-label={`Search ${title}`}
          value={query} onChange={(e) => setQuery(e.target.value)} />
        {shown.length === 0 && <p className="muted">No matching records.</p>}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>{fields.filter((f) => f.type !== "password").map((f) => <th key={f.key}>{f.label}</th>)}<th>Actions</th></tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.id}>
                  {fields.filter((f) => f.type !== "password").map((f) => <td key={f.key}>{row[f.key]}</td>)}
                  <td className="actions">
                    {canEdit && <button className="ghost" onClick={() => setEditing(row)}>Edit</button>}
                    <button className="danger" disabled={busy} onClick={() => remove(row)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </section>
  );
}
