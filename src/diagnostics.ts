/**
 * In-memory diagnostics event log for the daemon dashboard.
 *
 * A bounded ring buffer of bridge events (message forwards, connects,
 * disconnects, rejections). Survives for the daemon's lifetime only —
 * persistent history belongs to agentbridge.log, not here.
 */

export type DiagnosticsEventKind =
  | "claude_to_codex"
  | "codex_to_claude"
  | "system"
  | "connect"
  | "disconnect"
  | "reject"
  | "info";

export interface DiagnosticsEvent {
  seq: number;
  ts: number;
  kind: DiagnosticsEventKind;
  detail: string;
  preview?: string;
  size?: number;
}

const PREVIEW_MAX_CHARS = 200;

export class DiagnosticsLog {
  private events: DiagnosticsEvent[] = [];
  private nextSeq = 1;
  private readonly counters: Record<DiagnosticsEventKind, number> = {
    claude_to_codex: 0,
    codex_to_claude: 0,
    system: 0,
    connect: 0,
    disconnect: 0,
    reject: 0,
    info: 0,
  };

  constructor(private readonly capacity = 500) {}

  add(kind: DiagnosticsEventKind, detail: string, content?: string): DiagnosticsEvent {
    const event: DiagnosticsEvent = {
      seq: this.nextSeq++,
      ts: Date.now(),
      kind,
      detail,
    };
    if (content !== undefined) {
      event.size = content.length;
      event.preview =
        content.length > PREVIEW_MAX_CHARS ? `${content.slice(0, PREVIEW_MAX_CHARS)}…` : content;
    }
    this.events.push(event);
    this.counters[kind]++;
    if (this.events.length > this.capacity) {
      this.events.splice(0, this.events.length - this.capacity);
    }
    return event;
  }

  /** Events with seq strictly greater than sinceSeq (0 = everything retained). */
  list(sinceSeq = 0): DiagnosticsEvent[] {
    if (sinceSeq <= 0) return [...this.events];
    return this.events.filter((e) => e.seq > sinceSeq);
  }

  get lastSeq(): number {
    return this.nextSeq - 1;
  }

  /** Lifetime totals per kind (not limited by ring capacity). */
  totals(): Record<DiagnosticsEventKind, number> {
    return { ...this.counters };
  }
}
