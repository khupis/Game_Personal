// Rebuilds on every page load. npm run dev, then open the address it prints.
import { createServer } from 'node:http';
import { bundle } from './build.mjs';
const port = process.env.PORT || 5173;
createServer(async (req, res) => {
  try {
    const page = await bundle();
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(page);
  } catch (e) {
    res.writeHead(500, { 'content-type': 'text/plain' }).end(String(e));
  }
}).listen(port, () => console.log('Wickfall dev server: http://localhost:' + port));
