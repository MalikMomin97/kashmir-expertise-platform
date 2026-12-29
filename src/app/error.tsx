"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <main className="page mx-auto flex min-h-[70dvh] max-w-md flex-col items-center justify-center p-10 text-center"><h1>Something went wrong</h1><p className="my-4 text-mute">Nothing was lost on our side. Please try again.</p><button className="btn" onClick={reset}>Try again</button></main>;
}
