/**
 * Data Enrichment Engine for Vault DB
 * Augments stored records with derived fields, external lookups, and quality annotations.
 */

class DataEnrichmentEngine {
  constructor(dbClient) {
    this.db = dbClient;
    this.enrichers = new Map();
    this.registerDefaults();
  }

  registerDefaults() {
    this.enrichers.set('timestamp', (row) => ({ ...row, enrichedAt: new Date().toISOString() }));
    this.enrichers.set('hash', (row) => ({ ...row, contentHash: this.simpleHash(JSON.stringify(row)) }));
  }

  simpleHash(str) {
    let h = 0;
    for (let i = 0; i < str.length; i++) h = (h << 5) - h + str.charCodeAt(i);
    return (h >>> 0).toString(16);
  }

  async enrichRecord(record, rules = ['timestamp', 'hash']) {
    let enriched = { ...record };
    for (const rule of rules) {
      const fn = this.enrichers.get(rule);
      if (fn) enriched = await fn(enriched);
    }
    return enriched;
  }

  async enrichBatch(records, rules) {
    return Promise.all(records.map(r => this.enrichRecord(r, rules)));
  }

  addCustomEnricher(name, fn) {
    this.enrichers.set(name, fn);
  }

  getAvailableEnrichers() {
    return Array.from(this.enrichers.keys());
  }

  // Additional methods
  async applyExternalLookup(record, keyField, lookupFn) {
    const value = record[keyField];
    if (value && lookupFn) {
      const extra = await lookupFn(value);
      return { ...record, ...extra };
    }
    return record;
  }

  validateEnriched(enriched) {
    return enriched.enrichedAt && enriched.contentHash;
  }

  exportStats(records) {
    return { count: records.length, avgFields: records.reduce((s, r) => s + Object.keys(r).length, 0) / records.length };
  }
}

module.exports = DataEnrichmentEngine;
