import { useEffect, useState } from 'react';
import type { CapturedRequest } from '@shared/types';
import { useSessionStore, selectSelectedRequest } from '../../stores/sessionStore';
import { generateCode, type CodeLang } from '../../services/codegen';

type Tab = 'general' | 'request' | 'response' | 'code' | 'ai';

function prettyBody(body?: string): { text: string; note?: string } {
  if (body === undefined || body === '') return { text: '', note: '（空）' };
  if (body.startsWith('base64:')) return { text: body.slice(7), note: 'base64 编码内容' };
  if (body.startsWith('[BINARY')) return { text: body, note: '二进制内容已跳过' };
  try {
    return { text: JSON.stringify(JSON.parse(body), null, 2) };
  } catch {
    return { text: body };
  }
}

function HeaderTable({ headers }: { headers?: Record<string, string> }) {
  const entries = Object.entries(headers ?? {});
  if (entries.length === 0)
    return <div className="text-xs text-slate-400 dark:text-slate-600 px-1 py-2">（无）</div>;
  return (
    <div className="text-xs font-mono">
      {entries.map(([k, v]) => (
        <div key={k} className="flex gap-2 py-0.5 border-b border-slate-100 dark:border-slate-800/60">
          <span className="text-slate-500 dark:text-slate-400 shrink-0 max-w-[40%] truncate">{k}</span>
          <span className="text-slate-800 dark:text-slate-200 break-all">{v}</span>
        </div>
      ))}
    </div>
  );
}

function BodyBlock({ body }: { body?: string }) {
  const { text, note } = prettyBody(body);
  const copy = () => text && navigator.clipboard?.writeText(text);
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        {note && <span className="text-[11px] text-amber-600 dark:text-amber-400">{note}</span>}
        {text && (
          <button
            onClick={copy}
            className="ml-auto text-[11px] px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            复制
          </button>
        )}
      </div>
      {text && (
        <pre className="text-xs font-mono whitespace-pre-wrap break-all bg-slate-50 dark:bg-slate-900/60 rounded p-2 max-h-[calc(100vh-260px)] overflow-auto text-slate-800 dark:text-slate-200">
          {text}
        </pre>
      )}
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex gap-2 py-1 text-xs border-b border-slate-100 dark:border-slate-800/60">
      <span className="text-slate-500 dark:text-slate-400 w-24 shrink-0">{label}</span>
      <span className="text-slate-800 dark:text-slate-200 break-all">{value}</span>
    </div>
  );
}

const CODE_LANGS: [CodeLang, string][] = [
  ['curl', 'cURL'],
  ['python', 'Python'],
  ['node', 'Node'],
];

