/**
 * DataMaskingEngine
 * Advanced data masking and anonymization for Vault DB.
 * Supports various masking strategies for PII, credit cards, emails, etc.
 */

class DataMaskingEngine {
  constructor(options = {}) {
    this.strategies = {
      email: this.maskEmail.bind(this),
      phone: this.maskPhone.bind(this),
      ssn: this.maskSSN.bind(this),
      creditCard: this.maskCreditCard.bind(this),
      name: this.maskName.bind(this),
      address: this.maskAddress.bind(this),
      custom: this.maskCustom.bind(this)
    };
    this.preserveLength = options.preserveLength !== false;
    this.maskChar = options.maskChar || '*';
  }

  mask(data, type, options = {}) {
    if (typeof data !== 'string') data = String(data);
    const strategy = this.strategies[type] || this.strategies.custom;
    return strategy(data, options);
  }

  maskEmail(email) {
    const [local, domain] = email.split('@');
    if (!domain) return this.maskGeneric(email);
    const maskedLocal = local.length > 2 ? local[0] + this.maskChar.repeat(local.length - 2) + local[local.length - 1] : this.maskChar.repeat(local.length);
    return `${maskedLocal}@${domain}`;
  }

  maskPhone(phone) {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 4) return this.maskChar.repeat(phone.length);
    return this.maskChar.repeat(digits.length - 4) + digits.slice(-4);
  }

  maskSSN(ssn) {
    const digits = ssn.replace(/\D/g, '');
    if (digits.length !== 9) return this.maskGeneric(ssn);
    return `***-**-${digits.slice(-4)}`;
  }

  maskCreditCard(cc) {
    const digits = cc.replace(/\D/g, '');
    if (digits.length < 4) return this.maskGeneric(cc);
    return this.maskChar.repeat(digits.length - 4) + digits.slice(-4);
  }

  maskName(name) {
    const parts = name.split(' ');
    return parts.map(part => part.length > 1 ? part[0] + this.maskChar.repeat(part.length - 1) : this.maskChar).join(' ');
  }

  maskAddress(address) {
    return address.replace(/\d+/g, match => this.maskChar.repeat(match.length));
  }

  maskCustom(data, options = {}) {
    const visibleStart = options.visibleStart || 0;
    const visibleEnd = options.visibleEnd || 0;
    if (data.length <= visibleStart + visibleEnd) return this.maskChar.repeat(data.length);
    return data.slice(0, visibleStart) + this.maskChar.repeat(data.length - visibleStart - visibleEnd) + data.slice(-visibleEnd);
  }

  maskGeneric(data) {
    return this.maskChar.repeat(data.length);
  }

  maskObject(obj, fieldMap) {
    const result = { ...obj };
    for (const [field, type] of Object.entries(fieldMap)) {
      if (result[field] !== undefined) {
        result[field] = this.mask(result[field], type);
      }
    }
    return result;
  }

  maskArray(arr, type) {
    return arr.map(item => this.mask(item, type));
  }

  // Advanced: reversible masking with key (for authorized access)
  reversibleMask(data, key) {
    // Simple XOR-based for demo; use proper crypto in production
    const keyHash = this.hashKey(key);
    let masked = '';
    for (let i = 0; i < data.length; i++) {
      masked += String.fromCharCode(data.charCodeAt(i) ^ keyHash[i % keyHash.length]);
    }
    return Buffer.from(masked).toString('base64');
  }

  reversibleUnmask(masked, key) {
    const keyHash = this.hashKey(key);
    const data = Buffer.from(masked, 'base64').toString();
    let unmasked = '';
    for (let i = 0; i < data.length; i++) {
      unmasked += String.fromCharCode(data.charCodeAt(i) ^ keyHash[i % keyHash.length]);
    }
    return unmasked;
  }

  hashKey(key) {
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
      hash = ((hash << 5) - hash) + key.charCodeAt(i);
      hash |= 0;
    }
    return Array.from({ length: 16 }, (_, i) => (hash + i) % 256);
  }

  // Batch processing
  maskBatch(records, fieldMap) {
    return records.map(record => this.maskObject(record, fieldMap));
  }

  getSupportedTypes() {
    return Object.keys(this.strategies);
  }

  setMaskChar(char) {
    this.maskChar = char;
  }

  validateMasking(original, masked, type) {
    // Basic validation that sensitive parts are masked
    if (type === 'email') {
      return !masked.includes('@') || masked.split('@')[0].includes(this.maskChar);
    }
    return masked.includes(this.maskChar);
  }
}

module.exports = DataMaskingEngine;
