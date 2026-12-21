"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase, configured, OWNER_EMAIL } from "../lib/supabase";

const STATUSES = ["To apply", "Applied", "Interview", "Offer", "Rejected", "Skip"];
const STATUS_COLOR = { "To apply": "#aeaeb2", Applied: "#007aff", Interview: "#af52de", Offer: "#34c759", Rejected: "#ff9500", Skip: "#d1d1d6" };
const LEGIT = ["Verified", "Check more", "Red flag"];
const PLACES = ["All", "Remote", "GCC", "Bengaluru"];
const GCC = /uae|dubai|abu dhabi|saudi|riyadh|jeddah|qatar|doha|kuwait|bahrain|oman|muscat/i;
const BLR = /bengaluru|bangalore|btm/i;
const AVATAR = ["#007aff", "#34c759", "#ff9500", "#af52de", "#30b0c7", "#ff2d55", "#5856d6"];

const placeOf = (loc = "") => (/^remote/i.test(loc) ? "Remote" : GCC.test(loc) ? "GCC" : BLR.test(loc) ? "Bengaluru" : "Not stated");
const safeUrl = (u) => (u && /^https:\/\//i.test(u) ? u : null);
const mailUrl = (j) =>
  j.contact_email && j.email_body
    ? "https://mail.google.com/mail/?view=cm&fs=1&to=" + encodeURIComponent(j.contact_email) + "&su=" + encodeURIComponent(j.email_subject || "") + "&body=" + encodeURIComponent(j.email_body)
    : null;
const colorFor = (s = "") => AVATAR[[...s].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR.length];
const fmtDate = (d) => (d ? new Date(d + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "");

export default function Home() {
  const [session, setSession] = useState(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!supabase) { setReady(true); return; }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!configured) return <Notice title="Almost there" text="Add NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_KEY and NEXT_PUBLIC_OWNER_EMAIL in Vercel's environment variables, then redeploy." />;
  if (!ready) return null;
  if (!session) return <Login />;
  if (OWNER_EMAIL && session.user.email?.toLowerCase() !== OWNER_EMAIL)
    return <Notice title="This dashboard is private" text={`You're signed in as ${session.user.email}, which doesn't have access.`} action={<button className="pill" onClick={() => supabase.auth.signOut()}>Sign out</button>} />;
  return <Dashboard email={session.user.email} />;
}

function Notice({ title, text, action }) {
  return (
    <main className="login">
      <div className="card glass">
        <div className="mark">J</div>
        <h2>{title}</h2>
        <p>{text}</p>
        {action}
      </div>
    </main>
  );
}

function Login() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState("idle");
  const [err, setErr] = useState("");

  const send = async (e) => {
    e.preventDefault();
    setState("sending"); setErr("");
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: window.location.origin } });
    if (error) { setErr(error.message); setState("idle"); } else setState("sent");
  };

  return (
    <main className="login">
      <div className="card glass">
        <div className="mark">J</div>
        <h2>Job hunt</h2>
        {state === "sent" ? (
          <p>Check {email} for a sign-in link. Open it on this device.</p>
        ) : (
          <>
            <p>Sign in with your email. We'll send you a one-time link.</p>
            <form onSubmit={send}>
              <input id="email" className="field" type="email" required autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Email" />
              <button className="pill blue" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Email me a sign-in link"}</button>
            </form>
            {err && <p style={{ color: "var(--red-ink)", marginTop: 12 }}>{err}</p>}
          </>
        )}
      </div>
    </main>
  );
}

