// Vercel serverless function — krátkodobý token pro nahrání videa kurzu do Vercel Blob.
//
// Proč existuje: videa ke kurzu (stovky MB) nejsou v repu, leží v úložišti Blob
// `hspa-kurz-videa`. Zapisovací token úložiště (BLOB_READ_WRITE_TOKEN) nesmí opustit
// Vercel. Tahle funkce z něj vydá klientský token na JEDEN soubor pod `kurz/`,
// platný 30 minut, jen pro MP4, PNG a VTT do 30 MB. Soubor se pak nahrává přímo
// do Blob (scripts/kurz-videa-upload.mjs), tělo požadavku funkcí neprochází.
//
// Ochrana: hlavička `x-kurz-klic` musí nést klíč, jehož SHA-256 je níže. Klíč sám
// v repu není (repo je veřejné); má ho jen ten, kdo videa nahrává. Nový klíč =
// nový otisk v KLIC_SHA256. Bez BLOB_READ_WRITE_TOKEN vrací 503.

import { createHash, timingSafeEqual } from 'node:crypto';
import { generateClientTokenFromReadWriteToken } from '@vercel/blob/client';

const KLIC_SHA256 = '8f6949f8f5710a5525e68afa64bdbfc8f600599382884930468edd12c806c9cc';
const POVOLENE = { mp4: 'video/mp4', png: 'image/png', vtt: 'text/vtt' };

export function overKlic(klic) {
  if (typeof klic !== 'string' || !klic) return false;
  const a = Buffer.from(createHash('sha256').update(klic).digest('hex'));
  const b = Buffer.from(KLIC_SHA256);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function overCestu(pathname) {
  const m = /^kurz\/[a-z0-9-]+\/[a-z0-9-]+\.(mp4|png|vtt)$/.exec(String(pathname || ''));
  return m ? POVOLENE[m[1]] : null;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'jen-post' }); }
  if (!overKlic(req.headers['x-kurz-klic'])) return res.status(401).json({ error: 'spatny-klic' });
  if (!process.env.BLOB_READ_WRITE_TOKEN) return res.status(503).json({ error: 'chybi-uloziste' });
  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const typ = overCestu(body.pathname);
  if (!typ) return res.status(400).json({ error: 'spatna-cesta' });
  const token = await generateClientTokenFromReadWriteToken({
    token: process.env.BLOB_READ_WRITE_TOKEN,
    pathname: body.pathname,
    allowedContentTypes: [typ],
    maximumSizeInBytes: 30 * 1024 * 1024,
    validUntil: Date.now() + 30 * 60 * 1000,
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 60 * 60 * 24 * 365,
  });
  return res.status(200).json({ token, contentType: typ });
}
