import type { User } from "../auth";

declare module "hono" {
	interface ContextVariableMap {
		user: User;
	}
}

export { requireOwner, requireUser } from "../auth";
