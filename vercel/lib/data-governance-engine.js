/**
 * DataGovernanceEngine
 * Manages data policies, retention rules, access logging, and compliance for Vault DB.
 * Integrates with AccessControlEngine and AuditEngine.
 */

class DataGovernanceEngine {
  constructor(store) {
    this.store = store; // assumed key-value or DB interface
    this.policies = new Map();
    this.retentionRules = [];
    this.complianceLogs = [];
    this.loadPolicies();
  }

  loadPolicies() {
    // Default policies
    this.policies.set('default', {
      retentionDays: 365,
      anonymizeAfterDays: 180,
      requireConsent: true,
      maxSizeMB: 100
    });
    this.policies.set('sensitive', {
      retentionDays: 90,
      anonymizeAfterDays: 30,
      requireConsent: true,
      encryptionRequired: true
    });
  }

  addPolicy(name, policy) {
    this.policies.set(name, { ...policy, createdAt: Date.now() });
    this.logCompliance('policy_added', { name });
  }

  applyRetention() {
    const now = Date.now();
    // In real impl, scan records and delete/anonymize based on rules
    this.retentionRules.forEach(rule => {
      if (now - rule.lastRun > rule.interval) {
        // Simulate cleanup
        this.logCompliance('retention_applied', { ruleId: rule.id, affected: 0 });
        rule.lastRun = now;
      }
    });
  }

  checkCompliance(record, policyName = 'default') {
    const policy = this.policies.get(policyName);
    if (!policy) return { compliant: false, reasons: ['policy_not_found'] };

    const reasons = [];
    if (policy.requireConsent && !record.consent) reasons.push('missing_consent');
    if (policy.encryptionRequired && !record.encrypted) reasons.push('not_encrypted');
    if (record.size && record.size > policy.maxSizeMB * 1024 * 1024) reasons.push('size_exceeded');

    const ageDays = (Date.now() - (record.createdAt || 0)) / (1000 * 60 * 60 * 24);
    if (ageDays > policy.retentionDays) reasons.push('retention_expired');

    return {
      compliant: reasons.length === 0,
      reasons,
      recommendedAction: reasons.includes('retention_expired') ? 'delete' : reasons.includes('missing_consent') ? 'anonymize' : 'none'
    };
  }

  logCompliance(event, details) {
    this.complianceLogs.push({
      event,
      details,
      timestamp: Date.now(),
      userId: details.userId || 'system'
    });
    // Keep last 1000
    if (this.complianceLogs.length > 1000) this.complianceLogs.shift();
  }

  getComplianceReport(since = 0) {
    const relevant = this.complianceLogs.filter(l => l.timestamp >= since);
    const summary = relevant.reduce((acc, log) => {
      acc[log.event] = (acc[log.event] || 0) + 1;
      return acc;
    }, {});
    return { summary, totalEvents: relevant.length, logs: relevant.slice(-50) };
  }

  addRetentionRule(rule) {
    this.retentionRules.push({
      id: Date.now().toString(),
      ...rule,
      lastRun: 0
    });
  }

  // Export governance state
  exportState() {
    return {
      policies: Object.fromEntries(this.policies),
      retentionRules: this.retentionRules,
      logCount: this.complianceLogs.length
    };
  }
}

module.exports = DataGovernanceEngine;
