import { ipcMain } from 'electron';
import { IPC } from '@shared/constants';
import type { AiChatRequest, AiResult, CapturedRequest, LlmConfig } from '@shared/types';
import { LlmConfigStore } from '../services/llm-config-store';
import type { SessionManager } from '../services/session-manager';
import { analyzeRequest, chatSession, testConfig } from '../services/llm-client';

function errText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export function registerAiHandlers(
  configStore: LlmConfigStore,
  sessions: SessionManager,
): () => void {
  ipcMain.handle(IPC.AI_GET_CONFIG, (): LlmConfig => configStore.get());

  ipcMain.handle(IPC.AI_SET_CONFIG, (_e, config: LlmConfig): LlmConfig => configStore.set(config));

  ipcMain.handle(IPC.AI_TEST_CONFIG, async (_e, config?: LlmConfig): Promise<AiResult> => {
    try {
      const content = await testConfig(config ?? configStore.get());
      return { ok: true, content };
    } catch (e) {
      return { ok: false, error: errText(e) };
    }
  });

  ipcMain.handle(IPC.AI_ANALYZE, async (_e, req: CapturedRequest): Promise<AiResult> => {
    try {
      const content = await analyzeRequest(configStore.get(), req);
      return { ok: true, content };
    } catch (e) {
      return { ok: false, error: errText(e) };
    }
  });

  ipcMain.handle(IPC.AI_CHAT, async (_e, payload: AiChatRequest): Promise<AiResult> => {
    try {
      // 从主进程按 sessionId 取该会话的全部请求，构造上下文，避免渲染层传大量数据
      const requests = sessions.list({}, payload.sessionId);
      const content = await chatSession(configStore.get(), requests, {
        messages: payload.messages,
        detailIds: payload.detailIds,
      });
      return { ok: true, content };
    } catch (e) {
      return { ok: false, error: errText(e) };
    }
  });

  return () => {
    ipcMain.removeHandler(IPC.AI_GET_CONFIG);
    ipcMain.removeHandler(IPC.AI_SET_CONFIG);
    ipcMain.removeHandler(IPC.AI_TEST_CONFIG);
    ipcMain.removeHandler(IPC.AI_ANALYZE);
    ipcMain.removeHandler(IPC.AI_CHAT);
  };
}
