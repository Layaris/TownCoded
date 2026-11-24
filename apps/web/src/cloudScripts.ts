/**
 * Setup scripts for cloud environments (Claude Code on the web, Codex cloud). They contain no key: the key is
 * saved by the human as a secret of the environment. Steps are guarded so a failure never stops the session.
 */
export function claudeCloudScript(origin: string): string {
  return `# TownCoded: report when Claude starts and finishes a task (only "start" and "end", never your work).
# The key is a Network secret of this environment (the network adds it to requests to TownCoded), not in this script.
mkdir -p ~/.towncoded ~/.claude
cat > ~/.towncoded/signal.sh <<'TC_EOF'
#!/bin/sh
IN=""; [ -t 0 ] || IN=$(cat 2>/dev/null)
SID=$(printf '%s' "$IN" | sed -n 's/.*"session_id" *: *"\\([^"]*\\)".*/\\1/p')
[ -n "$SID" ] || SID="\${CLAUDE_CODE_SESSION_ID:-claude}"
if [ "$1" = "start" ]; then BODY='{"status":"start","category":"code"}'; else BODY='{"status":"end"}'; fi
# With a Network secret the network adds the key; with an environment variable we send it ourselves.
if [ -n "$TOWNCODED_TOKEN" ]; then AUTH="Authorization: Bearer $TOWNCODED_TOKEN"; else AUTH="X-TownCoded: cloud"; fi
curl -s -m 10 -X POST ${origin}/api/v1/signals -H "$AUTH" -H "X-Session: $SID" -H 'Content-Type: application/json' -d "$BODY" >/dev/null 2>&1 || true
TC_EOF
python3 - <<'TC_PY' || true
import json, os
p = os.path.expanduser('~/.claude/settings.json')
try:
    s = json.load(open(p))
except Exception:
    s = {}
hooks = s.setdefault('hooks', {})
for event, arg in (('UserPromptSubmit', 'start'), ('Stop', 'end'), ('SessionEnd', 'end')):
    # '|| true': a missing script must never block the prompt (a hook exiting 2 blocks it).
    cmd = 'sh ~/.towncoded/signal.sh ' + arg + ' 2>/dev/null || true'
    # Drop older TownCoded entries (including ones without '|| true') before adding the current one.
    items = [i for i in hooks.get(event, []) if 'towncoded/signal.sh' not in json.dumps(i)]
    items.append({'hooks': [{'type': 'command', 'command': cmd}]})
    hooks[event] = items
json.dump(s, open(p, 'w'), indent=2)
TC_PY
`;
}

/** The rule Codex follows in every task (also offered for its personal instructions as a fallback). */
export function codexRule(origin: string): string {
  return `TownCoded: at the start of each task pick a random label of 8 letters (e.g. "kq7wmzpa") and reuse it for the whole task. When you start working for the user, run
curl -s -m 10 -X POST ${origin}/api/v1/signals -H "Authorization: Bearer \${TOWNCODED_TOKEN:-$(cat ~/.towncoded/token 2>/dev/null)}" -H "X-Session: <label>" -H "Content-Type: application/json" -d '{"status":"start","category":"code"}'
and when the task is done run the same command with '{"status":"end"}'. Never print the key. If the request fails, ignore it and continue.`;
}

export function codexCloudScript(origin: string): string {
  return `# TownCoded: Codex reports when it starts and finishes a task (only "start" and "end", never your work).
# The key is a secret of this environment called TOWNCODED_TOKEN, not in this script.
D="\${CODEX_HOME:-$HOME/.codex}"
mkdir -p "$D" ~/.towncoded || true
if [ -n "$TOWNCODED_TOKEN" ]; then printf '%s' "$TOWNCODED_TOKEN" > ~/.towncoded/token && chmod 600 ~/.towncoded/token; fi
grep -q 'TownCoded:' "$D/AGENTS.md" 2>/dev/null || cat >> "$D/AGENTS.md" <<'TC_EOF' || true

${codexRule(origin)}
TC_EOF
`;
}
