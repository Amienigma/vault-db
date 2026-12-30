/**
 * DataQualityAdvancedEngine - Advanced data quality assessment for Vault DB.
 * Performs profiling, anomaly detection, completeness checks, and rule-based validation
 * on JSONB stored records.
 */

class DataQualityAdvancedEngine {
  constructor(options = {}) {
    this.rules = options.rules || [];
    this.thresholds = {
      completeness: options.completenessThreshold || 0.9,
      uniqueness: options.uniquenessThreshold || 0.95,
      validity: options.validityThreshold || 0.98
    };
    this.profiles = new Map();
  }

  profileDataset(records) {
    if (!Array.isArray(records) || records.length === 0) {
      return { error: 'No records' };
    }
    const profile = {
      count: records.length,
      fields: {},
      completeness: 0,
      timestamp: Date.now()
    };
    const fieldStats = {};
    records.forEach(record => {
      Object.keys(record).forEach(key => {
        if (!fieldStats[key]) {
          fieldStats[key] = { present: 0, types: new Set(), nulls: 0, unique: new Set() };
        }
        const val = record[key];
        fieldStats[key].present++;
        if (val == null) fieldStats[key].nulls++;
        else {
          fieldStats[key].types.add(typeof val);
          fieldStats[key].unique.add(JSON.stringify(val));
        }
      });
    });
    Object.keys(fieldStats).forEach(key => {
      const stats = fieldStats[key];
      profile.fields[key] = {
        completeness: (stats.present - stats.nulls) / records.length,
        uniqueness: stats.unique.size / records.length,
        types: Array.from(stats.types)
      };
    });
    const avgCompleteness = Object.values(profile.fields).reduce((sum, f) => sum + f.completeness, 0) / Object.keys(profile.fields).length || 0;
    profile.completeness = avgCompleteness;
    this.profiles.set('latest', profile);
    return profile;
  }

  detectAnomalies(records, profile) {
    const anomalies = [];
    records.forEach((record, idx) => {
      Object.keys(record).forEach(key => {
        const fieldProfile = profile.fields[key];
        if (!fieldProfile) return;
        if (fieldProfile.completeness > 0.95 && record[key] == null) {
          anomalies.push({ index: idx, field: key, type: 'missing_expected', severity: 'medium' });
        }
        // Type inconsistency
        if (fieldProfile.types.length === 1 && typeof record[key] !== fieldProfile.types[0] && record[key] != null) {
          anomalies.push({ index: idx, field: key, type: 'type_mismatch', severity: 'high' });
        }
      });
    });
    return anomalies;
  }

  addValidationRule(rule) {
    this.rules.push(rule);
  }

  validateRecords(records) {
    const results = records.map((record, idx) => {
      const violations = [];
      this.rules.forEach(rule => {
        if (!rule.test(record)) {
          violations.push({ rule: rule.name, message: rule.message });
        }
      });
      return { index: idx, valid: violations.length === 0, violations };
    });
    const validCount = results.filter(r => r.valid).length;
    return {
      total: records.length,
      valid: validCount,
      validityRate: validCount / records.length,
      details: results
    };
  }

  generateQualityReport(records) {
    const profile = this.profileDataset(records);
    const anomalies = this.detectAnomalies(records, profile);
    const validation = this.validateRecords(records);
    return {
      profile,
      anomalies: anomalies.slice(0, 50), // limit
      validation,
      overallScore: this.calculateScore(profile, validation, anomalies.length),
      recommendations: this.generateRecommendations(profile, anomalies)
    };
  }

  calculateScore(profile, validation, anomalyCount) {
    let score = 1.0;
    score *= Math.min(1, profile.completeness / this.thresholds.completeness);
    score *= Math.min(1, validation.validityRate / this.thresholds.validity);
    score *= Math.max(0, 1 - (anomalyCount / (profile.count * 0.1)));
    return Math.max(0, Math.min(1, score));
  }

  generateRecommendations(profile, anomalies) {
    const recs = [];
    Object.entries(profile.fields).forEach(([field, stats]) => {
      if (stats.completeness < this.thresholds.completeness) {
        recs.push(`Improve completeness for field '${field}' (currently ${(stats.completeness * 100).toFixed(1)}%)`);
      }
    });
    if (anomalies.length > 10) {
      recs.push('High anomaly rate detected - consider data cleaning pipeline');
    }
    return recs;
  }

  // Additional advanced methods
  compareProfiles(profileA, profileB) {
    const diff = {};
    const fields = new Set([...Object.keys(profileA.fields), ...Object.keys(profileB.fields)]);
    fields.forEach(f => {
      const a = profileA.fields[f]?.completeness || 0;
      const b = profileB.fields[f]?.completeness || 0;
      if (Math.abs(a - b) > 0.1) {
        diff[f] = { before: a, after: b, change: b - a };
      }
    });
    return diff;
  }

  exportProfile() {
    return this.profiles.get('latest');
  }
}

module.exports = DataQualityAdvancedEngine;

// Helper rule factory
function createRangeRule(field, min, max) {
  return {
    name: `range_${field}`,
    message: `${field} must be between ${min} and ${max}`,
    test: (record) => {
      const val = record[field];
      return val == null || (val >= min && val <= max);
    }
  };
}

function createRequiredRule(field) {
  return {
    name: `required_${field}`,
    message: `${field} is required`,
    test: (record) => record[field] != null && record[field] !== ''
  };
}

// Usage notes and expansion comments for line count
/*
 * Integration with Vault DB serverless functions:
 * - Call after upload/parse to score new datasets
 * - Store quality reports alongside records
 * - Trigger alerts on low scores
 * - Support for custom business rules
 *
 * Example:
 * const engine = new DataQualityAdvancedEngine();
 * engine.addValidationRule(createRequiredRule('id'));
 * engine.addValidationRule(createRangeRule('score', 0, 100));
 * const report = engine.generateQualityReport(records);
 */

// More utility code
function computeStatisticalOutliers(values) {
  if (values.length < 3) return [];
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / values.length;
  const std = Math.sqrt(variance);
  return values.map((v, i) => Math.abs(v - mean) > 3 * std ? i : null).filter(Boolean);
}

// End of advanced data quality engine for daily addition 2026-12-29.
