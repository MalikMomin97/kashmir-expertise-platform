import Link from "next/link";
import { Brand } from "./brand";
export function AuthPage({ title, intro, children, footer }: { title: string; intro: string; children: React.ReactNode; footer: React.ReactNode }) {
  return <div className="min-h-dvh bg-white lg:grid lg:grid-cols-2 lg:p-4">
    <div className="sky flex flex-col justify-between px-5 pb-24 pt-5 max-lg:after:!h-24 lg:sticky lg:top-4 lg:h-[calc(100dvh-2rem)] lg:rounded-[28px] lg:p-10"><Link href="/"><Brand /></Link>
      <p className="mt-6 max-w-lg font-display text-3xl font-semibold leading-[1.1] tracking-tight lg:mb-auto lg:mt-14 lg:text-[3.25rem]">Ideas into print. Creativity into reality.</p></div>
    <main className="page mx-auto flex w-full max-w-lg flex-col justify-center px-4 py-9 sm:px-8">
      <h1>{title}</h1><p className="mb-7 mt-2 text-mute">{intro}</p>{children}
      <div className="mt-7 border-t border-line pt-5">{footer}</div></main></div>;
}
