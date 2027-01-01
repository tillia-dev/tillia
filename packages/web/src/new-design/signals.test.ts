import { expect, test } from "bun:test";
import { rawMetric } from "@/lib/metrics";
import { signed } from "./signals";

// A raw type writes whole numbers bare and the rest with a decimal, so a change
// of 0.04 kg reads "0.0" where no change reads "0". Both are no change: "+0.0"
// would say the weight moved.
test("a change that rounds to nothing is none", () => {
	const { format } = rawMetric({
		type: "fat_mass_weight",
		label: "Fat Mass Weight",
		unit: "kg",
	} as Parameters<typeof rawMetric>[0]);
	expect(signed(0.04, format)).toBeNull();
	expect(signed(0, format)).toBeNull();
	expect(signed(-0.06, format)).toBe("−0.1");
});
