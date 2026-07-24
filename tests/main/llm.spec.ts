import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { CapturedRequest } from '@shared/types';
import { LlmConfigStore, DEFAULT_LLM_CONFIG } from '@main/services/llm-config-store';
import { buildAnalysisPrompt, buildSessionChatMessages } from '@main/services/llm-client';

describe('LlmConfigStore', () => {
  let dir: string;
  let file: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'clawflow-llm-'));
    file = join(dir, 'llm.json');
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('文件不存在时返回默认配置', () => {
    expect(new LlmConfigStore(file).get()).toEqual(DEFAULT_LLM_CONFIG);
  });

  it('set 后可读回，且空 baseUrl/model 回落默认', () => {
    const store = new LlmConfigStore(file);
    const saved = store.set({ baseUrl: '', apiKey: 'sk-x', model: '' });
    expect(saved.baseUrl).toBe(DEFAULT_LLM_CONFIG.baseUrl);
    expect(saved.model).toBe(DEFAULT_LLM_CONFIG.model);
    expect(saved.apiKey).toBe('sk-x');
    expect(new LlmConfigStore(file).get().apiKey).toBe('sk-x');
  });

  it('baseUrl 末尾无关紧要（原样存储，客户端归一化）', () => {
    const store = new LlmConfigStore(file);
    store.set({ baseUrl: 'https://x.com/v1', apiKey: 'k', model: 'm' });
    const onDisk = JSON.parse(readFileSync(file, 'utf-8'));
    expect(onDisk.baseUrl).toBe('https://x.com/v1');
  });
});

describe('buildAnalysisPrompt', () => {
  const req: CapturedRequest = {
    id: 'r',
    sessionId: 'default',
    tabId: 1,
    source: 'cdp',
    method: 'POST',
    url: 'https://api.example.com/login',
    host: 'api.example.com',
    path: '/login',
    requestHeaders: { 'content-type': 'application/json' },
    requestBody: '{"sign":"abc"}',
    statusCode: 200,
    responseBody: '{"ok":true}',
    startedAt: '2026-07-22T00:00:00Z',
  };

  it('产出 system + user 两条消息且含关键上下文', () => {
    const msgs = buildAnalysisPrompt(req);
    expect(msgs).toHaveLength(2);
    expect(msgs[0].role).toBe('system');
    expect(msgs[1].role).toBe('user');
    expect(msgs[1].content).toContain('POST https://api.example.com/login');
    expect(msgs[1].content).toContain('content-type: application/json');
    expect(msgs[1].content).toContain('{"sign":"abc"}');
    expect(msgs[1].content).toContain('状态码: 200');
  });

  it('超长 body 会被截断', () => {
    const big = 'x'.repeat(5000);
    const msgs = buildAnalysisPrompt({ ...req, requestBody: big });
    expect(msgs[1].content).toContain('已截断');
  });
});

describe('buildSessionChatMessages', () => {
  const mk = (id: string, method: string, path: string, status?: number): CapturedRequest => ({
    id,
    sessionId: 'default',
    tabId: 1,
    source: 'cdp',
    method,
    url: `https://api.example.com${path}`,
    host: 'api.example.com',
    path,
    requestHeaders: { 'content-type': 'application/json' },
    requestBody: id === 'r1' ? '{"sign":"abc"}' : undefined,
    statusCode: status,
    startedAt: '2026-07-22T00:00:00Z',
  });

  const reqs = [mk('r0', 'GET', '/a', 200), mk('r1', 'POST', '/login', 401)];

  it('system 含角色说明与会话请求索引', () => {
    const msgs = buildSessionChatMessages(reqs, { messages: [{ role: 'user', content: '哪个是登录？' }] });
    expect(msgs[0].role).toBe('system');
    expect(msgs[0].content).toContain('会话请求索引');
    expect(msgs[0].content).toContain('#0 GET api.example.com/a → 200');
    expect(msgs[0].content).toContain('#1 POST api.example.com/login → 401');
    // 历史对话追加在末尾
    expect(msgs[msgs.length - 1]).toEqual({ role: 'user', content: '哪个是登录？' });
  });

  it('detailIds 命中时插入选中请求的完整明细', () => {
    const msgs = buildSessionChatMessages(reqs, {
      messages: [{ role: 'user', content: '分析 sign' }],
      detailIds: ['r1'],
    });
    const detail = msgs.find((m) => m.content.includes('选中请求明细'));
    expect(detail).toBeTruthy();
    expect(detail!.content).toContain('对应索引 #1');
    expect(detail!.content).toContain('{"sign":"abc"}');
  });

  it('空会话给出占位说明且不抛错', () => {
    const msgs = buildSessionChatMessages([], { messages: [{ role: 'user', content: 'hi' }] });
    expect(msgs[0].content).toContain('当前会话暂无抓包请求');
  });

  it('detailIds 未命中时忽略，不插入明细', () => {
    const msgs = buildSessionChatMessages(reqs, {
      messages: [{ role: 'user', content: 'x' }],
      detailIds: ['nope'],
    });
    expect(msgs.some((m) => m.content.includes('选中请求明细'))).toBe(false);
  });
});
