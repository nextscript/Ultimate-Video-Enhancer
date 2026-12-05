import assert from 'node:assert/strict';
import { test } from 'node:test';
import { digestSha256, expectedAssetHash, parseSha256Sums } from '../shared/update-integrity';

const A = 'a'.repeat(64), B = 'B'.repeat(64);
const SUMS = `${A}  UVE-Manager-1.1.3-setup.exe\r\n${B} *UVE-Manager-1.1.3-portable.exe\ngarbage line\n`;

test('parseSha256Sums reads text and binary mode lines, lower-cases hashes', () => {
    const s = parseSha256Sums(SUMS);
    assert.equal(s.size, 2);
    assert.equal(s.get('UVE-Manager-1.1.3-setup.exe'), A);
    assert.equal(s.get('UVE-Manager-1.1.3-portable.exe'), 'b'.repeat(64));
});

test('digestSha256 accepts only sha256 digests', () => {
    assert.equal(digestSha256(`sha256:${B}`), 'b'.repeat(64));
    assert.equal(digestSha256('sha512:abc'), null);
    assert.equal(digestSha256(undefined), null);
});

test('expectedAssetHash requires an entry and agreement with the GitHub digest', () => {
    assert.equal(expectedAssetHash({ name: 'UVE-Manager-1.1.3-setup.exe' }, SUMS), A);
    assert.equal(expectedAssetHash({ name: 'UVE-Manager-1.1.3-setup.exe', digest: `sha256:${A}` }, SUMS), A);
    assert.throws(() => expectedAssetHash({ name: 'other.exe' }, SUMS), /no entry/);
    assert.throws(() => expectedAssetHash({ name: 'UVE-Manager-1.1.3-setup.exe', digest: `sha256:${'c'.repeat(64)}` }, SUMS), /disagree/);
    assert.throws(() => expectedAssetHash({ name: 'x.exe' }, ''), /no entry/);
});
