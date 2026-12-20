import { describe, expect, test } from "bun:test";
import {
	flagInfo,
	formatDelta,
	formatRange,
	formatValue,
	isLowConfidence,
	LOW_CONFIDENCE,
	rangeBar,
} from "./labs";

describe("flag wording", () => {
	test("plain words, never 'abnormal': below, above, within", () => {
		expect(flagInfo("low", 3.5, 5)?.label).toBe("Below range");
		expect(flagInfo("high", 3.5, 5)?.label).toBe("Above range");
		expect(flagInfo("normal", 3.5, 5)?.label).toBe("Within range");
	});

	test("outside the range is amber, not alarm red; within is neutral", () => {
		expect(flagInfo("high", 3.5, 5)?.tone).toBe("amber");
		expect(flagInfo("normal", 3.5, 5)?.tone).toBe("neutral");
	});

	test("no range printed means no verdict, even if a flag came with it", () => {
		// A flag without a range would be a claim the lab never made.
		expect(flagInfo("normal", null, null)).toBeNull();
		expect(flagInfo("high", null, null)).toBeNull();
		expect(flagInfo(null, 3.5, 5)).toBeNull();
	});

	test("a one-sided range can't be crossed on the side it doesn't have", () => {
		// "< 5" has no lower limit: nothing can be below it.
		expect(flagInfo("low", null, 5)).toBeNull();
		expect(flagInfo("high", 40, null)).toBeNull();
		// The side it has still counts.
		expect(flagInfo("high", null, 5)?.label).toBe("Above range");
		expect(flagInfo("normal", null, 5)?.label).toBe("Within range");
	});
});

describe("range bar", () => {
	test("a two-sided band sits in the middle; the limits land on its edges", () => {
		expect(rangeBar(3.5, 3.5, 5.5)).toEqual({
			band: [25, 75],
			dot: 25,
			beyond: null,
		});
		expect(rangeBar(5.5, 3.5, 5.5)?.dot).toBe(75);
		expect(rangeBar(4.5, 3.5, 5.5)?.dot).toBe(50);
	});

	test("a value far outside is pinned to the edge and says so", () => {
		// 20 against 3.5–5.5 would be off the track: the dot must stay visible
		// and the bar must show it is further out than drawn.
		const far = rangeBar(20, 3.5, 5.5);
		expect(far?.dot).toBe(97);
		expect(far?.beyond).toBe("above");
		expect(rangeBar(-10, 3.5, 5.5)?.beyond).toBe("below");
		// Just outside is drawn where it is, not pinned.
		expect(rangeBar(6, 3.5, 5.5)?.beyond).toBeNull();
	});

	test("an upper limit only ('< 5'): the band runs from zero to the limit", () => {
		const bar = rangeBar(2.5, null, 5);
		expect(bar?.band).toEqual([0, 60]);
		expect(bar?.dot).toBe(30);
		// Over the limit is outside the band.
		const over = rangeBar(6, null, 5);
		expect(over?.dot).toBeGreaterThan(60);
	});

	test("a lower limit only ('> 40'): open above, so a high value isn't 'beyond' a limit", () => {
		const bar = rangeBar(60, 40, null);
		expect(bar?.band).toEqual([40, 100]);
		expect(bar?.dot).toBeGreaterThan(40);
		expect(rangeBar(30, 40, null)?.dot).toBeLessThan(40);
	});

	test("no usable range, no bar: never a made-up one", () => {
		expect(rangeBar(4, null, null)).toBeNull();
		// Misread ranges (upside down, zero width) aren't drawn either.
		expect(rangeBar(4, 5, 3)).toBeNull();
		expect(rangeBar(4, 5, 5)).toBeNull();
	});
});

describe("numbers", () => {
	test("decimals suit the size of the value", () => {
		expect(formatValue(4.523)).toBe("4.52");
		expect(formatValue(13.44)).toBe("13.4");
		expect(formatValue(142.6)).toBe("143");
		expect(formatValue(0.0234)).toBe("0.023");
		expect(formatValue(5.1)).toBe("5.1");
		expect(formatValue(140)).toBe("140");
	});

	test("a missing value is a dash, never 0", () => {
		expect(formatValue(null)).toBe("—");
		expect(formatValue(undefined)).toBe("—");
		expect(formatValue(0)).toBe("0");
	});

	test("ranges read as printed", () => {
		expect(formatRange(3.5, 5)).toBe("3.5–5");
		expect(formatRange(null, 5)).toBe("< 5");
		expect(formatRange(40, null)).toBe("> 40");
		expect(formatRange(null, null)).toBe("—");
	});
});

describe("delta", () => {
	test("signed change since the reading before", () => {
		expect(formatDelta(5.4, 5)).toEqual({ direction: "up", text: "+0.4" });
		expect(formatDelta(4.6, 5)).toEqual({ direction: "down", text: "−0.4" });
	});

	test("a change too small to show reads as no change, not +0", () => {
		expect(formatDelta(5.0001, 5)?.direction).toBe("same");
	});

	test("a first reading has no delta rather than a fake zero", () => {
		expect(formatDelta(5, null)).toBeNull();
	});
});

describe("confidence", () => {
	test("the same 0.85 cut-off as the server", () => {
		expect(LOW_CONFIDENCE).toBe(0.85);
		expect(isLowConfidence(0.84)).toBe(true);
		expect(isLowConfidence(0.85)).toBe(false);
	});
});
