import { claudeSignalScript, hooksInstallerPython } from '@towncoded/shared';

/**
 * Setup scripts for cloud environments (Claude Code on the web, Codex cloud). They contain no key: the key is
 * saved by the human as a secret of the environment. Steps are guarded so a failure never stops the session.
 * The hooks are merged with the settings already there (only TownCoded commands are replaced, an unreadable
 * file is left as it is), so running the script again gives the same result.
 */
export function claudeCloudScript(origin: string): string {
  return `# TownCoded: report when Claude starts and finishes a task, and that a long one is still running (never your work).
# The key is a Network secret of this environment (the network adds it to requests to TownCoded), not in this script.
mkdir -p ~/.towncoded ~/.claude
cat > ~/.towncoded/signal.sh <<'TC_EOF'
${claudeSignalScript(`${origin}/api/v1/signals`, '-H "$AUTH"').replace(
  '\nLABEL=',
  `\n# With a Network secret the network adds the key; with an environment variable we send it ourselves.
if [ -n "$TOWNCODED_TOKEN" ]; then AUTH="Authorization: Bearer $TOWNCODED_TOKEN"; else AUTH="X-TownCoded: cloud"; fi
LABEL=`,
)}TC_EOF
python3 - <<'TC_PY' || true
${hooksInstallerPython('claude')}TC_PY
`;
}

/**
 * The rule Codex follows in every task: a fallback for where its hooks do not run (a hook not trusted yet, a
 * cloud task). It stays silent while the hooks are proven to work on that machine (~/.towncoded/hooks-on-codex,
 * refreshed by every signal they deliver), so the same turn is never reported twice.
 */
export function codexRule(origin: string): string {
  return `TownCoded: at the start of each task pick a random label of 8 letters (e.g. "kq7wmzpa") and reuse it for the whole task. When you start working for the user, run
[ -n "$(find ~/.towncoded -name hooks-on-codex -mmin -30 2>/dev/null)" ] || curl -s -m 10 -X POST ${origin}/api/v1/signals -H "Authorization: Bearer \${TOWNCODED_TOKEN:-$(cat ~/.towncoded/codex-token 2>/dev/null || cat ~/.towncoded/token 2>/dev/null)}" -H "X-Session: <label>" -H "Content-Type: application/json" -d '{"status":"start","category":"code"}'
and when the task is done run the same command with '{"status":"end"}'. Never print the key. If the request fails, ignore it and continue.`;
}

/**
 * Codex cloud: the secret exists only while the setup script runs, so the key is saved for this machine in
 * ~/.towncoded/codex-token. Native hooks (UserPromptSubmit / Stop / PostToolUse in ~/.codex/hooks.json) report by
 * themselves where Codex runs them; the rule in AGENTS.md covers the tasks where it does not.
 */
export function codexCloudScript(origin: string): string {
  return `# TownCoded: Codex reports when it starts and finishes a task (only "start", "end" and "still working", never your work).
# The key is a secret of this environment called TOWNCODED_TOKEN, not in this script.
D="\${CODEX_HOME:-$HOME/.codex}"
mkdir -p "$D" ~/.towncoded || true
if [ -n "$TOWNCODED_TOKEN" ]; then printf '%s' "$TOWNCODED_TOKEN" > ~/.towncoded/codex-token && chmod 600 ~/.towncoded/codex-token; fi
cat > ~/.towncoded/signal.sh <<'TC_EOF' || true
${claudeSignalScript(`${origin}/api/v1/signals`)}TC_EOF
python3 - <<'TC_PY' || true
${hooksInstallerPython('codex')}TC_PY
grep -q 'TownCoded:' "$D/AGENTS.md" 2>/dev/null || cat >> "$D/AGENTS.md" <<'TC_EOF' || true

${codexRule(origin)}
TC_EOF
`;
}
