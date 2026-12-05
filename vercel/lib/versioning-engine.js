/**
 * VersioningEngine - Data versioning, snapshots, and rollback for Vault DB
 * Tracks changes to records, maintains history, and supports point-in-time recovery.
 */

class VersioningEngine {
  constructor(store) {
    this.store = store;
    this.versions = new Map(); // recordId -> array of versions
    this.maxVersionsPerRecord = 50;
  }

  /**
   * Create a new version of a record
   */
  createVersion(recordId, data, metadata = {}) {
    if (!this.versions.has(recordId)) {
      this.versions.set(recordId, []);
    }

    const versions = this.versions.get(recordId);
    const version = {
      id: this._generateVersionId(),
      timestamp: Date.now(),
      data: JSON.parse(JSON.stringify(data)), // deep copy
      metadata: {
        ...metadata,
        previousVersion: versions.length > 0 ? versions[versions.length - 1].id : null
      },
      hash: this._computeHash(data)
    };

    versions.push(version);

    // Trim old versions
    if (versions.length > this.maxVersionsPerRecord) {
      versions.shift();
    }

    return version;
  }

  /**
   * Get all versions for a record
   */
  getVersions(recordId) {
    return this.versions.get(recordId) || [];
  }

  /**
   * Get a specific version
   */
  getVersion(recordId, versionId) {
    const versions = this.getVersions(recordId);
    return versions.find(v => v.id === versionId) || null;
  }

  /**
   * Rollback a record to a previous version
   */
  async rollback(recordId, versionId) {
    const version = this.getVersion(recordId, versionId);
    if (!version) {
      throw new Error(`Version ${versionId} not found for record ${recordId}`);
    }

    // Create a new version marking the rollback
    const rollbackVersion = this.createVersion(recordId, version.data, {
      type: 'rollback',
      rolledBackFrom: versionId,
      rolledBackAt: Date.now()
    });

    // Update the store
    if (this.store && typeof this.store.update === 'function') {
      await this.store.update(recordId, version.data);
    }

    return rollbackVersion;
  }

  /**
   * Compare two versions
   */
  diff(recordId, versionId1, versionId2) {
    const v1 = this.getVersion(recordId, versionId1);
    const v2 = this.getVersion(recordId, versionId2);
    if (!v1 || !v2) return null;

    return this._deepDiff(v1.data, v2.data);
  }

  /**
   * Get version history summary
   */
  getHistory(recordId, limit = 10) {
    const versions = this.getVersions(recordId);
    return versions.slice(-limit).map(v => ({
      id: v.id,
      timestamp: v.timestamp,
      type: v.metadata.type || 'update',
      hash: v.hash
    }));
  }

  /**
   * Prune old versions beyond retention period
   */
  prune(recordId, olderThanMs = 30 * 24 * 60 * 60 * 1000) {
    const versions = this.getVersions(recordId);
    const cutoff = Date.now() - olderThanMs;
    const kept = versions.filter(v => v.timestamp >= cutoff || v.metadata.type === 'snapshot');
    this.versions.set(recordId, kept);
    return versions.length - kept.length;
  }

  /**
   * Create a named snapshot
   */
  createSnapshot(recordId, name, data) {
    return this.createVersion(recordId, data, {
      type: 'snapshot',
      name,
      permanent: true
    });
  }

  /**
   * List all snapshots for a record
   */
  listSnapshots(recordId) {
    return this.getVersions(recordId).filter(v => v.metadata.type === 'snapshot');
  }

  _generateVersionId() {
    return `v_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  _computeHash(data) {
    // Simple hash for demo; in production use crypto
    const str = JSON.stringify(data);
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return hash.toString(16);
  }

  _deepDiff(obj1, obj2, path = '') {
    const diffs = [];
    const allKeys = new Set([...Object.keys(obj1 || {}), ...Object.keys(obj2 || {})]);

    for (const key of allKeys) {
      const fullPath = path ? `${path}.${key}` : key;
      const val1 = obj1?.[key];
      const val2 = obj2?.[key];

      if (typeof val1 === 'object' && typeof val2 === 'object' && val1 && val2) {
        diffs.push(...this._deepDiff(val1, val2, fullPath));
      } else if (val1 !== val2) {
        diffs.push({
          path: fullPath,
          old: val1,
          new: val2
        });
      }
    }
    return diffs;
  }

  /**
   * Get statistics about versioning
   */
  getStats() {
    let totalVersions = 0;
    let totalRecords = this.versions.size;
    for (const versions of this.versions.values()) {
      totalVersions += versions.length;
    }
    return {
      totalRecords,
      totalVersions,
      averageVersionsPerRecord: totalRecords > 0 ? totalVersions / totalRecords : 0
    };
  }

  /**
   * Clear all version history (use with caution)
   */
  clearAll() {
    this.versions.clear();
  }
}

module.exports = VersioningEngine;
