import { test } from "node:test";
import assert from "node:assert/strict";
import { layerZero } from "../src/lib/layer-zero";
import { STUDIO_URL } from "../src/lib/studio";

test("library advertises private Studio swarm endpoints without sharing credentials", () => {
  const guide = layerZero("library");
  assert.equal(guide.collaboration?.protocol, "contextcloud-swarm");
  assert.equal(guide.collaboration?.guide, STUDIO_URL + "/api/v1/swarm/guide");
  assert.equal(guide.collaboration?.mcp, STUDIO_URL + "/api/v1/swarm/mcp");
  assert.equal(guide.collaboration?.owner_workspace, STUDIO_URL + "/workspace/swarm");
  assert.match(guide.collaboration?.boundary ?? "", /Never send a private Studio token/);
  assert.equal(guide.routes.mcp, "/api/mcp");
});
test("store and publication guides do not acquire private collaboration endpoints", () => {
  for (const profile of ["store", "commerce-live", "publication"] as const) {
    assert.equal(layerZero(profile).collaboration, undefined);
  }
});
