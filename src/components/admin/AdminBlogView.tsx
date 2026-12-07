import React, { useEffect, useState } from 'react';
import {
  Edit3,
  Eye,
  FileText,
  Globe,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ckcService } from '../../services/ckcService';
import { BlogArticle } from '../../types/ckc';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Failed to read selected cover image.'));
    reader.readAsDataURL(file);
  });
}

interface AdminBlogViewProps {
  onToast: (message: string) => void;
  onError: (message: string) => void;
}

const EMPTY_FORM = {
  title: '',
  slug: '',
  seoTitle: '',
  metaDescription: '',
  excerpt: '',
  content: '',
  coverImage: '/images/hero-chessboard.jpg',
  coverAlt: '',
  author: 'Chess Knight Club Editorial',
  category: 'Tournaments',
  tagsText: 'Chess Knight Club, Chess Tournaments',
  status: 'draft' as 'draft' | 'published',
  publishedAt: new Date().toISOString().slice(0, 10),
};

export const AdminBlogView: React.FC<AdminBlogViewProps> = ({ onToast, onError }) => {
  const [articles, setArticles] = useState<BlogArticle[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [previewArticle, setPreviewArticle] = useState<typeof EMPTY_FORM | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const loadArticles = async () => {
    setLoading(true);
    try {
      const list = await ckcService.adminApi.getBlogArticles();
      setArticles(list);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to load blog articles.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadArticles();
  }, []);

  const openNew = () => {
    setEditingId(null);
    setForm({ ...EMPTY_FORM, publishedAt: new Date().toISOString().slice(0, 10) });
    setShowEditor(true);
  };

  const openEdit = (a: BlogArticle) => {
    setEditingId(a.id);
    setForm({
      title: a.title,
      slug: a.slug,
      seoTitle: a.seoTitle,
      metaDescription: a.metaDescription,
      excerpt: a.excerpt,
      content: a.content,
      coverImage: a.coverImage,
      coverAlt: a.coverAlt,
      author: a.author,
      category: a.category,
      tagsText: a.tags.join(', '),
      status: a.status,
      publishedAt: (a.publishedAt || new Date().toISOString()).slice(0, 10),
    });
    setShowEditor(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    onError('');
    try {
      const payload: Partial<BlogArticle> = {
        title: form.title.trim(),
        slug: (form.slug.trim() || form.title.trim())
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, ''),
        seoTitle: form.seoTitle.trim() || form.title.trim(),
        metaDescription: form.metaDescription.trim() || form.excerpt.trim(),
        excerpt: form.excerpt.trim(),
        content: form.content.trim(),
        coverImage: form.coverImage.trim() || '/images/hero-chessboard.jpg',
        coverAlt: form.coverAlt.trim() || form.title.trim(),
        author: form.author.trim() || 'Chess Knight Club',
        category: form.category.trim() || 'Chess News',
        tags: form.tagsText.split(',').map((t) => t.trim()).filter(Boolean),
        status: form.status,
        publishedAt: new Date(form.publishedAt || Date.now()).toISOString(),
      };
      if (editingId) {
        await ckcService.adminApi.updateBlogArticle(editingId, payload);
        onToast('Article updated.');
      } else {
        await ckcService.adminApi.createBlogArticle(payload);
        onToast('Article created.');
      }
      setShowEditor(false);
      await loadArticles();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save article.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string, title: string) => {
    if (!window.confirm(`Delete article "${title}"?`)) return;
    try {
      await ckcService.adminApi.deleteBlogArticle(id);
      onToast('Article deleted.');
      await loadArticles();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete article.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-[#101828]">
            Blog &amp; SEO Content System
          </h2>
          <p className="text-xs text-[#667085]">
            Create, edit, preview, and publish original chess articles with full SEO metadata &amp; JSON-LD.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadArticles()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] px-4 py-2 text-xs font-semibold text-[#101828] hover:border-[#D0D5DD]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#6D4AFF] px-5 py-2 text-xs font-bold text-[#101828] hover:bg-zinc-200"
          >
            <Plus className="h-3.5 w-3.5" />
            New Article
          </button>
        </div>
      </div>

      {/* Articles List */}
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] divide-y divide-[#EAECF0] rounded-2xl">
        {loading ? (
          <div className="p-8 text-center text-xs text-[#667085]">Loading articles...</div>
        ) : articles.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#667085]">
            <FileText className="mx-auto mb-2 h-6 w-6 text-[#667085]" />
            No articles yet. Click &quot;New Article&quot; to publish your first SEO article.
          </div>
        ) : (
          articles.map((a) => (
            <div key={a.id} className="flex flex-wrap items-center justify-between gap-4 p-4 text-xs">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono-id text-[10px] font-bold uppercase ${
                      a.status === 'published'
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-amber-50 text-amber-700'
                    }`}
                  >
                    {a.status}
                  </span>
                  <span className="text-[11px] text-[#667085]">{a.category}</span>
                  <span className="font-mono-id text-[10px] text-[#667085]">/blog/{a.slug}</span>
                </div>
                <p className="mt-1 truncate font-display text-sm font-bold text-[#101828]">{a.title}</p>
                <p className="mt-0.5 truncate text-[#667085]">{a.metaDescription}</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(a)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#EAECF0] px-3 py-1.5 text-[11px] font-semibold text-[#101828] hover:bg-[#F2F4F7]"
                >
                  <Edit3 className="h-3 w-3" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(a.id, a.title)}
                  className="rounded-full border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50"
                  title="Delete article"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Article Editor Modal */}
      {showEditor && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => void handleSave(e)}
            className="bg-white border border-[#EAECF0] shadow-xl text-[#101828] relative my-4 w-full max-w-5xl space-y-4 rounded-2xl p-6 text-xs text-[#101828] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#EAECF0] pb-3">
              <h3 className="font-display text-lg font-bold">
                {editingId ? 'Edit Article' : 'Create SEO Article'}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewArticle(form)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#EAECF0] px-3 py-1.5 text-[11px] font-semibold text-[#101828] hover:bg-[#F2F4F7]"
                >
                  <Eye className="h-3.5 w-3.5" /> Preview
                </button>
                <button type="button" onClick={() => setShowEditor(false)} className="text-[#667085] hover:text-[#101828]">
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="block font-semibold text-[#344054]">Article Title (H1) *</label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => {
                    const title = e.target.value;
                    setForm((f) => ({
                      ...f,
                      title,
                      slug: editingId
                        ? f.slug
                        : title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
                    }));
                  }}
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">URL Slug *</label>
                <input
                  required
                  value={form.slug}
                  onChange={(e) => setForm({ ...form, slug: e.target.value })}
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 font-mono-id text-[#101828]"
                />
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <label className="block font-semibold text-[#344054]">SEO Title (50-60 chars)</label>
                <input
                  value={form.seoTitle}
                  onChange={(e) => setForm({ ...form, seoTitle: e.target.value })}
                  placeholder="Defaults to article title"
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Meta Description (140-160 chars)</label>
                <input
                  value={form.metaDescription}
                  onChange={(e) => setForm({ ...form, metaDescription: e.target.value })}
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label className="block font-semibold text-[#344054]">Author</label>
                <input
                  value={form.author}
                  onChange={(e) => setForm({ ...form, author: e.target.value })}
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Category</label>
                <input
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Publish Date</label>
                <input
                  type="date"
                  value={form.publishedAt}
                  onChange={(e) => setForm({ ...form, publishedAt: e.target.value })}
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value as 'draft' | 'published' })}
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                >
                  <option value="draft">Draft (Hidden)</option>
                  <option value="published">Published (Live &amp; Indexed)</option>
                </select>
              </div>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <label className="block font-semibold text-[#344054]">
                    Cover Image (1200 × 630 px)
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-0.5 text-[11px] font-semibold text-[#101828] hover:bg-[#F2F4F7]">
                    <Upload className="h-3 w-3" />
                    <span>{uploadingCover ? 'Uploading...' : 'Upload Picture'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={uploadingCover}
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        setUploadingCover(true);
                        onError('');
                        try {
                          const dataUrl = await readFileAsDataUrl(file);
                          const res = await ckcService.adminApi.uploadCmsImage('blog-cover', dataUrl);
                          setForm((prev) => ({ ...prev, coverImage: res.url }));
                          onToast('Blog cover picture uploaded.');
                        } catch (err) {
                          onError(err instanceof Error ? err.message : 'Failed to upload cover picture.');
                        } finally {
                          setUploadingCover(false);
                        }
                      }}
                    />
                  </label>
                </div>
                <input
                  value={form.coverImage}
                  onChange={(e) => setForm({ ...form, coverImage: e.target.value })}
                  placeholder="https://... or upload picture"
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
                {form.coverImage && (
                  <div className="mt-2 overflow-hidden rounded-lg border border-[#EAECF0] bg-[#F9FAFB]">
                    <img
                      src={form.coverImage}
                      alt={form.coverAlt || form.title || 'Blog cover preview'}
                      className="h-24 w-full object-cover"
                    />
                  </div>
                )}
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Cover Image Alt Text</label>
                <input
                  value={form.coverAlt}
                  onChange={(e) => setForm({ ...form, coverAlt: e.target.value })}
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Tags (comma-separated)</label>
                <input
                  value={form.tagsText}
                  onChange={(e) => setForm({ ...form, tagsText: e.target.value })}
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[#344054]">Summary / Excerpt</label>
              <textarea
                rows={2}
                value={form.excerpt}
                onChange={(e) => setForm({ ...form, excerpt: e.target.value })}
                className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#344054]">Article Content (supports ## headings &amp; paragraphs) *</label>
              <textarea
                required
                rows={8}
                value={form.content}
                onChange={(e) => setForm({ ...form, content: e.target.value })}
                className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 font-mono text-[11px] text-[#101828]"
              />
            </div>

            <div className="flex justify-end gap-2 border-t border-[#EAECF0] pt-3">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#6D4AFF] px-6 py-2 text-xs font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Saving...' : 'Save Article'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Preview Modal */}
      {previewArticle && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/40 p-4">
          <div className="bg-white border border-[#EAECF0] shadow-xl text-[#101828] relative my-4 max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-2xl p-6 text-[#101828]">
            <button
              type="button"
              onClick={() => setPreviewArticle(null)}
              className="absolute right-4 top-4 text-[#667085] hover:text-[#101828]"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-[11px] text-[#d4af37]">
              <Globe className="h-3.5 w-3.5" />
              Preview: https://www.chessknightclub.in/blog/{previewArticle.slug}
            </div>
            <h1 className="mt-3 font-display text-2xl font-bold">{previewArticle.title}</h1>
            <p className="mt-1 text-xs text-[#667085]">
              {previewArticle.author} • {previewArticle.publishedAt} • {previewArticle.category}
            </p>
            {previewArticle.coverImage && (
              <img
                src={previewArticle.coverImage}
                alt={previewArticle.coverAlt || previewArticle.title}
                className="mt-4 aspect-[16/9] w-full rounded-xl object-cover"
              />
            )}
            <div className="mt-5 space-y-3 text-sm leading-relaxed text-[#344054] whitespace-pre-line">
              {previewArticle.content}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
