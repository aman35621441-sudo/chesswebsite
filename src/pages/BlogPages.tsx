import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, Tag, User } from 'lucide-react';
import { SeoHead } from '../components/SeoHead';
import { ckcService } from '../services/ckcService';
import { BlogArticle } from '../types/ckc';

export function BlogListPage() {
  const [articles, setArticles] = useState<BlogArticle[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void ckcService
      .getPublicBlogArticles()
      .then(setArticles)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
      <SeoHead
        title="Chess Blog, Strategy Guides & Tournament News | Chess Knight Club"
        description="Read original chess guides, beginner coaching tips, Mind Masters Open updates, and Uttar Pradesh chess news from Chess Knight Club (CKC)."
        canonicalUrl="https://www.chessknightclub.in/blog"
        breadcrumbs={[
          { name: 'Home', url: 'https://www.chessknightclub.in/' },
          { name: 'Blog', url: 'https://www.chessknightclub.in/blog' },
        ]}
      />

      <p className="font-mono-id text-[11px] font-semibold uppercase tracking-[0.22em] text-[#d4af37]">
        CKC Editorial &amp; Chess Guides
      </p>
      <h1 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
        Chess Knight Club Blog &amp; Articles
      </h1>
      <p className="mt-2 max-w-2xl text-sm text-zinc-300">
        Tournament guides, beginner chess fundamentals, and regional chess updates across India.
      </p>

      {loading ? (
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-72 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]" />
          ))}
        </div>
      ) : (
        <div className="mt-8 grid gap-6 md:grid-cols-3">
          {articles.map((a) => (
            <article key={a.id} className="liquid-glass flex flex-col overflow-hidden rounded-2xl">
              {a.coverImage && (
                <Link to={`/blog/${a.slug}`}>
                  <img
                    src={a.coverImage}
                    alt={a.coverAlt || a.title}
                    loading="lazy"
                    decoding="async"
                    className="aspect-[16/10] w-full object-cover transition duration-300 hover:scale-105"
                  />
                </Link>
              )}
              <div className="flex flex-1 flex-col p-5">
                <span className="font-mono-id text-[10px] font-semibold uppercase tracking-wider text-[#d4af37]">
                  {a.category}
                </span>
                <h2 className="mt-1.5 font-display text-lg font-bold text-white">
                  <Link to={`/blog/${a.slug}`} className="hover:underline">
                    {a.title}
                  </Link>
                </h2>
                <p className="mt-2 flex-1 text-xs leading-relaxed text-zinc-300">{a.excerpt}</p>
                <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3 text-[11px] text-zinc-400">
                  <span>{new Date(a.publishedAt).toLocaleDateString('en-IN')}</span>
                  <Link to={`/blog/${a.slug}`} className="font-semibold text-white hover:text-[#d4af37]">
                    Read Article →
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

export function BlogDetailPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const [article, setArticle] = useState<BlogArticle | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    void ckcService
      .getPublicBlogArticle(slug)
      .then(setArticle)
      .catch(() => setArticle(null))
      .finally(() => setLoading(false));
  }, [slug]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16">
        <div className="h-96 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]" />
      </div>
    );
  }

  if (!article) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-white">Article Not Found</h1>
        <Link to="/blog" className="mt-4 inline-block rounded-full bg-white px-5 py-2 text-xs font-bold text-black">
          Back to Blog
        </Link>
      </div>
    );
  }

  const canonical = `https://www.chessknightclub.in/blog/${article.slug}`;
  const ogImg = article.coverImage.startsWith('http')
    ? article.coverImage
    : `https://www.chessknightclub.in${article.coverImage}`;

  return (
    <article className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <SeoHead
        title={article.seoTitle || article.title}
        description={article.metaDescription || article.excerpt}
        canonicalUrl={canonical}
        ogType="article"
        ogImage={ogImg}
        breadcrumbs={[
          { name: 'Home', url: 'https://www.chessknightclub.in/' },
          { name: 'Blog', url: 'https://www.chessknightclub.in/blog' },
          { name: article.title, url: canonical },
        ]}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: article.title,
          description: article.metaDescription || article.excerpt,
          image: [ogImg],
          datePublished: article.publishedAt,
          dateModified: article.updatedAt || article.publishedAt,
          author: { '@type': 'Organization', name: article.author },
          publisher: {
            '@type': 'Organization',
            name: 'Chess Knight Club',
            logo: { '@type': 'ImageObject', url: 'https://www.chessknightclub.in/images/ckc-logo.jpg' },
          },
          mainEntityOfPage: canonical,
        }}
      />

      <Link
        to="/blog"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> All Articles
      </Link>

      <header className="mt-5">
        <span className="font-mono-id rounded-full border border-[#d4af37]/40 bg-[#d4af37]/10 px-3 py-0.5 text-[10px] font-bold uppercase text-[#d4af37]">
          {article.category}
        </span>
        <h1 className="mt-3 font-display text-3xl font-extrabold text-white sm:text-4xl">
          {article.title}
        </h1>
        <div className="mt-4 flex flex-wrap items-center gap-4 text-xs text-zinc-400">
          <span className="inline-flex items-center gap-1.5">
            <User className="h-3.5 w-3.5" /> {article.author}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5" /> {new Date(article.publishedAt).toLocaleDateString('en-IN')}
          </span>
        </div>
      </header>

      {article.coverImage && (
        <img
          src={article.coverImage}
          alt={article.coverAlt || article.title}
          className="mt-6 aspect-[16/9] w-full rounded-2xl border border-white/10 object-cover"
        />
      )}

      <div className="liquid-glass mt-8 space-y-4 rounded-2xl p-6 sm:p-8">
        {article.content.split('\n\n').map((block, idx) => {
          if (block.startsWith('## ')) {
            return (
              <h2 key={idx} className="pt-3 font-display text-xl font-bold text-white">
                {block.replace(/^##\s+/, '')}
              </h2>
            );
          }
          return (
            <p key={idx} className="text-sm leading-relaxed text-zinc-200">
              {block}
            </p>
          );
        })}
      </div>

      {article.tags.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center gap-2">
          <Tag className="h-3.5 w-3.5 text-zinc-400" />
          {article.tags.map((t) => (
            <span key={t} className="rounded-full border border-white/15 px-3 py-1 text-[11px] text-zinc-300">
              {t}
            </span>
          ))}
        </div>
      )}
    </article>
  );
}
