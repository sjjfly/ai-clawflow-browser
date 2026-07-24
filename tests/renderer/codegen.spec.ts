import { describe, it, expect } from 'vitest';
import type { CapturedRequest } from '@shared/types';
import { toCurl, toPython, toNode } from '../../src/renderer/src/services/codegen';

const get: CapturedRequest = {
  id: 'g',
  sessionId: 'default',
  tabId: 1,
  source: 'cdp',
  method: 'GET',
  url: 'https://api.example.com/items?page=1',
  host: 'api.example.com',
  path: '/items',
  requestHeaders: { accept: 'application/json', 'x-token': "a'b" },
  startedAt: '2026-07-22T00:00:00Z',
};

const post: CapturedRequest = {
  ...get,
  id: 'p',
  method: 'POST',
  url: 'https://api.example.com/login',
  requestHeaders: { 'content-type': 'application/json' },
  requestBody: '{"user":"a","pwd":"p"}',
};

describe('codegen/toCurl', () => {
  it('GET 含 URL、方法、头，且单引号被转义', () => {
    const out = toCurl(get);
    expect(out).toContain("curl -X GET 'https://api.example.com/items?page=1'");
    expect(out).toContain("-H 'accept: application/json'");
    // a'b 里的单引号需转义为 '\'' 序列
    expect(out).toContain("'\\''");
    expect(out).not.toContain('--data-raw');
  });

  it('POST 含 --data-raw body', () => {
    expect(toCurl(post)).toContain(`--data-raw '{"user":"a","pwd":"p"}'`);
  });
});

describe('codegen/toPython', () => {
  it('生成 requests 代码，含 headers 与 data', () => {
    const out = toPython(post);
    expect(out).toContain('import requests');
    expect(out).toContain('url = "https://api.example.com/login"');
    expect(out).toContain('"content-type": "application/json"');
    expect(out).toContain('data = "{\\"user\\":\\"a\\",\\"pwd\\":\\"p\\"}"');
    expect(out).toContain('requests.request("POST", url, headers=headers, data=data)');
  });

  it('GET 不含 data 参数', () => {
    const out = toPython(get);
    expect(out).not.toContain('data=data');
  });
});

describe('codegen/toNode', () => {
  it('生成 fetch 代码，含 method/headers/body', () => {
    const out = toNode(post);
    expect(out).toContain('const res = await fetch("https://api.example.com/login", {');
    expect(out).toContain('method: "POST"');
    expect(out).toContain('"content-type": "application/json"');
    expect(out).toContain('body: "{\\"user\\":\\"a\\",\\"pwd\\":\\"p\\"}"');
    expect(out).toContain('await res.text()');
  });
});

describe('codegen base64 body', () => {
  it('base64: 前缀会被解码', () => {
    const b64 = 'base64:' + Buffer.from('hello=1').toString('base64');
    const out = toCurl({ ...post, requestBody: b64 });
    expect(out).toContain("--data-raw 'hello=1'");
  });
});
