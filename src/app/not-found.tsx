import Link from "next/link";
export default function NotFound() {
  return <main className="mx-auto max-w-md p-10 text-center"><h1>Page not found</h1><p className="my-4 text-mute">It may have been removed, or the link is wrong.</p><Link href="/" className="btn">Go to home</Link></main>;
}
