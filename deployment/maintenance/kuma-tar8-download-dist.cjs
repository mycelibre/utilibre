const https = require('node:https');
const fs = require('node:fs/promises');
const path = require('node:path');
const { Readable } = require('node:stream');
const { extract } = require('tar');

async function installDist(response, cwd = process.cwd()) {
    const scratch = await fs.mkdtemp(path.join(cwd, '.kuma-dist-'));
    const staged = path.join(scratch, 'dist');
    const backup = path.join(scratch, 'previous-dist');
    const current = path.join(cwd, 'dist');
    let keepBackup = false;
    try {
        await extract({ input: Readable.toWeb(response), cwd: scratch });
        if (!(await fs.lstat(staged)).isDirectory()) {
            throw new Error('The release archive has no dist directory');
        }
        const previous = await fs.rename(current, backup).then(() => true, error => {
            if (error.code === 'ENOENT') return false;
            throw error;
        });
        try {
            await fs.rename(staged, current);
        } catch (error) {
            if (previous) {
                keepBackup = true;
                await fs.rename(backup, current);
                keepBackup = false;
            }
            throw error;
        }
    } finally {
        if (!keepBackup) await fs.rm(scratch, { recursive: true });
    }
}

function download(url, redirects = 5) {
    return new Promise((resolve, reject) => {
        https.get(url, response => {
            if (response.statusCode === 200) {
                resolve(installDist(response));
                return;
            }
            response.resume();
            const location = response.headers.location;
            if (response.statusCode === 302 && redirects > 0 && location) {
                resolve(download(new URL(location, url), redirects - 1));
                return;
            }
            reject(new Error(`Unable to download dist (HTTP ${response.statusCode})`));
        }).on('error', reject);
    });
}

if (require.main === module) {
    const { version } = require('../package.json');
    const url = `https://github.com/louislam/uptime-kuma/releases/download/${version}/dist.tar.gz`;
    download(url).then(() => console.log('Done'), error => {
        console.error(error.message);
        process.exitCode = 1;
    });
}

module.exports = { installDist };