export function RequestDetailPanel() {
  const req = useSessionStore(selectSelectedRequest) as CapturedRequest | null;
  const [tab, setTab] = useState<Tab>('general');
  const [codeLang, setCodeLang] = useState<CodeLang>('curl');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiResult, setAiResult] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    setTab('general');
    setAiResult(null);
    setAiError(null);
    setAiLoading(false);
  }, [req?.id]);

  if (!req) {
    return (
      <div className="flex-1 flex items-center justify-center text-xs text-slate-400 dark:text-slate-600 p-6 text-center">
        在「请求列表」中点击某条请求以查看详情、生成代码或做 AI 分析。
      </div>
    );
  }

  const runAnalyze = async () => {
    setAiLoading(true);
    setAiError(null);
    setAiResult(null);
    try {
      const res = await window.clawflowBrowser.ipc.aiAnalyze(req);
      if (res.ok) setAiResult(res.content ?? '');
      else setAiError(res.error ?? '分析失败');
    } catch (e) {
      setAiError(e instanceof Error ? e.message : String(e));
    } finally {
      setAiLoading(false);
    }
  };

  const tabs: [Tab, string][] = [
    ['general', '概览'],
    ['request', '请求'],
    ['response', '响应'],
    ['code', '代码'],
    ['ai', 'AI 分析'],
  ];

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-slate-200 dark:border-slate-800">
        <span
          className={`px-1.5 py-0.5 rounded text-[11px] font-mono ${
            req.statusCode && req.statusCode >= 400
              ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
              : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
          }`}
        >
          {req.method}
        </span>
        <span className="text-xs text-slate-500 dark:text-slate-400 truncate flex-1" title={req.url}>
          {req.url}
        </span>
      </div>

      <div className="flex border-b border-slate-200 dark:border-slate-800 text-xs">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-3 py-2 whitespace-nowrap ${
              tab === id
                ? 'text-blue-600 dark:text-blue-400 border-b-2 border-blue-500'
                : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-auto p-3 space-y-3">
        {tab === 'general' && (
          <div>
            <Row label="Method" value={req.method} />
            <Row label="URL" value={req.url} />
            <Row label="Host" value={req.host || '-'} />
            <Row label="Path" value={req.path || '-'} />
            <Row label="Status" value={req.statusCode ?? '-'} />
            <Row label="MIME" value={req.mimeType ?? '-'} />
            <Row
              label="大小"
              value={req.responseSize != null ? `${req.responseSize} bytes` : '-'}
            />
            <Row label="耗时" value={req.elapsedMs != null ? `${req.elapsedMs} ms` : '-'} />
            <Row label="来源" value={req.source} />
            <Row label="Tab" value={req.tabId} />
            <Row label="开始时间" value={new Date(req.startedAt).toLocaleString()} />
          </div>
        )}

        {tab === 'request' && (
          <>
            <div>
              <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 mb-1 tracking-wide">
                请求头
              </div>
              <HeaderTable headers={req.requestHeaders} />
            </div>
            <div>
              <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 mb-1 tracking-wide">
                请求体
              </div>
              <BodyBlock body={req.requestBody} />
            </div>
          </>
        )}

        {tab === 'response' && (
          <>
            <div>
              <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 mb-1 tracking-wide">
                响应头
              </div>
              <HeaderTable headers={req.responseHeaders} />
            </div>
            <div>
              <div className="text-[11px] font-semibold text-slate-400 dark:text-slate-500 mb-1 tracking-wide">
                响应体
              </div>
              <BodyBlock body={req.responseBody} />
            </div>
          </>
        )}

        {tab === 'code' && (
          <div>
            <div className="flex items-center gap-1 mb-2">
              {CODE_LANGS.map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setCodeLang(id)}
                  className={`text-xs px-2.5 py-1 rounded border ${
                    codeLang === id
                      ? 'bg-blue-600 border-blue-600 text-white'
                      : 'border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
              <button
                onClick={() =>
                  navigator.clipboard?.writeText(generateCode(req, codeLang))
                }
                className="ml-auto text-[11px] px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                复制
              </button>
            </div>
            <pre className="text-xs font-mono whitespace-pre-wrap break-all bg-slate-50 dark:bg-slate-900/60 rounded p-2 max-h-[calc(100vh-220px)] overflow-auto text-slate-800 dark:text-slate-200">
              {generateCode(req, codeLang)}
            </pre>
          </div>
        )}

        {tab === 'ai' && (
          <div>
            <div className="flex items-center gap-2 mb-2">
              <button
                onClick={runAnalyze}
                disabled={aiLoading}
                className="text-xs px-3 py-1.5 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-medium"
              >
                {aiLoading ? '分析中…' : '分析此请求'}
              </button>
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                调用已配置的 LLM（设置中配置 Key）
              </span>
            </div>
            {aiError && (
              <div className="text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 rounded p-2 whitespace-pre-wrap break-all">
                {aiError}
              </div>
            )}
            {aiResult && (
              <pre className="text-xs whitespace-pre-wrap break-words bg-slate-50 dark:bg-slate-900/60 rounded p-2 max-h-[calc(100vh-240px)] overflow-auto text-slate-800 dark:text-slate-200 leading-relaxed">
                {aiResult}
              </pre>
            )}
            {!aiResult && !aiError && !aiLoading && (
              <div className="text-xs text-slate-400 dark:text-slate-600 py-4">
                点击「分析此请求」，AI 将解读接口用途、关键参数与可能的加密/签名算法。
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
