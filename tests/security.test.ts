import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  SecurityService,
  normalizePattern,
  type SafeStorageLike,
} from '../electron/services/security/securityService';
import type { BiometricAdapter } from '../electron/services/security/biometrics';

function makeTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'kinetix-sec-test-'));
}

function makeMockSafeStorage(): SafeStorageLike {
  return {
    isEncryptionAvailable: () => true,
    encryptString: (plain) => Buffer.from(`MOCKENC:${plain}`, 'utf8'),
    decryptString: (buf) => {
      const s = buf.toString('utf8');
      if (!s.startsWith('MOCKENC:')) throw new Error('Bad cipher');
      return s.slice('MOCKENC:'.length);
    },
  };
}

function makeMockBiometrics(shouldPass = true): BiometricAdapter {
  return {
    getCapability: async () => ({
      available: true,
      label: 'Mock Touch ID',
      platform: 'darwin',
    }),
    prompt: async () => (shouldPass ? { ok: true } : { ok: false, error: 'Cancelled' }),
  };
}

describe('SecurityService — App Lock, Biometrics, Keychain & AES-256-GCM Vault', () => {
  it('supports PIN, 3x3 Pattern, Master Password and brute-force cooldown', async () => {
    const tmp = makeTempDir();
    try {
      const storePath = path.join(tmp, 'kinetix-store.json');
      const sec = new SecurityService(tmp, [storePath], makeMockSafeStorage(), makeMockBiometrics());

      assert.equal(sec.isLocked(), false);
      await sec.setPin('2468');
      await sec.setPattern([0, 1, 2, 5, 8]);
      await sec.setPassword('kinetix-secret-99');

      assert.equal(normalizePattern('0-1-2-5'), '0-1-2-5');
      assert.throws(() => normalizePattern([0, 1, 2]), /at least 4/);

      sec.lockNow();
      assert.equal(sec.isLocked(), true);

      // Wrong PIN fails
      const bad = await sec.unlock('PIN', '9999');
      assert.equal(bad.ok, false);
      assert.equal(bad.failedAttempts, 1);

      // Correct Pattern unlocks
      const goodPattern = await sec.unlock('PATTERN', '0-1-2-5-8');
      assert.equal(goodPattern.ok, true);
      assert.equal(sec.isLocked(), false);

      // Lock again and trigger 5 failed attempts -> cooldown activates
      sec.lockNow();
      for (let i = 0; i < 4; i++) {
        await sec.unlock('PIN', '0000');
      }
      const fifth = await sec.unlock('PIN', '0000');
      assert.equal(fifth.ok, false);
      assert.ok(fifth.lockedUntilIso, 'cooldown should engage after 5 failed attempts');
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('encrypts kinetix-store.json and kinetix-repositories.json into AES-256-GCM vault on lock and restores on unlock', async () => {
    const tmp = makeTempDir();
    try {
      const storePath = path.join(tmp, 'kinetix-store.json');
      const repoPath = path.join(tmp, 'kinetix-repositories.json');
      const storeContent = JSON.stringify({ settings: { downloadDir: '/tmp/kx' }, tasks: {} });
      const repoContent = JSON.stringify({ schema: 'kinetix-repository-v1', trackers: [{ url: 'udp://a:80', enabled: true }] });
      fs.writeFileSync(storePath, storeContent, 'utf8');
      fs.writeFileSync(repoPath, repoContent, 'utf8');

      const sec = new SecurityService(tmp, [storePath, repoPath], makeMockSafeStorage(), makeMockBiometrics());
      await sec.setPin('1357');
      await sec.setVaultEncrypted(true, { method: 'PIN', value: '1357' });

      sec.lockNow();
      assert.equal(sec.isLocked(), true);
      assert.equal(fs.existsSync(path.join(tmp, 'kinetix.vault')), true);
      assert.equal(fs.existsSync(storePath), false, 'plaintext store must be removed while locked');
      assert.equal(fs.existsSync(repoPath), false, 'plaintext repos must be removed while locked');

      // Re-instantiate SecurityService (simulating cold restart while locked)
      const sec2 = new SecurityService(tmp, [storePath, repoPath], makeMockSafeStorage(), makeMockBiometrics());
      assert.equal(sec2.isLocked(), true);
      assert.equal(sec2.isVaultEncryptedOnDisk(), true);

      const unlocked = await sec2.unlock('PIN', '1357');
      assert.equal(unlocked.ok, true);
      assert.equal(fs.existsSync(storePath), true);
      assert.equal(fs.existsSync(repoPath), true);
      assert.equal(fs.readFileSync(storePath, 'utf8'), storeContent);
      assert.equal(fs.readFileSync(repoPath, 'utf8'), repoContent);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('supports OS Keychain secret encryption and Biometric unlock', async () => {
    const tmp = makeTempDir();
    try {
      const storePath = path.join(tmp, 'kinetix-store.json');
      const sec = new SecurityService(tmp, [storePath], makeMockSafeStorage(), makeMockBiometrics(true));

      const enc = sec.encryptSecretString('rd-token-secret-123');
      assert.ok(enc.startsWith('enc:v1:'));
      assert.equal(sec.decryptSecretString(enc), 'rd-token-secret-123');

      await sec.setPin('4321');
      await sec.updatePolicy({ biometricEnabled: true, keepDownloadsActiveWhenLocked: false });
      const st = await sec.getStatus();
      assert.equal(st.biometricEnabled, true);
      assert.equal(st.keepDownloadsActiveWhenLocked, false);

      sec.lockNow();
      const bioUnlock = await sec.unlockBiometric();
      assert.equal(bioUnlock.ok, true);
      assert.equal(sec.isLocked(), false);
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
});
