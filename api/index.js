// Hosted demo entry (Vercel Node function). Same handler as the local
// server; a keyless memo run takes ~15–25s, hence maxDuration.
import { handleRequest } from '../src/app.js';

export const config = { maxDuration: 60 };
export default handleRequest;
