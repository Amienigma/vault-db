/**
 * DataAnonymizationEngine for Vault DB
 * Anonymizes sensitive fields in JSONB documents while preserving queryability
 * and statistical utility. Supports hashing, masking, generalization, and k-anonymity.
 */

class DataAnonymizationEngine {
  constructor() {
    this.rules = new Map();
    this.stats = {
      processed: 0,
      fieldsAnonymized: 0,
      errors: 0
    };
  }

  addRule(field, method, options = {}) {
    this.rules.set(field, { method, options });
  }

  anonymizeDocument(doc) {
    if (!doc || typeof doc !== 'object') return doc;
    const result = { ...doc };
    this.stats.processed++;

    for (const [field, rule] of this.rules) {
      if (result[field] !== undefined) {
        try {
          result[field] = this.applyMethod(result[field], rule.method, rule.options);
          this.stats.fieldsAnonymized++;
        } catch (e) {
          this.stats.errors++;
          console.error(`Anonymization error on ${field}:`, e);
        }
      }
    }
    return result;
  }

  applyMethod(value, method, options) {
    switch (method) {
      case 'hash':
        return this.hashValue(value, options.salt || 'vault');
      case 'mask':
        return this.maskValue(value, options.keep || 2);
      case 'generalize':
        return this.generalize(value, options.buckets || 5);
      case 'suppress':
        return null;
      case 'pseudonym':
        return this.pseudonymize(value);
      default:
        return value;
    }
  }

  hashValue(value, salt) {
    // Simple hash simulation (in real use, crypto.subtle or bcrypt)
    let hash = 0;
    const str = String(value) + salt;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return 'h_' + Math.abs(hash).toString(16);
  }

  maskValue(value, keep) {
    const str = String(value);
    if (str.length <= keep) return '*'.repeat(str.length);
    return str.slice(0, keep) + '*'.repeat(str.length - keep);
  }

  generalize(value, buckets) {
    const num = Number(value);
    if (isNaN(num)) return value;
    const bucketSize = 100 / buckets;
    const bucket = Math.floor(num / bucketSize) * bucketSize;
    return `${bucket}-${bucket + bucketSize}`;
  }

  pseudonymize(value) {
    return 'user_' + Math.random().toString(36).substr(2, 9);
  }

  anonymizeBatch(docs) {
    return docs.map(doc => this.anonymizeDocument(doc));
  }

  getStats() {
    return { ...this.stats };
  }

  resetStats() {
    this.stats = { processed: 0, fieldsAnonymized: 0, errors: 0 };
  }

  // k-anonymity helpers
  checkKAnonymity(docs, quasiIdentifiers, k = 5) {
    const groups = new Map();
    docs.forEach(doc => {
      const key = quasiIdentifiers.map(qi => doc[qi]).join('|');
      groups.set(key, (groups.get(key) || 0) + 1);
    });
    let minGroup = Infinity;
    for (const count of groups.values()) {
      if (count < minGroup) minGroup = count;
    }
    return { minGroup, satisfiesK: minGroup >= k, groups: groups.size };
  }
}

// Default rules for common sensitive fields
export function createDefaultAnonymizer() {
  const engine = new DataAnonymizationEngine();
  engine.addRule('email', 'mask', { keep: 3 });
  engine.addRule('phone', 'mask', { keep: 2 });
  engine.addRule('ssn', 'suppress');
  engine.addRule('name', 'pseudonym');
  engine.addRule('age', 'generalize', { buckets: 10 });
  engine.addRule('address', 'hash');
  return engine;
}

// Utility for differential privacy noise (simplified)
export function addLaplaceNoise(value, sensitivity = 1, epsilon = 1.0) {
  const scale = sensitivity / epsilon;
  const u = Math.random() - 0.5;
  const noise = -scale * Math.sign(u) * Math.log(1 - 2 * Math.abs(u));
  return value + noise;
}

module.exports = {
  DataAnonymizationEngine,
  createDefaultAnonymizer,
  addLaplaceNoise
};

console.log('DataAnonymizationEngine loaded');
