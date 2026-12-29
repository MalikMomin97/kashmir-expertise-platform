export const when = (d: Date | string | null) => d ? new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "—";
export const orderNumber = (n: number) => `KE-${n}`;
export const fileSize = (n: number) => n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`;
export const indiaDate = (addDays = 0) => new Date(Date.now() + 19800000 + addDays * 86400000).toISOString().slice(0, 10);
/** For calendar dates, which have no time zone of their own. */
export const day = (d: Date | string) => new Date(d).toLocaleDateString("en-IN", { timeZone: typeof d === "string" ? "UTC" : undefined, day: "numeric", month: "short", year: "numeric" });
/** A database calendar date as YYYY-MM-DD. */
export const isoDay = (d: Date | string) => typeof d === "string" ? d.slice(0, 10) : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
/** By the clock in India, wherever the server is. */
export const greeting = (now = Date.now()) => { const h = new Date(now + 19800000).getUTCHours(); return h >= 4 && h < 12 ? "Good morning" : h >= 12 && h < 17 ? "Good afternoon" : "Good evening"; };
