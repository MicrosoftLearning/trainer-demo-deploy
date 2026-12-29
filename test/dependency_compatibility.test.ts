import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, test } from '@jest/globals';

function runIsolatedNode(script: string): void {
    const output = execFileSync(process.execPath, ['--eval', `
        (async () => {
            ${script}
            console.log('dependency-check-complete');
        })().catch((error) => {
            console.error(error);
            process.exitCode = 1;
        });
    `], {
        cwd: path.resolve(__dirname, '..'),
        timeout: 30000,
        encoding: 'utf8',
    });
    expect(output.trim()).toBe('dependency-check-complete');
}

describe('Security dependency compatibility', () => {
    test('selectors handle deep nesting and preserve escaped CSS rule delimiters', () => {
        runIsolatedNode(`
            const assert = require('node:assert/strict');
            const { parse, stringify } = require('css-what');
            const nested = ':not('.repeat(10000) + 'a' + ')'.repeat(10000);
            assert.equal(stringify(parse(nested)), nested);
            const escaped = '.scope\\\\{\\\\} body';
            assert.equal(stringify(parse(escaped)), escaped);
            assert.throws(() => parse('.scope }body{color:red}x'));
        `);
    });

    test('selector consumers retain HTML selection, SVG styles, and error rendering', () => {
        runIsolatedNode(`
            const assert = require('node:assert/strict');
            const { load } = require('cheerio');
            const { optimize } = require('svgo');
            const PrettyError = require('pretty-error');
            const $ = load('<section><a class="hidden">hidden</a><a data-kind="demo">visible</a></section>');
            assert.equal($('section:has(a[data-kind="demo"]) > a:not(.hidden):nth-child(2)').text(), 'visible');
            assert.equal($('a:contains("visible")').length, 1);
            const svg = optimize(
                '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10">' +
                '<style>g > rect.demo:not(.hidden){fill:#ff0000}</style>' +
                '<g><rect class="demo" width="20" height="10"/></g></svg>'
            ).data;
            assert.match(svg, /(?:fill="|fill:)(?:red|#f00)/);
            assert.ok(new PrettyError().render(new Error('selector-compatibility')).includes('selector-compatibility'));
        `);
    });

    test('glob protects literal brace paths while coverage keeps sync and async discovery', () => {
        runIsolatedNode(`
            const assert = require('node:assert/strict');
            const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs');
            const { tmpdir } = require('node:os');
            const path = require('node:path');
            const glob = require('glob');
            const TestExclude = require('test-exclude');
            const directory = mkdtempSync(path.join(tmpdir(), 'tdd-discovery-'));
            const braced = path.join(directory, '{7,8}');
            mkdirSync(braced);
            try {
                for (const cwd of [directory, braced]) {
                    writeFileSync(path.join(cwd, 'keep.js'), 'module.exports = true;');
                    writeFileSync(path.join(cwd, 'skip.js'), 'module.exports = false;');
                }
                const matches = glob.sync('*.js', {
                    cwd: braced,
                    root: braced,
                    ignore: ['/skip.js'],
                });
                assert.deepEqual(matches, ['keep.js']);
                const exclude = new TestExclude({
                    cwd: directory,
                    extension: ['.js'],
                    include: ['keep.js'],
                    exclude: ['skip.js'],
                });
                assert.deepEqual(exclude.globSync(), ['keep.js']);
                assert.deepEqual(await exclude.glob(), ['keep.js']);
            } finally {
                rmSync(directory, { recursive: true, force: true });
            }
        `);
    });

    test('SSG workers retain their context without inheriting polluted worker options', () => {
        runIsolatedNode(`
            const assert = require('node:assert/strict');
            const { mkdtempSync, writeFileSync, rmSync } = require('node:fs');
            const { tmpdir } = require('node:os');
            const path = require('node:path');
            const { default: Tinypool } = await import('tinypool');
            const directory = mkdtempSync(path.join(tmpdir(), 'tdd-worker-'));
            const filename = path.join(directory, 'worker.mjs');
            writeFileSync(filename, \`
                import { workerData } from 'node:worker_threads';
                export default (task) => ({
                    task,
                    workerId: process.__tinypool_state__?.workerId,
                    marker: workerData?.[1]?.params?.marker,
                });
            \`);
            let pool;
            try {
                Object.prototype.execArgv = ['--invalid-inherited-worker-option'];
                Object.prototype.filename = path.join(directory, 'unexpected-worker.mjs');
                pool = new Tinypool({
                    filename,
                    minThreads: 1,
                    maxThreads: 1,
                    runtime: 'worker_threads',
                    isolateWorkers: false,
                    workerData: { params: { marker: 'ssg-context' } },
                });
                const result = await pool.run(42, {});
                assert.equal(result.task, 42);
                assert.equal(result.marker, 'ssg-context');
                assert.ok(result.workerId > 0);
            } finally {
                delete Object.prototype.execArgv;
                delete Object.prototype.filename;
                await pool?.destroy();
                rmSync(directory, { recursive: true, force: true });
            }
        `);
    });

    test('SockJS IDs and modern WebSocket messages remain compatible while obsolete drafts are rejected', () => {
        runIsolatedNode(`
            const assert = require('node:assert/strict');
            const driver = require('websocket-driver');
            const { createRequire } = require('node:module');
            const { SockJSConnection } = require('sockjs/lib/transport');
            const uuid = createRequire(require.resolve('sockjs'))('uuid');
            const connection = new SockJSConnection({ prefix: '/sockjs' });
            assert.equal(uuid.validate(connection.id), true);
            assert.equal(uuid.version(connection.id), 4);
            assert.throws(() => uuid.v5('bounds-check', uuid.v5.DNS, Buffer.alloc(1)), RangeError);
            const draft = driver.http({
                method: 'GET',
                url: '/',
                headers: { host: 'localhost', connection: 'Upgrade', upgrade: 'websocket' },
            });
            let rejected = false;
            draft.on('error', () => { rejected = true; });
            assert.equal(draft.start(), false);
            assert.equal(rejected, true);

            const server = driver.server();
            const client = driver.client('ws://localhost/socket');
            await new Promise((resolve, reject) => {
                server.on('error', reject);
                client.on('error', reject);
                server.on('connect', () => server.start());
                server.on('message', (event) => server.text(event.data));
                client.on('open', () => client.text('dependency-compatibility'));
                client.on('message', (event) => {
                    try {
                        assert.equal(event.data, 'dependency-compatibility');
                        resolve();
                    } catch (error) {
                        reject(error);
                    }
                });
                client.io.pipe(server.io).pipe(client.io);
                client.start();
            });
            client.close();
            server.close();
        `);
    });
});
