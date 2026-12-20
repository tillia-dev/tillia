import type { AppType } from "@tillia/api";
import { hc } from "hono/client";

// Same origin as the page: the session cookie goes along by itself.
export const client = hc<AppType>("/");
