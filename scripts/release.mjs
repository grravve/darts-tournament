import { appendFileSync } from 'node:fs';
import pkg from '../package.json' with { type: 'json' };

export function releaseTag(message, version) {
  const title = message.split(/\r?\n/, 1)[0];
  const match = /^RELEASE: ((?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2})$/.exec(title);
  if (!match) return null;
  if (match[1] !== version) {
    throw new Error(`Commit requests ${match[1]}, but package.json has ${version}`);
  }
  return `v${version}`;
}

if (import.meta.main) {
  const tag = releaseTag(process.env.COMMIT_MESSAGE, pkg.version);
  if (tag) appendFileSync(process.env.GITHUB_OUTPUT, `tag=${tag}\n`);
}
