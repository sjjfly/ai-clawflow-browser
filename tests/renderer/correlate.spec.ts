import { describe, it, expect } from 'vitest';
import type { CapturedRequest } from '@shared/types';
import { analyzeCorrelations, locLabel } from '../../src/renderer/src/services/correlate';

function mk(part: Partial<CapturedRequest> & { id: string }): CapturedRequest {
  return {
    sessionId: 'default',
    tabId: 1,
    source: 'cdp',
    method: 'GET',
    url: 'https://api.example.com/',
    host: 'api.example.com',
    path: '/',
    requestHeaders: {},
    startedAt: '2026-07-24T00:00:00Z',
    ...part,
  } as CapturedRequest;
}

describe('analyzeCorrelations', () => {
  it('识别响应体 token → 后续请求 Authorization 头', () => {
    const reqs = [
      mk({
        id: 'r0',
        method: 'POST',
        url: 'https://api.example.com/login',
        path: '/login',
        responseBody: '{"token":"abcdef123456","code":0}',
      }),
      mk({
        id: 'r1',
        url: 'https://api.example.com/profile',
        path: '/profile',
        requestHeaders: { Authorization: 'Bearer abcdef123456' },
      }),
    ];
    const edges = analyzeCorrelations(reqs);
    const e = edges.find((x) => x.value === 'abcdef123456');
    expect(e).toBeTruthy();
    expect(e!.fromId).toBe('r0');
    expect(e!.toId).toBe('r1');
    expect(e!.from.kind).toBe('response-body');
    expect(e!.to.kind).toBe('header');
    expect(e!.to.key).toBe('authorization');
  });

  it('识别 Set-Cookie → 后续请求 Cookie', () => {
    const reqs = [
      mk({
        id: 'r0',
        url: 'https://api.example.com/login',
        responseHeaders: { 'set-cookie': 'SESSIONID=sess_abcd1234; Path=/; HttpOnly' },
      }),
      mk({
        id: 'r1',
        url: 'https://api.example.com/data',
        requestHeaders: { Cookie: 'SESSIONID=sess_abcd1234; other=1' },
      }),
    ];
    const edges = analyzeCorrelations(reqs);
    const e = edges.find((x) => x.value === 'sess_abcd1234');
    expect(e).toBeTruthy();
    expect(e!.from.kind).toBe('set-cookie');
    expect(e!.from.key).toBe('SESSIONID');
    expect(e!.to.kind).toBe('cookie');
    expect(e!.to.key).toBe('SESSIONID');
  });

  it('识别响应体 id → 后续请求 query 参数', () => {
    const reqs = [
      mk({ id: 'r0', responseBody: '{"user":{"id":"u_987654"}}' }),
      mk({ id: 'r1', url: 'https://api.example.com/data?uid=u_987654' }),
    ];
    const edges = analyzeCorrelations(reqs);
    const e = edges.find((x) => x.value === 'u_987654');
    expect(e).toBeTruthy();
    expect(e!.to.kind).toBe('query');
    expect(e!.to.key).toBe('uid');
  });

  it('只关联最近的前序产出，且不关联反向/自身', () => {
    const reqs = [
      mk({ id: 'r0', responseBody: '{"t":"sharedvalue123"}' }),
      mk({ id: 'r1', responseBody: '{"t":"sharedvalue123"}' }),
      mk({ id: 'r2', url: 'https://api.example.com/x?k=sharedvalue123' }),
    ];
    const edges = analyzeCorrelations(reqs).filter((e) => e.value === 'sharedvalue123');
    expect(edges).toHaveLength(1);
    expect(edges[0].fromId).toBe('r1'); // 最近的前序
    expect(edges[0].toId).toBe('r2');
  });

  it('过滤短值与通用值噪声', () => {
    const reqs = [
      mk({
        id: 'r0',
        responseHeaders: { 'content-type': 'application/json' },
        responseBody: '{"ok":"yes","n":1}',
      }),
      mk({
        id: 'r1',
        url: 'https://api.example.com/x?a=yes',
        requestHeaders: { 'content-type': 'application/json', accept: 'application/json' },
      }),
    ];
    // 'yes' 太短、'application/json' 在停用表 + 通用头不参与 → 无关联
    expect(analyzeCorrelations(reqs)).toHaveLength(0);
  });

  it('locLabel 输出带字段名的中文标签', () => {
    expect(locLabel({ kind: 'cookie', key: 'SID' })).toBe('Cookie·SID');
    expect(locLabel({ kind: 'response-body' })).toBe('响应体');
  });
});
