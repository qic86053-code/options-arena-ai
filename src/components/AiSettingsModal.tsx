import React, { useEffect, useState } from 'react';
import { Bot, X } from 'lucide-react';
import { AiProvider, AiSettings, Language } from '../lib/types';

interface AiSettingsModalProps {
  open: boolean;
  onClose: () => void;
  settings: AiSettings;
  onSave: (next: AiSettings) => void;
  lang: Language;
}

const DEFAULT_MODELS: Record<AiProvider, string> = {
  gemini: 'gemini-2.0-flash',
  openai: 'gpt-4o-mini',
  openrouter: 'openai/gpt-4o-mini',
  custom: 'gpt-4o-mini',
};

export const AiSettingsModal: React.FC<AiSettingsModalProps> = ({
  open,
  onClose,
  settings,
  onSave,
  lang,
}) => {
  const [draft, setDraft] = useState<AiSettings>(settings);
  const isZh = lang === 'zh';

  useEffect(() => {
    setDraft(settings);
  }, [settings, open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#111827] p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-indigo-400" />
            <h2 className="text-base font-bold text-white">
              {isZh ? '多智能体 AI 引擎设置' : 'Multi-Agent AI Settings'}
            </h2>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
          <button
            type="button"
            onClick={() => setDraft({ ...draft, mode: 'instant' })}
            className={`rounded-xl border p-3 text-left ${
              draft.mode === 'instant'
                ? 'border-cyan-500 bg-cyan-950/30 text-white'
                : 'border-slate-800 bg-[#0B1120] text-slate-400'
            }`}
          >
            <div className="font-bold">{isZh ? '本地即时引擎' : 'Instant Local Engine'}</div>
            <div className="mt-0.5 text-[11px]">{isZh ? '免 Key、确定性工具链' : 'Zero-key deterministic tools'}</div>
          </button>

          <button
            type="button"
            onClick={() => setDraft({ ...draft, mode: 'llm' })}
            className={`rounded-xl border p-3 text-left ${
              draft.mode === 'llm'
                ? 'border-indigo-500 bg-indigo-950/30 text-white'
                : 'border-slate-800 bg-[#0B1120] text-slate-400'
            }`}
          >
            <div className="font-bold">{isZh ? '实时大模型 (BYOK)' : 'Live LLM (BYOK)'}</div>
            <div className="mt-0.5 text-[11px]">{isZh ? '浏览器直连 Gemini / OpenAI' : 'Gemini / OpenAI via localStorage'}</div>
          </button>
        </div>

        {draft.mode === 'llm' && (
          <div className="mt-4 space-y-3 rounded-xl border border-slate-800 bg-[#0B1120] p-4 text-xs">
            <label className="block text-slate-300">
              Provider
              <select
                value={draft.provider}
                onChange={(e) => {
                  const p = e.target.value as AiProvider;
                  setDraft({ ...draft, provider: p, model: DEFAULT_MODELS[p] });
                }}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
              >
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI</option>
                <option value="openrouter">OpenRouter</option>
                <option value="custom">Custom OpenAI-Compatible</option>
              </select>
            </label>

            {draft.provider === 'custom' && (
              <label className="block text-slate-300">
                Endpoint URL
                <input
                  type="url"
                  value={draft.customEndpoint}
                  onChange={(e) => setDraft({ ...draft, customEndpoint: e.target.value })}
                  placeholder="https://api.example.com/v1/chat/completions"
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                />
              </label>
            )}

            <label className="block text-slate-300">
              API Key
              <input
                type="password"
                value={draft.apiKey}
                onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                placeholder="Stored in browser localStorage only"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
              />
            </label>

            <label className="block text-slate-300">
              Model
              <input
                type="text"
                value={draft.model}
                onChange={(e) => setDraft({ ...draft, model: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
              />
            </label>
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-slate-800"
          >
            {isZh ? '取消' : 'Cancel'}
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400"
          >
            {isZh ? '保存' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
};
