/**
 * What a member can try early, each for themselves. Not the health flags of
 * ./flags. A flag that has served its purpose leaves this list; its rows stay
 * behind unread.
 */
export const featureFlagKeys = ["new-design"] as const;
export type FeatureFlag = (typeof featureFlagKeys)[number];
