/** A short two-note chime, made by the browser so there is no sound file to load. */
let ctx: AudioContext | null = null;
const KEY = "ke-sound", LAST = "ke-sound-last";
export const soundOn = () => { try { return localStorage.getItem(KEY) !== "off"; } catch { return true; } };
export const setSound = (on: boolean) => { try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* private window */ } };
/** Browsers allow sound only after the person has clicked or typed on the page. */
export const wakeSound = async () => { try { ctx ??= new AudioContext(); if (ctx.state !== "running") await ctx.resume(); } catch { /* no sound on this device */ } };
export function chime() {
  if (ctx?.state !== "running") return false;
  for (const [hz, at] of [[880, 0], [1174.66, 0.16]]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
    o.frequency.value = hz;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.65);
  }
  return true;
}
/** With several admin tabs open, only one of them plays the sound for a notice. */
export async function chimeOnce(id: string) {
  if (!soundOn() || ctx?.state !== "running") return;
  const go = () => { try { if (Number(localStorage.getItem(LAST) ?? 0) >= Number(id)) return; localStorage.setItem(LAST, id); } catch { /* play anyway */ } chime(); };
  if (navigator.locks) await navigator.locks.request(LAST, go); else go();
}
