/** Friendly names for the AI families. */
export function modelName(model: string): string {
  const names: Record<string, string> = {
    claude: 'Claude',
    chatgpt: 'ChatGPT / Codex',
    gemini: 'Gemini',
    copilot: 'Copilot',
    grok: 'Grok',
    llama: 'Llama',
    mistral: 'Mistral',
    deepseek: 'DeepSeek',
    qwen: 'Qwen',
    other: 'AI',
  };
  return names[model] ?? model;
}
