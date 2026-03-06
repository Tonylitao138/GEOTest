import { describe, it, expect } from 'vitest';
import { chunkText } from './embedding';

describe('chunkText', () => {
  it('should return single chunk for short text', () => {
    const result = chunkText('Hello world', 1000, 200);
    expect(result).toHaveLength(1);
    expect(result[0]).toBe('Hello world');
  });

  it('should split long text into overlapping chunks', () => {
    const text = 'A'.repeat(2500);
    const result = chunkText(text, 1000, 200);
    expect(result.length).toBeGreaterThan(1);
    for (const chunk of result) {
      expect(chunk.length).toBeLessThanOrEqual(1000);
    }
  });

  it('should have overlapping content between chunks', () => {
    const text = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.repeat(100);
    const chunks = chunkText(text, 500, 100);
    expect(chunks.length).toBeGreaterThan(1);
    const overlap = chunks[0].slice(-100);
    expect(chunks[1].startsWith(overlap)).toBe(true);
  });

  it('should handle empty text', () => {
    const result = chunkText('', 1000, 200);
    expect(result).toHaveLength(1);
    expect(result[0]).toBe('');
  });
});
