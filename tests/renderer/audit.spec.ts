import { describe, it, expect } from 'vitest';
import type { CapturedRequest } from '@shared/types';
import { auditSession, formatBytes, categoryLabel } from '../../src/renderer/src/services/audit';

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
    startedAt: '2026-07-24T00:00:00.000Z',
    ...part,
  } as CapturedRequest;
}

describe('auditSession', () => {
  const reqs = [
    mk({
      id: 'r0',
      method: 'POST',
      url: 'https://api.example.com/login',
      path: '/login',
      requestBody: '{"password":"hunter2secret"}',
      statusCode: 200,
      responseSize: 1000,
      responseHeaders: { 'set-cookie': 'SESSIONID=sess_abcd1234; Path=/' },
      startedAt: '2026-07-24T00:00:00.000Z',
      elapsedMs: 120,
    }),
    mk({
      id: 'r1',
      url: 'https://api.example.com/profile',
      path: '/profile',
      requestHeaders: { Authorization: 'Bearer abcdef123456' },
      statusCode: 200,
      responseSize: 2000,
      startedAt: '2026-07-24T00:00:01.000Z',
      elapsedMs: 80,
    }),
    mk({
      id: 'r2',
      url: 'https://cdn.other.com/a.js',
      host: 'cdn.other.com',
      path: '/a.js',
      statusCode: 404,
      responseSize: 50,
      startedAt: '2026-07-24T00:00:02.000Z',
      elapsedMs: 30,
    }),
  ];

  it('概览统计：总数/域名数/方法/状态组/字节', () => {
    const r = auditSession(reqs);
    expect(r.total).toBe(3);
    expect(r.hostCount).toBe(2);
    expect(r.methods).toEqual(
      expect.arrayContaining([
        { method: 'GET', count: 2 },
        { method: 'POST', count: 1 },
      ]),
    );
    expect(r.statusGroups).toEqual(
      expect.arrayContaining([
        { group: '2xx', count: 2 },
        { group: '4xx', count: 1 },
      ]),
    );
    expect(r.totalBytes).toBe(3050);
  });

  it('按域名聚合并按请求数降序', () => {
    const r = auditSession(reqs);
    expect(r.hosts[0].host).toBe('api.example.com');
    expect(r.hosts[0].count).toBe(2);
    expect(r.hosts[0].paths.map((p) => p.path)).toEqual(
      expect.arrayContaining(['/login', '/profile']),
    );
    expect(r.hosts[1].host).toBe('cdn.other.com');
  });

  it('敏感字段：密码(body) / 鉴权(header) / 会话(set-cookie)，值已脱敏', () => {
    const r = auditSession(reqs);
    const cats = r.sensitive.map((h) => h.category);
    expect(cats).toContain('password');
    expect(cats).toContain('auth');
    expect(cats).toContain('session');
    const pwd = r.sensitive.find((h) => h.category === 'password')!;
    expect(pwd.where).toBe('body');
    expect(pwd.sample).not.toContain('hunter2secret'); // 脱敏
  });

  it('时间线：相对首个请求的偏移与跨度', () => {
    const r = auditSession(reqs);
    expect(r.timeline[0].offsetMs).toBe(0);
    expect(r.timeline[1].offsetMs).toBe(1000);
    expect(r.timeline[2].offsetMs).toBe(2000);
    // 跨度 = 最后请求结束（2000 + 30）
    expect(r.spanMs).toBe(2030);
  });

  it('空输入不抛错', () => {
    const r = auditSession([]);
    expect(r.total).toBe(0);
    expect(r.hosts).toEqual([]);
    expect(r.sensitive).toEqual([]);
  });

  it('辅助函数', () => {
    expect(formatBytes(500)).toBe('500 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(categoryLabel('token')).toBe('Token');
  });
});
