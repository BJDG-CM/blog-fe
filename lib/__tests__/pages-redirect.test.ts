import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

const read = (f: string) =>
  readFileSync(new URL(`../../pages-redirect/${f}`, import.meta.url), 'utf8');

/** index.html 의 <script> 를 가짜 location 으로 실행해 이동할 주소를 돌려준다. */
function go(pathname: string, search = '', hash = ''): string {
  const script = /<script>([\s\S]*?)<\/script>/.exec(read('index.html'))?.[1];
  if (!script) throw new Error('index.html 에 <script> 가 없습니다.');
  const replace = vi.fn();
  new Function('location', script)({ pathname, search, hash, replace });
  expect(replace).toHaveBeenCalledTimes(1);
  return replace.mock.calls[0][0] as string;
}

describe('pages-redirect', () => {
  it('/blog-fe/ 아래 경로, 쿼리, 조각을 새 주소로 옮긴다', () => {
    expect(go('/blog-fe/posts/first-post/', '?q=1', '#intro')).toBe(
      'https://blog.yejunlee.com/posts/first-post/?q=1#intro',
    );
  });

  it('루트는 슬래시 유무와 관계없이 새 주소의 루트로 간다', () => {
    for (const p of ['/blog-fe/', '/blog-fe'])
      expect(go(p)).toBe('https://blog.yejunlee.com/');
  });

  it('퍼센트 인코딩된 한글 경로를 그대로 둔다', () => {
    expect(go('/blog-fe/tags/%ED%95%9C%EA%B8%80')).toBe(
      'https://blog.yejunlee.com/tags/%ED%95%9C%EA%B8%80',
    );
  });

  it('//host 형태의 경로로 다른 사이트로 빠져나가지 못한다', () => {
    expect(new URL(go('/blog-fe//evil.example/x')).host).toBe(
      'blog.yejunlee.com',
    );
  });

  it('404.html 은 index.html 과 같고 색인과 canonical 을 막아 둔다', () => {
    expect(read('404.html')).toBe(read('index.html'));
    for (const s of [
      '<meta name="robots" content="noindex">',
      '<link rel="canonical" href="https://blog.yejunlee.com/">',
    ])
      expect(read('index.html')).toContain(s);
  });

  it('옛 RSS 주소는 새 피드를 가리키는 RSS 2.0 안내 피드를 돌려준다', () => {
    const rss = read('rss.xml');
    expect(rss).toContain('<rss version="2.0"');
    expect(rss).toContain('<link>https://blog.yejunlee.com/rss.xml</link>');
    expect(rss.match(/<item>/g)).toHaveLength(1);
    expect(rss).not.toContain('yejunlee.com/blog-fe');
  });
});
