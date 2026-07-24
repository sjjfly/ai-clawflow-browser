import { describe, it, expect } from 'vitest';
import type { CapturedRequest } from '@shared/types';
import { toJSON, toHAR } from '../../src/renderer/src/services/exporters';

const sample: CapturedRequest[] = [
  {
    id: 'r1',
    sessionId: 'default',
    tabId: 1,
    source: 'cdp',
    method: 'POST',
    url: 'https://api.example.com/login',
    host: 'api.example.com',
    path: '/login',
    requestHeaders: { 'content-type': 'application/json' },
    requestBody: '{"user":"a"}',
    statusCode: 200,
    mimeType: 'application/json',
    responseHeaders: { 'content-type': 'application/json' },
    responseBody: '{"token":"xyz"}',
    responseSize: 15,
    elapsedMs: 123,
    startedAt: '2026-07-22T00:00:00.000Z',
  },
];

describe('exporters/toJSON', () => {
  it('输出可解析的格式化 JSON，保留全部请求', () => {
    const out = toJSON(sample);
    const parsed = JSON.parse(out) as CapturedRequest[];
    expect(parsed).toHaveLength(1);
    expect(parsed[0].url).toBe('https://api.example.com/login');
    expect(out).toContain('\n');
  });
});

describe('exporters/toHAR', () => {
  it('生成符合 HAR 1.2 结构的日志', () => {
    const har = JSON.parse(toHAR(sample, '9.9.9'));
    expect(har.log.version).toBe('1.2');
    expect(har.log.creator).toEqual({ name: 'ClawFlow Browser', version: '9.9.9' });
    expect(har.log.entries).toHaveLength(1);

    const e = har.log.entries[0];
    expect(e.request.method).toBe('POST');
    expect(e.request.url).toBe('https://api.example.com/login');
    expect(e.request.headers).toContainEqual({ name: 'content-type', value: 'application/json' });
    expect(e.request.postData.text).toBe('{"user":"a"}');
    expect(e.response.status).toBe(200);
    expect(e.response.content.text).toBe('{"token":"xyz"}');
    expect(e.time).toBe(123);
  });

  it('base64 前缀的响应体标记为 base64 编码', () => {
    const har = JSON.parse(
      toHAR([{ ...sample[0], responseBody: 'base64:aGVsbG8=' }]),
    );
    const content = har.log.entries[0].response.content;
    expect(content.encoding).toBe('base64');
    expect(content.text).toBe('aGVsbG8=');
  });
});
