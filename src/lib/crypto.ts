/**
 * Utilitas UUID, Device ID, dan hashing kata sandi lokal (PBKDF2 WebCrypto).
 */

export function generateUUID(): string {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const DEVICE_KEY = 'depotflow_device_id';

export function getOrCreateDeviceId(): string {
  if (typeof localStorage === 'undefined') {
    return 'vitest-device';
  }
  let existing = localStorage.getItem(DEVICE_KEY);
  if (!existing) {
    existing = generateUUID();
    localStorage.setItem(DEVICE_KEY, existing);
  }
  return existing;
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPasswordLocal(password: string, existingSalt?: string): Promise<{ hash: string; salt: string }> {
  const saltBytes = existingSalt
    ? new Uint8Array((existingSalt.match(/.{1,2}/g) || []).map((b) => Number.parseInt(b, 16)))
    : globalThis.crypto.getRandomValues(new Uint8Array(16));
  const salt = existingSalt || bytesToHex(saltBytes);

  const enc = new TextEncoder();
  const keyMaterial = await globalThis.crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derivedBits = await globalThis.crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return { hash: bytesToHex(new Uint8Array(derivedBits)), salt };
}

export async function verifyPasswordLocal(password: string, expectedHash: string, salt: string): Promise<boolean> {
  const { hash } = await hashPasswordLocal(password, salt);
  return hash === expectedHash;
}
