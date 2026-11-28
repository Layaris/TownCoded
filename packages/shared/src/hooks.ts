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

/** `auth`: the curl header argument that authenticates (the token file by default, or a cloud secret). */
export function claudeSignalScript(signalsUrl: string, auth = '-H "Authorization: Bearer $(cat ~/.towncoded/token)"'): string {
  return `#!/bin/sh
# TownCoded hook v${CLAUDE_HOOK_VERSION}: sh ~/.towncoded/signal.sh start|end|ping|sub-start|sub-end
# Sends session labels, start / end / ping and token counts (numbers only), never the work itself.
IN=""; [ -t 0 ] || IN=$(cat 2>/dev/null)
SID=$(printf '%s' "$IN" | sed -n 's/.*"session_id" *: *"\\([^"]*\\)".*/\\1/p' | tr -cd 'A-Za-z0-9_.-')
[ -n "$SID" ] || SID=$(printf '%s' "\${CLAUDE_CODE_SESSION_ID:-claude}" | tr -cd 'A-Za-z0-9_.-')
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
  [ -n "$TP" ] && [ -f "$TP" ] || return 0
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
send() { usage; curl -s -m 10 -X POST ${signalsUrl} ${auth} -H 'X-TownCoded-Hook: ${CLAUDE_HOOK_VERSION}' \\
  -H "X-Session: $LABEL" -H 'Content-Type: application/json' -d "{$BODY}" >/dev/null 2>&1 || true; }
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
