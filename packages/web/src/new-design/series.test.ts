import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { Thread, thread } from "./engine";
import { Series } from "./series";
import { localMoment, momentOf, todayNumber } from "./time";

describe("a day's reading", () => {
	// Hourly heart rate, or two sources for one night: the last one of the day
	// was shown as the whole day.
	test("is the average of all the readings that day, counted once", () => {
		const s = new Series([
			[100, 54],
			[100, 90],
			[101, 60],
		]);
		expect(s.at(100)).toBe(72);
		expect(s.count).toBe(2);
	});
});

describe("a total that is still building up", () => {
	const { today } = thread;
	const steps = [
		[today - 2, 8000],
		[today - 1, 10_000],
		[today, 900],
	] as const;

	// 900 steps at 9:00 is no low point and drags no average down.
	test("is shown today, and left out of averages and extremes", () => {
		const s = new Series(steps, true);
		expect(s.at(today)).toBe(900);
		expect(s.over(today, today)?.mean).toBe(900);
		expect(s.over(today - 2, today)).toMatchObject({ mean: 9000, min: 8000 });
		expect(s.list(today - 2, today)).toEqual([8000, 10_000]);
	});

	test("a finished reading counts from the moment it's in", () => {
		expect(new Series(steps).over(today - 2, today)?.min).toBe(900);
	});
});

describe("the thread", () => {
	// Moving it asks for a frame, which only a browser has.
	const { requestAnimationFrame } = globalThis;
	beforeAll(() => {
		globalThis.requestAnimationFrame = () => 1;
	});
	afterAll(() => {
		globalThis.requestAnimationFrame = requestAnimationFrame;
	});

	// Documents, cycles and labs can all be older than the first wearable day.
	test("reaches back to the first thing known, however it arrives", () => {
		const t = new Thread();
		t.setFirst(t.today - 2);
		expect(t.first).toBe(t.today - 2);
		t.setFirst(t.today - 3000);
		expect(t.first).toBe(t.today - 3000);
	});

	// An installed app stays open for days: it was stuck on the day it loaded.
	test("a stem on today moves on at midnight; one in the past stays", () => {
		const onToday = new Thread();
		const inPast = new Thread();
		for (const t of [onToday, inPast]) {
			t.today = todayNumber() - 1;
			t.go(t === onToday ? t.today : t.today - 10);
			t.rollOver();
			expect(t.today).toBe(todayNumber());
		}
		expect(onToday.targetDay).toBe(todayNumber());
		expect(inPast.targetDay).toBe(todayNumber() - 11);
	});
});

// Nights and workouts are on the member's own clock, so an instant must be too.
test("an instant lands on the browser's own clock", () => {
	const iso = "2026-01-15T12:00:00.000Z";
	const wall = new Date(iso);
	const minutes = wall.getHours() * 60 + wall.getMinutes();
	const at = localMoment(iso);
	expect(Math.round((at - Math.floor(at)) * 1440)).toBe(minutes);
	expect(at - momentOf(iso)).toBeCloseTo(-wall.getTimezoneOffset() / 1440);
});
