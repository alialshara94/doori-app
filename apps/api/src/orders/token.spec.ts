import { generateToken, isValidToken, TOKEN_ALPHABET, TOKEN_LENGTH } from './token.js';

describe('generateToken', () => {
  it('returns a token of the default length using only the safe alphabet', () => {
    const token = generateToken();
    expect(token).toHaveLength(TOKEN_LENGTH);
    expect(TOKEN_LENGTH).toBeGreaterThanOrEqual(10);
    for (const ch of token) expect(TOKEN_ALPHABET).toContain(ch);
    expect(isValidToken(token)).toBe(true);
  });

  it('refuses tokens shorter than 10 characters', () => {
    expect(() => generateToken(9)).toThrow();
  });

  it('does not repeat across many generations', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 10_000; i++) seen.add(generateToken());
    expect(seen.size).toBe(10_000);
  });

  it('is not sequential or numeric', () => {
    const a = generateToken();
    const b = generateToken();
    expect(a).not.toEqual(b);
    expect(/^\d+$/.test(a)).toBe(false);
  });
});

describe('isValidToken', () => {
  it('rejects bad input', () => {
    expect(isValidToken('short')).toBe(false);
    expect(isValidToken('has space 12345')).toBe(false);
    expect(isValidToken('0O1lI0O1lI0O')).toBe(false);
    expect(isValidToken(42)).toBe(false);
  });
});
