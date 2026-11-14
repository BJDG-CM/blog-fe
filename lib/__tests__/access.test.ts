import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetAccessKeyCache, verifyAccessToken } from '../access';

const env = {
  CF_ACCESS_TEAM_DOMAIN: 'team.cloudflareaccess.com',
  CF_ACCESS_AUD: 'aud-1',
};
const header = { alg: 'RS256', kid: 'k1' };
const now = Math.floor(Date.now() / 1000);
const base = {
  aud: 'aud-1',
  iss: 'https://team.cloudflareaccess.com',
  email: 'me@example.com',
  sub: 'user-1',
  exp: now + 300,
};

const b64url = (bytes: Uint8Array) =>
  Buffer.from(bytes).toString('base64url');
const encode = (value: unknown) =>
  b64url(new TextEncoder().encode(JSON.stringify(value)));

let privateKey: CryptoKey;
let jwk: JsonWebKey & { kid: string };

beforeAll(async () => {
  const pair = (await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;
  privateKey = pair.privateKey;
  const publicJwk = (await crypto.subtle.exportKey(
    'jwk',
    pair.publicKey,
  )) as JsonWebKey;
  jwk = { ...publicJwk, kid: 'k1' };
});

beforeEach(() => {
  resetAccessKeyCache();
  vi.stubGlobal('fetch', async () => Response.json({ keys: [jwk] }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

async function token(payload: Record<string, unknown>) {
  const signingInput = `${encode(header)}.${encode(payload)}`;
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    privateKey,
    new TextEncoder().encode(signingInput),
  );
  return `${signingInput}.${b64url(new Uint8Array(signature))}`;
}

const verify = (t: string) =>
  verifyAccessToken(
    new Request('https://blog.yejunlee.com/api/posts', {
      headers: { 'Cf-Access-Jwt-Assertion': t },
    }),
    env,
  );

describe('verifyAccessToken exp', () => {
  it('유효한 exp 가 있는 토큰은 통과한다', async () => {
    await expect(verify(await token(base))).resolves.toEqual({
      email: 'me@example.com',
      subject: 'user-1',
    });
  });

  it('exp 가 없거나 숫자가 아니거나 지났으면 401', async () => {
    for (const exp of [undefined, '9999999999', now - 10])
      await expect(verify(await token({ ...base, exp }))).rejects.toMatchObject({
        name: 'AccessError',
        status: 401,
      });
  });
});
