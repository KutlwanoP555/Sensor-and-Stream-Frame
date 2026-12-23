export type NetMode = 'LAN' | 'WAN';
export type StreamMode = 'live' | 'memory';
export type SocketChunk =
  | string
  | Uint8Array
  | { toString: (encoding?: string) => string };

export interface TelemetryPacket {
  ts: number;
  light_lm: number;
  audio_db?: number;
  audio?: number;
  vib_mm?: number;
  vib_mms?: number;
  vibrate?: number;
  net_mode?: NetMode;
}

export type ControlCommand =
  | { cmd: 'SET_MODE'; mode: NetMode }
  | { cmd: 'STREAM'; mode: StreamMode }
  | { cmd: 'SET_TIME'; ts: number }
  | { cmd: 'requestList' };

export function encodeCommand(command: ControlCommand): string {
  return JSON.stringify(command) + '\n';
}

function decodeUtf8(bytes: number[], pending: number[]): string {
  const input = pending.concat(bytes);
  pending.length = 0;
  let decoded = '';

  for (let i = 0; i < input.length; ) {
    const first = input[i];
    if (first < 0x80) {
      decoded += String.fromCharCode(first);
      i += 1;
      continue;
    }

    let length = 0;
    let codePoint = 0;
    if (first >= 0xc2 && first <= 0xdf) {
      length = 2;
      codePoint = first & 0x1f;
    } else if (first >= 0xe0 && first <= 0xef) {
      length = 3;
      codePoint = first & 0x0f;
    } else if (first >= 0xf0 && first <= 0xf4) {
      length = 4;
      codePoint = first & 0x07;
    } else {
      decoded += '\uFFFD';
      i += 1;
      continue;
    }

    if (i + length > input.length) {
      pending.push(...input.slice(i));
      break;
    }

    let valid = true;
    for (let offset = 1; offset < length; offset += 1) {
      const next = input[i + offset];
      if ((next & 0xc0) !== 0x80) {
        valid = false;
        break;
      }
      if (
        offset === 1 &&
        ((first === 0xe0 && next < 0xa0) ||
          (first === 0xed && next > 0x9f) ||
          (first === 0xf0 && next < 0x90) ||
          (first === 0xf4 && next > 0x8f))
      ) {
        valid = false;
        break;
      }
      codePoint = (codePoint << 6) | (next & 0x3f);
    }

    if (!valid) {
      decoded += '\uFFFD';
      i += 1;
      continue;
    }

    if (codePoint <= 0xffff) {
      decoded += String.fromCharCode(codePoint);
    } else {
      const adjusted = codePoint - 0x10000;
      decoded += String.fromCharCode(
        0xd800 + (adjusted >> 10),
        0xdc00 + (adjusted & 0x3ff),
      );
    }
    i += length;
  }

  return decoded;
}

export function createLineParser(onLine: (line: string) => void) {
  let buffer = '';
  const pendingBytes: number[] = [];

  return {
    push(chunk: SocketChunk) {
      if (typeof chunk === 'string') {
        if (pendingBytes.length > 0) {
          buffer += '\uFFFD';
          pendingBytes.length = 0;
        }
        buffer += chunk;
      } else if (chunk instanceof Uint8Array) {
        buffer += decodeUtf8(Array.from(chunk), pendingBytes);
      } else {
        buffer += chunk.toString('utf8');
      }

      while (buffer.includes('\n')) {
        const idx = buffer.indexOf('\n');
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        if (line.length > 0) {
          onLine(line);
        }
      }
    },
    reset() {
      buffer = '';
      pendingBytes.length = 0;
    },
  };
}
