import type { CapturedRequest } from '@shared/types';
import { bodyPairs, lowerKeyLookup, parseCookieHeader, parseSetCookie } from './http-fields';

export type StatusGroup = '2xx' | '3xx' | '4xx' | '5xx' | '其他';

export interface HostStat {
  host: string;
  count: number;
  bytes: number;
  methods: Record<string, number>;
  statusGroups: Record<StatusGroup, number>;
  paths: { path: string; method: string; count: number }[];
}

export type SensitiveWhere =
  | 'query'
  | 'cookie'
  | 'header'
  | 'body'
  | 'set-cookie'
  | 'response-body'
  | 'response-header';

export type SensitiveCategory =
  | 'auth'
  | 'token'
  | 'session'
  | 'password'
  | 'sign'
  | 'secret'
  | 'apikey'
  | 'id';

export interface SensitiveHit {
  requestId: string;
  index: number;
  where: SensitiveWhere;
  key: string;
  category: SensitiveCategory;
  sample: string;
}

export interface TimelineItem {
  requestId: string;
  index: number;
  method: string;
  host: string;
  path: string;
  statusCode?: number;
  offsetMs: number;
  elapsedMs: number;
}

export interface AuditReport {
  total: number;
  hostCount: number;
  methods: { method: string; count: number }[];
  statusGroups: { group: StatusGroup; count: number }[];
  totalBytes: number;
  /** 墙钟跨度：最后一个请求结束 - 第一个请求开始 */
  spanMs: number;
  hosts: HostStat[];
  sensitive: SensitiveHit[];
  timeline: TimelineItem[];
}

const MAX_PATHS_PER_HOST = 20;
const MAX_SENSITIVE = 300;

const CATEGORY_RULES: { category: SensitiveCategory; re: RegExp }[] = [
  { category: 'password', re: /pass(word)?|passwd|pwd/i },
  { category: 'apikey', re: /api[_-]?key|access[_-]?key|app[_-]?key|app[_-]?secret|ak\b|sk\b/i },
  { category: 'secret', re: /secret/i },
  { category: 'sign', re: /signature|(^|[_-])sign([_-]|$)|(^|[_-])sig([_-]|$)/i },
  { category: 'token', re: /token|jwt|csrf|xsrf|bearer/i },
  { category: 'session', re: /session|sessionid|jsessionid|(^|[_-])sid([_-]|$)|phpsessid/i },
  { category: 'auth', re: /^authorization$|(^|[_-])auth([_-]|$)/i },
  { category: 'id', re: /(^|[_-])(uid|userid|user_id|openid|unionid|memberid)([_-]|$)/i },
];

function categorize(key: string): SensitiveCategory | null {
  for (const rule of CATEGORY_RULES) if (rule.re.test(key)) return rule.category;
  return null;
}

/** 敏感值脱敏：保留头尾，中间省略 */
function mask(value: string): string {
  const s = String(value);
  if (s.length <= 6) return '*'.repeat(s.length);
  return `${s.slice(0, 4)}…${s.slice(-2)}`;
}

function statusGroupOf(code?: number): StatusGroup {
  if (code === undefined) return '其他';
  if (code >= 200 && code < 300) return '2xx';
  if (code >= 300 && code < 400) return '3xx';
  if (code >= 400 && code < 500) return '4xx';
  if (code >= 500 && code < 600) return '5xx';
  return '其他';
}

function emptyStatusGroups(): Record<StatusGroup, number> {
  return { '2xx': 0, '3xx': 0, '4xx': 0, '5xx': 0, 其他: 0 };
}

function collectSensitive(req: CapturedRequest, index: number): SensitiveHit[] {
  const hits: SensitiveHit[] = [];
  const push = (where: SensitiveWhere, key: string, value: string) => {
    const category = categorize(key);
    if (!category) return;
    hits.push({ requestId: req.id, index, where, key, category, sample: mask(value) });
  };

  try {
    new URL(req.url).searchParams.forEach((value, key) => push('query', key, value));
  } catch {
    // 忽略非法 URL
  }

  const reqHeaders = lowerKeyLookup(req.requestHeaders);
  for (const [name, raw] of Object.entries(reqHeaders)) {
    if (name === 'cookie') {
      for (const { key, value } of parseCookieHeader(raw)) push('cookie', key, value);
    } else {
      push('header', name, raw);
    }
  }
  for (const { key, value } of bodyPairs(req.requestBody)) push('body', key, value);

  const resHeaders = lowerKeyLookup(req.responseHeaders);
  const setCookie = resHeaders['set-cookie'];
  if (setCookie) {
    for (const { key, value } of parseSetCookie(setCookie)) push('set-cookie', key, value);
  }
  for (const { key, value } of bodyPairs(req.responseBody)) push('response-body', key, value);

  return hits;
}

