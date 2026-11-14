import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { onRequest } from '../../functions/api/_middleware';
import { onRequestPost as postPost } from '../../functions/api/posts';
import { onRequestPost as postUpload } from '../../functions/api/uploads/[slug]';

const SITE = 'https://blog.yejunlee.com';

const ctx = (request: Request, env: Record<string, string> = {}) =>
  ({
    request,
    env,
    params: { slug: 'first-post' },
    data: {},
    next: async () => new Response('next'),
  }) as never;

describe('쓰기 API 가드', () => {
  it('미들웨어는 인증보다 먼저 다른 출처의 쓰기를 막는다', async () => {
    const res = await onRequest(
      ctx(
        new Request(`${SITE}/api/posts`, {
          method: 'POST',
          headers: { Origin: 'https://evil.example' },
        }),
      ),
    );
    expect((res as Response).status).toBe(403);
    expect(await (res as Response).json()).toEqual({
      error: '다른 출처에서 보낸 쓰기 요청은 받지 않습니다.',
    });
  });

  it('글 저장은 JSON 이 아니면 415', async () => {
    const res = await postPost(
      ctx(
        new Request(`${SITE}/api/posts`, {
          method: 'POST',
          headers: { Origin: SITE, 'Content-Type': 'text/plain' },
          body: '{}',
        }),
      ),
    );
    expect((res as Response).status).toBe(415);
    expect(await (res as Response).json()).toEqual({
      error: 'application/json 형식만 받습니다.',
    });
  });

  it('업로드는 multipart 가 아니면 415', async () => {
    const res = await postUpload(
      ctx(
        new Request(`${SITE}/api/uploads/first-post`, {
          method: 'POST',
          headers: { Origin: SITE, 'Content-Type': 'application/json' },
          body: '{}',
        }),
      ),
    );
    expect((res as Response).status).toBe(415);
  });
});

describe('업로드 형식 판별', () => {
  const uploadEnv = { GITHUB_TOKEN: 't', GITHUB_REPO: 'o/r' };
  const fetchMock = vi.fn(async (_url: unknown, init?: { method?: string }) =>
    init?.method === 'PUT'
      ? Response.json({ content: { sha: 's' }, commit: { sha: 'c' } })
      : new Response('{}', { status: 404 }),
  );

  beforeEach(() => {
    fetchMock.mockClear();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const upload = (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return postUpload(
      ctx(
        new Request(`${SITE}/api/uploads/first-post`, {
          method: 'POST',
          headers: { Origin: SITE },
          body: form,
        }),
        uploadEnv,
      ),
    ) as Promise<Response>;
  };

  it('이름과 MIME 이 PNG 여도 SVG 내용이면 400 이고 GitHub 를 부르지 않는다', async () => {
    const res = await upload(
      new File(['<svg xmlns="http://www.w3.org/2000/svg"/>'], 'a.png', {
        type: 'image/png',
      }),
    );
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('MIME 이 gif 여도 PNG 바이트면 png 로 저장한다', async () => {
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const res = await upload(new File([png], 'a.gif', { type: 'image/gif' }));
    expect(res.status).toBe(200);
    expect(((await res.json()) as { url: string }).url).toMatch(
      /^\/uploads\/first-post\/\d+\.png$/,
    );
  });
});
