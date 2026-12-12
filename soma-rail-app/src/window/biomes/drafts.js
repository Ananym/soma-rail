// Sceneries that are not ready to be shown. They are left out of BIOMES (so out of journeys, the
// Next button, the `b` key and ?biome=) unless the page is opened with ?drafts=1, or a Node script
// is run with DRAFTS=1 in its environment; index.js does the joining. To release one, move its
// import and entry from here to index.js and give it NEIGHBOURS in director.js, a name in
// ViewControls.vue and, if it should come up on a channel, a place in profiles.json.
//   in the browser:  ?drafts=1&biome=port      (with drafts=1 alone they also join the journey)
//   in Node:         DRAFTS=1 node scripts/check-biomes.mjs     (PowerShell: $env:DRAFTS = '1')
import { portBiome } from './port.js';
import { fjordBiome } from './fjord.js';
import { savannahBiome } from './savannah.js';

export const DRAFTS = {
  port: portBiome,
  fjord: fjordBiome,
  savannah: savannahBiome,
};
