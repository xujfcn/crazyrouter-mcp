#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
export type BridgeOptions = {
    apiKey?: string;
    url?: string;
    fetch?: typeof fetch;
};
export declare function createServer(options?: BridgeOptions): McpServer;
//# sourceMappingURL=index.d.ts.map