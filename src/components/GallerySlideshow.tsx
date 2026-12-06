import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Maximize2, Pause, Play, X } from 'lucide-react';

export interface SlideshowItem {
  id: string;
  imageUrl: string;
  caption: string;
  eventName: string;
}

const DEFAULT_SLIDES: SlideshowItem[] = [
  {
    id: 'slide-1',
    imageUrl: '/images/hero-chessboard.jpg',
    caption: 'Precision tournament boards & disciplined competitive play',
    eventName: 'Mind Masters Open Championship',
  },
  {
    id: 'slide-2',
    imageUrl: '/images/ckc-logo.jpg',
    caption: 'Official Chess Knight Club — District & Academy Arena',
    eventName: 'Chess Knight Club India',
  },
];

export const GallerySlideshow: React.FC<{
  slides?: SlideshowItem[];
  intervalMs?: number;
}> = ({ slides = DEFAULT_SLIDES, intervalMs = 4500 }) => {
  const items = slides.length > 0 ? slides : DEFAULT_SLIDES;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  useEffect(() => {
    if (paused || items.length <= 1) return;
    const t = setInterval(() => {
      setIndex((i) => (i + 1) % items.length);
    }, intervalMs);
    return () => clearInterval(t);
  }, [paused, items.length, intervalMs]);

  const current = items[index] ?? items[0]!;

  return (
    <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <p className="font-mono-id text-[11px] font-bold uppercase tracking-[0.2em] text-[#C8A45D]">
            Championship Highlights
          </p>
          <h2 className="font-display text-xl font-bold text-white sm:text-2xl">
            CKC Tournament Gallery
          </h2>
        </div>
        <Link
          to="/gallery"
          className="rounded-full border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/10"
        >
          View Full Gallery →
        </Link>
      </div>

      <div className="relative overflow-hidden rounded-3xl border border-white/12 bg-[#14151A] shadow-2xl">
        <div className="relative aspect-[16/7] w-full min-h-[220px] sm:min-h-[320px]">
          <img
            src={current.imageUrl}
            alt={current.caption}
            loading="lazy"
            className="h-full w-full object-cover transition-opacity duration-700"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />

          <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-4">
            <div>
              <span className="inline-block rounded-full bg-[#C8A45D] px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-black">
                {current.eventName}
              </span>
              <p className="mt-2 text-sm font-semibold text-white sm:text-base">
                {current.caption}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Previous slide"
                onClick={() => setIndex((i) => (i - 1 + items.length) % items.length)}
                className="rounded-full bg-black/60 p-2 text-white backdrop-blur hover:bg-black/80"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label={paused ? 'Resume slideshow' : 'Pause slideshow'}
                onClick={() => setPaused((p) => !p)}
                className="rounded-full bg-black/60 p-2 text-white backdrop-blur hover:bg-black/80"
              >
                {paused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
              </button>
              <button
                type="button"
                aria-label="Next slide"
                onClick={() => setIndex((i) => (i + 1) % items.length)}
                className="rounded-full bg-black/60 p-2 text-white backdrop-blur hover:bg-black/80"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Fullscreen view"
                onClick={() => setFullscreen(true)}
                className="rounded-full bg-black/60 p-2 text-white backdrop-blur hover:bg-black/80"
              >
                <Maximize2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {fullscreen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/95 p-4 backdrop-blur-md">
          <button
            type="button"
            aria-label="Close fullscreen"
            onClick={() => setFullscreen(false)}
            className="absolute right-5 top-5 rounded-full bg-white/10 p-2.5 text-white hover:bg-white/20"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={current.imageUrl}
            alt={current.caption}
            className="max-h-[85vh] max-w-full rounded-2xl object-contain"
          />
        </div>
      )}
    </section>
  );
};
