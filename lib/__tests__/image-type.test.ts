import { describe, expect, it } from 'vitest';
import { detectImageType } from '../image-type';

/** 숫자는 바이트, 문자열은 ASCII 바이트 열로 이어 붙인다. */
const b = (...v: (number | string)[]) =>
  Uint8Array.from(
    v.flatMap((x) =>
      typeof x === 'number' ? [x] : [...x].map((c) => c.charCodeAt(0)),
    ),
  );

describe('detectImageType', () => {
  it('PNG, JPEG, GIF, WebP 시그니처를 알아본다', () => {
    expect(detectImageType(b(0x89, 'PNG', 0x0d, 0x0a, 0x1a, 0x0a))).toEqual({
      mime: 'image/png',
      extension: 'png',
    });
    expect(detectImageType(b(0xff, 0xd8, 0xff, 0xe0))?.extension).toBe('jpg');
    for (const g of ['GIF87a', 'GIF89a'])
      expect(detectImageType(b(g))?.extension).toBe('gif');
    expect(
      detectImageType(b('RIFF', 0x24, 0, 0, 0, 'WEBPVP8 '))?.extension,
    ).toBe('webp');
  });

  it('SVG, 다른 RIFF, 잘린 시그니처, 빈 입력은 거부한다', () => {
    for (const bad of [
      b('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
      b('RIFF', 0x24, 0, 0, 0, 'WAVE'),
      b(0x89, 'PNG'),
      b(0xff, 0xd8),
      b('RIFF', 0x24, 0),
      b(),
    ])
      expect(detectImageType(bad)).toBeNull();
  });
});
