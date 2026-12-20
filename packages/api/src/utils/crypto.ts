import {
	createCipheriv,
	createDecipheriv,
	hkdfSync,
	randomBytes,
} from "node:crypto";
import { encryptionKey } from "../config";

/**
 * Stored credentials (Garmin email and password, Withings tokens) as
 * `v1:<iv>:<tag>:<ciphertext>`, each part base64: AES-256-GCM under a key
 * derived from ENCRYPTION_KEY, a fresh 12-byte IV per value. GCM's tag means
 * a value edited in the database fails to decrypt instead of opening to
 * something else.
 */
const V1 = "v1";

// ENCRYPTION_KEY also signs Withings' OAuth state: the cipher gets a key of
// its own, derived from it, rather than the same bytes for two jobs.
const key = Buffer.from(
	hkdfSync(
		"sha256",
		Buffer.from(encryptionKey, "hex"),
		Buffer.alloc(0),
		"tillia stored credentials v1",
		32,
	),
);

export function encrypt(text: string): string {
	const iv = randomBytes(12);
	const cipher = createCipheriv("aes-256-gcm", key, iv);
	const ciphertext = Buffer.concat([
		cipher.update(text, "utf8"),
		cipher.final(),
	]);
	return [V1, iv, cipher.getAuthTag(), ciphertext]
		.map((part) => (typeof part === "string" ? part : part.toString("base64")))
		.join(":");
}

export function decrypt(value: string): string {
	if (!value.startsWith(`${V1}:`))
		throw new Error(
			"Not a v1 encrypted value: values stored in any older form are not supported",
		);
	const [, iv, tag, ciphertext] = value.split(":");
	if (iv === undefined || tag === undefined || ciphertext === undefined)
		throw new Error("Malformed encrypted value");
	const decipher = createDecipheriv(
		"aes-256-gcm",
		key,
		Buffer.from(iv, "base64"),
	);
	decipher.setAuthTag(Buffer.from(tag, "base64"));
	return Buffer.concat([
		decipher.update(Buffer.from(ciphertext, "base64")),
		decipher.final(),
	]).toString("utf8");
}
