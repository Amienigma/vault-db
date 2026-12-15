/**
 * DataQualityEngine - Comprehensive data quality assessment for Vault DB
 * Detects anomalies, completeness issues, consistency problems, and suggests fixes.
 */
class DataQualityEngine {
  constructor(store) {
    this.store = store;
    this.rules = new Map();
    this.history = [];
  }

  registerRule(name, checker) {
    this.rules.set(name, checker);
  }

  async assessCollection(collectionName) {
    const docs = await this.store.find(collectionName, {});
    const report = {
      collection: collectionName,
      total: docs.length,
      issues: [],
      scores: {},
      timestamp: Date.now()
    };

    // Completeness
    report.scores.completeness = this._checkCompleteness(docs);
    // Uniqueness
    report.scores.uniqueness = this._checkUniqueness(docs);
    // Validity
    report.scores.validity = this._checkValidity(docs);
    // Consistency
    report.scores.consistency = this._checkConsistency(docs);

    for (const [name, checker] of this.rules) {
      const result = await checker(docs);
      if (result.issues?.length) {
        report.issues.push(...result.issues.map(i => ({ rule: name, ...i })));
      }
    }

    this.history.push(report);
    return report;
  }

  _checkCompleteness(docs) {
    if (!docs.length) return 1;
    let missing = 0;
    let totalFields = 0;
    const keys = new Set();
    docs.forEach(d => Object.keys(d).forEach(k => keys.add(k)));
    totalFields = keys.size * docs.length;
    docs.forEach(d => {
      keys.forEach(k => {
        if (d[k] == null || d[k] === '') missing++;
      });
    });
    return 1 - (missing / totalFields);
  }

  _checkUniqueness(docs) {
    const seen = new Map();
    let dups = 0;
    docs.forEach((d, i) => {
      const key = JSON.stringify(d);
      if (seen.has(key)) dups++;
      else seen.set(key, i);
    });
    return 1 - (dups / Math.max(1, docs.length));
  }

  _checkValidity(docs) {
    let invalid = 0;
    docs.forEach(d => {
      Object.values(d).forEach(v => {
        if (typeof v === 'number' && isNaN(v)) invalid++;
        if (typeof v === 'string' && v.includes('<script>')) invalid++;
      });
    });
    return 1 - (invalid / Math.max(1, docs.length * 5));
  }

  _checkConsistency(docs) {
    // Simple type consistency per field
    const typeMap = new Map();
    let mismatches = 0;
    docs.forEach(d => {
      Object.entries(d).forEach(([k, v]) => {
        const t = typeof v;
        if (!typeMap.has(k)) typeMap.set(k, t);
        else if (typeMap.get(k) !== t && v != null) mismatches++;
      });
    });
    return 1 - (mismatches / Math.max(1, docs.length));
  }

  suggestFixes(report) {
    const suggestions = [];
    if (report.scores.completeness < 0.8) {
      suggestions.push('Consider filling missing fields with defaults or ML imputation');
    }
    if (report.scores.uniqueness < 0.95) {
      suggestions.push('Run deduplication pass on high-similarity records');
    }
    report.issues.forEach(issue => {
      suggestions.push(`Fix ${issue.rule}: ${issue.message || 'see details'}`);
    });
    return suggestions;
  }

  getHistory() {
    return this.history.slice(-10);
  }
}

module.exports = { DataQualityEngine };
