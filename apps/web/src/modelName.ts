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

/**
 * Display names for a spirit's linked AIs, in the same order: the name the human gave, else the AI family.
 * Two unnamed AIs of the same family get a number ("Claude 1", "Claude 2"), so the one at work is never ambiguous.
 */
export function aiNames(ais: readonly { label: string | null; model: string }[]): string[] {
  const base = ais.map((k) => k.label ?? modelName(k.model));
  const total = new Map<string, number>();
  for (const n of base) total.set(n, (total.get(n) ?? 0) + 1);
  const seen = new Map<string, number>();
  return base.map((n) => {
    if ((total.get(n) ?? 0) < 2) return n;
    const i = (seen.get(n) ?? 0) + 1;
    seen.set(n, i);
    return `${n} ${i}`;
  });
}

/** Short text for the names of the AIs at work: at most two names, then "+N". */
export function workingAiText(ais: readonly { label: string | null; model: string; working: boolean }[]): string {
  const names = aiNames(ais).filter((_, i) => ais[i]!.working);
  return names.length <= 2 ? names.join(' · ') : `${names.slice(0, 2).join(' · ')} +${names.length - 2}`;
}
