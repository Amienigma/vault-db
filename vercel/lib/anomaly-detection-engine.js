/**
 * AnomalyDetectionEngine - Detects outliers and anomalies in vault-db datasets.
 * Supports statistical, isolation forest-like, and rule-based detection.
 */
class AnomalyDetectionEngine {
  constructor(options = {}) {
    this.threshold = options.threshold || 3.0; // z-score threshold
    this.methods = ['zscore', 'iqr', 'isolation'];
    this.currentMethod = options.method || 'zscore';
    this.history = [];
  }

  detect(data, field) {
    if (!Array.isArray(data) || data.length === 0) return [];
    const values = data.map(item => Number(item[field])).filter(v => !isNaN(v));
    if (values.length === 0) return [];

    switch (this.currentMethod) {
      case 'zscore':
        return this.zScoreDetect(values, data, field);
      case 'iqr':
        return this.iqrDetect(values, data, field);
      case 'isolation':
        return this.isolationDetect(values, data, field);
      default:
        return this.zScoreDetect(values, data, field);
    }
  }

  zScoreDetect(values, originalData, field) {
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const variance = values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length;
    const std = Math.sqrt(variance);
    const anomalies = [];

    values.forEach((val, index) => {
      const z = std === 0 ? 0 : Math.abs((val - mean) / std);
      if (z > this.threshold) {
        anomalies.push({
          index,
          value: val,
          score: z,
          field,
          data: originalData[index]
        });
      }
    });
    return anomalies;
  }

  iqrDetect(values, originalData, field) {
    const sorted = [...values].sort((a, b) => a - b);
    const q1 = sorted[Math.floor(sorted.length * 0.25)];
    const q3 = sorted[Math.floor(sorted.length * 0.75)];
    const iqr = q3 - q1;
    const lower = q1 - 1.5 * iqr;
    const upper = q3 + 1.5 * iqr;
    const anomalies = [];

    values.forEach((val, index) => {
      if (val < lower || val > upper) {
        anomalies.push({
          index,
          value: val,
          score: Math.max(Math.abs(val - lower), Math.abs(val - upper)) / iqr,
          field,
          data: originalData[index]
        });
      }
    });
    return anomalies;
  }

  isolationDetect(values, originalData, field) {
    // Simplified isolation forest approximation
    const anomalies = [];
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    values.forEach((val, index) => {
      const isolationScore = Math.abs(val - mean) / (Math.max(...values) - Math.min(...values) || 1);
      if (isolationScore > 0.8) {
        anomalies.push({
          index,
          value: val,
          score: isolationScore,
          field,
          data: originalData[index]
        });
      }
    });
    return anomalies;
  }

  setMethod(method) {
    if (this.methods.includes(method)) {
      this.currentMethod = method;
    }
  }

  setThreshold(threshold) {
    this.threshold = threshold;
  }

  analyzeTrends(data, field, windowSize = 10) {
    const anomalies = this.detect(data, field);
    const recent = anomalies.filter(a => a.index >= data.length - windowSize);
    return {
      totalAnomalies: anomalies.length,
      recentAnomalies: recent.length,
      trend: recent.length > windowSize * 0.3 ? 'increasing' : 'stable'
    };
  }

  getReport(anomalies) {
    return {
      count: anomalies.length,
      highSeverity: anomalies.filter(a => a.score > this.threshold * 1.5).length,
      fields: [...new Set(anomalies.map(a => a.field))],
      timestamp: new Date().toISOString()
    };
  }

  logAnomaly(anomaly) {
    this.history.push({
      ...anomaly,
      detectedAt: Date.now()
    });
    if (this.history.length > 500) this.history.shift();
  }

  getHistory(limit = 50) {
    return this.history.slice(-limit);
  }

  clearHistory() {
    this.history = [];
  }

  // Multi-field detection
  detectMultiple(data, fields) {
    const results = {};
    fields.forEach(field => {
      results[field] = this.detect(data, field);
    });
    return results;
  }

  // Rule-based additional checks
  addCustomRule(ruleFn) {
    this.customRules = this.customRules || [];
    this.customRules.push(ruleFn);
  }

  applyCustomRules(data) {
    const customAnomalies = [];
    (this.customRules || []).forEach(rule => {
      const found = rule(data);
      if (found) customAnomalies.push(...found);
    });
    return customAnomalies;
  }
}

module.exports = AnomalyDetectionEngine;
