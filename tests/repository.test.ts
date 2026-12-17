import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { RepositoryService } from '../electron/services/repository/repositoryService';

const ROOT_DIR = path.resolve(__dirname, '..');

function makeTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'kinetix-repo-test-'));
}

describe('RepositoryService — Dynamic Import/Export & Zero-Hardcoded Core', () => {
  it('starts empty by default with zero hardcoded torrent links or trackers', () => {
    const tmp = makeTempDir();
    try {
      const repo = new RepositoryService(tmp);
      const summary = repo.getSummary();
      assert.equal(summary.isEmpty, true);
      assert.equal(summary.totalTrackers, 0);
      assert.equal(summary.totalProviders, 0);
      assert.equal(summary.totalCatalogItems, 0);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('imports project root kinetix-default-repo.json cleanly and hydrates magnets with active trackers', () => {
    const tmp = makeTempDir();
    try {
      const repo = new RepositoryService(tmp);
      const defaultRepoPath = path.join(ROOT_DIR, 'kinetix-default-repo.json');
      assert.ok(fs.existsSync(defaultRepoPath), 'kinetix-default-repo.json must exist in root');

      const raw = fs.readFileSync(defaultRepoPath);
      const res = repo.importFromBuffer(raw, 'replace', 'kinetix-default-repo.json');

      assert.equal(res.formatDetected, 'kinetix-json');
      assert.ok(res.addedTrackers >= 20, 'should import default trackers');
      assert.ok(res.addedProviders >= 5, 'should import default providers');
      assert.ok(res.addedCatalogItems >= 20, 'should import curated catalog items');
      assert.equal(repo.getSummary().isEmpty, false);

      // Re-importing with merge should deduplicate everything (0 duplicates added)
      const second = repo.importFromBuffer(raw, 'merge', 'kinetix-default-repo.json');
      assert.equal(second.addedTrackers, 0);
      assert.equal(second.addedProviders, 0);
      assert.equal(second.addedCatalogItems, 0);

      // Hydrated catalog items should include active trackers in magnetUri
      const globalItems = repo.getCatalogItems('global');
      const withMagnet = globalItems.find((i) => i.releases.some((r) => r.magnetUri));
      assert.ok(withMagnet, 'should have global item with magnet');
      const rel = withMagnet!.releases.find((r) => r.magnetUri)!;
      assert.ok(rel.magnetUri!.includes('&tr='), 'magnetUri should be dynamically enriched with trackers');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('imports project root kinetix-default-trackers.txt and supports json.gz roundtrip export/import', () => {
    const tmp = makeTempDir();
    try {
      const repo = new RepositoryService(tmp);
      const trackersTxt = fs.readFileSync(
        path.join(ROOT_DIR, 'kinetix-default-trackers.txt'),
        'utf-8'
      );
      const txtRes = repo.importFromRawContent(trackersTxt, 'merge', 'trackers.txt');
      assert.equal(txtRes.formatDetected, 'tracker-list');
      assert.ok(txtRes.addedTrackers >= 20);

      // Export compressed .json.gz and re-import into a brand-new repository
      const exported = repo.buildExportPayload({ format: 'json.gz' });
      const tmp2 = makeTempDir();
      try {
        const repo2 = new RepositoryService(tmp2);
        const reimported = repo2.importFromBuffer(exported.buffer, 'replace', 'backup.json.gz');
        assert.equal(reimported.addedTrackers, txtRes.addedTrackers);
      } finally {
        fs.rmSync(tmp2, { recursive: true, force: true });
      }
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('imports newline-separated magnet links as a custom catalog pack', () => {
    const tmp = makeTempDir();
    try {
      const repo = new RepositoryService(tmp);
      const sample = [
        '# My shared magnets',
        'magnet:?xt=urn:btih:0123456789abcdef0123456789abcdef01234567&dn=Big.Buck.Bunny.1080p',
      ].join('\n');
      const res = repo.importFromRawContent(sample, 'merge', 'Shared Links');
      assert.equal(res.formatDetected, 'magnet-list');
      assert.equal(res.addedCatalogPacks, 1);
      assert.equal(res.addedCatalogItems, 1);
      assert.equal(repo.getCatalogItems()[0].title, 'Big.Buck.Bunny.1080p');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
