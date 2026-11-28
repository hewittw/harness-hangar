import { metadataOptions, protectedResourceMetadata } from "@/lib/server/oauth-metadata";

// Where MCP clients look for how to sign in to /api/mcp (RFC 9728). The path form below is the exact one.
export const GET = (req: Request) => protectedResourceMetadata(req);
export const OPTIONS = metadataOptions;