/** 对一批请求做审计聚合：域名/方法/状态分布、敏感字段、时间线 */
export function auditSession(requests: CapturedRequest[]): AuditReport {
  const methods = new Map<string, number>();
  const statusGroups = emptyStatusGroups();
  const hostMap = new Map<string, HostStat>();
  const hostPathMap = new Map<string, Map<string, { path: string; method: string; count: number }>>();
  let totalBytes = 0;
  const sensitive: SensitiveHit[] = [];

  const times = requests
    .map((r) => Date.parse(r.startedAt))
    .filter((t) => !Number.isNaN(t));
  const firstStart = times.length ? Math.min(...times) : 0;

  const timeline: TimelineItem[] = [];
  let spanEnd = 0;

  requests.forEach((req, index) => {
    const method = req.method.toUpperCase();
    methods.set(method, (methods.get(method) ?? 0) + 1);

    const group = statusGroupOf(req.statusCode);
    statusGroups[group] += 1;

    const bytes = req.responseSize ?? 0;
    totalBytes += bytes;

    const host = req.host || '(未知)';
    let hs = hostMap.get(host);
    if (!hs) {
      hs = { host, count: 0, bytes: 0, methods: {}, statusGroups: emptyStatusGroups(), paths: [] };
      hostMap.set(host, hs);
      hostPathMap.set(host, new Map());
    }
    hs.count += 1;
    hs.bytes += bytes;
    hs.methods[method] = (hs.methods[method] ?? 0) + 1;
    hs.statusGroups[group] += 1;

    const pathKey = `${method} ${req.path || '/'}`;
    const pm = hostPathMap.get(host)!;
    const existing = pm.get(pathKey);
    if (existing) existing.count += 1;
    else pm.set(pathKey, { path: req.path || '/', method, count: 1 });

    if (sensitive.length < MAX_SENSITIVE) {
      for (const hit of collectSensitive(req, index)) {
        if (sensitive.length >= MAX_SENSITIVE) break;
        sensitive.push(hit);
      }
    }

    const start = Date.parse(req.startedAt);
    const offsetMs = Number.isNaN(start) ? 0 : start - firstStart;
    const elapsedMs = req.elapsedMs ?? 0;
    spanEnd = Math.max(spanEnd, offsetMs + elapsedMs);
    timeline.push({
      requestId: req.id,
      index,
      method,
      host,
      path: req.path || '/',
      statusCode: req.statusCode,
      offsetMs,
      elapsedMs,
    });
  });

  // 组装每个 host 的 top paths（按次数降序）
  for (const [host, pm] of hostPathMap) {
    const hs = hostMap.get(host)!;
    hs.paths = [...pm.values()].sort((a, b) => b.count - a.count).slice(0, MAX_PATHS_PER_HOST);
  }

  const hosts = [...hostMap.values()].sort((a, b) => b.count - a.count);

  return {
    total: requests.length,
    hostCount: hostMap.size,
    methods: [...methods.entries()]
      .map(([method, count]) => ({ method, count }))
      .sort((a, b) => b.count - a.count),
    statusGroups: (['2xx', '3xx', '4xx', '5xx', '其他'] as StatusGroup[])
      .map((group) => ({ group, count: statusGroups[group] }))
      .filter((g) => g.count > 0),
    totalBytes,
    spanMs: spanEnd,
    hosts,
    sensitive,
    timeline,
  };
}

export function categoryLabel(c: SensitiveCategory): string {
  const map: Record<SensitiveCategory, string> = {
    auth: '鉴权',
    token: 'Token',
    session: '会话',
    password: '密码',
    sign: '签名',
    secret: '密钥',
    apikey: 'API Key',
    id: '身份 ID',
  };
  return map[c];
}

export function whereLabel(w: SensitiveWhere): string {
  const map: Record<SensitiveWhere, string> = {
    query: 'Query',
    cookie: 'Cookie',
    header: '请求头',
    body: '请求体',
    'set-cookie': 'Set-Cookie',
    'response-body': '响应体',
    'response-header': '响应头',
  };
  return map[w];
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(2)} MB`;
}
