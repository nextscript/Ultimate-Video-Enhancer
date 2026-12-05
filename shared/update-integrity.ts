// Integrity data for app updates. Every release carries SHA256SUMS.txt (written by .github/workflows/release.yml);
// the updater only starts or saves an installer whose SHA-256 matches the entry for its exact file name.

/** Parses `sha256sum` output ("<64 hex>  <name>" or "<64 hex> *<name>") into name → lower-case hash. */
export function parseSha256Sums(text: string): Map<string, string> {
    const sums = new Map<string, string>();
    for (const raw of text.split(/\r?\n/)) {
        const m = /^([0-9a-fA-F]{64})\s+\*?(\S.*)$/.exec(raw.trim());
        if (m) sums.set(m[2].trim(), m[1].toLowerCase());
    }
    return sums;
}

/** GitHub's asset `digest` field ("sha256:<hex>") → hex, or null when absent / another algorithm. */
export function digestSha256(digest: string | null | undefined): string | null {
    const m = /^sha256:([0-9a-fA-F]{64})$/.exec((digest || '').trim());
    return m ? m[1].toLowerCase() : null;
}

/**
 * Expected SHA-256 for one release asset. SHA256SUMS.txt is required; if GitHub also reports a digest
 * for the asset, both must agree. Throws when the asset cannot be verified – the caller must not run it.
 */
export function expectedAssetHash(asset: { name: string; digest?: string | null }, sumsText: string): string {
    const fromSums = parseSha256Sums(sumsText).get(asset.name);
    if (!fromSums) throw new Error(`SHA256SUMS.txt has no entry for ${asset.name} – the update cannot be verified and was not installed.`);
    const fromApi = digestSha256(asset.digest);
    if (fromApi && fromApi !== fromSums) throw new Error(`Checksums for ${asset.name} disagree (SHA256SUMS.txt ${fromSums}, GitHub ${fromApi}) – the update was not installed.`);
    return fromSums;
}
