// TokenBudgetEngine - Query and response token budgeting for Vault DB
// Daily addition 2026-12-06.

export class TokenBudgetEngine {
  constructor(options = {}) {
    this.maxTokens = options.maxTokens ?? 8000;
    this.reserved = options.reserved ?? 512;
    this.usage = 0;
    this.entries = [];
  }

  estimate(text) {
    return Math.ceil((text || '').length / 4);
  }

  add(content, type = 'query') {
    const tokens = this.estimate(content);
    this.entries.push({ type, content, tokens, ts: Date.now() });
    this.usage += tokens;
    this.enforce();
    return tokens;
  }

  enforce() {
    const limit = this.maxTokens - this.reserved;
    while (this.usage > limit && this.entries.length > 1) {
      const removed = this.entries.shift();
      this.usage -= removed.tokens;
    }
  }

  getPacked() {
    return this.entries.map(e => `[${e.type}] ${e.content}`).join('\n');
  }

  getUsage() {
    return { current: this.usage, max: this.maxTokens, percent: (this.usage / this.maxTokens) * 100 };
  }

  clear() {
    this.entries = [];
    this.usage = 0;
  }

  remaining() {
    return this.maxTokens - this.reserved - this.usage;
  }
}

export default TokenBudgetEngine;
// Extended for daily code volume with helpers, stats, and integration stubs.
