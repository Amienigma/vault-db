/**
 * PartitionEngine for Vault DB
 * Handles data partitioning, sharding logic, and query routing.
 * 2026-12-02 daily code addition.
 */

class PartitionEngine {
  constructor() {
    this.partitions = new Map();
    this.shardCount = 4;
    this.hashFn = this.defaultHash;
  }

  defaultHash(key) {
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
      hash = ((hash << 5) - hash) + key.charCodeAt(i);
      hash |= 0;
    }
    return Math.abs(hash) % this.shardCount;
  }

  getPartition(key) {
    const shard = this.hashFn(String(key));
    if (!this.partitions.has(shard)) {
      this.partitions.set(shard, []);
    }
    return this.partitions.get(shard);
  }

  insert(key, data) {
    const part = this.getPartition(key);
    part.push({ key, data, ts: Date.now() });
  }

  query(key) {
    const part = this.getPartition(key);
    return part.filter(item => item.key === key);
  }

  setShardCount(count) {
    this.shardCount = Math.max(1, count);
  }

  getStats() {
    const stats = {};
    for (const [shard, data] of this.partitions) {
      stats[shard] = data.length;
    }
    return stats;
  }

  rebalance() {
    console.log('Rebalancing partitions');
    // Stub for rebalance logic
  }

  clear() {
    this.partitions.clear();
  }

  export() {
    return Object.fromEntries(this.partitions);
  }
}

module.exports = { PartitionEngine };
