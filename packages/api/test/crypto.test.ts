/**
 * What is stored for a member's Garmin password and Withings tokens: a copy
 * of the database (a backup, a leaked volume) must not hand them over, and a
 * value someone edited in it must not decrypt to something else.
 */
import { expect, test } from "bun:test";

const KEY = "3f9a1c0e7b2d4f6a8c1e3b5d7f9a2c4e6b8d0f1a3c5e7b9d2f4a6c8e0b1d3f5a";
Object.assign(Bun.env, {
	ORIGIN: "https://tillia.test",
	TILLIA_ADMIN_EMAIL: "owner@example.com",
	TILLIA_ADMIN_PASSWORD: "a-long-owner-password",
	DB_FILE_NAME: ":memory:",
	ENCRYPTION_KEY: KEY,
});
const { encrypt, decrypt } = await import("../src/utils/crypto.ts");

test("a stored value shows nothing of the password, even decoded", () => {
	const stored = encrypt("hunter2-garmin");
	expect(stored).not.toContain("hunter2");
	for (const part of stored.split(":").slice(1))
		expect(Buffer.from(part, "base64").toString()).not.toContain("hunter2");
	expect(decrypt(stored)).toBe("hunter2-garmin");
});

// v1:<iv>:<tag>:<ciphertext>, so a later scheme can sit beside this one.
test("versioned, with a fresh 12-byte IV and a 16-byte tag", () => {
	const [version, iv, tag, ciphertext] = encrypt("pw").split(":");
	expect(version).toBe("v1");
	expect(Buffer.from(iv ?? "", "base64")).toHaveLength(12);
	expect(Buffer.from(tag ?? "", "base64")).toHaveLength(16);
	expect(Buffer.from(ciphertext ?? "", "base64")).toHaveLength(2);
});

// Without a fresh IV, equal passwords get equal values: one member's known
// password would give away every other member's that matched it.
test("the same password twice is stored two different ways", () => {
	expect(encrypt("same")).not.toBe(encrypt("same"));
});

test("a value edited in the database is refused, not decrypted to garbage", () => {
	const [v, iv, tag, ciphertext] = encrypt("ada@example.com").split(":");
	const flipped = Buffer.from(ciphertext ?? "", "base64");
	flipped[0] = (flipped[0] ?? 0) ^ 1;
	expect(() =>
		decrypt([v, iv, tag, flipped.toString("base64")].join(":")),
	).toThrow();
	// Another value's tag doesn't vouch for this one.
	const [, , otherTag] = encrypt("ada@example.com").split(":");
	expect(() => decrypt([v, iv, otherTag, ciphertext].join(":"))).toThrow();
});

// Nothing writes any form but v1 any more (older databases aren't
// supported): anything else is refused, never read as something it isn't.
test("a value that isn't v1 is refused", () => {
	expect(() => decrypt(Buffer.from("old-password").toString("base64"))).toThrow(
		"v1",
	);
	expect(() => decrypt("plain-refresh-token")).toThrow("v1");
});
