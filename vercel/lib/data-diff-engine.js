/**
 * DataDiffEngine - Compare and track changes between data snapshots in Vault DB
 * Supports deep object diff, schema-aware comparison, and change logging.
 * 
 * @module DataDiffEngine
 * @version 1.0.0
 * @date 2026-12-20
 */

export class DataDiffEngine {
  constructor(options = {}) {
    this.ignoreKeys = options.ignoreKeys || ['_id', 'createdAt', 'updatedAt'];
    this.maxDepth = options.maxDepth || 10;
    this.changeLog = [];
  }

  diff(oldObj, newObj, path = '') {
    const changes = [];
    if (this.isPrimitive(oldObj) || this.isPrimitive(newObj)) {
      if (oldObj !== newObj) {
        changes.push({ path, type: 'modified', old: oldObj, new: newObj });
      }
      return changes;
    }

    const allKeys = new Set([...Object.keys(oldObj || {}), ...Object.keys(newObj || {})]);
    for (const key of allKeys) {
      if (this.ignoreKeys.includes(key)) continue;
      const currentPath = path ? `${path}.${key}` : key;
      const oldVal = oldObj?.[key];
      const newVal = newObj?.[key];

      if (!(key in (oldObj || {}))) {
        changes.push({ path: currentPath, type: 'added', new: newVal });
      } else if (!(key in (newObj || {}))) {
        changes.push({ path: currentPath, type: 'removed', old: oldVal });
      } else if (this.isObject(oldVal) && this.isObject(newVal)) {
        if (this.getDepth(currentPath) < this.maxDepth) {
          changes.push(...this.diff(oldVal, newVal, currentPath));
        }
      } else if (oldVal !== newVal) {
        changes.push({ path: currentPath, type: 'modified', old: oldVal, new: newVal });
      }
    }
    return changes;
  }

  applyDiff(obj, changes) {
    const result = JSON.parse(JSON.stringify(obj));
    for (const change of changes) {
      const parts = change.path.split('.');
      let current = result;
      for (let i = 0; i < parts.length - 1; i++) {
        if (!current[parts[i]]) current[parts[i]] = {};
        current = current[parts[i]];
      }
      const last = parts[parts.length - 1];
      if (change.type === 'removed') {
        delete current[last];
      } else {
        current[last] = change.new;
      }
    }
    return result;
  }

  logChange(entityId, changes, user = 'system') {
    this.changeLog.push({
      id: crypto.randomUUID?.() || Date.now().toString(),
      entityId,
      timestamp: new Date().toISOString(),
      user,
      changes,
      summary: this.summarizeChanges(changes)
    });
    if (this.changeLog.length > 10000) this.changeLog.shift();
  }

  summarizeChanges(changes) {
    const added = changes.filter(c => c.type === 'added').length;
    const removed = changes.filter(c => c.type === 'removed').length;
    const modified = changes.filter(c => c.type === 'modified').length;
    return `${added} added, ${removed} removed, ${modified} modified`;
  }

  getHistory(entityId) {
    return this.changeLog.filter(log => log.entityId === entityId);
  }

  isObject(val) {
    return val && typeof val === 'object' && !Array.isArray(val);
  }

  isPrimitive(val) {
    return val === null || val === undefined || typeof val !== 'object';
  }

  getDepth(path) {
    return path.split('.').length;
  }

  // Batch comparison for collections
  diffCollection(oldCollection, newCollection, idKey = 'id') {
    const results = [];
    const oldMap = new Map(oldCollection.map(item => [item[idKey], item]));
    const newMap = new Map(newCollection.map(item => [item[idKey], item]));

    for (const [id, newItem] of newMap) {
      const oldItem = oldMap.get(id);
      if (!oldItem) {
        results.push({ id, type: 'added', item: newItem });
      } else {
        const changes = this.diff(oldItem, newItem);
        if (changes.length) results.push({ id, type: 'modified', changes });
      }
    }

    for (const [id, oldItem] of oldMap) {
      if (!newMap.has(id)) results.push({ id, type: 'removed', item: oldItem });
    }
    return results;
  }

  exportLog() {
    return JSON.stringify(this.changeLog, null, 2);
  }

  clearLog() {
    this.changeLog = [];
  }
}

export const dataDiff = new DataDiffEngine();

export default DataDiffEngine;

// Advanced features
DataDiffEngine.prototype.createSnapshot = function(data, label) {
  return {
    label,
    timestamp: new Date().toISOString(),
    data: JSON.parse(JSON.stringify(data)),
    hash: this.hashData(data)
  };
};

DataDiffEngine.prototype.hashData = function(data) {
  const str = JSON.stringify(data);
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return hash.toString(16);
};

DataDiffEngine.prototype.compareSnapshots = function(snap1, snap2) {
  return this.diff(snap1.data, snap2.data);
};

DataDiffEngine.prototype.filterChangesByPath = function(changes, pathPrefix) {
  return changes.filter(c => c.path.startsWith(pathPrefix));
};

DataDiffEngine.prototype.getChangeStats = function() {
  const stats = { added: 0, removed: 0, modified: 0, total: this.changeLog.length };
  for (const log of this.changeLog) {
    for (const c of log.changes || []) {
      stats[c.type] = (stats[c.type] || 0) + 1;
    }
  }
  return stats;
};

// Schema validation integration
DataDiffEngine.prototype.validateAgainstSchema = function(data, schema) {
  const errors = [];
  // Simple schema check
  for (const [key, rule] of Object.entries(schema)) {
    if (rule.required && data[key] === undefined) {
      errors.push({ field: key, error: 'required' });
    }
    if (rule.type && typeof data[key] !== rule.type) {
      errors.push({ field: key, error: `expected ${rule.type}` });
    }
  }
  return errors;
};

console.log('DataDiffEngine loaded for Vault DB - 2026-12-20');
