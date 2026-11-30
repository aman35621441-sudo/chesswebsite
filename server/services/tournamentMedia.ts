import { Buffer } from 'node:buffer';
import type { SupabaseClient } from '@supabase/supabase-js';

const BUCKET = 'ckc-tournament-media';
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const IMAGE_EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as const;

export class InvalidTournamentImage extends Error {}

export function decodeTournamentImage(dataUrl: unknown) {
  const match = typeof dataUrl === 'string'
    ? /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/i.exec(dataUrl.trim())
    : null;
  if (!match) throw new InvalidTournamentImage('Choose a JPG, PNG, or WebP tournament image.');

  const mime = match[1].toLowerCase().replace('image/jpg', 'image/jpeg') as keyof typeof IMAGE_EXTENSIONS;
  const bytes = Buffer.from(match[2], 'base64');
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) {
    throw new InvalidTournamentImage('Tournament images must be 3 MB or smaller.');
  }
  return { mime, extension: IMAGE_EXTENSIONS[mime], bytes };
}

export async function uploadTournamentImages(
  sb: SupabaseClient,
  tournamentId: string,
  images: Array<{ kind: 'poster' | 'gallery'; image: ReturnType<typeof decodeTournamentImage> }>
): Promise<string[]> {
  if (!images.length) return [];
  const existing = await sb.storage.getBucket(BUCKET);
  if (!existing.data) {
    const { error } = await sb.storage.createBucket(BUCKET, {
      public: true,
      allowedMimeTypes: Object.keys(IMAGE_EXTENSIONS),
      fileSizeLimit: MAX_IMAGE_BYTES,
    });
    // Another request may have created the bucket after the lookup.
    if (error && !(await sb.storage.getBucket(BUCKET)).data?.public) {
      throw new Error(`Could not set up tournament image storage: ${error.message}`);
    }
  } else if (!existing.data.public) {
    throw new Error('Tournament image storage must allow public reads.');
  }

  const bucket = sb.storage.from(BUCKET);
  const folder = tournamentId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const uploaded: string[] = [];
  try {
    for (const { kind, image } of images) {
      const path = `${folder}/${kind}-${crypto.randomUUID()}.${image.extension}`;
      const { error } = await bucket.upload(path, image.bytes, { contentType: image.mime });
      if (error) throw new Error(`Could not upload tournament image: ${error.message}`);
      uploaded.push(path);
    }
  } catch (error) {
    if (uploaded.length) await bucket.remove(uploaded).catch(() => undefined);
    throw error;
  }
  return uploaded.map((path) => bucket.getPublicUrl(path).data.publicUrl);
}

export function resolveTournamentImageUrl(tournamentId: string, value: unknown): string | undefined {
  if (typeof value !== 'string' || !value) return undefined;
  if (/^https?:\/\//i.test(value) || /^\/(?!\/)/.test(value)) return value;
  const parts = value.split('/');
  const filename = parts.at(-1);
  if (!filename) return undefined;
  const ownerId = value.startsWith('data/uploads/tournaments/') ? parts.at(-2) : tournamentId;
  return `/api/tournaments/${encodeURIComponent(ownerId ?? tournamentId)}/media/${encodeURIComponent(filename)}`;
}

export function tournamentImagePaths(value: unknown): unknown[] {
  if (typeof value === 'string') {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }
  return Array.isArray(value) ? value : [];
}

export function tournamentMediaFields(row: Record<string, unknown>) {
  const id = String(row.id);
  return {
    posterUrl: resolveTournamentImageUrl(id, row.poster_path ?? row.poster_url),
    galleryUrls: tournamentImagePaths(row.gallery_paths ?? row.gallery_urls_json)
      .map((value) => resolveTournamentImageUrl(id, value))
      .filter((url): url is string => Boolean(url)),
  };
}
