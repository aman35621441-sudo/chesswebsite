import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <div className="flex min-h-[80vh] flex-col items-center justify-center gap-6 px-4 text-center">
      <div className="select-none text-[120px] leading-none text-white/10">♟</div>
      <h1 className="font-display text-4xl font-bold text-white sm:text-5xl">404</h1>
      <p className="max-w-md text-zinc-400">
        This page doesn&apos;t exist. The board has been reset.
      </p>
      <Link
        to="/"
        className="rounded-xl bg-white px-6 py-3 text-sm font-bold text-black transition-opacity hover:opacity-90"
      >
        Return Home
      </Link>
    </div>
  );
}
