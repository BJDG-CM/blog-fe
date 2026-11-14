import { describe, expect, it } from 'vitest';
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
