// Downloads the images that RUNNER=docker needs.
const { spawnSync } = require('child_process');
const { IMAGES } = require('../src/runner/docker');

for (const image of IMAGES) {
    const { status, error } = spawnSync('docker', ['pull', image], { stdio: 'inherit' });
    if (error) console.error(`Couldn't run Docker: ${error.message}. Is it installed?`);
    if (status !== 0) process.exit(1);
}
