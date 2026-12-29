import { fileSize, when } from "@/lib/format";
import type { Message } from "@/lib/core/workflow";
export const FileLink = ({ f }: { f: { id: string; name: string; size: number; status?: string } }) => f.status === "deleted" ? <span className="text-mute">{f.name} (deleted)</span> : <><a className="link break-all" href={`/api/files/${f.id}`}>{f.name}</a> <span className="text-sm text-mute">{fileSize(f.size)}</span></>;
/** `shop` is true when staff are reading. */
export function Thread({ messages, shop }: { messages: Message[]; shop: boolean }) {
  if (!messages.length) return <p className="mb-4 text-mute">No messages yet.</p>;
  return <ul className="mb-5 space-y-3">{messages.map((m) => <li key={m.id} className={`max-w-[92%] rounded-2xl p-4 ${m.internal ? "bg-amber-50" : m.from_shop === shop ? "ml-auto rounded-br-md bg-tint" : "rounded-bl-md bg-paper"}`}>
    <p className="text-sm text-mute"><span className="font-medium text-ink">{m.from_shop && !shop ? "Kashmir Expertise" : m.name}</span> · {when(m.created_at)}{m.internal && <span className="font-medium text-saffron"> · Private note, staff only</span>}</p>
    <p className="whitespace-pre-line break-words">{m.body}</p>{m.files.map((f) => <p key={f.id} className="mt-1"><FileLink f={f} /></p>)}</li>)}</ul>;
}
