import Link from "next/link";
import { Brand } from "./brand";
import { Shapes } from "./shapes";
export function AuthPage({ title, intro, children, footer }: { title: string; intro: string; children: React.ReactNode; footer: React.ReactNode }) {
  return <div className="relative grid min-h-dvh place-items-center bg-white max-lg:bg-navy lg:py-8"><Shapes />
    <main className="page on-navy relative flex w-full max-w-md flex-col justify-center bg-navy px-5 py-9 sm:px-10 lg:min-h-[40rem] lg:rounded-xl">
      <Link href="/" className="mx-auto mb-9"><Brand /></Link><h1 className="text-center">{title}</h1><p className="mb-7 mt-2 text-center text-mute">{intro}</p>{children}
      <div className="mt-7 border-t border-line pt-5">{footer}</div></main></div>;
}
