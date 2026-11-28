import { authorizationServerMetadataHandler, metadataCorsHandler } from "@clerk/mcp-tools/next";

// Clerk's sign-in server metadata (RFC 8414), mirrored here for older MCP clients that look for it on Hangar's own origin.
export const GET = authorizationServerMetadataHandler();
export const OPTIONS = metadataCorsHandler();
