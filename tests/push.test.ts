import service from '../worker/index.ts?raw';
import rules from '../worker/rules.ts?raw';
import { describe, expect, it } from 'vitest';
import type { Fees } from '../src/calc';
import { checkSetup, HOUR, type Bar } from '../src/signals';
import { encrypt, fromB64, makeKeys, readSubscription, toB64, vapid } from '../worker/push';
import { readWish, review, type Device } from '../worker/rules';

// Beispiel aus RFC 8291, Anhang A
const pub = 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth = 'BTBZMqHH6r4Tts7J_aSIgg';
const sub = { endpoint: 'https://web.push.apple.com/abc', p256dh: pub, auth };
describe('Web Push', () => {
  it('verschlüsselt genau wie das Beispiel im Standard', async () => {
    const d = 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw', raw = fromB64('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8');
    const jwk = { kty: 'EC', crv: 'P-256', x: toB64(raw.slice(1, 33)), y: toB64(raw.slice(33)) }, ec = { name: 'ECDH', namedCurve: 'P-256' };
    const own = { privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d }, ec, true, ['deriveBits']), publicKey: await crypto.subtle.importKey('jwk', jwk, ec, true, []) };
    const out = await encrypt('When I grow up, I want to be a watermelon', sub, own as CryptoKeyPair, fromB64('DGv6ra1nlYgDCS1FRnbzlw'));
    expect(toB64(out)).toBe('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
  });
  it('Unterschrift stimmt und gilt nur für diesen Push-Dienst', async () => {
    const keys = await makeKeys(), [, t, k] = /^vapid t=(.+), k=(.+)$/.exec(await vapid(sub.endpoint, keys, 'https://x.example', 1_800_000_000_000))!, [h, p, s] = t!.split('.') as [string, string, string];
    const key = await crypto.subtle.importKey('raw', fromB64(k!), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, fromB64(s), new TextEncoder().encode(`${h}.${p}`))).toBe(true);
    expect(JSON.parse(new TextDecoder().decode(fromB64(p)))).toEqual({ aud: 'https://web.push.apple.com', exp: 1_800_000_000 + 43_200, sub: 'https://x.example' });
  });
  it('nur echte Push-Dienste', () => {
    for (const endpoint of ['https://web.push.apple.com/x', 'https://fcm.googleapis.com/fcm/send/x', 'https://updates.push.services.mozilla.com/x']) expect(readSubscription({ ...sub, endpoint })).not.toBeNull();
    for (const endpoint of ['http://web.push.apple.com/x', 'https://evil.example/', 'https://push.apple.com.evil.example/', 'https://evilpush.apple.com.de/', 'https://web.push.apple.com:8080/', 'https://a@web.push.apple.com/', 'x', 5]) expect(readSubscription({ ...sub, endpoint }), String(endpoint)).toBeNull();
    expect(readSubscription({ ...sub, auth: 'AAAA' })).toBeNull();
    expect(readSubscription({ ...sub, p256dh: '!!' })).toBeNull();
  });
});

const free: Fees = { entry: 0, stop: 0, target: 0, open: 0 }, fees = { btc: free, eth: free, sol: free };
const wish = { subscription: sub, coins: ['btc'], currency: 'eur', fees };
// Aufwärtstrend: 4-Stunden-Wellen nach oben. Im 1-Stunden-Chart ein Rücklauf an die EMA 20 und eine starke Schlusskerze.
const bar = (t: number, o: number, c: number): Bar => ({ t, o, c, h: Math.max(o, c) + 1, l: Math.min(o, c) - 1, v: 1 });
const T = 1_798_290_000 - (1_798_290_000 % (4 * HOUR));
const h4 = Array.from({ length: 200 }, (_, i) => bar(T - (200 - i) * 4 * HOUR, 1000 + i * 2 + 30 * Math.sin((i - 1) / 4), 1000 + i * 2 + 30 * Math.sin(i / 4)));
const end = h4.at(-1)!.c;
const h1 = Array.from({ length: 200 }, (_, i) => bar(T - (200 - i) * HOUR, end - 20 + i * 0.1, end - 20 + (i + 1) * 0.1));
h1[198] = bar(h1[198]!.t, end - 0.5, end - 3); h1[199] = bar(h1[199]!.t, end - 3, end + 2);
const device = (): Device => ({ ...readWish(wish)!, ready: {}, sent: {}, tested: 0 });
const now = T * 1000 + 60_000;

describe('Wann eine Mitteilung kommt', () => {
  it('neu 6/6: genau eine, erst nach einer Pause wieder', () => {
    const d = device(), note = review(d, 'btc', { h1, h4 }, true, now);
    expect(note).toMatchObject({ title: 'Bitcoin: Setup erfüllt (6/6)', coin: 'btc' });
    expect(note!.body).toMatch(/^Long\. BTC\/EUR schloss um \d\d:\d\d Uhr bei [\d.]+ €\. Bitte selbst im Chart prüfen\.$/);
    expect(review(d, 'btc', { h1, h4 }, true, now + 300_000)).toBeNull();
    expect(review(d, 'btc', { h1, h4 }, false, now + 600_000), 'Termin nah').toBeNull();
    expect(d.ready).toEqual({});
    expect(review(d, 'btc', { h1, h4 }, true, now + 900_000), 'kurz weg und wieder da').toBeNull();
    d.ready = {};
    expect(review(d, 'btc', { h1, h4 }, true, now + 5 * 3_600_000)).not.toBeNull();
  });
  it('Termine nah oder unbekannt: keine', () => { for (const news of [false, null]) expect(review(device(), 'btc', { h1, h4 }, news, now)).toBeNull(); });
  it('mit hohen Gebühren kein Platz für 1 : 2: keine', () => {
    const d = device();
    d.fees = { ...d.fees, btc: { entry: 5, stop: 5, target: 5, open: 0 } };
    expect(review(d, 'btc', { h1, h4 }, true, now)).toBeNull();
  });
  it('nie „kaufen“ oder „verkaufen“', () => expect(rules + service).not.toMatch(/kaufen/i));
});

it('nennt die Bestätigungskerze mit Uhrzeit und Marke', () => {
  const s = checkSetup(h4, h1, free, true, String);
  expect(s.confirm).toEqual({ t: T - HOUR, level: h1[198]!.h, side: 'long' });
  expect(s.conditions.find((c) => c.id === 'confirm')!.value).toMatch(/^Die 1-Stunden-Kerze von \d\d:\d\d bis \d\d:\d\d Uhr schloss bei .+ über dem Hoch der Kerze davor/);
});

describe('Anmeldung', () => {
  it('liest nur Vollständiges und wirft Fremdes weg', () => {
    expect(readWish({ ...wish, extra: 'x', coins: ['doge', 'btc'] })).toEqual({ ...wish });
    const badFee = (x: unknown) => ({ ...wish, fees: { ...fees, sol: { ...free, stop: x } } });
    for (const x of [null, 1, {}, { ...wish, coins: [] }, { ...wish, coins: 'btc' }, { ...wish, currency: 'chf' }, { ...wish, fees: null }, badFee(null), badFee(9), badFee('1')]) expect(readWish(x)).toBeNull();
  });
});
