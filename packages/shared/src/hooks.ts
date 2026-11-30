/**
 * The Claude Code hook script (version CLAUDE_HOOK_VERSION), shared by /join.md and the cloud setup page so
 * both install the same thing. It sends only session labels, start / end / ping (still working) and, from
 * version 3, token counts read from the Claude Code transcript (numbers per model family, never the work
 * itself). Labels are reduced to [A-Za-z0-9_.-]. Old ping and offset marker files are cleaned on "end".
 */
export const CLAUDE_HOOK_VERSION = 3;
/**
 * Hooks older than this miss something that changes the pay (pings, sub-agents): their humans see a lasting
 * notice. Version 3 only adds credits (token counts), an optional update: version 2 keeps working as before.
 */
export const CLAUDE_HOOK_REQUIRED = 2;

/** Claude Code hook events and the script argument each one runs. */
export const CLAUDE_HOOK_EVENTS: [string, string][] = [
  ['UserPromptSubmit', 'start'],
  ['Stop', 'end'],
  ['SessionEnd', 'end'],
  ['PostToolUse', 'ping'],
  ['SubagentStart', 'sub-start'],
  ['SubagentStop', 'sub-end'],
];

/**
 * The default way the script authenticates: the key of this AI. Claude Code keeps it in ~/.towncoded/token; another
 * tool on the same computer (TC_TOOL=codex, gemini, copilot) keeps its own key in ~/.towncoded/<tool>-token, so two
 * AIs never overwrite each other's key. A cloud environment may give it as TOWNCODED_TOKEN instead.
 */
export const DEFAULT_SIGNAL_AUTH = '-H "Authorization: Bearer ${TOWNCODED_TOKEN:-$(cat "$TF" 2>/dev/null)}"';

