/**
 * 쓰기 API 의 요청 가드.
 *
 * Access 쿠키는 브라우저가 알아서 붙이므로, 다른 사이트의 폼이나 fetch 가
 * 사용자 모르게 쓰기 요청을 보낼 수 있다. 출처와 본문 형식을 먼저 확인한다.
 */

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** 쓰기 메서드의 `Origin` 이 요청 URL 의 출처와 다르면(없거나 null 포함) 403. */
export function rejectCrossOriginWrite(request: Request): Response | null {
  if (!WRITE_METHODS.has(request.method.toUpperCase())) return null;
  const origin = request.headers.get('Origin');
  if (origin !== null && origin === new URL(request.url).origin) return null;
  return Response.json(
    { error: '다른 출처에서 보낸 쓰기 요청은 받지 않습니다.' },
    { status: 403 },
  );
}

/** `;` 앞의 미디어 타입이 기대한 값과 다르면 415. */
export function rejectUnexpectedContentType(
  request: Request,
  expected: 'application/json' | 'multipart/form-data',
): Response | null {
  const actual = (request.headers.get('Content-Type') ?? '')
    .split(';')[0]
    .trim()
    .toLowerCase();
  if (actual === expected) return null;
  return Response.json(
    { error: `${expected} 형식만 받습니다.` },
    { status: 415 },
  );
}
