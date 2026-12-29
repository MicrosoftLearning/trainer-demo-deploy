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
            assert.equal($('a').filter(':last').text(), 'visible');
            assert.equal($('a').parents().filter('section').length, 1);
            $('a[data-kind="demo"]').append('<em>!</em>');
            assert.equal($('a').last().clone().text(), 'visible!');
            assert.match($.html(), /<em>!<\\/em>/);
            const svg = optimize(
                '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="10">' +
                '<style>g > rect.demo:not(.hidden){fill:#ff0000}</style>' +
                '<g><rect class="demo" width="20" height="10"/></g></svg>'
            ).data;
            assert.match(svg, /(?:fill="|fill:)(?:red|#f00)/);
            assert.ok(new PrettyError().render(new Error('selector-compatibility')).includes('selector-compatibility'));
        `);
    });

    test('patched DOM operations search deep trees and bound nested feed output', () => {
        runIsolatedNode(`
            const assert = require('node:assert/strict');
            const { parseDocument } = require('htmlparser2');
            const dom = require('domutils');
            const document = parseDocument('<b>'.repeat(100000) + '<i id="target">demo</i><u>end</u>');
            const target = dom.getElementById('target', document.children);
            assert.ok(target);
            assert.equal(dom.findOne(node => node.attribs?.id === 'target', document.children), target);
            assert.equal(dom.existsOne(node => node.attribs?.id === 'target', document.children), true);
            for (const extract of [dom.getText, dom.textContent, dom.innerText]) {
                assert.equal(extract(document.children), 'demoend');
            }
            const start = performance.now();
            assert.equal(dom.findAll(() => false, document.children).length, 0);
            const sibling = target.next;
            for (let index = 0; index < 5; index++) {
                assert.deepEqual(dom.uniqueSort([sibling, target, target]), [target, sibling]);
            }
            assert.ok(performance.now() - start < 1000, 'deep traversal and sorting exceeded 1 second');
            const feed = dom.getFeed(parseDocument(
                '<rss><channel>' + '<item>'.repeat(200) +
                '<media:content url="demo"/>'.repeat(200) +
                '</item>'.repeat(200) + '</channel></rss>',
                { xmlMode: true },
            ).children);
            assert.equal(feed.items.length, 1);
            assert.equal(feed.items.reduce((sum, item) => sum + item.media.length, 0), 200);
        `);
    });

    test('DOM subset removal handles shared ancestors without quadratic work', () => {
        runIsolatedNode(`
            const assert = require('node:assert/strict');
            const { parseDocument } = require('htmlparser2');
            const { getElementsByTagName, removeSubsets } = require('domutils');
            const document = parseDocument('<b>'.repeat(5000) + '<i></i>'.repeat(5000));
            const nodes = getElementsByTagName('i', document.children, true);
            const start = performance.now();
            assert.deepEqual(removeSubsets([...nodes]), nodes);
            assert.ok(performance.now() - start < 2000, 'subset removal exceeded 2 seconds');
            assert.deepEqual(removeSubsets([nodes[0], nodes[0].parent]), [nodes[0].parent]);
        `);
    });

    test('HTML and raw Markdown parsing retain markup and reject surrogate pairing crashes', () => {
        runIsolatedNode(`
            const assert = require('node:assert/strict');
            const { load } = require('cheerio');
            const parse5 = await import('parse5');
            const malformed = String.fromCharCode(0xdc00, 0xdc00);
            assert.doesNotThrow(() => parse5.parse(malformed));
            assert.doesNotThrow(() => parse5.parseFragment(malformed));
            const $ = load('<table><tr><td>demo</td></tr></table><svg><title>diagram</title></svg>' + malformed);
            assert.equal($('table > tbody > tr > td').text(), 'demo');
            assert.equal($('svg > title').text(), 'diagram');
            const { unified } = await import('unified');
            const { default: remarkParse } = await import('remark-parse');
            const { default: remarkRehype } = await import('remark-rehype');
            const { default: rehypeRaw } = await import('rehype-raw');
            const tree = unified().use(remarkParse).use(remarkRehype, { allowDangerousHtml: true })
                .use(rehypeRaw).runSync(unified().use(remarkParse).parse('<strong>demo</strong>' + malformed));
            assert.equal(tree.children[0].children[0].tagName, 'strong');
            assert.equal(tree.children[0].children[0].children[0].value, 'demo');
        `);
    });

    test('both selector-parser and semver majors bound adversarial parsing while retaining output', () => {
        runIsolatedNode(`
            const assert = require('node:assert/strict');
            const { createRequire } = require('node:module');
            const parsers = [
                createRequire(require.resolve('postcss-minify-selectors'))('postcss-selector-parser'),
                createRequire(require.resolve('postcss-modules-scope'))('postcss-selector-parser'),
            ];
            for (const parser of parsers) {
                const input = '.demo' + '( )'.repeat(16000);
                const start = performance.now();
                assert.equal(parser().astSync(input).toString(), input);
                assert.ok(performance.now() - start < 1000, 'selector parsing exceeded 1 second');
            }
            const versions = [
                createRequire(require.resolve('@babel/core'))('semver'),
                createRequire(require.resolve('@docusaurus/core/package.json'))('semver'),
            ];
            for (const semver of versions) {
                const start = performance.now();
                semver.validRange('v'.repeat(64000) + '1.2.3');
                assert.ok(performance.now() - start < 1000, 'version range parsing exceeded 1 second');
                assert.equal(semver.satisfies('1.2.3', '^1.0.0'), true);
            }
        `);
    });

    test('cache policies never reuse wildcard Vary responses across clients', () => {
        runIsolatedNode(`
            const assert = require('node:assert/strict');
            const CachePolicy = require('http-cache-semantics');
            const request = { url: 'https://example.test/demo', method: 'GET', headers: { 'accept-encoding': 'gzip' } };
            for (const vary of ['*', ' * ', 'Accept-Encoding, *']) {
                const policy = new CachePolicy(request, {
                    status: 200,
                    headers: { 'cache-control': 'public, max-age=3600', vary },
                });
                assert.equal(policy.satisfiesWithoutRevalidation({ ...request, headers: { ...request.headers } }), false);
            }
            const policy = new CachePolicy(request, {
                status: 200,
                headers: { 'cache-control': 'public, max-age=3600', vary: 'Accept-Encoding' },
            });
            assert.equal(policy.satisfiesWithoutRevalidation(request), true);
            assert.equal(policy.satisfiesWithoutRevalidation({ ...request, headers: { 'accept-encoding': 'br' } }), false);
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
