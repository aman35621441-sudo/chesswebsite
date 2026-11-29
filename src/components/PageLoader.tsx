export function PageLoader() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center">
      <div className="flex flex-col items-center gap-4">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-white/20 border-t-white" />
        <p className="font-mono-id text-xs tracking-widest text-zinc-400">LOADING…</p>
      </div>
    </div>
  );
}
