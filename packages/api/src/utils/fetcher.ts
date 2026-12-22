import type { z } from "zod";

/** An answer that wasn't a success, with its status for callers that care. */
export class HttpError extends Error {
	constructor(readonly status: number) {
		super(`HTTP error: ${status}`);
	}
}

type Success<T> = {
	data: T;
	error: null;
};

type Failure<E> = {
	data: null;
	error: E;
};

type Result<T, E = Error> = Success<T> | Failure<E>;

export async function fetcher<S extends z.ZodTypeAny, E = Error>(
	url: string | URL,
	schema: S,
	options?: RequestInit,
): Promise<Result<z.output<S>, E>> {
	let json: unknown;
	// A service that is down or answers garbage is a failure like any other,
	// never a throw: callers read `error` (the activity page shows its
	// summary without the Garmin details, for one).
	try {
		const res = await fetch(url, options);

		if (!res.ok) {
			return {
				data: null,
				error: new HttpError(res.status),
			} as Failure<E>;
		}

		json = await res.json();
	} catch (error) {
		return { data: null, error } as Failure<E>;
	}

	const parsedJson = schema.safeParse(json);

	if (parsedJson.success === false) {
		return {
			data: null,
			error: new Error(`Zod error: ${parsedJson.error}`),
		} as Failure<E>;
	}

	return {
		data: parsedJson.data,
		error: null,
	} as Success<z.output<S>>;
}
