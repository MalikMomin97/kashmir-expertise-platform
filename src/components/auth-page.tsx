export function AuthPage({ title, intro, children, footer }: { title: string; intro: string; children: React.ReactNode; footer: React.ReactNode }) {
  return <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
    <p className="mb-6 text-lg font-semibold text-pine">Kashmir Expertise</p>
    <div className="card sm:p-7"><h1>{title}</h1><p className="mb-6 mt-1 text-mute">{intro}</p>{children}</div>
    <div className="mt-5 text-center">{footer}</div>
  </main>;
}
