export type PasswordPolicy = {
  minLength?: number;
  maxLength?: number;
  requireLower?: boolean;
  requireUpper?: boolean;
  requireDigit?: boolean;
  requireSymbol?: boolean;
};
const LOWER = 'abcdefghijklmnopqrstuvwxyz',
  UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  DIGITS = '0123456789',
  SYMBOLS = '!@#$%^&*()-_=+[]{}:;,.?';
export function passwordChecks(value: string, policy: PasswordPolicy = {}) {
  const length = [...value].length,
    min = policy.minLength ?? 12,
    max = policy.maxLength ?? Infinity;
  return {
    length: length >= min && length <= max,
    lower: !policy.requireLower || /[a-z]/.test(value),
    upper: !policy.requireUpper || /[A-Z]/.test(value),
    digit: !policy.requireDigit || /[0-9]/.test(value),
    symbol:
      !policy.requireSymbol || [...value].some((c) => SYMBOLS.includes(c)),
  };
}
/** Generate with rejection sampling, not Math.random or modulo-biased bytes. The injected RNG is for deterministic tests. */
export function generatePassword(
  length: number,
  policy: PasswordPolicy = {},
  random: (bytes: Uint8Array) => void = (bytes) => {
    crypto.getRandomValues(bytes);
  },
) {
  const min = policy.minLength ?? 12,
    max = policy.maxLength ?? Infinity;
  if (
    !Number.isSafeInteger(length) ||
    length < min ||
    length > max ||
    length < 1 ||
    length > 4096
  )
    throw new Error('Invalid password length');
  const required = [
    policy.requireLower ? LOWER : '',
    policy.requireUpper ? UPPER : '',
    policy.requireDigit ? DIGITS : '',
    policy.requireSymbol ? SYMBOLS : '',
  ].filter(Boolean);
  if (length < required.length)
    throw new Error('Password policy cannot be satisfied');
  const alphabet = LOWER + UPPER + DIGITS + SYMBOLS,
    buffer = new Uint8Array(128);
  let offset = buffer.length;
  function uniform(bound: number) {
    const limit = Math.floor(256 / bound) * bound;
    for (let attempt = 0; attempt < 4096; attempt++) {
      if (offset === buffer.length) {
        random(buffer);
        offset = 0;
      }
      const byte = buffer[offset++]!;
      if (byte < limit) return byte % bound;
    }
    throw new Error('Random source did not yield an acceptable byte');
  }
  // Every candidate is sampled uniformly from the full alphabet; reject candidates that fail policy.
  // An attempt bound prevents an invalid or broken random source from hanging the UI.
  for (let attempt = 0; attempt < 1024; attempt++) {
    let value = '';
    for (let i = 0; i < length; i++)
      value += alphabet[uniform(alphabet.length)]!;
    if (Object.values(passwordChecks(value, policy)).every(Boolean))
      return value;
  }
  throw new Error('Unable to generate a password satisfying the policy');
}
export function normalizeOtp(value: string, length: number) {
  if (!Number.isSafeInteger(length) || length < 1)
    throw new Error('Invalid OTP length');
  return value
    .replace(/[۰-۹٠-٩]/g, (c) =>
      String(c.charCodeAt(0) - (c.charCodeAt(0) >= 0x6f0 ? 0x6f0 : 0x660)),
    )
    .replace(/\D/g, '')
    .slice(0, length);
}

/** Parse a serialized policy without accepting arbitrary keys or non-integer bounds. */
export function decodePasswordPolicy(raw: unknown): PasswordPolicy {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    throw new Error('Invalid password policy');
  const input = raw as Record<string, unknown>,
    policy: PasswordPolicy = {};
  for (const key of ['minLength', 'maxLength'] as const) {
    const value = input[key];
    if (value !== undefined) {
      if (
        typeof value !== 'number' ||
        !Number.isSafeInteger(value) ||
        value < 1
      )
        throw new Error('Invalid password length');
      policy[key] = value;
    }
  }
  for (const key of [
    'requireLower',
    'requireUpper',
    'requireDigit',
    'requireSymbol',
  ] as const) {
    const value = input[key];
    if (value !== undefined) {
      if (typeof value !== 'boolean') throw new Error('Invalid password flag');
      policy[key] = value;
    }
  }
  if ((policy.minLength ?? 12) > (policy.maxLength ?? Infinity))
    throw new Error('Reversed password length bounds');
  return policy;
}
