import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { describe, expect, test } from '@jest/globals';

function runStarCheck(script: string): void {
    const output = execFileSync(process.execPath, ['--eval', `
        (async () => {
            const assert = require('node:assert/strict');
            const { fetchStars, getRepoSlug, refreshStars } = require('./scripts/fetch-stars');
            ${script}
            console.log('star-check-complete');
        })().catch((error) => {
            console.error(error);
            process.exitCode = 1;
        });
    `], { cwd: path.resolve(__dirname, '..'), timeout: 15000, encoding: 'utf8' });
    expect(output.trim()).toBe('star-check-complete');
}

describe('GitHub star snapshots', () => {
    test('only extracts real GitHub repositories and handles suffixes and deep links', () => {
        runStarCheck(`
            assert.deepEqual(getRepoSlug('https://github.com/Owner/repo.git/tree/main?tab=readme'),
                { owner: 'Owner', repo: 'repo' });
            assert.deepEqual(getRepoSlug('https://github.com/Owner/repo/'), { owner: 'Owner', repo: 'repo' });
            for (const source of ['https://notgithub.com/Owner/repo',
                'https://example.com/github.com/Owner/repo', 'not a URL', null]) {
                assert.equal(getRepoSlug(source), null);
            }
        `);
    });

    test('refreshes zero counts, deduplicates repositories, and drops removed sources', () => {
        runStarCheck(`
            let requests = 0;
            global.fetch = async () => {
                requests++;
                return new Response(JSON.stringify({ stargazers_count: 0 }));
            };
            const result = await refreshStars([
                { source: 'https://github.com/Owner/repo' },
                { source: 'https://github.com/owner/repo.git' },
                { source: 'https://example.com/no-repository' },
            ], {
                'https://github.com/Owner/repo': { stars: 5 },
                'https://github.com/removed/repo': { stars: 1 },
            });
            assert.equal(requests, 1);
            assert.deepEqual(result, {
                counts: {
                    'https://github.com/Owner/repo': { stars: 0 },
                    'https://github.com/owner/repo.git': { stars: 0 },
                },
                failures: 0, updated: 2,
            });
        `);
    });

    test('retains prior counts on request failures without inventing counts for unknown repos', () => {
        runStarCheck(`
            const errors = [];
            console.error = (message) => errors.push(message);
            global.fetch = async (url) => {
                if (url.includes('/known/')) return new Response('', { status: 403 });
                throw new Error('Network unavailable');
            };
            const result = await refreshStars([
                { source: 'https://github.com/known/repo' },
                { source: 'https://github.com/unknown/repo' },
            ], { 'https://github.com/known/repo': { stars: 7 } });
            assert.deepEqual(result, {
                counts: { 'https://github.com/known/repo': { stars: 7 } },
                failures: 2, updated: 0,
            });
            assert.equal(errors.length, 2);
            assert.match(errors[0], /HTTP 403/);
            assert.match(errors[1], /Network unavailable/);
        `);
    });

    test('rejects invalid API counts and corrupt cached snapshots', () => {
        runStarCheck(`
            global.fetch = async () => new Response(JSON.stringify({ stargazers_count: -1 }));
            await assert.rejects(fetchStars('owner', 'repo'), /invalid star count/);
            await assert.rejects(refreshStars([], { repo: { stars: 'invalid' } }), /snapshot is invalid/);
        `);
    });
});
