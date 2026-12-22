/**
 * An ntfy server for trying sync alerts: takes ntfy's JSON publishing (a
 * POST to the root) and keeps what was sent.
 */
export type NtfyMessage = {
	topic: string;
	title: string;
	message: string;
	click?: string;
};

export function startNtfyFake(onMessage?: (message: NtfyMessage) => void) {
	const messages: NtfyMessage[] = [];
	const server = Bun.serve({
		port: 0,
		hostname: "127.0.0.1",
		async fetch(req) {
			if (req.method !== "POST")
				return new Response("not found", { status: 404 });
			const message = (await req.json()) as NtfyMessage;
			messages.push(message);
			onMessage?.(message);
			return Response.json({ id: "fake" });
		},
	});
	return { server, messages, url: `http://127.0.0.1:${server.port}` };
}
