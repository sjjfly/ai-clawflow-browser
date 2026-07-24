import type { CapturedRequest } from '@shared/types';
import { bodyPairs, lowerKeyLookup, parseCookieHeader, parseSetCookie } from './http-fields';

/** 关联端点位置：值出现在请求/响应的哪个部位 */
export interface CorrLoc {
  kind:
    | 'query' // 请求 URL query 参数（消费）
    | 'cookie' // 请求 Cookie 头（消费）
    | 'header' // 请求头（消费，如 Authorization / x-*）
    | 'body' // 请求体（消费）
    | 'set-cookie' // 响应 Set-Cookie（产出）
    | 'response-body' // 响应体（产出）
    | 'response-header'; // 响应头（产出）
  key?: string;
}

/** 一条跨请求关联：fromId 产出的值被 toId 消费 */
export interface Correlation {
  value: string;
  fromId: string;
  fromIndex: number;
  toId: string;
  toIndex: number;
  from: CorrLoc;
  to: CorrLoc;
}

const MIN_LEN = 6;
const MAX_LEN = 512;

/** 常见无区分度的值：即便够长也不构成有意义的数据流 */
const STOP_VALUES = new Set([
  'application/json',
  'application/json; charset=utf-8',
  'text/html',
  'text/plain',
  'no-cache',
  'max-age=0',
  'keep-alive',
  'gzip, deflate',
  'gzip, deflate, br',
  'XMLHttpRequest',
  'no-referrer',
  'strict-origin-when-cross-origin',
  'zh-CN,zh;q=0.9',
]);

/** 消费侧只关注这些「有意义」的请求头（其余通用头忽略以降噪） */
function isInterestingReqHeader(name: string): boolean {
  const n = name.toLowerCase();
  if (n === 'authorization' || n === 'cookie') return true;
  if (n.startsWith('x-')) {
    return ![
      'x-content-type-options',
      'x-frame-options',
      'x-xss-protection',
      'x-powered-by',
      'x-requested-with',
    ].includes(n);
  }
  return false;
}

function isMeaningful(value: string): boolean {
  const v = value.trim();
  if (v.length < MIN_LEN || v.length > MAX_LEN) return false;
  if (STOP_VALUES.has(v)) return false;
  if (/^(true|false|null|undefined)$/i.test(v)) return false;
  // 全同字符（如 000000 / ------）无意义
  if (/^(.)\1+$/.test(v)) return false;
  return true;
}

/** 某请求「产出」的候选值（响应体 / Set-Cookie） */
function producedValues(req: CapturedRequest): { value: string; loc: CorrLoc }[] {
  const out: { value: string; loc: CorrLoc }[] = [];
  const resHeaders = lowerKeyLookup(req.responseHeaders);

  const setCookie = resHeaders['set-cookie'];
  if (setCookie) {
    for (const { key, value } of parseSetCookie(setCookie)) {
      if (isMeaningful(value)) out.push({ value, loc: { kind: 'set-cookie', key } });
    }
  }

  for (const { key, value } of bodyPairs(req.responseBody)) {
    if (isMeaningful(value)) out.push({ value, loc: { kind: 'response-body', key } });
  }
  return out;
}

/** 某请求「消费」的候选值（query / cookie / 重要请求头 / 请求体） */
function consumedValues(req: CapturedRequest): { value: string; loc: CorrLoc }[] {
  const out: { value: string; loc: CorrLoc }[] = [];

  try {
    const u = new URL(req.url);
    u.searchParams.forEach((value, key) => {
      if (isMeaningful(value)) out.push({ value, loc: { kind: 'query', key } });
    });
  } catch {
    // 非法 URL 忽略
  }

  const reqHeaders = lowerKeyLookup(req.requestHeaders);
  for (const [name, raw] of Object.entries(reqHeaders)) {
    if (!isInterestingReqHeader(name)) continue;
    if (name === 'cookie') {
      for (const { key, value } of parseCookieHeader(raw)) {
        if (isMeaningful(value)) out.push({ value, loc: { kind: 'cookie', key } });
      }
    } else if (name === 'authorization') {
      const stripped = raw.replace(/^(Bearer|Basic|Token)\s+/i, '').trim();
      if (isMeaningful(stripped)) out.push({ value: stripped, loc: { kind: 'header', key: 'authorization' } });
    } else if (isMeaningful(raw)) {
      out.push({ value: raw, loc: { kind: 'header', key: name } });
    }
  }

  for (const { key, value } of bodyPairs(req.requestBody)) {
    if (isMeaningful(value)) out.push({ value, loc: { kind: 'body', key } });
  }
  return out;
}

/**
 * 分析一批（按抓包顺序）请求间的参数流转关联：
 * 若值在请求 A 的产出中出现、又在其后请求 B 的消费中出现，则记为一条 A→B 关联。
 * 每个 (消费值) 关联到其**最近的前序产出请求**，以降低噪声。
 */
export function analyzeCorrelations(requests: CapturedRequest[]): Correlation[] {
  // value → 产出记录（按 index 升序）
  const producers = new Map<string, { index: number; id: string; loc: CorrLoc }[]>();
  requests.forEach((req, index) => {
    for (const { value, loc } of producedValues(req)) {
      const list = producers.get(value) ?? [];
      list.push({ index, id: req.id, loc });
      producers.set(value, list);
    }
  });

  const edges: Correlation[] = [];
  const seen = new Set<string>();

  requests.forEach((req, index) => {
    for (const { value, loc } of consumedValues(req)) {
      const list = producers.get(value);
      if (!list) continue;
      // 最近的、严格早于当前请求的产出
      let best: { index: number; id: string; loc: CorrLoc } | undefined;
      for (const p of list) {
        if (p.index < index && (!best || p.index > best.index)) best = p;
      }
      if (!best) continue;

      const dedup = `${best.id}→${req.id}|${value}|${loc.kind}:${loc.key ?? ''}`;
      if (seen.has(dedup)) continue;
      seen.add(dedup);

      edges.push({
        value,
        fromId: best.id,
        fromIndex: best.index,
        toId: req.id,
        toIndex: index,
        from: best.loc,
        to: loc,
      });
    }
  });

  return edges;
}

/** 位置的中文短标签，用于展示 */
export function locLabel(loc: CorrLoc): string {
  const base: Record<CorrLoc['kind'], string> = {
    query: 'Query',
    cookie: 'Cookie',
    header: '请求头',
    body: '请求体',
    'set-cookie': 'Set-Cookie',
    'response-body': '响应体',
    'response-header': '响应头',
  };
  return loc.key ? `${base[loc.kind]}·${loc.key}` : base[loc.kind];
}
