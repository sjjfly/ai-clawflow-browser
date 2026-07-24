import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type { LlmConfig } from '@shared/types';

export const DEFAULT_LLM_CONFIG: LlmConfig = {
  baseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  model: 'gpt-4o-mini',
};

/** LLM 配置读写：单个 JSON 文件（userData/clawflow-llm.json） */
export class LlmConfigStore {
  constructor(private readonly filePath: string) {}

  get(): LlmConfig {
    try {
      const raw = readFileSync(this.filePath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<LlmConfig>;
      return {
        baseUrl: parsed.baseUrl?.trim() || DEFAULT_LLM_CONFIG.baseUrl,
        apiKey: parsed.apiKey ?? '',
        model: parsed.model?.trim() || DEFAULT_LLM_CONFIG.model,
      };
    } catch {
      return { ...DEFAULT_LLM_CONFIG };
    }
  }

  set(config: LlmConfig): LlmConfig {
    const next: LlmConfig = {
      baseUrl: config.baseUrl?.trim() || DEFAULT_LLM_CONFIG.baseUrl,
      apiKey: config.apiKey ?? '',
      model: config.model?.trim() || DEFAULT_LLM_CONFIG.model,
    };
    try {
      mkdirSync(dirname(this.filePath), { recursive: true });
      writeFileSync(this.filePath, JSON.stringify(next, null, 2), 'utf-8');
    } catch {
      // 写盘失败不阻断
    }
    return next;
  }
}
