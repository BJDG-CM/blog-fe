import { describe, expect, it } from 'vitest';
import { safeJsonForScript } from '../jsonLd';

describe('safeJsonForScript', () => {
  it('제목의 </script> 로 스크립트를 닫지 못한다', () => {
    const data = { headline: '</script><script>alert(1)</script>' };
    const out = safeJsonForScript(data);
    expect(out).not.toMatch(/[<>]/);
    expect(JSON.parse(out)).toEqual(data);
  });

  it('& 와 U+2028/2029 도 \\u 로 바꾼다', () =>
    expect(safeJsonForScript({ a: '<>&\u2028\u2029' })).toBe(
      '{"a":"\\u003c\\u003e\\u0026\\u2028\\u2029"}',
    ));
});
