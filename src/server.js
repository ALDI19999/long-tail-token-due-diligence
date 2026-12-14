// Local web UI: node src/server.js  (PORT env, default 8787)
// The hosted demo runs the same handler via api/index.js.
import { createServer } from 'node:http';
import { config } from './config.js';
import { handleRequest } from './app.js';

createServer(handleRequest).listen(config.port, () => {
  console.log(`Token Due-Diligence Agent running at http://localhost:${config.port}`);
});
