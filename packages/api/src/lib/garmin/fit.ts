/**
 * A minimal reader for Garmin FIT files: every data message as its global
 * message number and its single-valued numeric fields, in file order. Enough
 * for the sleep and monitoring files of Garmin's account export; strings,
 * arrays and developer fields are skipped, not decoded.
 */

/** FIT time counts seconds from 1989-12-31T00:00:00Z. */
export const FIT_EPOCH_S = 631_065_600;

export type FitMessage = {
	global: number;
	fields: Record<number, number>;
	/** Unix seconds: the message's own field 253, or its compressed header's. */
	timestamp?: number | undefined;
};

type Definition = {
	global: number;
	littleEndian: boolean;
	fields: { num: number; size: number; baseType: number }[];
	devSize: number;
};

const TIMESTAMP = 253;

function readNumber(
	view: DataView,
	at: number,
	size: number,
	baseType: number,
	le: boolean,
): number | undefined {
	// Base type numbers (low 5 bits) with the value that means "no value".
	switch (baseType & 0x1f) {
		case 0: // enum
		case 2: // uint8
		case 13: // byte
			if (size !== 1) return;
			return view.getUint8(at) === 0xff ? undefined : view.getUint8(at);
		case 10: // uint8z
			if (size !== 1) return;
			return view.getUint8(at) || undefined;
		case 1: {
			if (size !== 1) return;
			const v = view.getInt8(at);
			return v === 0x7f ? undefined : v;
		}
		case 3: {
			if (size !== 2) return;
			const v = view.getInt16(at, le);
			return v === 0x7fff ? undefined : v;
		}
		case 4: {
			if (size !== 2) return;
			const v = view.getUint16(at, le);
			return v === 0xffff ? undefined : v;
		}
		case 11: {
			if (size !== 2) return;
			return view.getUint16(at, le) || undefined;
		}
		case 5: {
			if (size !== 4) return;
			const v = view.getInt32(at, le);
			return v === 0x7fffffff ? undefined : v;
		}
		case 6: {
			if (size !== 4) return;
			const v = view.getUint32(at, le);
			return v === 0xffffffff ? undefined : v;
		}
		case 12: {
			if (size !== 4) return;
			return view.getUint32(at, le) || undefined;
		}
		default:
			return;
	}
}

export function decodeFit(bytes: Uint8Array): FitMessage[] {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const headerSize = view.getUint8(0);
	if (String.fromCharCode(...bytes.subarray(8, 12)) !== ".FIT") {
		throw new Error("Not a FIT file");
	}
	const end = headerSize + view.getUint32(4, true);
	if (end > bytes.byteLength) throw new Error("Truncated FIT file");

	const definitions = new Map<number, Definition>();
	const messages: FitMessage[] = [];
	let lastTimestamp: number | undefined; // FIT seconds
	let pos = headerSize;

	while (pos < end) {
		const header = view.getUint8(pos++);
		const compressed = (header & 0x80) !== 0;
		const local = compressed ? (header >> 5) & 0x3 : header & 0xf;

		if (!compressed && header & 0x40) {
			const littleEndian = view.getUint8(pos + 1) === 0;
			const global = view.getUint16(pos + 2, littleEndian);
			const count = view.getUint8(pos + 4);
			pos += 5;
			const fields: { num: number; size: number; baseType: number }[] = [];
			for (let i = 0; i < count; i++, pos += 3) {
				fields.push({
					num: view.getUint8(pos),
					size: view.getUint8(pos + 1),
					baseType: view.getUint8(pos + 2),
				});
			}
			let devSize = 0;
			if (header & 0x20) {
				const devCount = view.getUint8(pos++);
				for (let i = 0; i < devCount; i++, pos += 3) {
					devSize += view.getUint8(pos + 1);
				}
			}
			definitions.set(local, { global, littleEndian, fields, devSize });
			continue;
		}

		const definition = definitions.get(local);
		if (!definition) throw new Error(`No definition for local type ${local}`);
		const fields: Record<number, number> = {};
		for (const { num, size, baseType } of definition.fields) {
			const value = readNumber(
				view,
				pos,
				size,
				baseType,
				definition.littleEndian,
			);
			if (value !== undefined) fields[num] = value;
			pos += size;
		}
		pos += definition.devSize;

		let timestamp: number | undefined;
		if (compressed && lastTimestamp !== undefined) {
			// The header holds the low 5 bits; a smaller value has rolled over.
			const offset = header & 0x1f;
			timestamp =
				(lastTimestamp & ~0x1f) +
				offset +
				(offset < (lastTimestamp & 0x1f) ? 0x20 : 0);
			lastTimestamp = timestamp;
		} else if (fields[TIMESTAMP] !== undefined) {
			timestamp = fields[TIMESTAMP];
			lastTimestamp = timestamp;
		}

		messages.push({
			global: definition.global,
			fields,
			timestamp: timestamp === undefined ? undefined : timestamp + FIT_EPOCH_S,
		});
	}
	return messages;
}
