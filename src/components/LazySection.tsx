import React, { useEffect, useRef, useState } from 'react';

interface LazySectionProps {
  children: React.ReactNode;
  minHeight?: string;
  rootMargin?: string;
  id?: string;
}

/**
 * Defers mounting & data-fetching of below-the-fold sections until they approach the viewport.
 * Renders a zero-layout-shift skeleton placeholder while off-screen.
 */
export function LazySection({
  children,
  minHeight = '280px',
  rootMargin = '300px 0px',
  id,
}: LazySectionProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (visible) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { rootMargin }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [visible, rootMargin]);

  if (visible) {
    return <>{children}</>;
  }

  return (
    <div
      ref={ref}
      id={id}
      style={{ minHeight }}
      className="mx-auto my-8 max-w-7xl px-4 sm:px-6 lg:px-8"
      aria-hidden="true"
    >
      <div className="h-full w-full animate-pulse rounded-3xl border border-white/10 bg-white/[0.02] p-8">
        <div className="h-4 w-32 rounded bg-white/10" />
        <div className="mt-4 h-8 w-64 rounded bg-white/10" />
        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="h-28 rounded-2xl bg-white/[0.04]" />
          <div className="h-28 rounded-2xl bg-white/[0.04]" />
          <div className="h-28 rounded-2xl bg-white/[0.04]" />
        </div>
      </div>
    </div>
  );
}
