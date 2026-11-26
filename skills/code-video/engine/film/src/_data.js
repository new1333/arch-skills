// Build-time data for scenes that state facts about the film itself: measured statistics, real source
// excerpts (opt in with film/src/excerpts.json), and the recorded render time. Written by tools/build.mjs.
import STATS from './generated/stats.json' with { type: 'json' };
import SOURCE from './generated/source.json' with { type: 'json' };
import RENDER from './generated/render.json' with { type: 'json' };

export { STATS, SOURCE, RENDER };
