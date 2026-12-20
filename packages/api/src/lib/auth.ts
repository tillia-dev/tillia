import type { User } from "../auth";

declare module "hono" {
	interface ContextVariableMap {
		user: User;
	}
}

export {
	requireOwner,
	requirePersonalKey,
	requireUser,
	requireUserOrPersonalKey,
} from "../auth";
