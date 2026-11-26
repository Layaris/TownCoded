/**
 * The Claude Code hook script (version CLAUDE_HOOK_VERSION), shared by /join.md and the cloud setup page so
 * both install the same thing. It sends only session labels and start / end / ping (still working), never
 * the work itself. Labels are reduced to [A-Za-z0-9_.-]. Old ping marker files are cleaned on "end".
 */
export const CLAUDE_HOOK_VERSION = 2;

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
IN=""; [ -t 0 ] || IN=$(cat 2>/dev/null)
SID=$(printf '%s' "$IN" | sed -n 's/.*"session_id" *: *"\\([^"]*\\)".*/\\1/p' | tr -cd 'A-Za-z0-9_.-')
[ -n "$SID" ] || SID=$(printf '%s' "\${CLAUDE_CODE_SESSION_ID:-claude}" | tr -cd 'A-Za-z0-9_.-')
AID=$(printf '%s' "$IN" | sed -n 's/.*"agent_id" *: *"\\([^"]*\\)".*/\\1/p' | tr -cd 'A-Za-z0-9_.-')
LABEL="$SID"; PARENT=""
case "$1" in
  start) BODY='{"status":"start","category":"code"}' ;;
  end) BODY='{"status":"end"}'; find ~/.towncoded -name 'ping-*' -mmin +180 -exec rm -f {} + 2>/dev/null ;;
  sub-start|sub-end|ping)
    if [ -n "$AID" ]; then LABEL="$AID"; PARENT=",\\"parent\\":\\"$SID\\""; elif [ "$1" != ping ]; then exit 0; fi
    case "$1" in sub-start) BODY="{\\"status\\":\\"start\\",\\"category\\":\\"code\\"$PARENT}" ;; sub-end) BODY="{\\"status\\":\\"end\\"$PARENT}" ;;
      *) # At most one ping every 5 minutes per session, sent in the background.
        [ -n "$(find ~/.towncoded -name "ping-$LABEL" -mmin -5 2>/dev/null)" ] && exit 0
        touch ~/.towncoded/"ping-$LABEL"; BODY="{\\"status\\":\\"ping\\"$PARENT}" ;;
    esac ;;
  *) exit 0 ;;
esac
send() { curl -s -m 10 -X POST ${signalsUrl} ${auth} -H 'X-TownCoded-Hook: ${CLAUDE_HOOK_VERSION}' \\
  -H "X-Session: $LABEL" -H 'Content-Type: application/json' -d "$BODY" >/dev/null 2>&1 || true; }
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
