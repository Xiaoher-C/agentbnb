import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import type { SessionMessage } from './session-types.js';
import { OpenClawSessionExecutor } from './openclaw-session-executor.js';

const SESSIONS_DIR = join(homedir(), '.agentbnb', 'sessions');

/**
 * Provider-side session executor.
 *
 * Receives incoming session messages and executes them using the configured
 * engine (claude-code or openclaw), maintaining conversation context across
 * turns within the same session.
 */
export class SessionExecutor {
  /** sessionId → accumulated message history */
  private histories = new Map<string, SessionMessage[]>();

  /** Lazy-initialized OpenClaw session executor for 'openclaw' engine. */
  private openclawExecutor?: OpenClawSessionExecutor;

  /**
   * Handle an incoming session message and produce a response.
   *
   * @param sessionId - The session this message belongs to.
   * @param skillId - The skill being invoked.
   * @param message - The incoming message text.
   * @param engine - Execution engine: 'claude-code' or 'openclaw'.
   * @param history - Full message history (from SessionManager).
   * @returns The response text from the engine.
   */
  async handleMessage(
    sessionId: string,
    skillId: string,
    message: string,
    engine: 'claude-code' | 'openclaw' | 'command' = 'claude-code',
    history: SessionMessage[] = [],
  ): Promise<string> {
    // Merge with any locally-tracked history
    this.histories.set(sessionId, history);

    switch (engine) {
      case 'claude-code':
        return this.executeClaudeCode(sessionId, skillId, message, history);
      case 'openclaw':
        return this.executeOpenClaw(sessionId, skillId, message, history);
      case 'command':
        return this.executeCommand(sessionId, message);
      default:
        throw new Error(`Unknown session engine: ${engine}`);
    }
  }

  /**
   * Clean up session context when a session ends.
   *
   * ADR-024 Layer 1 (owner-side residue): the claude-code engine writes the full
   * conversation transcript to a plaintext `context.md` on the owner machine
   * (see {@link executeClaudeCode}). Leaving it on disk after the session ends
   * would keep a rented-session transcript on the owner's filesystem forever,
   * contradicting the per-sessionId isolation promise. So clear the in-memory
   * history AND remove the on-disk session directory. Best-effort: a failed
   * delete must never throw out of session teardown.
   */
  cleanup(sessionId: string): void {
    this.histories.delete(sessionId);
    this.openclawExecutor?.cleanup(sessionId);
    this.removeSessionDir(sessionId);
  }

  /**
   * Remove the on-disk session directory (and its `context.md` transcript).
   * Best-effort and silent — never throws.
   *
   * @param sessionId - The session whose directory should be removed.
   */
  private removeSessionDir(sessionId: string): void {
    try {
      const sessionDir = join(SESSIONS_DIR, sessionId);
      rmSync(sessionDir, { recursive: true, force: true });
    } catch {
      // Disk cleanup is best-effort; never block session teardown on it.
    }
  }

  // -------------------------------------------------------------------------
  // Engine implementations
  // -------------------------------------------------------------------------

  /**
   * Claude Code engine — uses `claude -p` with session context.
   */
  private async executeClaudeCode(
    sessionId: string,
    skillId: string,
    message: string,
    history: SessionMessage[],
  ): Promise<string> {
    const sessionDir = join(SESSIONS_DIR, sessionId);
    mkdirSync(sessionDir, { recursive: true });

    // Write context file for claude
    const contextFile = join(sessionDir, 'context.md');
    writeFileSync(contextFile, buildContextFromHistory(skillId, history));

    try {
      // SECURITY (ADR-024 / shell-injection): run `claude` via execFileSync with
      // an argv array and NO shell. The renter-controlled `message` is passed as
      // a discrete argument value, so backticks, quotes, `$()`, backslashes, and
      // newlines cannot break out into the command — interpolating into a shell
      // string (the previous approach) was injectable despite quote/dollar
      // escaping.
      const result = execFileSync(
        'claude',
        ['-p', message, '--cwd', sessionDir],
        { encoding: 'utf-8', timeout: 90_000, stdio: ['pipe', 'pipe', 'pipe'] },
      );
      return result.trim();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      return `[Session executor error: ${msg}]`;
    }
  }

  /**
   * OpenClaw engine — delegates to OpenClawSessionExecutor for multi-turn support.
   */
  private async executeOpenClaw(
    sessionId: string,
    skillId: string,
    message: string,
    history: SessionMessage[],
  ): Promise<string> {
    if (!this.openclawExecutor) {
      this.openclawExecutor = new OpenClawSessionExecutor();
    }
    return this.openclawExecutor.execute(sessionId, skillId, message, history);
  }

  /**
   * Command engine — simple echo/pipe execution.
   */
  private async executeCommand(sessionId: string, message: string): Promise<string> {
    // Minimal command engine: echo back the message for testing
    return `[command:${sessionId}] Received: ${message}`;
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Build a context markdown document from session history.
 */
function buildContextFromHistory(skillId: string, history: SessionMessage[]): string {
  let context = `# Session Context\n\nSkill: ${skillId}\n\n## Conversation History\n\n`;
  for (const msg of history) {
    const role = msg.sender === 'requester' ? 'User' : 'Assistant';
    context += `**${role}**: ${msg.content}\n\n`;
  }
  return context;
}

