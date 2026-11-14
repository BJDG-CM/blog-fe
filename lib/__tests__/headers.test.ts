import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const headers = readFileSync(
  new URL('../../site/public/_headers', import.meta.url),
  'utf8',
);
const block = (path: string) =>
  headers.split(/\r?\n\r?\n/).find((b) => b.trimStart().startsWith(path)) ?? '';

describe('_headers', () => {
  it('/uploads/* 는 어떤 문서로 열려도 아무것도 실행하지 못한다', () => {
    const uploads = block('/uploads/*');
    expect(uploads).toContain(
      "Content-Security-Policy: default-src 'none'; sandbox",
    );
    expect(uploads).toContain('Cache-Control: public, max-age=604800');
  });
});
