import { describe, it, expect, beforeAll } from 'vitest';
import { encrypt, decrypt } from './crypto';

beforeAll(() => {
  process.env.ENCRYPTION_KEY = 'test-encryption-key-at-least-32chars!';
});

describe('crypto', () => {
  it('should encrypt and decrypt a string correctly', () => {
    const original = 'sk-abc123def456';
    const encrypted = encrypt(original);
    expect(encrypted).not.toBe(original);
    expect(decrypt(encrypted)).toBe(original);
  });

  it('should produce different ciphertexts for same plaintext (random IV)', () => {
    const original = 'test-api-key';
    const e1 = encrypt(original);
    const e2 = encrypt(original);
    expect(e1).not.toBe(e2);
    expect(decrypt(e1)).toBe(original);
    expect(decrypt(e2)).toBe(original);
  });

  it('should handle empty string', () => {
    const encrypted = encrypt('');
    expect(decrypt(encrypted)).toBe('');
  });

  it('should handle Chinese characters', () => {
    const original = '测试密钥123';
    const encrypted = encrypt(original);
    expect(decrypt(encrypted)).toBe(original);
  });
});
