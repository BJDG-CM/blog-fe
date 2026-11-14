import { once } from 'node:events';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { request as httpRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from './app';

let repoRoot: string;
let server: Server;
let base: string;

beforeAll(async () => {
  // 실제 글 파일을 건드리지 않도록 임시 저장소 루트를 쓴다.
  repoRoot = mkdtempSync(join(tmpdir(), 'authoring-'));
  server = createApp({ repoRoot }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server.close();
  rmSync(repoRoot, { recursive: true, force: true });
});

describe('작성도구 서버', () => {
  it('CORS 는 작성도구 화면의 출처로 고정한다', async () => {
    expect(
      (await fetch(`${base}/api/posts`)).headers.get('access-control-allow-origin'),
    ).toBe('http://localhost:5174');
  });

  it('경로를 벗어나는 슬러그는 400', async () => {
    const form = new FormData();
    form.append('file', new Blob(['x']), 'a.png');
    const cases: [string, RequestInit][] = [
      ['/api/posts/..%2F..%2F..%2Fpackage', {}],
      ['/api/posts/..%2Fx', { method: 'DELETE' }],
      [
        '/api/posts',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ slug: '../evil', meta: {}, doc: {} }),
        },
      ],
      ['/api/uploads/..%2F..%2Fsite', { method: 'POST', body: form }],
    ];
    for (const [path, init] of cases)
      expect((await fetch(base + path, init)).status).toBe(400);
    // 슬러그 검사가 multer 보다 먼저 돌아 임시 파일이 남지 않는다.
    const tmp = join(repoRoot, '.tmp');
    expect(existsSync(tmp) ? readdirSync(tmp) : []).toEqual([]);
  });

  it('다른 출처의 업로드와 삭제는 403', async () => {
    const form = new FormData();
    form.append('file', new Blob(['x']), 'a.png');
    const evil = { Origin: 'https://evil.example' };
    expect(
      (await fetch(`${base}/api/uploads/first-post`, { method: 'POST', headers: evil, body: form }))
        .status,
    ).toBe(403);
    expect(
      (await fetch(`${base}/api/posts/first-post`, { method: 'DELETE', headers: evil })).status,
    ).toBe(403);
  });

  it('허용되지 않은 Host 헤더는 403 (DNS rebinding 방어)', async () => {
    const port = (server.address() as AddressInfo).port;
    const status = await new Promise<number>((resolve, reject) => {
      const req = httpRequest(
        { host: '127.0.0.1', port, path: '/api/posts', headers: { Host: 'evil.example:5175' } },
        (res) => {
          res.resume();
          resolve(res.statusCode ?? 0);
        },
      );
      req.on('error', reject);
      req.end();
    });
    expect(status).toBe(403);
  });

  it('한글 슬러그는 통과하고, 다른 출처의 쓰기는 403, Origin 없는 로컬 요청은 허용', async () => {
    const save = (origin?: string) =>
      fetch(`${base}/api/posts`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(origin ? { Origin: origin } : {}),
        },
        body: JSON.stringify({
          slug: '새-글',
          meta: { title: 't', date: '2026-01-01', tags: [] },
          doc: { type: 'doc', content: [] },
        }),
      });
    expect((await save('http://localhost:5174')).ok).toBe(true);
    expect((await save('https://evil.example')).status).toBe(403);
    expect((await save()).ok).toBe(true);
  });
});
