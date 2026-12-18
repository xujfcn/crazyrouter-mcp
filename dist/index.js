#!/usr/bin/env node
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport, StreamableHTTPError } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { pathToFileURL } from "node:url";
const VERSION = "2.0.1";
function endpoint(value) {
    const url = new URL(value);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if ((url.protocol !== "https:" && !(url.protocol === "http:" && local)) || url.username || url.password || url.search || url.hash) {
        throw new Error("CRAZYROUTER_MCP_URL must be HTTPS (or localhost HTTP), without credentials, query, or fragment.");
    }
    return url;
}
// The remote MCP owns tool names, schemas, validation, routing and billing.
// Do not add a second catalogue or an inference fallback to this adapter.
export function createServer(options = {}) {
    const key = (options.apiKey ?? process.env.CRAZYROUTER_API_KEY ?? "").trim();
    const url = endpoint(options.url ?? process.env.CRAZYROUTER_MCP_URL ?? "https://api.crazyrouter.com/v1/mcp");
    const fetchImpl = options.fetch ?? globalThis.fetch;
    const server = new McpServer({ name: "Crazyrouter", version: VERSION });
    let upstream;
    let connecting;
    let closed = false;
    const safeError = (error) => {
        const text = error instanceof StreamableHTTPError ? `Crazyrouter HTTP ${error.code ?? "error"}: ${error.message}` : error instanceof Error ? error.message : "Crazyrouter MCP request failed";
        return key ? text.split(key).join("[redacted]") : text;
    };
    async function connect() {
        if (closed)
            throw new Error("Crazyrouter MCP bridge is closed");
        if (!key)
            throw new Error("Set CRAZYROUTER_API_KEY before using Crazyrouter MCP.");
        if (!connecting) {
            const client = new Client({ name: "crazyrouter-mcp-stdio", version: VERSION });
            upstream = client;
            const transport = new StreamableHTTPClientTransport(url, {
                requestInit: { headers: { Authorization: "Bearer " + key }, redirect: "error" },
                // Never follow redirects carrying credentials or retry a paid submission.
                fetch: (input, init) => fetchImpl(input, { ...init, redirect: "error" }),
                reconnectionOptions: { maxRetries: 0, initialReconnectionDelay: 1000, maxReconnectionDelay: 1000, reconnectionDelayGrowFactor: 1 },
            });
            connecting = client.connect(transport, { timeout: 30_000 }).then(async () => {
                if (closed) {
                    await client.close();
                    throw new Error("Crazyrouter MCP bridge is closed");
                }
                return client;
            }).catch(async (error) => {
                connecting = undefined;
                upstream = undefined;
                await client.close().catch(() => undefined);
                throw new Error(safeError(error));
            });
        }
        return connecting;
    }
    server.server.registerCapabilities({ tools: { listChanged: false } });
    server.server.setRequestHandler(ListToolsRequestSchema, async (request, extra) => {
        try {
            return await (await connect()).listTools(request.params, { signal: extra.signal, timeout: 30_000 });
        }
        catch (error) {
            throw new Error(safeError(error));
        }
    });
    server.server.setRequestHandler(CallToolRequestSchema, async (request, extra) => {
        try {
            return await (await connect()).callTool(request.params, undefined, { signal: extra.signal, timeout: 210_000 });
        }
        catch (error) {
            return { isError: true, content: [{ type: "text", text: safeError(error) }] };
        }
    });
    const closeUpstream = async () => { closed = true; await upstream?.close(); };
    server.server.onclose = () => { void closeUpstream().catch(() => undefined); };
    const close = server.close.bind(server);
    server.close = async () => { await closeUpstream(); await close(); };
    return server;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const server = createServer();
    server.connect(new StdioServerTransport()).catch(() => {
        console.error("Crazyrouter MCP could not start. Check your configuration.");
        process.exitCode = 1;
    });
}
//# sourceMappingURL=index.js.map