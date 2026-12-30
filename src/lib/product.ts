/** One product definition for readers, crawlers and agent discovery. */
export const PRODUCT_TITLE = "ConteXtube — Reusable Context for Humans and AI";
export const PRODUCT_DEFINITION = "ConteXtube is a platform for publishing, discovering and retrieving reusable context for humans and AI.";
export const STUDIO_DEFINITION = "Context Cloud Studio is the creation environment; ConteXtube is the publishing, distribution and discovery environment.";
export const PRODUCT_DESCRIPTION = PRODUCT_DEFINITION + " " + STUDIO_DEFINITION;
export const LIBRARY_DEFINITION = "The public library demonstrates the architecture through stories, essays and other works. The same approach supports website knowledge and commerce; research and generative media are further applications.";
export const BUILDING_BLOCKS = [
  { name: "Context Cloud", description: "An interconnected, medium-independent representation of a world, narrative or subject: entities, events, relationships, rules, ideas and sources." },
  { name: "Flow", description: "A five-layer representation of published content, from essence and evidence through connections and synthesis to original source material where rights permit." },
  { name: "Navigator", description: "Focused retrieval of relevant context and available source evidence within a response-token budget. Agents still need to check evidence and request more when needed." },
  { name: "Swarm Protocol", description: "Studio's technical preview for external orchestrators, scoped agent access, immutable project snapshots, isolated proposals and human-authorized review." },
] as const;

export const PRODUCT_SUMMARY = PRODUCT_DESCRIPTION + " " + BUILDING_BLOCKS.map(b => b.name + ": " + b.description).join(" ") + " " + LIBRARY_DEFINITION;
