import { MixWord, MixIndex, MixJ, Sign, FieldSpec, MixByte } from './types';

export const BYTE_MAX = 64; // 6-bit byte: values 0-63
export const MEMORY_SIZE = 4000;

export function zeroWord(): MixWord {
  return { sign: '+', bytes: [0, 0, 0, 0, 0] };
}

export function zeroIndex(): MixIndex {
  return { sign: '+', bytes: [0, 0] };
}

export function zeroJ(): MixJ {
  return { bytes: [0, 0] };
}

export function cloneByte(b: MixByte): MixByte {
  return b & 0x3f;
}

export function cloneWord(w: MixWord): MixWord {
  return { sign: w.sign, bytes: [...w.bytes] as MixWord['bytes'] };
}

export function cloneIndex(r: MixIndex): MixIndex {
  return { sign: r.sign, bytes: [...r.bytes] as MixIndex['bytes'] };
}

// Convert a MixWord to a signed integer
export function wordToInt(w: MixWord): number {
  const mag = w.bytes[0] * 64 ** 4 +
              w.bytes[1] * 64 ** 3 +
              w.bytes[2] * 64 ** 2 +
              w.bytes[3] * 64 +
              w.bytes[4];
  return w.sign === '-' ? -mag : mag;
}

// Convert a MixIndex to a signed integer
export function indexToInt(r: MixIndex): number {
  const mag = r.bytes[0] * 64 + r.bytes[1];
  return r.sign === '-' ? -mag : mag;
}

// Convert a MixJ to an integer (always non-negative)
export function jToInt(j: MixJ): number {
  return j.bytes[0] * 64 + j.bytes[1];
}

// Convert a signed integer to a MixWord
// If value is 0, sign is preserved from existing word (or defaults to '+')
export function intToWord(n: number): MixWord {
  const sign: Sign = n < 0 ? '-' : '+';
  let mag = Math.abs(n);
  const bytes: [MixByte, MixByte, MixByte, MixByte, MixByte] = [0, 0, 0, 0, 0];
  for (let i = 4; i >= 0; i--) {
    bytes[i] = mag % 64;
    mag = Math.floor(mag / 64);
  }
  return { sign, bytes };
}

// Convert a signed integer to a MixIndex
export function intToIndex(n: number): MixIndex {
  const sign: Sign = n < 0 ? '-' : '+';
  const mag = Math.abs(n);
  return { sign, bytes: [Math.floor(mag / 64) & 0x3f, mag % 64] };
}

// Convert an integer to MixJ (no sign)
export function intToJ(n: number): MixJ {
  const mag = Math.abs(n);
  return { bytes: [Math.floor(mag / 64) & 0x3f, mag % 64] };
}

export function fieldSpecFromByte(f: MixByte): FieldSpec {
  return { L: Math.floor(f / 8), R: f % 8 };
}

export function fieldSpecToByte(spec: FieldSpec): MixByte {
  return spec.L * 8 + spec.R;
}

// Extract a field from a word. Field 0 is sign, fields 1-5 are bytes.
// Returns the value as a word with + sign unless sign byte included.
export function getField(w: MixWord, spec: FieldSpec): MixWord {
  const result: MixWord = { sign: '+', bytes: [0, 0, 0, 0, 0] };
  let { L, R } = spec;

  // Collect the relevant bytes/sign into an array
  const parts: (Sign | MixByte)[] = [];
  for (let i = L; i <= R; i++) {
    if (i === 0) {
      parts.push(w.sign);
    } else {
      parts.push(w.bytes[i - 1]);
    }
  }

  // Place them right-aligned in the result word
  let ri = 5;
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    if (typeof p === 'string') {
      result.sign = p as Sign;
    } else {
      result.bytes[ri - 1] = p as MixByte;
      ri--;
    }
  }

  return result;
}

// Store a word's field into a target word
export function setField(target: MixWord, value: MixWord, spec: FieldSpec): MixWord {
  const result = cloneWord(target);
  const { L, R } = spec;
  const count = R - L + 1;

  // Collect bytes from value right-aligned
  const valueParts: (Sign | MixByte)[] = [];
  let hasSign = L === 0;

  for (let i = L; i <= R; i++) {
    if (i === 0) {
      valueParts.push(value.sign);
    } else {
      valueParts.push(0 as MixByte);
    }
  }

  // Fill bytes from value, right-aligned
  let vi = 4; // index into value.bytes (0-indexed from right)
  for (let i = R; i >= L; i--) {
    if (i === 0) {
      result.sign = value.sign;
    } else {
      result.bytes[i - 1] = value.bytes[vi];
      vi--;
    }
  }

  return result;
}

// Apply field spec when loading: extracts bytes and places right-aligned
export function loadField(w: MixWord, spec: FieldSpec): MixWord {
  return getField(w, spec);
}

// Decode instruction word
export function decodeInstruction(w: MixWord) {
  const addressMag = w.bytes[0] * 64 + w.bytes[1];
  const address = w.sign === '-' ? -addressMag : addressMag;
  return {
    sign: w.sign,
    address,
    index: w.bytes[2],
    field: w.bytes[3],
    opcode: w.bytes[4],
  };
}

// Encode instruction fields into a word
export function encodeInstruction(
  address: number,
  index: MixByte,
  field: MixByte,
  opcode: MixByte,
): MixWord {
  const sign: Sign = address < 0 ? '-' : '+';
  const mag = Math.abs(address);
  return {
    sign,
    bytes: [
      Math.floor(mag / 64) & 0x3f,
      mag % 64,
      index & 0x3f,
      field & 0x3f,
      opcode & 0x3f,
    ],
  };
}

// Format a word as a string for display
export function wordToString(w: MixWord): string {
  const sign = w.sign === '-' ? '-' : '+';
  return `${sign} ${w.bytes.map(b => b.toString().padStart(2, '0')).join(' ')}`;
}

export function wordToDecimalString(w: MixWord): string {
  return wordToInt(w).toString();
}

// MIX character code table (Knuth's TAOCP Vol.1)
export const MIX_CHARS =
  ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,;:?*/+\'-()';

export function charToMixByte(c: string): MixByte {
  const idx = MIX_CHARS.indexOf(c.toUpperCase());
  return idx < 0 ? 0 : idx;
}

export function mixByteToChar(b: MixByte): string {
  return MIX_CHARS[b] ?? ' ';
}

export function alfToWord(s: string): MixWord {
  const padded = s.padEnd(5, ' ').slice(0, 5);
  return {
    sign: '+',
    bytes: [
      charToMixByte(padded[0]),
      charToMixByte(padded[1]),
      charToMixByte(padded[2]),
      charToMixByte(padded[3]),
      charToMixByte(padded[4]),
    ],
  };
}

export function wordToAlf(w: MixWord): string {
  return w.bytes.map(mixByteToChar).join('');
}
