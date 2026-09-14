import { mkdir, copyFile, cp } from "node:fs/promises";

// Keep the original Sites deployment compatible with the Cloudflare build.
// Copy only the public hosting manifest and existing SQL migrations, never env files.
await mkdir(new URL("../dist/.openai/", import.meta.url), { recursive: true });
await copyFile(new URL("../.openai/hosting.json", import.meta.url), new URL("../dist/.openai/hosting.json", import.meta.url));
await cp(new URL("../drizzle/", import.meta.url), new URL("../dist/.openai/drizzle/", import.meta.url), { recursive: true });
