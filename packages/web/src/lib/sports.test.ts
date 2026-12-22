import { describe, expect, test } from "bun:test";
import type { ActivityKind } from "@/api/activities.query";
import {
	formatSportDistance,
	formatSportSpeed,
	SPORT_DETAIL,
	SPORT_ORDER,
	SPORTS,
	sportName,
} from "./sports";

describe("sportName", () => {
	test.each([
		["gravel_cycling", "Gravel cycling"],
		["underwater_hockey", "Underwater hockey"],
		["tennis_v2", "Tennis"],
		["hiit", "HIIT"],
		["bmx", "BMX"],
		["e_bike_fitness", "E-bike fitness"],
	])("%s reads as %s, not as Garmin's key", (key, name) => {
		expect(sportName(key)).toBe(name);
	});
});

describe("a speed is told the way its sport reads it", () => {
	test.each<[ActivityKind, number, string]>([
		["running", 1000 / 300, "5:00 /km"],
		["trail_running", 1000 / 300, "5:00 /km"],
		["walking", 1000 / 720, "12:00 /km"],
		["cycling", 7.5, "27.0 km/h"],
		["other", 7.5, "27.0 km/h"],
		["swimming", 0.9, "1:51 /100m"],
	])("%s at %d m/s is %s", (kind, speed, text) => {
		expect(formatSportSpeed(kind, speed)).toBe(text);
	});

	test("a swim pace that rounds up carries into the minute, never :60", () => {
		expect(formatSportSpeed("swimming", 100 / 119.7)).toBe("2:00 /100m");
	});

	test("a swim's distance is in metres, a ride's in km", () => {
		expect(formatSportDistance("swimming", 1500)).toBe("1,500 m");
		expect(formatSportDistance("cycling", 1500)).toBe("1.50 km");
	});
});

test("every sport has a place in the filter and a way to be told", () => {
	const kinds = Object.keys(SPORT_DETAIL).sort();
	expect([...SPORT_ORDER].sort() as string[]).toEqual(kinds);
	expect(Object.keys(SPORTS).sort()).toEqual(kinds);
});
