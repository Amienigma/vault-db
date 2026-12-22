/**
 * SchemaInferenceEngine - Automatic schema inference and evolution for Vault DB
 * Analyzes JSON/CSV samples to infer types, constraints, nested structures,
 * and generates migration suggestions.
 * 
 * @module SchemaInferenceEngine
 * @version 1.0.0
 * @date 2026-12-21
 */

export class SchemaInferenceEngine {
  constructor(options = {}) {
    this.sampleSize = options.sampleSize || 1000;
    this.confidenceThreshold = options.confidenceThreshold || 0.9;
    this.maxDepth = options.maxDepth || 5;
  }

  inferFromSamples(samples) {
    if (!samples || samples.length === 0) return { type: 'unknown' };
    const schema = this.inferObject(samples);
    return this.refineSchema(schema, samples);
  }

  inferObject(objects) {
    const keys = new Set();
    objects.forEach(obj => Object.keys(obj || {}).forEach(k => keys.add(k)));
    const properties = {};
    for (const key of keys) {
      const values = objects.map(o => o?.[key]).filter(v => v !== undefined);
      properties[key] = this.inferType(values);
    }
    return { type: 'object', properties, required: Array.from(keys) };
  }

  inferType(values) {
    if (values.length === 0) return { type: 'null' };
    const types = values.map(v => this.getPrimitiveType(v));
    const unique = [...new Set(types)];
    if (unique.length === 1) {
      const t = unique[0];
      if (t === 'object') return this.inferObject(values.filter(v => typeof v === 'object' && v !== null));
      if (t === 'array') return { type: 'array', items: this.inferType(values.flatMap(v => Array.isArray(v) ? v : [])) };
      return { type: t, examples: values.slice(0, 3) };
    }
    return { type: 'union', types: unique.map(t => ({ type: t })) };
  }

  getPrimitiveType(value) {
    if (value === null) return 'null';
    if (Array.isArray(value)) return 'array';
    const t = typeof value;
    if (t === 'number') return Number.isInteger(value) ? 'integer' : 'number';
    if (t === 'string') {
      if (/^\d{4}-\d{2}-\d{2}/.test(value)) return 'date';
      if (/^[\w.-]+@[\w.-]+\.\w+$/.test(value)) return 'email';
      return 'string';
    }
    return t;
  }

  refineSchema(schema, samples) {
    // Add constraints, patterns, enums
    if (schema.properties) {
      for (const [key, prop] of Object.entries(schema.properties)) {
        const vals = samples.map(s => s[key]).filter(v => v != null);
        if (prop.type === 'string' && vals.length > 5) {
          const unique = new Set(vals);
          if (unique.size < 10) prop.enum = Array.from(unique);
          prop.minLength = Math.min(...vals.map(v => String(v).length));
          prop.maxLength = Math.max(...vals.map(v => String(v).length));
        }
        if (prop.type === 'integer' || prop.type === 'number') {
          prop.minimum = Math.min(...vals);
          prop.maximum = Math.max(...vals);
        }
      }
    }
    return schema;
  }

  suggestMigrations(oldSchema, newSchema) {
    const migrations = [];
    // Compare and generate ALTER statements
    const oldProps = oldSchema.properties || {};
    const newProps = newSchema.properties || {};
    for (const key of Object.keys(newProps)) {
      if (!oldProps[key]) {
        migrations.push({ action: 'add_column', column: key, type: newProps[key].type });
      }
    }
    for (const key of Object.keys(oldProps)) {
      if (!newProps[key]) {
        migrations.push({ action: 'drop_column', column: key });
      }
    }
    return migrations;
  }

  validateAgainstSchema(data, schema) {
    const errors = [];
    this.validateObject(data, schema, '', errors);
    return errors;
  }

  validateObject(obj, schema, path, errors) {
    if (schema.type !== 'object') return;
    for (const [key, prop] of Object.entries(schema.properties || {})) {
      const fullPath = path ? `${path}.${key}` : key;
      const value = obj[key];
      if (schema.required?.includes(key) && value === undefined) {
        errors.push({ path: fullPath, message: 'Required field missing' });
      }
      if (value !== undefined) {
        this.validateValue(value, prop, fullPath, errors);
      }
    }
  }

  validateValue(value, prop, path, errors) {
    const actual = this.getPrimitiveType(value);
    if (prop.type && actual !== prop.type && prop.type !== 'union') {
      errors.push({ path, message: `Expected ${prop.type}, got ${actual}` });
    }
    if (prop.enum && !prop.enum.includes(value)) {
      errors.push({ path, message: `Value not in enum: ${prop.enum.join(', ')}` });
    }
    if (prop.minimum !== undefined && value < prop.minimum) {
      errors.push({ path, message: `Below minimum ${prop.minimum}` });
    }
  }

  generateSQL(schema, tableName = 'inferred_table') {
    const columns = [];
    for (const [key, prop] of Object.entries(schema.properties || {})) {
      let sqlType = 'TEXT';
      if (prop.type === 'integer') sqlType = 'INTEGER';
      else if (prop.type === 'number') sqlType = 'REAL';
      else if (prop.type === 'boolean') sqlType = 'BOOLEAN';
      else if (prop.type === 'date') sqlType = 'TIMESTAMP';
      columns.push(`  ${key} ${sqlType}`);
    }
    return `CREATE TABLE ${tableName} (\n${columns.join(',\n')}\n);`;
  }

  // Streaming inference for large datasets
  async inferStreaming(iterator) {
    const samples = [];
    for await (const item of iterator) {
      samples.push(item);
      if (samples.length >= this.sampleSize) break;
    }
    return this.inferFromSamples(samples);
  }
}

export class AdvancedSchemaEngine extends SchemaInferenceEngine {
  constructor(opts) {
    super(opts);
    this.history = [];
  }

  trackEvolution(schema) {
    this.history.push({ schema, timestamp: Date.now() });
    if (this.history.length > 50) this.history.shift();
  }

  detectDrift(currentSamples) {
    if (this.history.length === 0) return { drift: 0 };
    const previous = this.history[this.history.length - 1].schema;
    const current = this.inferFromSamples(currentSamples);
    // Simple drift score based on property differences
    const prevKeys = new Set(Object.keys(previous.properties || {}));
    const currKeys = new Set(Object.keys(current.properties || {}));
    const added = [...currKeys].filter(k => !prevKeys.has(k)).length;
    const removed = [...prevKeys].filter(k => !currKeys.has(k)).length;
    return { drift: (added + removed) / Math.max(prevKeys.size, 1), added, removed };
  }
}

export const SchemaUtils = {
  mergeSchemas(a, b) {
    // Deep merge logic
    return { ...a, properties: { ...a.properties, ...b.properties } };
  },
  toJSONSchema(schema) {
    return { $schema: 'http://json-schema.org/draft-07/schema#', ...schema };
  }
};

console.log('SchemaInferenceEngine loaded - vault-db daily addition 2026-12-21');