function Dashboard({ email }) {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [stamp, setStamp] = useState(null);
  const [place, setPlace] = useState("All");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [hideRed, setHideRed] = useState(true);
  const [open, setOpen] = useState(null);
  const [toast, setToast] = useState(null);

  const flash = (text, err) => { setToast({ text, err }); setTimeout(() => setToast(null), 2600); };

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.from("jobs").select("*").order("found", { ascending: false }).order("id", { ascending: false });
    setLoading(false);
    if (error) return flash("Couldn't load jobs: " + error.message, true);
    setJobs(data); setStamp(new Date());
  }, []);

  useEffect(() => {
    load();
    const onFocus = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onFocus);
    const t = setInterval(onFocus, 5 * 60 * 1000);
    return () => { document.removeEventListener("visibilitychange", onFocus); clearInterval(t); };
  }, [load]);

  const save = async (id, patch, msg) => {
    const before = jobs;
    setJobs((js) => js.map((j) => (j.id === id ? { ...j, ...patch } : j)));
    const { data, error } = await supabase.from("jobs").update(patch).eq("id", id).select().single();
    if (error) { setJobs(before); flash("Couldn't save: " + error.message, true); return false; }
    setJobs((js) => js.map((j) => (j.id === id ? data : j)));
    flash(msg || "Saved");
    return true;
  };

  const add = async (row) => {
    const { data, error } = await supabase.from("jobs").insert(row).select().single();
    if (error) { flash("Couldn't add: " + error.message, true); return false; }
    setJobs((js) => [data, ...js]); flash("Added " + data.company); return true;
  };

  const remove = async (id) => {
    const { error } = await supabase.from("jobs").delete().eq("id", id);
    if (error) return flash("Couldn't delete: " + error.message, true);
    setJobs((js) => js.filter((j) => j.id !== id)); setOpen(null); flash("Deleted");
  };

  const count = (s) => jobs.filter((j) => j.status === s).length;
  const live = jobs.filter((j) => j.legit !== "Red flag");
  const verifiedTodo = jobs.filter((j) => j.legit === "Verified" && j.status === "To apply").length;
  const ready = jobs.filter((j) => mailUrl(j)).length;
  const places = ["Remote", "GCC", "Bengaluru", "Not stated"].map((p) => [p, jobs.filter((j) => placeOf(j.location) === p).length]);
  const maxPlace = Math.max(1, ...places.map((p) => p[1]));

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return jobs.filter((j) =>
      (place === "All" || placeOf(j.location) === place) &&
      (!status || j.status === status) &&
      (!hideRed || j.legit !== "Red flag") &&
      (!s || [j.company, j.role, j.notes, j.location].join(" ").toLowerCase().includes(s)));
  }, [jobs, place, status, q, hideRed]);

  const headline = loading && !jobs.length
    ? "Loading your jobs…"
    : verifiedTodo
      ? `${verifiedTodo} verified ${verifiedTodo === 1 ? "job is" : "jobs are"} waiting for you`
      : "You're all caught up";

  return (
    <>
      <nav className="bar glass">
        <h1>Job hunt</h1>
        <span className="who">{email}</span>
        <button className="pill" onClick={load} disabled={loading}>{loading ? "Refreshing…" : "Refresh"}</button>
        <button className="pill blue" onClick={() => setOpen("new")}>Add job</button>
        <button className="pill" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </nav>

      <main className="shell">
        <section className="hero">
          <h2>{headline}</h2>
          <p>
            {count("Applied")} applied, {count("Interview")} in interviews, {count("Offer")} offers.
            {stamp && ` Updated ${stamp.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}.`} New leads arrive every morning.
          </p>
          <div className="stats">
            <Stat n={live.length} l="Live leads" />
            <Stat n={jobs.filter((j) => j.legit === "Verified").length} l="Verified" c="green" />
            <Stat n={count("Interview")} l="Interviews" c="purple" />
            <Stat n={jobs.filter((j) => j.legit === "Red flag").length} l="Scams caught" c="red" />
          </div>
        </section>

        <div className="panels">
          <section className="panel glass" aria-label="Pipeline">
            <h3>Pipeline</h3>
            <p className="hint">{jobs.length} jobs tracked, {ready} {ready === 1 ? "email" : "emails"} ready to send</p>
            <div className="capsule" role="img" aria-label={STATUSES.map((s) => `${s} ${count(s)}`).join(", ")}>
              {STATUSES.map((s) => count(s) > 0 && <i key={s} style={{ flexGrow: count(s), background: STATUS_COLOR[s] }} />)}
            </div>
            <div className="legend">
              {STATUSES.map((s) => (
                <span key={s}><i className="dot" style={{ background: STATUS_COLOR[s] }} />{s} <b>{count(s)}</b></span>
              ))}
            </div>
          </section>

          <section className="panel glass" aria-label="Where the jobs are">
            <h3>Where</h3>
            <p className="hint">Remote first, then the Gulf, then Bengaluru</p>
            <div className="rows">
              {places.map(([p, n]) => (
                <div className="row" key={p}>
                  <span>{p}</span>
                  <span className="track"><i style={{ width: `${(n / maxPlace) * 100}%` }} /></span>
                  <b>{n}</b>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="toolbar">
          <h3>Jobs</h3>
          <div className="seg" role="group" aria-label="Filter by place">
            {PLACES.map((p) => <button key={p} aria-pressed={place === p} onClick={() => setPlace(p)}>{p}</button>)}
          </div>
          <select id="status-filter" className="field" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
          <input id="search" className="field search" type="search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search jobs" />
          <label className="toggle"><input id="hide-red" type="checkbox" checked={hideRed} onChange={(e) => setHideRed(e.target.checked)} /> Hide scams</label>
        </div>

        <section className="list glass">
          {shown.length === 0 && <div className="empty">{jobs.length ? "No jobs match these filters." : "No jobs yet. The morning run adds new leads here."}</div>}
          {shown.map((j) => (
            <button className="job" key={j.id} onClick={() => setOpen(j.id)}>
              <span className="avatar" style={{ background: colorFor(j.company) }}>{(j.company || "?").trim().charAt(0).toUpperCase()}</span>
              <span>
                <div className="t">{j.company}</div>
                <div className="s">{j.role}</div>
                <div className="m">
                  <span className={"badge " + (j.legit || "").split(" ")[0]}>{j.legit}</span>
                  <span className="badge">{placeOf(j.location)}</span>
                  {mailUrl(j) && <span className="badge" style={{ color: "var(--blue-ink)", background: "rgba(0,122,255,.12)" }}>Email ready</span>}
                </div>
              </span>
              <span className="status"><i className="dot" style={{ background: STATUS_COLOR[j.status] }} />{j.status}</span>
            </button>
          ))}
        </section>
      </main>

      {open != null && (
        <Sheet
          job={open === "new" ? null : jobs.find((j) => j.id === open)}
          onClose={() => setOpen(null)}
          onSave={save}
          onAdd={add}
          onDelete={remove}
        />
      )}
      {toast && <div className={"toast glass" + (toast.err ? " err" : "")} role="status">{toast.text}</div>}
    </>
  );
}

function Stat({ n, l, c }) {
  return <div className={"stat glass " + (c || "")}><b>{n}</b><span>{l}</span></div>;
}

const EMPTY = { company: "", role: "", type: "Internship", legit: "Check more", status: "To apply", pay: "", location: "", notes: "", link: "", source: "Added by hand", contact_email: "", email_subject: "", email_body: "" };

function Sheet({ job, onClose, onSave, onAdd, onDelete }) {
  const isNew = !job;
  const [f, setF] = useState(() => ({ ...EMPTY, ...(job || {}) }));
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);

  if (!isNew && !job) return null;
  const link = safeUrl(f.link);
  const mail = mailUrl(f);

  const submit = async () => {
    setBusy(true);
    const fields = ["company", "role", "type", "legit", "status", "pay", "location", "notes", "link", "contact_email", "email_subject", "email_body"];
    const row = Object.fromEntries(fields.map((k) => [k, (f[k] ?? "").toString().trim() || null]));
    if (!row.company || !row.role) { setBusy(false); return; }
    const ok = isNew ? await onAdd({ ...row, source: f.source }) : await onSave(job.id, row, "Saved " + row.company);
    setBusy(false);
    if (ok) onClose();
  };

  const quickStatus = async (s) => {
    setF((x) => ({ ...x, status: s }));
    if (!isNew) await onSave(job.id, { status: s }, `${job.company} moved to ${s}`);
  };

  return (
    <div className="scrim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet glass" role="dialog" aria-modal="true" aria-label={isNew ? "Add job" : job.company}>
        <div className="grab" />
        {isNew ? <h4>Add a job</h4> : (<><h4>{job.company}</h4><p className="role">{job.role}</p></>)}

        {!isNew && (
          <div className="seg" role="group" aria-label="Status" style={{ flexWrap: "wrap", borderRadius: 18 }}>
            {STATUSES.map((s) => <button key={s} aria-pressed={f.status === s} onClick={() => quickStatus(s)}>{s}</button>)}
          </div>
        )}

        {!isNew && f.notes && <div className="group"><p className="notes">{f.notes}</p></div>}

        <div className="group">
          {isNew && <label><span>Company</span><input id="f-company" value={f.company} onChange={set("company")} required /></label>}
          {isNew && <label><span>Role</span><input id="f-role" value={f.role} onChange={set("role")} required /></label>}
          <label><span>Legit check</span><select id="f-legit" value={f.legit} onChange={set("legit")}>{LEGIT.map((x) => <option key={x}>{x}</option>)}</select></label>
          {isNew && <label><span>Status</span><select id="f-status" value={f.status} onChange={set("status")}>{STATUSES.map((x) => <option key={x}>{x}</option>)}</select></label>}
          <label><span>Type</span><input id="f-type" value={f.type || ""} onChange={set("type")} placeholder="Internship or Full-time" /></label>
          <label><span>Location</span><input id="f-location" value={f.location || ""} onChange={set("location")} placeholder="Remote · UAE company" /></label>
          <label><span>Pay</span><input id="f-pay" value={f.pay || ""} onChange={set("pay")} placeholder="₹, AED, USD…" /></label>
          <label><span>Job link</span><input id="f-link" type="url" value={f.link || ""} onChange={set("link")} placeholder="https://" /></label>
          {isNew && <label><span>Notes</span><input id="f-notes" value={f.notes || ""} onChange={set("notes")} /></label>}
        </div>

        <div className="group">
          <label><span>Send to</span><input id="f-to" type="email" value={f.contact_email || ""} onChange={set("contact_email")} placeholder="Published hiring email" /></label>
          <label><span>Subject</span><input id="f-subject" value={f.email_subject || ""} onChange={set("email_subject")} /></label>
          <label className="stack"><span>Message</span><textarea id="f-body" value={f.email_body || ""} onChange={set("email_body")} placeholder="Your email to the recruiter" /></label>
        </div>

        <div className="acts">
          <button className="pill blue" onClick={submit} disabled={busy || !f.company || !f.role}>{busy ? "Saving…" : isNew ? "Add job" : "Save changes"}</button>
          {mail && <a className="pill" href={mail} target="_blank" rel="noopener noreferrer">Open in Gmail</a>}
          {link && <a className="pill" href={link} target="_blank" rel="noopener noreferrer">Open job</a>}
          <button className="pill" onClick={onClose}>Close</button>
          {!isNew && (confirmDel
            ? <button className="pill red" onClick={() => onDelete(job.id)}>Delete for good</button>
            : <button className="pill red" onClick={() => setConfirmDel(true)}>Delete</button>)}
        </div>
        {!isNew && job.found && <p style={{ color: "var(--faint)", fontSize: 13, marginTop: 14 }}>Found {fmtDate(job.found)}{job.source ? ` via ${job.source}` : ""}</p>}
      </div>
    </div>
  );
}
