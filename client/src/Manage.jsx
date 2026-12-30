import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Mail,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { api } from "./api.js";

const STATUS_LABELS = {
  active: "Active",
  maintenance: "Maintenance",
  inactive: "Inactive",
};

const ROLE_LABELS = {
  driver: "Driver",
  student: "Student",
  admin: "Admin",
};

function renderCell(field, value, row, isPrimary, roleBadge) {
  if (value === null || value === undefined || value === "") return "—";
  if (field.format === "status") {
    return (
      <span className={`status-badge ${value}`}>
        <i className="status-dot" aria-hidden="true" />
        {STATUS_LABELS[value] || value}
      </span>
    );
  }
  if (field.format === "seats") return `${value} seats`;
  if (field.format === "meters") return `${value} m`;
  if (field.format === "order") return <span className="order-badge">#{value}</span>;
  if (field.format === "direction") return <span className="direction-pill">{value}</span>;
  if (field.format === "coord") {
    const num = Number(value);
    return Number.isFinite(num) ? <span className="mono">{num.toFixed(5)}</span> : value;
  }
  if (isPrimary && roleBadge) {
    const roleKey = row.role || roleBadge;
    return (
      <div className="cell-avatar">
        <span className={`avatar-chip ${roleKey}`} aria-hidden="true">
          {String(value)[0]?.toUpperCase() || "?"}
        </span>
        <div className="cell-identity">
          <span className="cell-primary">{value}</span>
          <small>ID #{row.id}</small>
        </div>
      </div>
    );
  }
  if (field.type === "email") {
    return (
      <span className="cell-email">
        <Mail size={14} aria-hidden="true" />
        <span>{value}</span>
      </span>
    );
  }
  if (isPrimary) return <span className="cell-primary">{value}</span>;
  return value;
}

function recordName(row) {
  return row.plate_number || row.name || row.email || `#${row.id}`;
}

