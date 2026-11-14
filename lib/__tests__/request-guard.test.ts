import { describe, expect, it } from 'vitest';
import {
  rejectCrossOriginWrite,
  rejectUnexpectedContentType,
} from '../request-guard';

const SITE = 'https://blog.yejunlee.com';
const req = (m: string, h?: Record<string, string>) =>
  new Request(`${SITE}/api/posts`, { method: m, headers: h });

describe('rejectCrossOriginWrite', () => {
  it('다른 출처의 쓰기 요청은 403', () => {
    for (const m of ['POST', 'PUT', 'PATCH', 'DELETE'])
      expect(
        rejectCrossOriginWrite(req(m, { Origin: 'https://evil.example' }))?.status,
      ).toBe(403);
  });

  it('Origin 이 없거나 null 이어도 쓰기는 403', () => {
    for (const h of [{}, { Origin: 'null' }] as Record<string, string>[])
      expect(rejectCrossOriginWrite(req('DELETE', h))?.status).toBe(403);
  });

  it('같은 출처의 쓰기와 다른 출처의 읽기는 통과', () => {
    expect(rejectCrossOriginWrite(req('POST', { Origin: SITE }))).toBeNull();
    expect(
      rejectCrossOriginWrite(req('GET', { Origin: 'https://evil.example' })),
    ).toBeNull();
  });
});

describe('rejectUnexpectedContentType', () => {
  it('파라미터와 대소문자가 붙은 정상 Content-Type 은 통과', () => {
    for (const ct of ['application/json; charset=utf-8', 'Application/JSON'])
      expect(
        rejectUnexpectedContentType(req('POST', { 'Content-Type': ct }), 'application/json'),
      ).toBeNull();
    expect(
      rejectUnexpectedContentType(
        req('POST', { 'Content-Type': 'multipart/form-data; boundary=x' }),
        'multipart/form-data',
      ),
    ).toBeNull();
  });

  it('다르거나 없으면 415', () => {
    for (const h of [{ 'Content-Type': 'text/plain' }, {}] as Record<string, string>[])
      expect(
        rejectUnexpectedContentType(req('POST', h), 'application/json')?.status,
      ).toBe(415);
    expect(
      rejectUnexpectedContentType(
        req('POST', { 'Content-Type': 'application/json' }),
        'multipart/form-data',
      )?.status,
    ).toBe(415);
  });
});
