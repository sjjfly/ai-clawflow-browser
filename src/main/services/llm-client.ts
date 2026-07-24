import type { AiChatRequest, CapturedRequest, LlmConfig } from '@shared/types';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

const MAX_BODY = 4000;

function clip(text: string | undefined, max = MAX_BODY): string {
  if (!text) return '(空)';
  return text.length > max ? `${text.slice(0, max)}…(已截断，共 ${text.length} 字符)` : text;
}

function headerBlock(headers?: Record<string, string>): string {
  const entries = Object.entries(headers ?? {});
  if (entries.length === 0) return '(无)';
  return entries.map(([k, v]) => `${k}: ${v}`).join('\n');
}

/** 单条请求的明细文本（请求行 / 头 / 体 / 响应），供单请求分析与会话 Chat 复用 */
export function requestDetailText(req: CapturedRequest): string {
  return [
    `# 请求`,
    `${req.method} ${req.url}`,
    ``,
    `## 请求头`,
    headerBlock(req.requestHeaders),
    ``,
    `## 请求体`,
    clip(req.requestBody),
    ``,
    `## 响应`,
    `状态码: ${req.statusCode ?? '未知'}  MIME: ${req.mimeType ?? '未知'}`,
    ``,
    `## 响应头`,
    headerBlock(req.responseHeaders),
    ``,
    `## 响应体`,
    clip(req.responseBody),
  ].join('\n');
}

/** 构造单请求分析用的消息（纯函数，便于测试） */
export function buildAnalysisPrompt(req: CapturedRequest): ChatMessage[] {
  const system =
    '你是一名资深 Web 逆向与接口分析专家。根据抓包到的单条 HTTP 请求，用中文输出简洁分析，包含：\n' +
    '1) 接口用途推断；2) 关键请求参数/字段含义（重点标出疑似签名、加密、时间戳、随机数、token 等）；\n' +
    '3) 可能的加密/签名/编码算法猜测及依据；4) 复现或进一步分析的建议。使用 Markdown，不要臆造不存在的字段。';

  return [
    { role: 'system', content: system },
    { role: 'user', content: requestDetailText(req) },
  ];
}

const SESSION_INDEX_CAP = 80;

/** 会话请求的紧凑索引行：`#i METHOD host+path → status mime` */
function requestIndexLine(req: CapturedRequest, i: number): string {
  const status = req.statusCode ?? '-';
  const mime = req.mimeType ? ` ${req.mimeType}` : '';
  return `#${i} ${req.method} ${req.host}${req.path} → ${status}${mime}`;
}

/**
 * 构造会话级 Chat 的消息列表（纯函数，便于测试）：
 * system（角色 + 会话请求索引）→ 选中请求明细（若有）→ 历史对话。
 */
export function buildSessionChatMessages(
  requests: CapturedRequest[],
  input: Pick<AiChatRequest, 'messages' | 'detailIds'>,
): ChatMessage[] {
  const capped = requests.slice(0, SESSION_INDEX_CAP);
  const indexLines = capped.map((r, i) => requestIndexLine(r, i));
  const more =
    requests.length > SESSION_INDEX_CAP
      ? `\n…共 ${requests.length} 条，仅列出前 ${SESSION_INDEX_CAP} 条`
      : '';

  const system = [
    '你是一名资深 Web 逆向与接口分析专家，正在协助分析一次抓包会话中的多条 HTTP 请求。',
    '下面给出该会话的请求索引（可能附带部分请求的完整明细）。请基于这些真实数据回答：',
    '推断各接口用途与调用关系、定位疑似签名/加密/token/时间戳/随机数字段、猜测算法、给出复现或深入分析建议。',
    '可用「#序号」引用具体请求。不要臆造不存在的字段；信息不足时请说明并建议补抓哪些请求。使用 Markdown。',
    '',
    '## 会话请求索引',
    indexLines.length ? indexLines.join('\n') + more : '(当前会话暂无抓包请求)',
  ].join('\n');

  const messages: ChatMessage[] = [{ role: 'system', content: system }];

  const detailIds = input.detailIds ?? [];
  for (const id of detailIds) {
    const idx = requests.findIndex((r) => r.id === id);
    if (idx < 0) continue;
    messages.push({
      role: 'system',
      content: `## 选中请求明细（对应索引 #${idx}）\n${requestDetailText(requests[idx])}`,
    });
  }

  for (const m of input.messages) {
    messages.push({ role: m.role, content: m.content });
  }
  return messages;
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '');
}

/** 调用 OpenAI 兼容 /chat/completions，返回 assistant 文本 */
export async function chat(
  config: LlmConfig,
  messages: ChatMessage[],
  opts: { signal?: AbortSignal; maxTokens?: number; disableThinking?: boolean } = {},
): Promise<string> {
  if (!config.apiKey) throw new Error('未配置 API Key，请先在设置中填写。');
  const url = `${normalizeBaseUrl(config.baseUrl)}/chat/completions`;

  const body: Record<string, unknown> = {
    model: config.model,
    messages,
    temperature: 0.2,
    max_tokens: opts.maxTokens ?? 1500,
    stream: false,
  };
  // DeepSeek v4 等模型默认开启思考模式，会先消耗大量 token 生成 reasoning_content，
  // 导致小 max_tokens 时正式回答被截断为空。此参数为 DeepSeek 专有，其它 OpenAI 兼容服务会忽略。
  if (opts.disableThinking) body.thinking = { type: 'disabled' };

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify(body),
    signal: opts.signal,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`LLM 请求失败：HTTP ${res.status} ${res.statusText} ${text.slice(0, 300)}`);
  }

  const data = (await res.json()) as {
    choices?: {
      message?: { content?: string; reasoning_content?: string };
      finish_reason?: string;
    }[];
    error?: { message?: string };
  };
  if (data.error?.message) throw new Error(`LLM 返回错误：${data.error.message}`);
  const choice = data.choices?.[0];
  const content = choice?.message?.content?.trim();
  if (content) return content;

  // content 为空时的兜底与更明确的报错
  if (choice?.finish_reason === 'length') {
    throw new Error('LLM 输出被 max_tokens 截断（思考模式可能占满了额度），请调大 max_tokens 或关闭思考模式后重试。');
  }
  const reasoning = choice?.message?.reasoning_content?.trim();
  if (reasoning) return reasoning;
  throw new Error('LLM 未返回内容。');
}

export async function analyzeRequest(config: LlmConfig, req: CapturedRequest): Promise<string> {
  return chat(config, buildAnalysisPrompt(req));
}

/** 会话级对话：基于该会话请求 + 历史对话，返回 assistant 文本 */
export async function chatSession(
  config: LlmConfig,
  requests: CapturedRequest[],
  input: Pick<AiChatRequest, 'messages' | 'detailIds'>,
  opts: { signal?: AbortSignal } = {},
): Promise<string> {
  return chat(config, buildSessionChatMessages(requests, input), {
    maxTokens: 2500,
    signal: opts.signal,
  });
}

/** 轻量连通性测试 */
export async function testConfig(config: LlmConfig): Promise<string> {
  return chat(
    config,
    [
      { role: 'user', content: '仅回复两个字：可用' },
    ],
    { maxTokens: 512, disableThinking: true },
  );
}
