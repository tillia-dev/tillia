// The measures tillia imports: the sync skips any other type Withings sends.
export const measurementsMapping = {
	1: {
		name: "Weight (kg)",
		key: "weight",
		unit: "kg",
	},
	4: {
		name: "Height (meter)",
		key: "height",
		unit: "m",
	},
	5: {
		name: "Fat Free Mass (kg)",
		key: "fat_free_mass",
		unit: "kg",
	},
	6: {
		name: "Fat Ratio (%)",
		key: "fat_ratio_pct",
		unit: "%",
	},
	8: {
		name: "Fat Mass Weight (kg)",
		key: "fat_mass_weight",
		unit: "kg",
	},
	9: {
		name: "Diastolic Blood Pressure (mmHg)",
		key: "diastolic_bp",
		unit: "mmHg",
	},
	10: {
		name: "Systolic Blood Pressure (mmHg)",
		key: "systolic_bp",
		unit: "mmHg",
	},
	76: {
		name: "Muscle Mass (kg)",
		key: "muscle_mass",
		unit: "kg",
	},
	74: {
		name: "Muscle Mass Ratio (%)",
		key: "muscle_mass_pct",
		unit: "%",
	},
	88: {
		name: "Bone Mass (kg)",
		key: "bone_mass",
		unit: "kg",
	},
	91: {
		name: "Pulse Wave Velocity (m/s)",
		key: "pulse_wave_velocity",
		unit: "m/s",
	},
	155: {
		name: "Vascular age",
		key: "vascular_age",
		unit: "years",
	},
	167: {
		name: "Nerve Health Score Conductance 2 electrodes Feet",
		key: "nerve_health_score_feet",
		unit: null,
	},
	170: {
		name: "Visceral Fat (without unity)",
		key: "visceral_fat",
		unit: null,
	},
} as const;

export const withingsKeys = [
	"weight",
	"height",
	"fat_free_mass",
	"fat_ratio_pct",
	"fat_mass_weight",
	"diastolic_bp",
	"systolic_bp",
	"muscle_mass",
	"muscle_mass_pct",
	"bone_mass",
	// Not a Withings measure: the sync derives it from bone_mass and weight.
	"bone_mass_pct",
	"pulse_wave_velocity",
	"vascular_age",
	"nerve_health_score_feet",
	"visceral_fat",
] as const;
