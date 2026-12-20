import { queryOptions } from "@tanstack/react-query";
import { getAuthConfig, getSession } from "@/lib/auth";

/** Who is signed in (signed-in or signed-out). */
export const sessionOptions = queryOptions({
	queryKey: ["session"],
	queryFn: getSession,
	staleTime: 60 * 1000,
});

/** How this install signs people in; fixed for the server's lifetime. */
export const authConfigOptions = queryOptions({
	queryKey: ["auth-config"],
	queryFn: getAuthConfig,
	staleTime: Number.POSITIVE_INFINITY,
});
