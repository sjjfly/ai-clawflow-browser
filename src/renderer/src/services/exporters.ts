import type { CapturedRequest } from '@shared/types';

/** 导出为格式化 JSON 字符串 */
export function toJSON(requests: CapturedRequest[]): string {
  return JSON.stringify(requests, null, 2);
}

function headerArray(headers?: Record<string, string>): { name: string; value: string }[] {
  return Object.entries(headers ?? {}).map(([name, value]) => ({ name, value: String(value) }));
}

/** 把可能是 base64: 前缀的 body 转成 HAR content/postData 的 text + encoding */
function bodyToContent(body?: string): { text: string; encoding?: 'base64' } {
  if (!body) return { text: '' };
  if (body.startsWith('base64:')) return { text: body.slice(7), encoding: 'base64' };
  return { text: body };
}

/** 导出为 HAR 1.2 字符串（Chrome DevTools / Charles / Fiddler 可导入） */
export function toHAR(requests: CapturedRequest[], creatorVersion = '0.1.0'): string {
  const har = {
    log: {
      version: '1.2',
      creator: { name: 'ClawFlow Browser', version: creatorVersion },
      pages: [] as unknown[],
      entries: requests.map((r) => {
        const reqBody = bodyToContent(r.requestBody);
        const resBody = bodyToContent(r.responseBody);
        return {
          startedDateTime: r.startedAt,
          time: r.elapsedMs ?? 0,
          request: {
            method: r.method,
            url: r.url,
            httpVersion: 'HTTP/1.1',
            headers: headerArray(r.requestHeaders),
            queryString: [],
            cookies: [],
            headersSize: -1,
            bodySize: r.requestBody ? r.requestBody.length : 0,
            ...(r.requestBody
              ? { postData: { mimeType: r.requestHeaders?.['content-type'] ?? '', text: reqBody.text } }
              : {}),
          },
          response: {
            status: r.statusCode ?? 0,
            statusText: '',
            httpVersion: 'HTTP/1.1',
            headers: headerArray(r.responseHeaders),
            cookies: [],
            content: {
              size: r.responseSize ?? resBody.text.length,
              mimeType: r.mimeType ?? '',
              text: resBody.text,
              ...(resBody.encoding ? { encoding: resBody.encoding } : {}),
            },
            redirectURL: '',
            headersSize: -1,
            bodySize: r.responseSize ?? -1,
          },
          cache: {},
          timings: { send: 0, wait: r.elapsedMs ?? 0, receive: 0 },
          _source: r.source,
        };
      }),
    },
  };
  return JSON.stringify(har, null, 2);
}
