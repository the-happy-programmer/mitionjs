/**
 * Compares two secrets (API keys, webhook signatures) in constant time.
 * Web Crypto has no `timingSafeEqual`, so both are HMACed with a random
 * one-time key and the equal-length digests are compared without stopping
 * early: timing reveals nothing about where the inputs differ.
 */
export async function safeEqual(a: string, b: string): Promise<boolean> {
  const key = await crypto.subtle.generateKey({ name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const encoder = new TextEncoder();
  const [left, right] = await Promise.all(
    [a, b].map(async (value) => new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value)))),
  );
  if (left === undefined || right === undefined) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index++) difference |= (left[index] ?? 0) ^ (right[index] ?? 0);
  return difference === 0;
}
