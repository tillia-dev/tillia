import { join } from "node:path";
import type { Subprocess } from "bun";

/**
 * Whether this server can reach a garmin service: the one it runs itself
 * (startGarminService) or one elsewhere at GARMIN_API_URL. Off with
 * TILLIA_GARMIN=off. Read at call time, since startGarminService sets
 * GARMIN_API_URL after the start.
 */
export function garminAvailable() {
	return Bun.env.TILLIA_GARMIN !== "off" && Boolean(Bun.env.GARMIN_API_URL);
}

/** packages/garmin/main.py, beside this package in the repo and the image. */
const MAIN = join(import.meta.dir, "../../../../garmin/main.py");

/** Can `python` import the service's dependencies? */
async function canRun(python: string) {
	const check = Bun.spawn([python, "-c", "import garminconnect"], {
		stdout: "ignore",
		stderr: "ignore",
	});
	return (await check.exited) === 0;
}

/** A port on 127.0.0.1 nothing listens on right now. */
function freePort() {
	const probe = Bun.listen({
		hostname: "127.0.0.1",
		port: 0,
		socket: { data() {} },
	});
	const { port } = probe;
	probe.stop(true);
	return port;
}

/** Each line of `stream`, prefixed, to the server's own output. */
async function forward(
	stream: ReadableStream<Uint8Array>,
	write: (line: string) => void,
) {
	let rest = "";
	const decoder = new TextDecoder();
	for await (const chunk of stream) {
		const lines = (rest + decoder.decode(chunk, { stream: true })).split("\n");
		rest = lines.pop() ?? "";
		for (const line of lines) write(`garmin: ${line}`);
	}
	if (rest) write(`garmin: ${rest}`);
}

/**
 * Runs the Python garmin service as a child process on 127.0.0.1, when
 * nothing says otherwise: not with TILLIA_GARMIN=off, not when
 * GARMIN_API_URL points at one run separately, and not when python3 or the
 * service's dependencies aren't there (Garmin is then unavailable, see
 * garminAvailable). Sets GARMIN_API_URL and GARMIN_ADMIN_KEY (a new one per
 * start, unless given) for GarminClient. The service keeps its Garmin
 * sessions in `tokenDir`. A child that dies is started again, waiting 1 s,
 * then twice as long each time up to a minute; a child that ran a minute
 * starts the wait over. stop() ends it (SIGTERM, SIGKILL after 5 s).
 */
export async function startGarminService({
	tokenDir,
	python = Bun.which("python3") ?? "python3",
	main = MAIN,
}: {
	tokenDir: string;
	python?: string;
	main?: string;
}) {
	if (Bun.env.TILLIA_GARMIN === "off") {
		console.log("garmin: off (TILLIA_GARMIN=off)");
		return null;
	}
	if (Bun.env.GARMIN_API_URL) {
		console.log(`garmin: the service at ${Bun.env.GARMIN_API_URL}`);
		return null;
	}
	if (!(await Bun.file(main).exists()) || !(await canRun(python))) {
		console.log(
			`garmin: unavailable: ${python} can't run ${main} (python3 with packages/garmin/requirements.txt)`,
		);
		return null;
	}

	const port = freePort();
	const key = Bun.env.GARMIN_ADMIN_KEY || crypto.randomUUID();
	Bun.env.GARMIN_API_URL = `http://127.0.0.1:${port}`;
	Bun.env.GARMIN_ADMIN_KEY = key;

	let child: Subprocess<"ignore", "pipe", "pipe"> | undefined;
	let stopping = false;
	let wait = 1000;
	let restart: ReturnType<typeof setTimeout> | undefined;

	const spawn = () => {
		const startedAt = Date.now();
		const proc = Bun.spawn([python, main], {
			env: {
				PATH: Bun.env.PATH ?? "",
				HOST: "127.0.0.1",
				PORT: String(port),
				GARMIN_ADMIN_KEY: key,
				GARMINTOKENS: tokenDir,
				PYTHONUNBUFFERED: "1",
			},
			stdin: "ignore",
			stdout: "pipe",
			stderr: "pipe",
		});
		child = proc;
		console.log(`garmin: started (pid ${proc.pid}) on 127.0.0.1:${port}`);
		void forward(proc.stdout, console.log);
		void forward(proc.stderr, console.error);
		void proc.exited.then((code) => {
			if (stopping) return;
			if (Date.now() - startedAt > 60_000) wait = 1000;
			console.error(
				`garmin: exited (${code ?? proc.signalCode}), starting again in ${wait / 1000} s`,
			);
			restart = setTimeout(spawn, wait);
			wait = Math.min(wait * 2, 60_000);
		});
	};
	spawn();

	return {
		async stop() {
			stopping = true;
			clearTimeout(restart);
			const proc = child;
			if (!proc || proc.exitCode !== null || proc.signalCode !== null) return;
			proc.kill("SIGTERM");
			const killed = setTimeout(() => proc.kill("SIGKILL"), 5000);
			await proc.exited;
			clearTimeout(killed);
			console.log("garmin: stopped");
		},
	};
}
