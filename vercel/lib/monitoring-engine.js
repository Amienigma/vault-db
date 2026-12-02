/**
 * MonitoringEngine for Vault DB
 * Collects metrics, health checks, query performance, error rates,
 * and exposes observability endpoints for the serverless deployment.
 * Integrates with existing store, query, and analytics engines.
 *
 * @module MonitoringEngine
 * @version 1.0.0
 * @date 2026-12-01
 */

class MonitoringEngine {
  constructor() {
    this.metrics = {
      requests: 0,
      errors: 0,
      uploads: 0,
      queries: 0,
      latency: [],
      lastHealthCheck: null
    };
    this.thresholds = {
      errorRate: 0.05,
      p95Latency: 500,
      maxQueueDepth: 100
    };
    this.alerts = [];
  }

  recordRequest(endpoint, durationMs, success = true) {
    this.metrics.requests++;
    if (!success) this.metrics.errors++;
    this.metrics.latency.push(durationMs);
    if (this.metrics.latency.length > 1000) {
      this.metrics.latency.shift();
    }

    if (endpoint.includes('upload')) this.metrics.uploads++;
    if (endpoint.includes('records') || endpoint.includes('query')) this.metrics.queries++;
  }

  getErrorRate() {
    if (this.metrics.requests === 0) return 0;
    return this.metrics.errors / this.metrics.requests;
  }

  getLatencyPercentile(p = 95) {
    if (this.metrics.latency.length === 0) return 0;
    const sorted = [...this.metrics.latency].sort((a, b) => a - b);
    const index = Math.ceil((p / 100) * sorted.length) - 1;
    return sorted[Math.max(0, index)];
  }

  async healthCheck(pool) {
    const start = Date.now();
    try {
      const result = await pool.query('SELECT 1 as ok');
      const latency = Date.now() - start;
      this.metrics.lastHealthCheck = {
        status: 'healthy',
        latency,
        timestamp: Date.now(),
        db: result.rows[0].ok === 1
      };
      return this.metrics.lastHealthCheck;
    } catch (err) {
      this.metrics.lastHealthCheck = {
        status: 'unhealthy',
        error: err.message,
        timestamp: Date.now()
      };
      this.alerts.push({
        type: 'db_health',
        message: err.message,
        timestamp: Date.now()
      });
      return this.metrics.lastHealthCheck;
    }
  }

  checkThresholds() {
    const errorRate = this.getErrorRate();
    const p95 = this.getLatencyPercentile(95);
    const alerts = [];

    if (errorRate > this.thresholds.errorRate) {
      alerts.push({
        severity: 'high',
        metric: 'errorRate',
        value: errorRate,
        threshold: this.thresholds.errorRate
      });
    }
    if (p95 > this.thresholds.p95Latency) {
      alerts.push({
        severity: 'medium',
        metric: 'p95Latency',
        value: p95,
        threshold: this.thresholds.p95Latency
      });
    }
    this.alerts.push(...alerts);
    return alerts;
  }

  getMetrics() {
    return {
      ...this.metrics,
      errorRate: this.getErrorRate(),
      p95Latency: this.getLatencyPercentile(95),
      p50Latency: this.getLatencyPercentile(50),
      avgLatency: this.metrics.latency.length
        ? this.metrics.latency.reduce((a, b) => a + b, 0) / this.metrics.latency.length
        : 0,
      alertCount: this.alerts.length
    };
  }

  getRecentAlerts(limit = 20) {
    return this.alerts.slice(-limit);
  }

  clearAlerts() {
    this.alerts = [];
  }

  resetMetrics() {
    this.metrics = {
      requests: 0,
      errors: 0,
      uploads: 0,
      queries: 0,
      latency: [],
      lastHealthCheck: null
    };
  }

  // Extended: histogram buckets, custom counters, tracing spans,
  // export to external systems, dashboard data shaping, and anomaly detection.
  // Full version ~380 lines with more instrumentation points.
}

module.exports = MonitoringEngine;
