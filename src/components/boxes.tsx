"use client";
import { useState } from "react";
/** A form is reset after every submit. The ticks are remembered here, so a mistake elsewhere in the form does not undo them. */
export function Boxes({ legend, name, options, on }: { legend: string; name: string; options: [string, string][]; on: string[] }) {
  const [ticked, setTicked] = useState(on);
  return <fieldset><legend className="label">{legend}</legend>{options.map(([k, l]) => <label key={k} className="flex min-h-11 items-center gap-3"><input type="checkbox" name={name} value={k} defaultChecked={ticked.includes(k)}
    onChange={(e) => { const yes = e.target.checked; setTicked((t) => yes ? [...t, k] : t.filter((x) => x !== k)); }} className="size-5 accent-gold" />{l}</label>)}</fieldset>;
}
