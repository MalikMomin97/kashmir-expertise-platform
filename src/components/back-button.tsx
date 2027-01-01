"use client";
import { ArrowLeft } from "lucide-react";
import { useRouter } from "next/navigation";

/** Goes to the page before this one. Opened straight from an email or bookmark there is none on this site, so it goes up one level or home. */
export function BackButton({ path, home, places }: { path: string; home: string; places: string[] }) {
  const router = useRouter();
  const back = () => {
    const nav = (window as { navigation?: { canGoBack: boolean } }).navigation; // counts pages of this site only
    if (nav ? nav.canGoBack : document.referrer.startsWith(window.location.origin)) return router.back();
    const up = path.slice(0, path.lastIndexOf("/"));
    router.push(places.includes(up) ? up : home);
  };
  return <button type="button" onClick={back} className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-lg pr-3 font-semibold text-ink hover:underline print:hidden"><span aria-hidden className="grid size-9 place-items-center rounded-full bg-gold"><ArrowLeft className="size-5" /></span>Back</button>;
}
