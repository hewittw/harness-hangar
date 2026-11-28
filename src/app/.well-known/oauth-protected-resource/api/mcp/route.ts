import { metadataOptions, protectedResourceMetadata } from "@/lib/server/oauth-metadata";

// RFC 9728 section 3.1: the metadata for https://host/api/mcp lives at /.well-known/oauth-protected-resource/api/mcp.
export const GET = (req: Request) => protectedResourceMetadata(req);
export const OPTIONS = metadataOptions;
