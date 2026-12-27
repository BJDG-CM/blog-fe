import DOMPurify from 'isomorphic-dompurify';
import { describe, expect, it } from 'vitest';
import { renderPost } from '../posts';
import { enhanceHtml } from '../render';

describe('enhanceHtml', () => {
  it('헤딩에 id와 앵커를 붙이고 목차를 만든다', async () => {
    const { html, toc } = await enhanceHtml(
      '<h2>첫 번째 절</h2><p>본문</p><h3>세부 항목</h3>',
    );

    expect(toc).toEqual([
      { depth: 2, text: '첫 번째 절', slug: '첫-번째-절' },
      { depth: 3, text: '세부 항목', slug: '세부-항목' },
    ]);
    expect(html).toContain('<h2 id="첫-번째-절"');
    expect(html).toContain('class="anchor"');
  });

  it('제목이 겹치면 슬러그에 번호를 붙인다', async () => {
    const { toc } = await enhanceHtml('<h2>정리</h2><h2>정리</h2>');
    expect(toc.map((entry) => entry.slug)).toEqual(['정리', '정리-2']);
  });

  it('표를 가로 스크롤 래퍼로 감싼다', async () => {
    const { html } = await enhanceHtml('<table><tr><td>값</td></tr></table>');
    expect(html).toContain('<div class="table-wrapper"><table>');
  });

  it('이미지에 lazy loading 속성을 넣는다', async () => {
    const { html } = await enhanceHtml('<img src="/a.png" alt="설명">');
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('decoding="async"');
  });

  it('코드 블록을 shiki로 하이라이팅하고 복사 버튼을 붙인다', async () => {
    const { html } = await enhanceHtml(
      '<pre><code class="language-typescript">const answer = 42;</code></pre>',
    );

    expect(html).toContain('class="code-block"');
    expect(html).toContain('data-copy');
    expect(html).toContain('--shiki-light');
    // 이스케이프된 소스가 원문으로 복원되어 하이라이팅된다
    expect(html).toContain('42');
  });

  it('모르는 언어는 일반 텍스트로 처리한다', async () => {
    const { html } = await enhanceHtml(
      '<pre><code class="language-brainfuck">+++</code></pre>',
    );
    expect(html).toContain('class="code-block"');
    expect(html).toContain('>code<');
  });
});

describe('본문 정제', () => {
  const isClean = (html: string) => {
    DOMPurify.sanitize(html);
    return DOMPurify.removed.length === 0;
  };

  it('이미지 alt 속 문자열로 태그를 만들지 못한다', async () =>
    expect(
      isClean(
        (await enhanceHtml('<img src="/a.png" alt="x>y<img src=x onerror=alert(1)>z">')).html,
      ),
    ).toBe(true));

  it('헤딩 style 속 문자열로 태그를 만들지 못한다', async () =>
    expect(
      isClean(
        (await enhanceHtml('<h2 style="text-align: x><img src=x onerror=alert(1)>">제목</h2>')).html,
      ),
    ).toBe(true));

  it('renderPost 도 Tiptap 이미지 alt 주입을 막는다', async () => {
    const { html } = await renderPost({
      slug: 'xss',
      meta: { title: 't', date: '2026-01-01', tags: [] },
      doc: {
        type: 'doc',
        content: [
          { type: 'image', attrs: { src: '/a.png', alt: 'x>y<img src=x onerror=alert(1)>z' } },
        ],
      },
    });
    expect(isClean(html)).toBe(true);
  });

  it('alt 에 > 가 있는 정상 이미지는 깨지지 않는다', async () =>
    expect((await enhanceHtml('<img src="/a.png" alt="1 > 0">')).html).toContain(
      'alt="1 &gt; 0" loading="lazy"',
    ));

  it('DOM 속성 이름과 같은 슬러그도 id 를 유지한다', async () =>
    expect((await enhanceHtml('<h2>Title</h2>')).html).toContain('<h2 id="title"'));
});
