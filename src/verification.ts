import type { VerificationState } from "./types";

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomText(length: number, alphabet: string): string {
  const values = new Uint32Array(length);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(values);
  } else {
    for (let index = 0; index < length; index += 1) {
      values[index] = Math.floor(Math.random() * 0xffffffff);
    }
  }
  return Array.from(values, (value) => alphabet[value % alphabet.length]).join("");
}

export function createVerification(enabled = true): VerificationState {
  return {
    enabled,
    code: randomText(14, CODE_CHARS),
  };
}

export function regenerateVerification(
  previous: VerificationState,
): VerificationState {
  return { ...createVerification(previous.enabled), enabled: previous.enabled };
}
