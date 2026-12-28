/** Context Cloud Studio, where flows are created before they are published here. */
export const STUDIO_URL = (process.env.NEXT_PUBLIC_STUDIO_URL ?? "https://contextcloud.studio").replace(/\/$/, "");

/** Studio's "Start a new flow" page; signed-out visitors sign up there and land back on it. */
export const NEW_FLOW_URL = `${STUDIO_URL}/new?from=contextube`;

/** Private collaboration is handled by Studio, never the public library. */
export const SWARM_GUIDE_URL = `${STUDIO_URL}/api/v1/swarm/guide`;
export const SWARM_MCP_URL = `${STUDIO_URL}/api/v1/swarm/mcp`;
export const SWARM_WORKSPACE_URL = `${STUDIO_URL}/workspace/swarm`;