// Reusable enterprise management panel (toolbar, sortable table, collapsible form, delete modal)
export default function Manage({
  title,
  singular = "record",
  subtitle = "",
  path,
  rows,
  fields,
  onChange,
  canEdit = true,
  extra = {},
  warning = "",
  filterKey = "",
  filterOptions = [],
  roleBadge = "",
  selectedRowId = null,
  onSelectRow = null,
  prefill = null,
}) {
  const formRef = useRef(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [deleteError, setDeleteError] = useState("");
  const [message, setMessage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sort, setSort] = useState({ key: "", dir: "asc" });
  const [pageIndex, setPageIndex] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const visibleFields = fields.filter((f) => f.type !== "password");

  const filtered = rows.filter((row) => {
    const matchesStatus = !filterKey || statusFilter === "all" || row[filterKey] === statusFilter;
    if (!matchesStatus) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return visibleFields.some((f) => String(row[f.key] ?? "").toLowerCase().includes(q));
  });

  const shown = sort.key
    ? [...filtered].sort((a, b) => {
        const av = a[sort.key];
        const bv = b[sort.key];
        const cmp =
          typeof av === "number" && typeof bv === "number"
            ? av - bv
            : String(av ?? "").localeCompare(String(bv ?? ""), undefined, { numeric: true });
        return sort.dir === "asc" ? cmp : -cmp;
      })
    : filtered;

  const totalPages = Math.max(1, Math.ceil(shown.length / pageSize));
  const safePage = Math.min(pageIndex, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pageRows = shown.slice(startIdx, startIdx + pageSize);

  useEffect(() => {
    if (!prefill || !formRef.current) return;
    Object.entries(prefill).forEach(([key, val]) => {
      const input = formRef.current?.elements?.namedItem(key);
      if (input && "value" in input) {
        input.value = String(val);
      }
    });
  }, [prefill]);

  useEffect(() => {
    if (!confirmDelete) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape" && !busy) {
        setConfirmDelete(null);
        setDeleteError("");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmDelete, busy]);

  function toggleSort(key) {
    setSort((prev) => {
      if (prev.key !== key) return { key, dir: "asc" };
      if (prev.dir === "asc") return { key, dir: "desc" };
      return { key: "", dir: "asc" };
    });
  }

  async function save(event) {
    event.preventDefault();
    const form = event.target;
    const body = { ...extra, ...Object.fromEntries(new FormData(form)) };
    for (const f of fields.filter((field) => field.type === "number")) {
      const raw = String(body[f.key] ?? "").trim();
      const num = Number(raw);
      if (!raw || !Number.isFinite(num)) {
        setMessage({ type: "error", text: `${f.label} must be a valid number.` });
        return;
      }
      if ((f.min !== undefined && num < f.min) || (f.max !== undefined && num > f.max)) {
        setMessage({ type: "error", text: `${f.label} must be between ${f.min} and ${f.max}.` });
        return;
      }
      body[f.key] = num;
    }
    if (editing) {
      fields
        .filter((f) => f.type === "password" && body[f.key] === "")
        .forEach((f) => delete body[f.key]);
    }
    setBusy(true);
    setMessage(null);
    try {
      await api(editing ? `${path}/${editing.id}` : path, editing ? "PUT" : "POST", body);
      await onChange();
      setMessage({ type: "success", text: editing ? "Changes saved." : `${singular} added.` });
      form.reset();
      setEditing(null);
      setFormOpen(false);
    } catch (err) {
      setMessage({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  async function executeDelete() {
    if (!confirmDelete) return;
    const target = confirmDelete;
    setBusy(true);
    setDeleteError("");
    setMessage(null);
    try {
      await api(`${path}/${target.id}`, "DELETE");
      await onChange();
      if (editing?.id === target.id) setEditing(null);
      setConfirmDelete(null);
      setMessage({ type: "success", text: `${recordName(target)} deleted.` });
    } catch (err) {
      setDeleteError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function startEdit(row) {
    setEditing(row);
    setFormOpen(true);
    setMessage(null);
  }

  function closeForm() {
    setEditing(null);
    setFormOpen(false);
  }

  function clearFilters() {
    setQuery("");
    setStatusFilter("all");
    setPageIndex(1);
  }

  const hasFilters = Boolean(query.trim()) || statusFilter !== "all";
  const showForm = formOpen || Boolean(editing) || rows.length === 0;

  return (
    <section className="panel manage-panel">
      <div className="panel-head">
        <div>
          <div className="title-row">
            <h2>{title}</h2>
            <span className="total-pill">{rows.length}</span>
          </div>
          {subtitle && <p className="panel-sub">{subtitle}</p>}
        </div>
        {rows.length > 0 && !showForm && (
          <button type="button" className="primary" onClick={() => setFormOpen(true)}>
            <Plus size={15} aria-hidden="true" />
            <span>Add {singular}</span>
          </button>
        )}
      </div>

      {filterKey && filterOptions.length > 0 && rows.length > 0 && (
        <div className="filter-pills" role="group" aria-label={`Filter ${title} by ${filterKey}`}>
          <button
            type="button"
            className={`filter-chip ${statusFilter === "all" ? "active" : ""}`}
            onClick={() => setStatusFilter("all")}
          >
            All <span>{rows.length}</span>
          </button>
          {filterOptions.map((opt) => {
            const count = rows.filter((r) => r[filterKey] === opt).length;
            return (
              <button
                key={opt}
                type="button"
                className={`filter-chip ${statusFilter === opt ? "active" : ""}`}
                onClick={() => setStatusFilter(opt)}
              >
                <i className={`dot ${opt}`} aria-hidden="true" />
                {STATUS_LABELS[opt] || opt} <span>{count}</span>
              </button>
            );
          })}
        </div>
      )}

      {showForm && (
        <div className={`form-card ${editing ? "is-editing" : ""}`}>
          <div className="form-card-head">
            <div>
              <strong>{editing ? `Editing ${recordName(editing)}` : `Add new ${singular}`}</strong>
              {!canEdit && (
                <small className="muted">
                  {" "}
                  · Accounts can be created or removed; editing existing accounts is disabled.
                </small>
              )}
            </div>
            {rows.length > 0 && (
              <button type="button" className="ghost btn-sm" onClick={closeForm} disabled={busy}>
                <X size={14} aria-hidden="true" />
                <span>Close</span>
              </button>
            )}
          </div>
          <form ref={formRef} key={editing?.id ?? "new"} className="row-form" onSubmit={save}>
            {fields.map((f) => (
              <label key={f.key}>
                <span className="label-row">
                  <span>{f.label}</span>
                  {f.hint && <small className="field-hint">{f.hint}</small>}
                </span>
                {f.options ? (
                  <select name={f.key} defaultValue={editing?.[f.key] ?? f.options[0]}>
                    {f.options.map((o) => (
                      <option key={o} value={o}>
                        {STATUS_LABELS[o] || o}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    name={f.key}
                    type={f.type || "text"}
                    step="any"
                    min={f.min}
                    max={f.max}
                    minLength={f.minLength}
                    maxLength={f.maxLength}
                    placeholder={
                      editing && f.type === "password" ? "Leave blank to keep current" : f.placeholder
                    }
                    defaultValue={editing?.[f.key] ?? f.initial ?? ""}
                    required={!(editing && f.type === "password")}
                  />
                )}
              </label>
            ))}
            <div className="form-actions">
              <button type="submit" disabled={busy}>
                {editing ? <Pencil size={15} aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
                <span>{busy ? (editing ? "Saving…" : "Adding…") : editing ? "Save changes" : `Add ${singular}`}</span>
              </button>
              {editing && (
                <button type="button" className="ghost" onClick={closeForm} disabled={busy}>
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>
      )}

      {message && (
        <div className={`feedback-banner ${message.type}`} role="status">
          {message.type === "success" ? (
            <CheckCircle2 size={16} aria-hidden="true" />
          ) : (
            <AlertCircle size={16} aria-hidden="true" />
          )}
          <span>{message.text}</span>
          <button
            type="button"
            className="banner-dismiss"
            onClick={() => setMessage(null)}
            aria-label="Dismiss message"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      )}

      {rows.length === 0 ? (
        <div className="empty-box">
          <p>No {title.toLowerCase()} yet. Use the form above to add your first {singular}.</p>
        </div>
      ) : (
        <>
          <div className="toolbar">
            <div className="search-wrap">
              <Search size={15} className="search-icon" aria-hidden="true" />
              <input
                className="search"
                type="search"
                placeholder={`Search ${title.toLowerCase()}…`}
                aria-label={`Search ${title}`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button
                  type="button"
                  className="search-clear"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              )}
            </div>

            {filterKey && filterOptions.length > 0 && (
              <select
                className="status-filter"
                aria-label={`Filter ${title} by ${filterKey}`}
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="all">All statuses</option>
                {filterOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {STATUS_LABELS[opt] || opt}
                  </option>
                ))}
              </select>
            )}

            <span className="result-count">
              Showing {shown.length} of {rows.length}
            </span>
          </div>

          {shown.length === 0 ? (
            <div className="empty-box">
              <p>No matching records found.</p>
              {hasFilters && (
                <button type="button" className="ghost" onClick={clearFilters}>
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {visibleFields.map((f) => {
                      const isNumeric = f.type === "number" && f.format !== "order";
                      const SortIcon =
                        sort.key !== f.key ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
                      return (
                        <th key={f.key} className={isNumeric ? "num-col" : ""}>
                          <button
                            type="button"
                            className={`sort-btn ${sort.key === f.key ? "sorted" : ""}`}
                            onClick={() => toggleSort(f.key)}
                          >
                            <span>{f.label}</span>
                            <SortIcon size={13} aria-hidden="true" />
                          </button>
                        </th>
                      );
                    })}
                    {roleBadge && <th>Role</th>}
                    <th className="actions-col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((row) => {
                    const isSelected = selectedRowId !== null && selectedRowId === row.id;
                    return (
                      <tr
                        key={row.id}
                        className={`${editing?.id === row.id ? "row-editing" : ""} ${
                          isSelected ? "row-selected" : ""
                        } ${onSelectRow ? "row-clickable" : ""}`}
                        onClick={onSelectRow ? () => onSelectRow(row) : undefined}
                      >
                        {visibleFields.map((f, idx) => {
                          const isNumeric = f.type === "number" && f.format !== "order";
                          return (
                            <td key={f.key} className={isNumeric ? "num-col" : ""}>
                              {renderCell(f, row[f.key], row, idx === 0, roleBadge)}
                            </td>
                          );
                        })}
                        {roleBadge && (
                          <td>
                            <span className={`role-badge ${row.role || roleBadge}`}>
                              {(row.role || roleBadge) === "driver" ? (
                                <UserCheck size={13} aria-hidden="true" />
                              ) : (
                                <GraduationCap size={13} aria-hidden="true" />
                              )}
                              <span>{ROLE_LABELS[row.role] || ROLE_LABELS[roleBadge]}</span>
                            </span>
                          </td>
                        )}
                        <td className="actions-col" onClick={(e) => e.stopPropagation()}>
                          <div className="actions">
                            {canEdit && (
                              <button type="button" className="ghost btn-sm" onClick={() => startEdit(row)}>
                                <Pencil size={14} aria-hidden="true" />
                                <span>Edit</span>
                              </button>
                            )}
                            <button
                              type="button"
                              className="danger btn-sm"
                              disabled={busy}
                              onClick={() => {
                                setDeleteError("");
                                setConfirmDelete(row);
                              }}
                            >
                              <Trash2 size={14} aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {shown.length > 0 && (
            <div className="pagination-bar">
              <span className="pagination-info">
                Showing {startIdx + 1}–{Math.min(startIdx + pageRows.length, shown.length)} of {shown.length} entries
              </span>
              <div className="pagination-controls">
                <button
                  type="button"
                  className="page-btn"
                  onClick={() => setPageIndex(Math.max(1, safePage - 1))}
                  disabled={safePage <= 1}
                  aria-label="Previous page"
                >
                  <ChevronLeft size={15} aria-hidden="true" />
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .slice(Math.max(0, safePage - 3), Math.min(totalPages, safePage + 2))
                  .map((num) => (
                    <button
                      key={num}
                      type="button"
                      className={`page-btn ${num === safePage ? "active" : ""}`}
                      onClick={() => setPageIndex(num)}
                      aria-current={num === safePage ? "page" : undefined}
                    >
                      {num}
                    </button>
                  ))}
                <button
                  type="button"
                  className="page-btn"
                  onClick={() => setPageIndex(Math.min(totalPages, safePage + 1))}
                  disabled={safePage >= totalPages}
                  aria-label="Next page"
                >
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              </div>
              <label className="rows-per-page">
                <span>Rows</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPageIndex(1);
                  }}
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                </select>
              </label>
            </div>
          )}
        </>
      )}

      {confirmDelete && (
        <div
          className="modal-backdrop"
          onClick={() => {
            if (!busy) {
              setConfirmDelete(null);
              setDeleteError("");
            }
          }}
        >
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-head">
              <div className="modal-icon">
                <Trash2 size={18} aria-hidden="true" />
              </div>
              <div>
                <h3 id="delete-modal-title">Delete {recordName(confirmDelete)}?</h3>
                <p>
                  Are you sure you want to permanently delete <strong>{recordName(confirmDelete)}</strong>?{" "}
                  {warning || "This action cannot be undone."}
                </p>
              </div>
            </div>

            {deleteError && (
              <div className="feedback-banner error" role="alert">
                <AlertCircle size={16} aria-hidden="true" />
                <span>{deleteError}</span>
              </div>
            )}

            <div className="modal-actions">
              <button
                type="button"
                className="ghost"
                autoFocus
                disabled={busy}
                onClick={() => {
                  setConfirmDelete(null);
                  setDeleteError("");
                }}
              >
                Cancel
              </button>
              <button type="button" className="danger-solid" disabled={busy} onClick={executeDelete}>
                <Trash2 size={15} aria-hidden="true" />
                <span>{busy ? "Deleting…" : "Delete"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