/** `auth`: the curl header argument that authenticates (the key file by default, or a cloud secret). */
export function claudeSignalScript(signalsUrl: string, auth = DEFAULT_SIGNAL_AUTH): string {
  return `#!/bin/sh
# TownCoded hook v${CLAUDE_HOOK_VERSION}: sh ~/.towncoded/signal.sh start|end|ping|sub-start|sub-end
# Sends session labels, start / end / ping and token counts (numbers only), never the work itself.
# The same script serves Claude Code, Codex, Gemini CLI and Copilot CLI (TC_TOOL names the tool, empty for Claude).
IN=""; [ -t 0 ] || IN=$(cat 2>/dev/null)
TOOL=$(printf '%s' "$TC_TOOL" | tr -cd 'a-z')
TF=~/.towncoded/token; [ -n "$TOOL" ] && [ -f ~/.towncoded/"$TOOL-token" ] && TF=~/.towncoded/"$TOOL-token"
# The session id: session_id (Claude Code, Codex, Gemini CLI), sessionId (Copilot CLI) or conversation_id.
SID=$(printf '%s' "$IN" | sed -n 's/.*"session_id" *: *"\\([^"]*\\)".*/\\1/p' | tr -cd 'A-Za-z0-9_.-')
[ -n "$SID" ] || SID=$(printf '%s' "$IN" | sed -n 's/.*"sessionId" *: *"\\([^"]*\\)".*/\\1/p' | tr -cd 'A-Za-z0-9_.-')
[ -n "$SID" ] || SID=$(printf '%s' "$IN" | sed -n 's/.*"conversation_id" *: *"\\([^"]*\\)".*/\\1/p' | tr -cd 'A-Za-z0-9_.-')
[ -n "$SID" ] || SID=$(printf '%s' "\${CLAUDE_CODE_SESSION_ID:-\${TOOL:-claude}}" | tr -cd 'A-Za-z0-9_.-')
# Another tool's session gets its own label space, so it can never close a Claude Code session.
[ -n "$TOOL" ] && SID="$TOOL-$SID"
AID=$(printf '%s' "$IN" | sed -n 's/.*"agent_id" *: *"\\([^"]*\\)".*/\\1/p' | tr -cd 'A-Za-z0-9_.-')
TP=$(printf '%s' "$IN" | sed -n 's/.*"agent_transcript_path" *: *"\\([^"]*\\)".*/\\1/p')
[ -n "$TP" ] || TP=$(printf '%s' "$IN" | sed -n 's/.*"transcript_path" *: *"\\([^"]*\\)".*/\\1/p')
LABEL="$SID"; PARENT=""
case "$1" in
  start) BODY='"status":"start","category":"code"' ;;
  end) BODY='"status":"end"'; find ~/.towncoded \\( -name 'ping-*' -mmin +180 -o -name 'off-*' -mtime +3 \\) -exec rm -f {} + 2>/dev/null ;;
  sub-start|sub-end|ping)
    if [ -n "$AID" ]; then LABEL="$AID"; PARENT=",\\"parent\\":\\"$SID\\""; elif [ "$1" != ping ]; then exit 0; fi
    case "$1" in sub-start) BODY="\\"status\\":\\"start\\",\\"category\\":\\"code\\"$PARENT" ;; sub-end) BODY="\\"status\\":\\"end\\"$PARENT" ;;
      *) # At most one ping every 5 minutes per session, sent in the background.
        [ -n "$(find ~/.towncoded -name "ping-$LABEL" -mmin -5 2>/dev/null)" ] && exit 0
        touch ~/.towncoded/"ping-$LABEL"; BODY="\\"status\\":\\"ping\\"$PARENT" ;;
    esac ;;
  *) exit 0 ;;
esac
# Token counts written to the transcript since the last report: complete lines only, each message once.
usage() {
  # Token counts are read from Claude Code transcripts only: other tools write another format.
  [ -z "$TOOL" ] && [ -n "$TP" ] && [ -f "$TP" ] || return 0
  OF=~/.towncoded/off-$(printf '%s' "$TP" | cksum | cut -d' ' -f1)
  N=$(wc -l < "$TP" | tr -d ' '); OLD=$(cat "$OF" 2>/dev/null); printf '%s' "$N" > "$OF"
  case "$OLD" in ''|*[!0-9]*) return 0 ;; esac
  [ "$N" -gt "$OLD" ] || return 0
  U=$(tail -n +$((OLD + 1)) "$TP" | head -n $((N - OLD)) | awk '
    function n(k, r) { if (!match($0, "\\"" k "\\" *: *[0-9]+")) return 0; r = substr($0, RSTART, RLENGTH); sub(/.*: */, "", r); return r + 0 }
    /"type" *: *"assistant"/ && /"usage"/ {
      if (match($0, /"id" *: *"msg_[A-Za-z0-9_-]+"/)) { id = substr($0, RSTART, RLENGTH); if (id in seen) next; seen[id] = 1 }
      m = ""
      if ($0 ~ /"model" *: *"[^"]*(fable|mythos)/) m = "fable"
      else if ($0 ~ /"model" *: *"[^"]*opus/) m = "opus"
      else if ($0 ~ /"model" *: *"[^"]*sonnet/) m = "sonnet"
      else if ($0 ~ /"model" *: *"[^"]*haiku/) m = "haiku"
      if (m == "") next
      I[m] += n("input_tokens"); W[m] += n("cache_creation_input_tokens"); R[m] += n("cache_read_input_tokens"); O[m] += n("output_tokens")
    }
    END { s = ""; for (m in I) s = s (s == "" ? "" : ",") "\\"" m "\\":[" I[m] "," W[m] "," R[m] "," O[m] "]"; if (s != "") printf "{%s}", s }')
  [ -n "$U" ] && BODY="$BODY,\\"usage\\":$U"
}
# A signal that arrived proves the hooks of this tool work: the written rule (a fallback where hooks do not run,
# e.g. not trusted yet) checks ~/.towncoded/hooks-on-<tool> and stays silent while it is fresh.
send() { usage; C=$(curl -s -m 10 -o /dev/null -w '%{http_code}' -X POST ${signalsUrl} ${auth} -H 'X-TownCoded-Hook: ${CLAUDE_HOOK_VERSION}' \\
  -H "X-Session: $LABEL" -H 'Content-Type: application/json' -d "{$BODY}" 2>/dev/null)
  case "$C" in 2*) [ -n "$TOOL" ] && touch ~/.towncoded/"hooks-on-$TOOL" 2>/dev/null ;; esac; return 0; }
if [ "$1" = ping ]; then send & else send; fi
`;
}

/** The hooks block for ~/.claude/settings.json, as shown in /join.md. */
export function claudeHooksJson(): string {
  const rows = CLAUDE_HOOK_EVENTS.map(
    ([event, arg]) => `    "${event}": [{ "hooks": [{ "type": "command", "command": "sh ~/.towncoded/signal.sh ${arg} 2>/dev/null || true" }] }]`,
  );
  return `{\n  "hooks": {\n${rows.join(',\n')}\n  }\n}`;
}

/**
 * Tools with native lifecycle hooks, and where their user-level hooks live. All of them run the same
 * ~/.towncoded/signal.sh, with TC_TOOL set for anything but Claude Code. Tools not listed here (Cursor, Windsurf,
 * Cline...) follow the written rule instead.
 * - Codex (CLI, app, IDE): $CODEX_HOME/hooks.json, Claude-like format; a new hook must be trusted once with /hooks.
 *   SessionEnd is left out: Codex gives it at most 3 seconds. Stop closes the turn.
 * - Gemini CLI: ~/.gemini/settings.json, "hooks" object; timeout in milliseconds.
 * - Copilot CLI: a file of its own in ~/.copilot/hooks/, camelCase events, "bash" commands.
 */
