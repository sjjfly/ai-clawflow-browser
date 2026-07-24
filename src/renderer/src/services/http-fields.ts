/** HTTP 请求/响应字段解析工具，供 correlate / audit 等分析器复用（纯函数） */

const MAX_JSON_NODES = 400;

/** 还原 body 文本：base64 解码、二进制忽略 */
export function decodeBody(body?: string): string | null {
  if (!body) return null;
  if (body.startsWith('[BINARY')) return null;
  if (body.startsWith('base64:')) {
    try {
      return atob(body.slice(7));
    } catch {
      return body.slice(7);
    }
  }
  return body;
}

/** 收集 JSON 叶子（string/number）值及其点路径 */
export function jsonLeaves(text: string): { key: string; value: string }[] {
  let root: unknown;
  try {
    root = JSON.parse(text);
  } catch {
    return [];
  }
  const out: { key: string; value: string }[] = [];
  let budget = MAX_JSON_NODES;
  const walk = (node: unknown, path: string): void => {
    if (budget-- <= 0) return;
    if (node === null || node === undefined) return;
    if (typeof node === 'string' || typeof node === 'number') {
      out.push({ key: path, value: String(node) });
      return;
    }
    if (Array.isArray(node)) {
      node.forEach((v, i) => walk(v, `${path}[${i}]`));
      return;
    }
    if (typeof node === 'object') {
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        walk(v, path ? `${path}.${k}` : k);
      }
    }
  };
  walk(root, '');
  return out;
}

/** 从 body 提取「键=值」候选：优先 JSON 叶子，否则按 form-urlencoded 解析 */
export function bodyPairs(body?: string): { key: string; value: string }[] {
  const text = decodeBody(body);
  if (!text) return [];
  const leaves = jsonLeaves(text);
  if (leaves.length > 0) return leaves;
  if (/^[^=&\s]+=[^&]*(&[^=&\s]+=[^&]*)*$/.test(text.trim())) {
    return text
      .trim()
      .split('&')
      .map((kv) => {
        const idx = kv.indexOf('=');
        const key = idx >= 0 ? kv.slice(0, idx) : kv;
        const raw = idx >= 0 ? kv.slice(idx + 1) : '';
        let value = raw;
        try {
          value = decodeURIComponent(raw.replace(/\+/g, ' '));
        } catch {
          // 保留原值
        }
        return { key, value };
      });
  }
  return [];
}

/** 头部键转小写查找表 */
export function lowerKeyLookup(headers?: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers ?? {})) out[k.toLowerCase()] = v;
  return out;
}

/** 解析 Cookie 头 → 名值对 */
export function parseCookieHeader(cookie: string): { key: string; value: string }[] {
  return cookie
    .split(';')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const idx = p.indexOf('=');
      return idx >= 0
        ? { key: p.slice(0, idx).trim(), value: p.slice(idx + 1).trim() }
        : { key: p, value: '' };
    });
}

/** 从 Set-Cookie（可能多条）取每个 cookie 的名值 */
export function parseSetCookie(raw: string): { key: string; value: string }[] {
  return raw
    .split(/\n|,(?=[^;,]+=)/)
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => {
      const first = c.split(';')[0];
      const idx = first.indexOf('=');
      return idx >= 0
        ? { key: first.slice(0, idx).trim(), value: first.slice(idx + 1).trim() }
        : { key: first, value: '' };
    });
}
