import httpServer from 'http-server';

const host = '127.0.0.1';
const port = 4173;
const server = httpServer.createServer({
  root: 'dist/darts-tournament/browser',
  cache: -1,
  showDir: false,
});

server.listen(port, host, () => {
  console.log(`Angular preview at http://${host}:${port}`);
});