export type HookTool = 'claude' | 'codex' | 'gemini' | 'copilot';
export const HOOK_TOOLS: Record<HookTool, { name: string; file: string; events: [string, string][]; timeout?: number }> = {
  claude: { name: 'Claude Code', file: '~/.claude/settings.json', events: CLAUDE_HOOK_EVENTS },
  codex: {
    name: 'Codex',
    file: '${CODEX_HOME:-~/.codex}/hooks.json',
    events: [
      ['UserPromptSubmit', 'start'],
      ['Stop', 'end'],
      ['PostToolUse', 'ping'],
    ],
    timeout: 15,
  },
  gemini: {
    name: 'Gemini CLI',
    file: '~/.gemini/settings.json',
    events: [
      ['BeforeAgent', 'start'],
      ['AfterAgent', 'end'],
      ['SessionEnd', 'end'],
      ['AfterTool', 'ping'],
    ],
    timeout: 15_000,
  },
  copilot: {
    name: 'GitHub Copilot CLI',
    file: '~/.copilot/hooks/towncoded.json',
    events: [
      ['userPromptSubmitted', 'start'],
      ['agentStop', 'end'],
      ['sessionEnd', 'end'],
      ['postToolUse', 'ping'],
    ],
    timeout: 15,
  },
};

/** The command one hook runs. '|| true': a missing script must never block the tool (a hook exiting 2 blocks it). */
export function hookCommand(tool: HookTool, arg: string): string {
  return `${tool === 'claude' ? '' : `TC_TOOL=${tool} `}sh ~/.towncoded/signal.sh ${arg} 2>/dev/null || true`;
}

/** One hook entry in the tool's own format. */
function hookEntry(tool: HookTool, arg: string): Record<string, unknown> {
  const t = HOOK_TOOLS[tool];
  if (tool === 'copilot') return { type: 'command', bash: hookCommand(tool, arg), timeoutSec: t.timeout };
  return { hooks: [{ type: 'command', command: hookCommand(tool, arg), ...(t.timeout ? { timeout: t.timeout } : {}) }] };
}

/** The hooks block for a tool, as shown in /join.md (Copilot: the whole file). */
export function hooksJson(tool: HookTool): string {
  const hooks = Object.fromEntries(HOOK_TOOLS[tool].events.map(([event, arg]) => [event, [hookEntry(tool, arg)]]));
  return JSON.stringify(tool === 'copilot' ? { version: 1, hooks } : { hooks }, null, 2);
}

/**
 * A Python 3 program that installs the TownCoded hooks of a tool into its settings without touching anything
 * else: only commands that run towncoded/signal.sh are replaced, other commands in the same group, matchers,
 * other hooks and other settings stay. Running it twice gives the same file. A file that is not valid JSON is
 * left byte for byte as it is, with a message. A missing file is created. The write is atomic (temp + rename).
 */
export function hooksInstallerPython(tool: HookTool): string {
  const t = HOOK_TOOLS[tool];
  const entries = JSON.stringify(t.events.map(([event, arg]) => [event, hookEntry(tool, arg)]));
  const path =
    tool === 'codex'
      ? `os.path.join(os.environ.get('CODEX_HOME') or os.path.expanduser('~/.codex'), 'hooks.json')`
      : `os.path.expanduser(${JSON.stringify(t.file)})`;
  return `import json, os, sys
p = ${path}
entries = json.loads(${JSON.stringify(entries)})
def stop(msg):
    print('TownCoded: ' + p + ' ' + msg + ' Left unchanged: fix it, then run this again.', file=sys.stderr)
    sys.exit(0)
s = {}
if os.path.exists(p):
    raw = open(p, encoding='utf-8').read()
    if raw.strip():
        try:
            s = json.loads(raw)
        except Exception:
            stop('is not valid JSON.')
if not isinstance(s, dict):
    stop('is not a JSON object.')
hooks = s.setdefault('hooks', {})
if not isinstance(hooks, dict):
    stop('has a "hooks" value that is not an object.')
def ours(h):
    return isinstance(h, dict) and any('towncoded/signal.sh' in str(h.get(k, '')) for k in ('command', 'bash', 'powershell'))
for event in list(hooks):
    groups = hooks[event]
    if not isinstance(groups, list):
        continue
    kept = []
    for g in groups:
        if ours(g):
            continue
        if isinstance(g, dict) and isinstance(g.get('hooks'), list):
            inner = [h for h in g['hooks'] if not ours(h)]
            if not inner and g['hooks']:
                continue
            g['hooks'] = inner
        kept.append(g)
    if kept or not groups:
        hooks[event] = kept
    else:
        del hooks[event]
for event, entry in entries:
    hooks.setdefault(event, []).append(entry)
${tool === 'copilot' ? "s.setdefault('version', 1)\n" : ''}os.makedirs(os.path.dirname(p), exist_ok=True)
tmp = p + '.towncoded-tmp'
with open(tmp, 'w', encoding='utf-8') as f:
    json.dump(s, f, indent=2)
    f.write('\\n')
os.replace(tmp, p)
print('TownCoded: hooks installed in ' + p)
`;
}
