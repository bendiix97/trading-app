// Verschlüsselt Mitteilungen nach dem Web-Push-Standard (RFC 8291, RFC 8292). Nur die eingebaute Krypto des Browsers und von Cloudflare.
const text = (s: string) => new TextEncoder().encode(s);
export const toB64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
export const fromB64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const join = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
};

export interface Subscription { endpoint: string; p256dh: string; auth: string }
const HOSTS = [/(^|\.)push\.apple\.com$/, /^fcm\.googleapis\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/];
/** Nur echte Push-Dienste, sonst könnte man den Dienst zum Aufruf fremder Adressen missbrauchen. */
export function readSubscription(x: unknown): Subscription | null {
  const s = x as Partial<Subscription> | null;
  if (typeof s?.endpoint !== 'string' || s.endpoint.length > 1000 || typeof s.p256dh !== 'string' || typeof s.auth !== 'string') return null;
  try {
    const u = new URL(s.endpoint);
    if (u.protocol !== 'https:' || u.port || u.username || !HOSTS.some((h) => h.test(u.hostname))) return null;
    if (fromB64(s.p256dh).length !== 65 || fromB64(s.auth).length !== 16) return null;
  } catch { return null; }
  return { endpoint: s.endpoint, p256dh: s.p256dh, auth: s.auth };
}

async function hkdf(salt: Uint8Array, key: Uint8Array, info: Uint8Array, bytes: number): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', key as BufferSource, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: salt as BufferSource, info: info as BufferSource }, k, bytes * 8));
}
const EC = { name: 'ECDH', namedCurve: 'P-256' };
/** own und salt nur für den Test gegen das Beispiel im Standard, sonst jedes Mal neu. */
export async function encrypt(message: string, s: Subscription, own?: CryptoKeyPair, salt = crypto.getRandomValues(new Uint8Array(16))): Promise<Uint8Array> {
  const pair = own ?? ((await crypto.subtle.generateKey(EC, true, ['deriveBits'])) as CryptoKeyPair);
  const theirs = fromB64(s.p256dh), mine = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey) as ArrayBuffer);
  const shared = await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, EC, false, []) }, pair.privateKey, 256);
  const secret = await hkdf(fromB64(s.auth), new Uint8Array(shared), join(text('WebPush: info\0'), theirs, mine), 32);
  const key = await hkdf(salt, secret, text('Content-Encoding: aes128gcm\0'), 16), nonce = await hkdf(salt, secret, text('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', key as BufferSource, 'AES-GCM', false, ['encrypt']);
  const body = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce as BufferSource }, aes, join(text(message), new Uint8Array([2])) as BufferSource);
  return join(salt, new Uint8Array([0, 0, 16, 0, mine.length]), mine, new Uint8Array(body));
}

const SIGN = { name: 'ECDSA', namedCurve: 'P-256' };
export interface Keys { publicKey: string; privateKey: JsonWebKey }
export async function makeKeys(): Promise<Keys> {
  const pair = (await crypto.subtle.generateKey(SIGN, true, ['sign', 'verify'])) as CryptoKeyPair;
  return { publicKey: toB64(await crypto.subtle.exportKey('raw', pair.publicKey) as ArrayBuffer), privateKey: await crypto.subtle.exportKey('jwk', pair.privateKey) as JsonWebKey };
}
export async function vapid(endpoint: string, keys: Keys, subject: string, now: number): Promise<string> {
  const part = (o: object) => toB64(text(JSON.stringify(o)));
  const head = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: subject })}`;
  const key = await crypto.subtle.importKey('jwk', keys.privateKey, SIGN, false, ['sign']);
  return `vapid t=${head}.${toB64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, text(head)))}, k=${keys.publicKey}`;
}

export type Sent = 'ok' | 'gone' | 'failed';
export async function send(s: Subscription, message: object, keys: Keys, subject: string, now = Date.now()): Promise<Sent> {
  try {
    const r = await fetch(s.endpoint, {
      method: 'POST', body: (await encrypt(JSON.stringify(message), s)) as BodyInit,
      headers: { authorization: await vapid(s.endpoint, keys, subject, now), 'content-encoding': 'aes128gcm', 'content-type': 'application/octet-stream', ttl: '3600', urgency: 'high' },
    });
    await r.body?.cancel();
    if (!r.ok) console.log('Push abgelehnt', new URL(s.endpoint).hostname, r.status);
    return r.ok ? 'ok' : r.status === 404 || r.status === 410 ? 'gone' : 'failed';
  } catch (e) { console.log('Push', String(e)); return 'failed'; }
}
