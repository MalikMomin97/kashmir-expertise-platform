export type Email = { subject: string; title: string; name: string; text: string; button: string; link: string; note: string; lasts?: string };
export type Sender = { businessName: string; address: string; phone: string; email: string };

/** Names are typed by customers, so nothing goes into the HTML without this. */
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const confirmMail = (name: string, link: string): Email => ({
  subject: "Confirm your email for Kashmir Expertise", title: "Confirm your email", name, link, button: "Confirm my email",
  text: "Thank you for creating an account with Kashmir Expertise. Confirm your email to start ordering.",
  note: "If you were not expecting this, you can ignore this email.",
});
export const inviteMail = (name: string, link: string, staff: boolean): Email => ({
  subject: "Set your password for Kashmir Expertise", title: "Set your password", name, link, button: "Set my password", lasts: "one day",
  text: `${staff ? "You have a staff account at" : "Thank you for creating an account with"} Kashmir Expertise. Choose your own password, then sign in with it and this email address.`,
  note: "If you were not expecting this, you can ignore this email.",
});
export const resetMail = (name: string, link: string): Email => ({
  subject: "Reset your Kashmir Expertise password", title: "Choose a new password", name, link, button: "Reset my password",
  text: "We received a request to reset the password for your account.",
  note: "If you did not ask for this, you can ignore this email. Your password stays the same.",
});

const once = (m: Email) => `This works once, for ${m.lasts ?? "one hour"}.`;
export const mailText = (m: Email, s: Sender) =>
  `Hello ${m.name},\n\n${m.text}\n\n${m.button}:\n${m.link}\n\n${once(m)}\n\n${m.note}\n\n${s.businessName}\n${s.address}\n${s.phone}\n`;

/** Tables and inline styles, because Gmail and Outlook ignore most other layout. No pictures, so nothing is blocked. */
export function mailHtml(m: Email, s: Sender) {
  const font = "font-family:'DM Sans',Arial,Helvetica,sans-serif";
  const p = (t: string, style = "") => `<p style="margin:0 0 16px;${font};font-size:16px;line-height:25px;color:#0b132b;${style}">${t}</p>`;
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(m.subject)}</title></head>
<body style="margin:0;padding:0;background:#f4f5f7">
<div style="display:none;max-height:0;overflow:hidden">${esc(m.text)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f4f5f7"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td bgcolor="#0b132b" style="padding:24px 32px;border-radius:16px 16px 0 0;${font};font-size:20px;font-weight:700;color:#f7ce5b">${esc(s.businessName)}</td></tr>
<tr><td bgcolor="#ffffff" style="padding:32px">
<h1 style="margin:0 0 20px;${font};font-size:26px;line-height:32px;font-weight:700;color:#0b132b">${esc(m.title)}</h1>
${p(`Hello ${esc(m.name)},`)}
${p(esc(m.text))}
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:24px 0"><tr><td bgcolor="#f7ce5b" style="border-radius:10px"><a href="${esc(m.link)}" style="display:inline-block;padding:14px 28px;${font};font-size:16px;font-weight:700;color:#0b132b;text-decoration:none">${esc(m.button)}</a></td></tr></table>
${p(once(m))}
${p(esc(m.note), "margin:0;font-size:14px;line-height:21px;color:#566072;")}
</td></tr>
<tr><td bgcolor="#fffce8" style="padding:20px 32px;border-radius:0 0 16px 16px;${font};font-size:13px;line-height:20px;color:#566072">${esc(s.address)}<br>${esc(s.phone)} &middot; ${esc(s.email)}</td></tr>
</table></td></tr></table></body></html>`;
}
