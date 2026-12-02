// Plugin entry: magpie's plugin host calls `server(input, options)`.
// input.directory is magpie's config directory (read only); everything this
// plugin writes goes to its own data dir (see src/config.mjs).
import { createEngine } from "./src/engine.mjs";
import { startHttp } from "./src/http.mjs";
import { DEFAULTS, PLUGIN_ID, normalizeOptions } from "./src/config.mjs";

let state = null; // { engine, server }

export function start(input = {}, options = {}) {
  if (state) return state;
  const configDir = typeof input?.directory === "string" && input.directory.trim() ? input.directory.trim() : undefined;
  const engine = createEngine({ options, configDir });
  let server = null;
  const port = normalizeOptions(options).port || DEFAULTS.port;
  try {
    server = startHttp(engine, port);
  } catch {
    // Port taken (another copy of the plugin, or another service): keep syncing without a page.
  }
  engine.start();
  state = { engine, server };
  return state;
}

export function stop() {
  if (!state) return;
  try { state.server?.stop(true); } catch {}
  state.engine.stop();
  state = null;
}

export default {
  id: PLUGIN_ID,
  server: async (input = {}, options = {}) => {
    try {
      start(input, options);
    } catch {
      // Never take the plugin host down.
    }
    return {};
  },
};
