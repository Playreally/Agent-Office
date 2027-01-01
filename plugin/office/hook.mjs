#!/usr/bin/env node
// Claude Code calls this script on every event (JSON on stdin).
// It sends the event to the office server. It never exits with an error and
// never waits more than about 1 second, so Claude is not slowed down.
import { post, trim } from './common.mjs';
import { severityOf, legacyLevel, maxSev } from './severity.mjs';
import { ensureServer } from './ctl.mjs';
import { fromCodex, fileMemo } from './codex.mjs';

// Called with `--codex` (hooks/codex.json), it takes Codex CLI's events.
// stdout always stays empty: Codex adds the output of SessionStart / UserPromptSubmit to the model (it would cost tokens).
const CODEX = process.argv.includes('--codex');

const slimInput = (input) => {
  if (!input || typeof input !== 'object') return undefined;
  const out = {};
  for (const k of ['file_path', 'command', 'pattern', 'url', 'query', 'description', 'subagent_type', 'path']) {
    if (input[k] !== undefined) out[k] = trim(input[k], 200);
  }
  if (input.prompt) out.prompt = trim(input.prompt, 160);
  return out;
};

// Is there an error in Bash's result (PostToolUse: the command ran, but stderr may hold an error)
const bashTrouble = (resp) => {
  if (!resp || typeof resp !== 'object') return undefined;
  const err = typeof resp.stderr === 'string' ? resp.stderr.trim() : '';
  return err ? trim(err.split('\n').slice(-3).join(' | '), 200) : undefined;
};

let raw = '';
process.stdin.on('data', (c) => (raw += c));
process.stdin.on('end', async () => {
  try {
    const e = JSON.parse(raw);
    const hook = e.hook_event_name;

    if (hook === 'SessionStart' && process.env.AGENT_OFFICE_AUTOSTART !== '0') {
      const dir = process.env.CLAUDE_PROJECT_DIR || e.cwd || process.cwd();
      await ensureServer(dir, 1500);
    }

    if (CODEX) {
      // Codex CLI: its events are turned into the shape the office understands (the same as Claude's)
      const evs = fromCodex(e, fileMemo());
      for (const ev of evs) {
        if (!ev.stderr) continue;
        const s = severityOf(ev.stderr) ?? 'moderate';
        ev.stderr_severity = s;
        ev.stderr_level = legacyLevel(s);
      }
      if (evs.length) await post(evs);
      return process.exit(0);
    }

    const ev = {
      hook,
      tool: e.tool_name,
      input: slimInput(e.tool_input),
      tool_use_id: e.tool_use_id,
      prompt: trim(e.prompt, 200),
      session_id: e.session_id,
      agent_id: e.agent_id,
      agent_type: e.agent_type,
      error: trim(e.error, 300),
      is_interrupt: e.is_interrupt,
      stderr: e.tool_name === 'Bash' ? bashTrouble(e.tool_response) : undefined,
      cwd: e.cwd,
      // a background sub-agent (Task/Agent tool) returns at once; it really ends later with SubagentStop
      async: hook === 'PostToolUse' && e.tool_response && typeof e.tool_response === 'object'
        && (e.tool_response.isAsync === true || e.tool_response.status === 'async_launched') ? true : undefined,
    };
    if (ev.stderr) {
      const s = severityOf(ev.stderr) ?? 'info';
      ev.stderr_severity = s;
      ev.stderr_level = legacyLevel(s);
    }
    if (hook === 'PostToolUseFailure') {
      // a failed tool → moderate; a Bash command with a non-zero exit → major; a higher level in the error text wins
      const base = e.tool_name === 'Bash' && /^Exit code [1-9]/.test(String(e.error || '')) ? 'major' : 'moderate';
      const fromText = severityOf(String(e.error || '').split('\n').slice(1).join('\n')) ?? 'info';
      ev.severity = maxSev(base, fromText);
    }
    if (hook === 'StopFailure') ev.severity = 'major';
    await post(ev);
  } catch {} // the office is closed or the input is broken: Claude carries on
  process.exit(0);
});
