// SPDX-FileCopyrightText: 2026 HiSch
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * 32-bit FNV-1a hash over the UTF-16 code units of a string, as 8 hex digits.
 * Own implementation of the FNV-1a algorithm by Glenn Fowler, Landon Curt Noll
 * and Kiem-Phong Vo, http://www.isthe.com/chongo/tech/comp/fnv/ – public domain.
 * Listed in THIRD_PARTY_NOTICES.md. Detects accidental damage, not tampering.
 */
export function checksum(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}
