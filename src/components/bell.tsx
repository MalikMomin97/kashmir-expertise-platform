"use client";
import { Bell as Icon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { chime, chimeOnce, setSound, soundOn, wakeSound } from "@/lib/chime";
import type { Notice } from "@/lib/core/notices";

type Data = { rows: Notice[]; unread: number; mark?: string };
type Alerts = "unknown" | "phone" | "unsupported" | "blocked" | "off" | "on";
const post = (url: string, body: object, method = "POST") => fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const onPhone = () => /Android|iPhone|iPad|iPod|Mobi/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const ago = (d: Date) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(d));

/** Notifications for the owner and staff. The alerts themselves are for computers only. */
export function Bell() {
  const [data, setData] = useState<Data>({ rows: [], unread: 0 }), [open, setOpen] = useState(false), [alerts, setAlerts] = useState<Alerts>("unknown"), [busy, setBusy] = useState(false), [error, setError] = useState(""), [sound, setSoundOn] = useState(true);
  const box = useRef<HTMLDivElement>(null), seen = useRef<string | null>(null), have = useRef(""), router = useRouter();
  const load = useCallback(async () => {
    try {
      const r = await fetch(`/api/notices?have=${have.current}`);
      if (!r.ok || r.status === 204) return; // 204: nothing has changed
      const d: Data = await r.json(), newest = d.rows[0]?.id ?? "0";
      setData(d); have.current = d.mark ?? "";
      if (seen.current !== null && Number(newest) > Number(seen.current)) {
        if (!d.rows[0].read_at) chimeOnce(newest);
        router.refresh(); // show the new order in the lists too
      }
      seen.current = newest;
    } catch { /* offline: the next try will do */ }
  }, [router]);
  useEffect(() => {
    load();
    setSoundOn(soundOn());
    // Keeps checking in a hidden tab as well, so the sound is still heard.
    const look = () => { if (!document.hidden) load(); }, t = setInterval(load, 30_000), wake = () => { wakeSound(); };
    document.addEventListener("pointerdown", wake); document.addEventListener("keydown", wake);
    document.addEventListener("visibilitychange", look);
    navigator.serviceWorker?.addEventListener("message", load);
    return () => { clearInterval(t); document.removeEventListener("pointerdown", wake); document.removeEventListener("keydown", wake); document.removeEventListener("visibilitychange", look); navigator.serviceWorker?.removeEventListener("message", load); };
  }, [load]);
  useEffect(() => { (async () => {
    if (onPhone()) return setAlerts("phone");
    if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) return setAlerts("unsupported");
    if (Notification.permission === "denied") return setAlerts("blocked");
    const sub = await (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription();
    if (!sub || Notification.permission !== "granted") return setAlerts("off");
    setAlerts((await post("/api/push", { device: sub.toJSON() })).ok ? "on" : "off"); // a new sign-in takes over this computer
  })().catch(() => setAlerts("off")); }, []);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); }, esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away); document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  const turnOn = async () => {
    setBusy(true); setError("");
    try {
      const p = await Notification.requestPermission();
      if (p !== "granted") return setAlerts(p === "denied" ? "blocked" : "off");
      await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
      const reg = await navigator.serviceWorker.ready, k = await fetch("/api/push");
      if (!k.ok) throw new Error("Please sign in again.");
      const key = bytes((await k.json()).key), old = await reg.pushManager.getSubscription();
      if (old) await old.unsubscribe();
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }), r = await post("/api/push", { device: sub.toJSON(), test: true });
      if (!r.ok) { await sub.unsubscribe(); throw new Error((await r.json()).error); }
      setAlerts("on");
    } catch (e) { console.error(e); setError("Alerts could not be turned on in this browser. Try Chrome or Edge, and not a private window."); }
    finally { setBusy(false); }
  };
  const turnOff = async () => {
    setBusy(true); setError("");
    try {
      const sub = await (await navigator.serviceWorker.getRegistration("/"))?.pushManager.getSubscription();
      if (sub) { await post("/api/push", { endpoint: sub.endpoint }, "DELETE"); await sub.unsubscribe(); }
      setAlerts("off");
    } catch { setError("That did not work. Please try again."); } finally { setBusy(false); }
  };
  const toggleSound = async () => { const on = !sound; setSound(on); setSoundOn(on); if (on) { await wakeSound(); chime(); } };
  const read = async (id: string, all = false) => {
    setData((d) => { const rows = d.rows.map((n) => (!n.read_at && (all || n.id === id) ? { ...n, read_at: new Date() } : n)); return { rows, unread: all ? 0 : Math.max(0, d.unread - (d.rows.some((n) => n.id === id && !n.read_at) ? 1 : 0)) }; });
    await post("/api/notices", { id, all }).catch(() => {});
  };
  return <div ref={box} className="shrink-0 lg:fixed lg:right-9 lg:top-2">
    <button className="relative grid size-11 place-items-center rounded-full bg-white/10 transition-colors hover:bg-white/20 lg:bg-navy lg:hover:bg-navy/85" aria-label={data.unread ? `Notifications, ${data.unread} new` : "Notifications"} aria-expanded={open} aria-controls="notices" onClick={() => setOpen(!open)}><Icon aria-hidden className="size-5" strokeWidth={1.8} />
      {data.unread > 0 && <span aria-hidden className="absolute -right-1 -top-1 min-w-5 rounded-full bg-gold px-1 text-center text-xs font-bold leading-5 text-ink">{data.unread > 99 ? "99+" : data.unread}</span>}</button>
    {open && <section id="notices" aria-label="Notifications" className="fixed inset-x-3 top-18 z-40 flex max-h-[min(36rem,calc(100dvh-10rem))] flex-col overflow-hidden rounded-xl border border-line bg-white text-ink shadow-2xl lg:inset-x-auto lg:right-9 lg:top-16 lg:w-96">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3"><h2 className="!text-lg">Today&apos;s notifications</h2>{data.unread > 0 && <button className="link text-sm" onClick={() => read(data.rows[0].id, true)}>Mark all as read</button>}</div>
      {data.rows.length ? <ul className="divide-y divide-line overflow-y-auto">{data.rows.map((n) => <li key={n.id}><button className={`block w-full px-4 py-3 text-left hover:bg-paper ${n.read_at ? "" : "bg-tint"}`} onClick={() => { read(n.id); setOpen(false); router.push(n.link); }}>
        <span className={`block break-words ${n.read_at ? "" : "font-semibold"}`}>{n.title}{!n.read_at && <span className="sr-only"> (new)</span>}</span>{n.body && <span className="block break-words text-sm text-mute">{n.body}</span>}<span className="block text-xs text-mute">{ago(n.created_at)}</span></button></li>)}</ul> : <p className="px-4 py-8 text-center text-mute">Nothing new today.</p>}
      <p className="flex items-center justify-between gap-3 border-t border-line bg-paper px-4 py-3 text-sm"><span>Sound for new notifications: <strong>{sound ? "on" : "off"}</strong></span><button className="link" aria-label={sound ? "Turn sound off" : "Turn sound on"} onClick={toggleSound}>{sound ? "Turn off" : "Turn on"}</button></p>
      {alerts !== "phone" && alerts !== "unknown" && <div className="border-t border-line bg-paper px-4 py-3 text-sm">{error && <p role="alert" className="err mb-2">{error}</p>}
        {alerts === "on" ? <p className="flex items-center justify-between gap-3"><span>Alerts are on for this computer.</span><button className="link" aria-label="Turn alerts off" disabled={busy} onClick={turnOff}>Turn off</button></p>
          : alerts === "off" ? <><button className="btn w-full" disabled={busy} onClick={turnOn}>{busy ? "Turning on, please wait…" : "Turn on alerts on this computer"}</button><p className="mt-2 text-mute">They pop up even when this page is closed, as long as your browser is running.</p></>
          : <p className="text-mute">{alerts === "blocked" ? "Alerts are blocked. Click the icon beside the web address, allow notifications, then reload this page." : "This browser cannot show alerts. Use Chrome, Edge or Firefox."}</p>}</div>}
    </section>}</div>;
}
