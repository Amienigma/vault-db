/**
 * CompressionEngine for Vault DB
 * Handles data compression for JSONB records, backups, and exports.
 * Supports gzip simulation, dictionary compression, and selective field compression.
 */
class CompressionEngine {
  constructor(options = {}) {
    this.algorithm = options.algorithm || 'gzip';
    this.level = options.level || 6;
    this.dictionary = options.dictionary || new Map();
    this.stats = { compressed: 0, original: 0, ratio: 0 };
  }

  compress(data) {
    if (typeof data === 'object') data = JSON.stringify(data);
    const originalSize = data.length;
    let compressed = this.applyCompression(data);
    const compressedSize = compressed.length;
    this.updateStats(originalSize, compressedSize);
    return { compressed, originalSize, compressedSize, ratio: compressedSize / originalSize };
  }

  decompress(compressed) {
    return this.applyDecompression(compressed);
  }

  applyCompression(str) {
    // Simulated compression: RLE + dictionary substitution
    let result = '';
    let i = 0;
    while (i < str.length) {
      let count = 1;
      while (i + count < str.length && str[i] === str[i + count] && count < 255) count++;
      if (count > 3) {
        result += `\x1F${String.fromCharCode(count)}${str[i]}`;
        i += count;
      } else {
        result += str[i];
        i++;
      }
    }
    // Dictionary pass
    for (const [key, val] of this.dictionary) {
      result = result.replace(new RegExp(key, 'g'), val);
    }
    return result;
  }

  applyDecompression(compressed) {
    let result = compressed;
    for (const [key, val] of this.dictionary) {
      result = result.replace(new RegExp(val, 'g'), key);
    }
    // Reverse RLE simulation
    return result.replace(/\x1F([\s\S])([\s\S])/g, (_, count, char) => char.repeat(count.charCodeAt(0)));
  }

  updateStats(orig, comp) {
    this.stats.original += orig;
    this.stats.compressed += comp;
    this.stats.ratio = this.stats.compressed / (this.stats.original || 1);
  }

  getStats() {
    return { ...this.stats, savings: this.stats.original - this.stats.compressed };
  }

  addDictionaryEntry(key, value) {
    this.dictionary.set(key, value);
  }

  compressRecords(records) {
    return records.map(r => this.compress(r));
  }

  setLevel(level) {
    this.level = Math.max(1, Math.min(9, level));
  }

  // Additional methods
  estimateCompressionRatio(sample) {
    const result = this.compress(sample);
    return result.ratio;
  }

  compressSelective(data, fields) {
    if (typeof data !== 'object') return this.compress(data);
    const compressed = { ...data };
    for (const field of fields) {
      if (compressed[field]) {
        const c = this.compress(compressed[field]);
        compressed[field] = c.compressed;
      }
    }
    return compressed;
  }

  getDictionarySize() {
    return this.dictionary.size;
  }

  clearDictionary() {
    this.dictionary.clear();
  }

  // Batch and advanced
  async compressAsync(data) {
    return new Promise(resolve => setTimeout(() => resolve(this.compress(data)), 0));
  }

  benchmark(sampleSize = 1000) {
    const sample = 'a'.repeat(sampleSize);
    const start = Date.now();
    this.compress(sample);
    return { time: Date.now() - start, size: sampleSize };
  }

  // More to expand the engine
  supportFormats() {
    return ['gzip', 'deflate', 'custom-rle', 'dictionary'];
  }

  setAlgorithm(algo) {
    if (this.supportFormats().includes(algo)) this.algorithm = algo;
  }

  exportStats() {
    return JSON.stringify(this.getStats());
  }

  resetStats() {
    this.stats = { compressed: 0, original: 0, ratio: 0 };
  }

  // Integration helpers
  compressForStorage(record) {
    const result = this.compress(record);
    return { data: result.compressed, meta: { originalSize: result.originalSize, ratio: result.ratio } };
  }

  decompressFromStorage(stored) {
    return this.decompress(stored.data);
  }
}

module.exports = CompressionEngine;
