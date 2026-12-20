import { createLucideIcon } from "lucide-react";

// Lucide's person-arms-spread and person-running (lucide 1.88), which the
// installed lucide-react (1.48) doesn't have yet. Drop for the package's own
// icons once it's upgraded.
export const PersonArmsSpread = createLucideIcon("person-arms-spread", [
	["path", { d: "M12 8v6", key: "a" }],
	[
		"path",
		{
			d: "m16 21-.59-1.27A32.6 32.6 0 0 0 12 14a32.6 32.6 0 0 0-3.41 5.73L8 21",
			key: "b",
		},
	],
	["path", { d: "M5 6s3.5 2 7 2 7-2 7-2", key: "c" }],
	["circle", { cx: "12", cy: "4", r: "1", fill: "currentColor", key: "d" }],
]);

export const PersonRunning = createLucideIcon("person-running", [
	[
		"path",
		{
			d: "M14 21v-3.599a2 2 0 0 0-.857-1.64l-1.886-1.314a2 2 0 0 1-.74-2.317L12 8",
			key: "a",
		},
	],
	[
		"path",
		{
			d: "M19 11h-2.173a1 1 0 0 1-.835-.45L14.904 8.9a2 2 0 0 0-1.67-.9H9.597a2 2 0 0 0-1.485.66L6 11",
			key: "b",
		},
	],
	["path", { d: "M4 19h2.354a2 2 0 0 0 1.725-.988l.58-.988", key: "c" }],
	["circle", { cx: "13", cy: "4", r: "1", fill: "currentColor", key: "d" }],
]);
