import type { CapturedRequest } from '@shared/types';

export type CodeLang = 'curl' | 'python' | 'node';

/** 还原可用于代码生成的 body 文本；base64 尝试解码，二进制则忽略 */
function decodeBody(body?: string): string | null {
  if (body === undefined || body === '') return null;
  if (body.startsWith('[BINARY')) return null;
  if (body.startsWith('base64:')) {
    const raw = body.slice(7);
    try {
      return atob(raw);
    } catch {
      return raw;
    }
  }
  return body;
}

/** 单引号包裹的 shell 安全转义：' → '\'' */
function shellQuote(s: string): string {
  return `'${s.replace(/'/g, `'\\''`)}'`;
}

export function toCurl(r: CapturedRequest): string {
  const parts = [`curl -X ${r.method.toUpperCase()} ${shellQuote(r.url)}`];
  for (const [k, v] of Object.entries(r.requestHeaders ?? {})) {
    parts.push(`  -H ${shellQuote(`${k}: ${v}`)}`);
  }
  const body = decodeBody(r.requestBody);
  if (body !== null) parts.push(`  --data-raw ${shellQuote(body)}`);
  return parts.join(' \\\n');
}

export function toPython(r: CapturedRequest): string {
  const headers = r.requestHeaders ?? {};
  const lines: string[] = ['import requests', '', `url = ${JSON.stringify(r.url)}`];

  const headerEntries = Object.entries(headers);
  if (headerEntries.length > 0) {
    lines.push('headers = {');
    for (const [k, v] of headerEntries) {
      lines.push(`    ${JSON.stringify(k)}: ${JSON.stringify(v)},`);
    }
    lines.push('}');
  } else {
    lines.push('headers = {}');
  }

  const body = decodeBody(r.requestBody);
  if (body !== null) lines.push(`data = ${JSON.stringify(body)}`);

  const callArgs = ['url', 'headers=headers'];
  if (body !== null) callArgs.push('data=data');
  lines.push(
    '',
    `resp = requests.request(${JSON.stringify(r.method.toUpperCase())}, ${callArgs.join(', ')})`,
    'print(resp.status_code)',
    'print(resp.text)',
  );
  return lines.join('\n');
}

export function toNode(r: CapturedRequest): string {
  const headers = r.requestHeaders ?? {};
  const body = decodeBody(r.requestBody);
  const headersLiteral = JSON.stringify(headers, null, 2).replace(/\n/g, '\n');

  const optionLines = [`  method: ${JSON.stringify(r.method.toUpperCase())},`, `  headers: ${headersLiteral},`];
  if (body !== null) optionLines.push(`  body: ${JSON.stringify(body)},`);

  return [
    `const res = await fetch(${JSON.stringify(r.url)}, {`,
    ...optionLines,
    '});',
    'console.log(res.status);',
    'console.log(await res.text());',
  ].join('\n');
}

export function generateCode(r: CapturedRequest, lang: CodeLang): string {
  if (lang === 'curl') return toCurl(r);
  if (lang === 'python') return toPython(r);
  return toNode(r);
}
