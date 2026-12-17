import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Lock,
  Hash,
  Grid3X3,
  KeyRound,
  Fingerprint,
  Clock,
  HardDrive,
  CheckCircle2,
  AlertTriangle,
  Trash2,
} from 'lucide-react';
import { PatternGrid } from './PatternGrid';
import { useI18n } from '../i18n';
import type { LockMethod, SecurityStatus } from '../types/ipc';

interface SecuritySettingsPanelProps {
  onSecurityChanged?: (status: SecurityStatus) => void;
}

export const SecuritySettingsPanel: React.FC<SecuritySettingsPanelProps> = ({
  onSecurityChanged,
}) => {
  const { t } = useI18n();
  const [status, setStatus] = useState<SecurityStatus | null>(null);
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');

  const [patternStep, setPatternStep] = useState<'IDLE' | 'DRAW_FIRST' | 'DRAW_CONFIRM'>('IDLE');
  const [firstPattern, setFirstPattern] = useState<number[]>([]);
  const [patternErr, setPatternErr] = useState(false);

  const [passInput, setPassInput] = useState('');
  const [passConfirm, setPassConfirm] = useState('');

  const [confirmDisable, setConfirmDisable] = useState(false);

  const [vaultConfirmOpen, setVaultConfirmOpen] = useState(false);
  const [vaultVerifyMethod, setVaultVerifyMethod] = useState<LockMethod>('PIN');
  const [vaultVerifySecret, setVaultVerifySecret] = useState('');
  const [vaultPatternErr, setVaultPatternErr] = useState(false);

  const loadStatus = useCallback(async () => {
    const st = await window.kinetix.security.getStatus();
    setStatus(st);
    onSecurityChanged?.(st);
  }, [onSecurityChanged]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const runAction = async (fn: () => Promise<SecurityStatus>, successMsg?: string) => {
    setBusy(true);
    setNotice(null);
    try {
      const next = await fn();
      setStatus(next);
      onSecurityChanged?.(next);
      if (successMsg) setNotice({ text: successMsg });
    } catch (err) {
      setNotice({
        text: err instanceof Error ? err.message : String(err),
        isError: true,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSavePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput !== pinConfirm) {
      setNotice({ text: t('security.pinMismatch'), isError: true });
      return;
    }
    await runAction(async () => {
      const next = await window.kinetix.security.setPin(pinInput);
      setPinInput('');
      setPinConfirm('');
      return next;
    }, t('security.pinSaved'));
  };

  const handlePatternDrawn = async (pts: number[]) => {
    if (pts.length < 4) {
      setPatternErr(true);
      setNotice({ text: t('security.patternHint'), isError: true });
      setTimeout(() => setPatternErr(false), 600);
      return;
    }
    setNotice(null);
    if (patternStep === 'DRAW_FIRST') {
      setFirstPattern(pts);
      setPatternStep('DRAW_CONFIRM');
      return;
    }
    if (patternStep === 'DRAW_CONFIRM') {
      if (pts.join('-') !== firstPattern.join('-')) {
        setPatternErr(true);
        setNotice({ text: t('security.patternMismatch'), isError: true });
        setFirstPattern([]);
        setPatternStep('DRAW_FIRST');
        setTimeout(() => setPatternErr(false), 600);
        return;
      }
      await runAction(async () => {
        const next = await window.kinetix.security.setPattern(pts);
        setFirstPattern([]);
        setPatternStep('IDLE');
        return next;
      }, t('security.patternSaved'));
    }
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passInput !== passConfirm) {
      setNotice({ text: t('security.passwordMismatch'), isError: true });
      return;
    }
    await runAction(async () => {
      const next = await window.kinetix.security.setPassword(passInput);
      setPassInput('');
      setPassConfirm('');
      return next;
    }, t('security.passwordSaved'));
  };

  const handleTestBiometric = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await window.kinetix.security.testBiometric();
      if (res.ok) {
        setNotice({ text: t('security.biometricTestOk') });
      } else {
        setNotice({ text: res.error || t('common.error'), isError: true });
      }
    } finally {
      setBusy(false);
    }
  };

  if (!status) {
    return <div className="p-6 text-xs text-slate-400">{t('common.loading')}</div>;
  }

  const configuredMethodsCount =
    (status.hasPin ? 1 : 0) + (status.hasPattern ? 1 : 0) + (status.hasPassword ? 1 : 0);

  return (
    <div className="space-y-4 text-xs">
      {/* Status Banner */}
      <div className="rounded-xl border border-[#222b3d] bg-[#0b0e14] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-sm font-bold text-white">{t('security.title')}</h3>
            <p className="mt-0.5 text-[11px] text-slate-400">{t('security.subtitle')}</p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold border ${
                  status.enabled
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                    : 'bg-[#141a28] text-slate-400 border-[#222d42]'
                }`}
              >
                {status.enabled ? (
                  <ShieldCheck className="h-3.5 w-3.5" />
                ) : (
                  <ShieldAlert className="h-3.5 w-3.5" />
                )}
                <span>
                  {status.enabled ? t('security.statusProtected') : t('security.statusUnprotected')}
                </span>
              </span>

              <span
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium border ${
                  status.vaultEncrypted
                    ? 'bg-blue-500/15 text-blue-300 border-blue-500/35'
                    : 'bg-[#141a28] text-slate-400 border-[#222d42]'
                }`}
              >
                <HardDrive className="h-3.5 w-3.5" />
                <span>
                  {status.vaultEncrypted ? t('security.vaultActive') : t('security.vaultStandard')}
                </span>
              </span>

              <span
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-medium border ${
                  status.safeStorageAvailable
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                }`}
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>
                  {status.safeStorageAvailable
                    ? t('security.keychainActive')
                    : t('security.keychainUnavailable')}
                </span>
              </span>
            </div>
          </div>

          {status.enabled && (
            <button
              type="button"
              onClick={() => void window.kinetix.security.lockNow()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 transition"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>{t('security.lockNow')}</span>
            </button>
          )}
        </div>
      </div>

      {notice && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
            notice.isError
              ? 'border-red-500/40 bg-red-950/50 text-red-200'
              : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
          }`}
        >
          {notice.isError ? (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      {/* 1. PIN Code */}
      <form
        onSubmit={handleSavePin}
        className="rounded-xl border border-[#222b3d] bg-[#0b0e14] p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Hash className="h-4 w-4 text-blue-400" />
            <div>
              <h4 className="font-semibold text-slate-100">{t('security.pinTitle')}</h4>
              <p className="text-[11px] text-slate-400">{t('security.pinHint')}</p>
            </div>
          </div>
          {status.hasPin && (
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 border border-emerald-500/30">
                ✓ {status.pinLength} digits
              </span>
              {configuredMethodsCount > 1 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runAction(() => window.kinetix.security.removePin(), t('security.pinRemoved'))
                  }
                  className="text-[11px] font-medium text-red-400 hover:underline"
                >
                  {t('security.removeMethod')}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            type="password"
            inputMode="numeric"
            minLength={4}
            maxLength={12}
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
            placeholder={t('security.pinPlaceholder')}
            required
            className="rounded-lg border border-[#222b3d] bg-[#111621] px-3 py-1.5 text-xs text-slate-100 font-mono outline-none focus:border-blue-500"
          />
          <input
            type="password"
            inputMode="numeric"
            minLength={4}
            maxLength={12}
            value={pinConfirm}
            onChange={(e) => setPinConfirm(e.target.value.replace(/\D/g, ''))}
            placeholder={t('security.pinConfirmPlaceholder')}
            required
            className="rounded-lg border border-[#222b3d] bg-[#111621] px-3 py-1.5 text-xs text-slate-100 font-mono outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={busy || pinInput.length < 4}
            className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-40 transition"
          >
            {status.hasPin ? t('security.changePin') : t('security.setPin')}
          </button>
        </div>
      </form>

      {/* 2. 3x3 Pattern Lock */}
      <div className="rounded-xl border border-[#222b3d] bg-[#0b0e14] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Grid3X3 className="h-4 w-4 text-indigo-400" />
            <div>
              <h4 className="font-semibold text-slate-100">{t('security.patternTitle')}</h4>
              <p className="text-[11px] text-slate-400">{t('security.patternHint')}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {status.hasPattern && (
              <>
                <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 border border-emerald-500/30">
                  ✓ {t('common.active')}
                </span>
                {configuredMethodsCount > 1 && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runAction(
                        () => window.kinetix.security.removePattern(),
                        t('security.patternRemoved')
                      )
                    }
                    className="text-[11px] font-medium text-red-400 hover:underline"
                  >
                    {t('security.removeMethod')}
                  </button>
                )}
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setFirstPattern([]);
                setPatternStep((s) => (s === 'IDLE' ? 'DRAW_FIRST' : 'IDLE'));
              }}
              className="rounded-lg bg-[#161e2e] hover:bg-[#1f293d] px-3 py-1.5 text-xs font-semibold text-slate-200 border border-[#25324a] transition"
            >
              {patternStep !== 'IDLE'
                ? t('common.cancel')
                : status.hasPattern
                ? t('security.changePattern')
                : t('security.setPattern')}
            </button>
          </div>
        </div>

        {patternStep !== 'IDLE' && (
          <div className="mt-3 flex flex-col items-center gap-3 rounded-xl border border-[#1f293d] bg-[#101520] p-4">
            <div className="text-xs font-semibold text-blue-300">
              {patternStep === 'DRAW_FIRST'
                ? t('security.patternDrawFirst')
                : t('security.patternDrawConfirm')}
            </div>
            <PatternGrid
              size={210}
              disabled={busy}
              error={patternErr}
              onComplete={(pts) => void handlePatternDrawn(pts)}
            />
          </div>
        )}
      </div>

      {/* 3. Master Password */}
      <form
        onSubmit={handleSavePassword}
        className="rounded-xl border border-[#222b3d] bg-[#0b0e14] p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-purple-400" />
            <div>
              <h4 className="font-semibold text-slate-100">{t('security.passwordTitle')}</h4>
              <p className="text-[11px] text-slate-400">{t('security.passwordHint')}</p>
            </div>
          </div>
          {status.hasPassword && (
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 border border-emerald-500/30">
                ✓ {t('common.active')}
              </span>
              {configuredMethodsCount > 1 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runAction(
                      () => window.kinetix.security.removePassword(),
                      t('security.passwordRemoved')
                    )
                  }
                  className="text-[11px] font-medium text-red-400 hover:underline"
                >
                  {t('security.removeMethod')}
                </button>
              )}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            type="password"
            minLength={6}
            value={passInput}
            onChange={(e) => setPassInput(e.target.value)}
            placeholder={t('security.passwordPlaceholder')}
            required
            className="rounded-lg border border-[#222b3d] bg-[#111621] px-3 py-1.5 text-xs text-slate-100 outline-none focus:border-blue-500"
          />
          <input
            type="password"
            minLength={6}
            value={passConfirm}
            onChange={(e) => setPassConfirm(e.target.value)}
            placeholder={t('security.passwordConfirmPlaceholder')}
            required
            className="rounded-lg border border-[#222b3d] bg-[#111621] px-3 py-1.5 text-xs text-slate-100 outline-none focus:border-blue-500"
          />
          <button
            type="submit"
            disabled={busy || passInput.length < 6}
            className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-40 transition"
          >
            {status.hasPassword ? t('security.changePassword') : t('security.setPassword')}
          </button>
        </div>
      </form>

      {/* 4. OS Native Biometrics */}
      <div className="rounded-xl border border-[#222b3d] bg-[#0b0e14] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Fingerprint className="h-5 w-5 text-cyan-400" />
            <div>
              <h4 className="font-semibold text-slate-100">{t('security.biometricTitle')}</h4>
              <p className="text-[11px] text-slate-400">
                {t('security.biometricHint')} —{' '}
                <span className="font-semibold text-slate-200">{status.biometric.label}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {status.biometric.available && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleTestBiometric()}
                className="rounded-lg border border-[#25324a] bg-[#161e2e] px-3 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-[#1f293d]"
              >
                {t('security.biometricTest')}
              </button>
            )}
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-200">
              <input
                type="checkbox"
                disabled={busy || !status.enabled || !status.biometric.available}
                checked={status.biometricEnabled}
                onChange={(e) =>
                  void runAction(() =>
                    window.kinetix.security.updatePolicy({ biometricEnabled: e.target.checked })
                  )
                }
              />
              <span>{t('security.biometricToggle')}</span>
            </label>
          </div>
        </div>
      </div>

      {/* 5. Auto-Lock & Background Download Policy */}
      {status.enabled && (
        <div className="rounded-xl border border-[#222b3d] bg-[#0b0e14] p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 text-amber-400" />
            <h4 className="font-semibold text-slate-100">{t('security.autoLockTitle')}</h4>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {t('security.primaryMethod')}
              </label>
              <select
                value={status.primaryMethod}
                onChange={(e) =>
                  void runAction(() =>
                    window.kinetix.security.updatePolicy({
                      primaryMethod: e.target.value as LockMethod,
                    })
                  )
                }
                className="w-full rounded-lg border border-[#222b3d] bg-[#111621] px-3 py-1.5 text-xs text-slate-100 outline-none"
              >
                {status.hasPin && <option value="PIN">{t('security.methods.PIN')}</option>}
                {status.hasPattern && (
                  <option value="PATTERN">{t('security.methods.PATTERN')}</option>
                )}
                {status.hasPassword && (
                  <option value="PASSWORD">{t('security.methods.PASSWORD')}</option>
                )}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-slate-400">
                {t('security.autoLockIdle')}
              </label>
              <select
                value={status.autoLockMinutes}
                onChange={(e) =>
                  void runAction(() =>
                    window.kinetix.security.updatePolicy({
                      autoLockMinutes: Number(e.target.value),
                    })
                  )
                }
                className="w-full rounded-lg border border-[#222b3d] bg-[#111621] px-3 py-1.5 text-xs text-slate-100 outline-none"
              >
                <option value={0}>{t('security.idleNever')}</option>
                <option value={1}>{t('security.idleMinuteOne')}</option>
                <option value={5}>{t('security.idleMinutes', { count: 5 })}</option>
                <option value={15}>{t('security.idleMinutes', { count: 15 })}</option>
                <option value={30}>{t('security.idleMinutes', { count: 30 })}</option>
              </select>
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-1 text-xs text-slate-300">
            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={status.lockOnMinimize}
                onChange={(e) =>
                  void runAction(() =>
                    window.kinetix.security.updatePolicy({ lockOnMinimize: e.target.checked })
                  )
                }
              />
              <span>{t('security.lockOnMinimize')}</span>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={status.lockOnSystemSleep}
                onChange={(e) =>
                  void runAction(() =>
                    window.kinetix.security.updatePolicy({ lockOnSystemSleep: e.target.checked })
                  )
                }
              />
              <span>{t('security.lockOnSleep')}</span>
            </label>

            <label className="inline-flex cursor-pointer items-center gap-2">
              <input
                type="checkbox"
                checked={status.keepDownloadsActiveWhenLocked}
                onChange={(e) =>
                  void runAction(() =>
                    window.kinetix.security.updatePolicy({
                      keepDownloadsActiveWhenLocked: e.target.checked,
                    })
                  )
                }
              />
              <span className="text-emerald-300">{t('security.keepDownloadsActive')}</span>
            </label>
          </div>
        </div>
      )}

      {/* 6. AES-256-GCM Encrypted Local Vault */}
      <div className="rounded-xl border border-[#222b3d] bg-[#0b0e14] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <HardDrive className="h-5 w-5 text-emerald-400" />
            <div>
              <h4 className="font-semibold text-slate-100">{t('security.vaultTitle')}</h4>
              <p className="text-[11px] text-slate-400">
                {status.enabled ? t('security.vaultHint') : t('security.vaultNeedMethod')}
              </p>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-200">
            <input
              type="checkbox"
              disabled={busy || !status.enabled}
              checked={status.vaultEncrypted || vaultConfirmOpen}
              onChange={(e) => {
                if (e.target.checked) {
                  const defaultMethod: LockMethod = status.hasPin
                    ? 'PIN'
                    : status.hasPattern
                    ? 'PATTERN'
                    : 'PASSWORD';
                  setVaultVerifyMethod(defaultMethod);
                  setVaultVerifySecret('');
                  setVaultConfirmOpen(true);
                  setNotice(null);
                } else if (vaultConfirmOpen && !status.vaultEncrypted) {
                  setVaultConfirmOpen(false);
                } else {
                  void runAction(
                    () => window.kinetix.security.setVaultEncrypted(false),
                    t('security.vaultDisabledMsg')
                  );
                }
              }}
            />
            <span>{t('security.vaultToggle')}</span>
          </label>
        </div>

        {vaultConfirmOpen && !status.vaultEncrypted && (
          <div className="mt-3 space-y-3 rounded-xl border border-blue-500/35 bg-blue-950/20 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-blue-300">
                {t('security.vaultConfirmTitle')}
              </span>
              <button
                type="button"
                onClick={() => {
                  setVaultConfirmOpen(false);
                  setVaultVerifySecret('');
                }}
                className="text-[11px] text-slate-400 hover:text-white"
              >
                {t('common.cancel')}
              </button>
            </div>

            {configuredMethodsCount > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {status.hasPin && (
                  <button
                    type="button"
                    onClick={() => {
                      setVaultVerifyMethod('PIN');
                      setVaultVerifySecret('');
                    }}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                      vaultVerifyMethod === 'PIN'
                        ? 'bg-blue-600 text-white'
                        : 'bg-[#141a28] text-slate-300'
                    }`}
                  >
                    {t('security.methods.PIN')}
                  </button>
                )}
                {status.hasPattern && (
                  <button
                    type="button"
                    onClick={() => {
                      setVaultVerifyMethod('PATTERN');
                      setVaultVerifySecret('');
                    }}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                      vaultVerifyMethod === 'PATTERN'
                        ? 'bg-blue-600 text-white'
                        : 'bg-[#141a28] text-slate-300'
                    }`}
                  >
                    {t('security.methods.PATTERN')}
                  </button>
                )}
                {status.hasPassword && (
                  <button
                    type="button"
                    onClick={() => {
                      setVaultVerifyMethod('PASSWORD');
                      setVaultVerifySecret('');
                    }}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                      vaultVerifyMethod === 'PASSWORD'
                        ? 'bg-blue-600 text-white'
                        : 'bg-[#141a28] text-slate-300'
                    }`}
                  >
                    {t('security.methods.PASSWORD')}
                  </button>
                )}
              </div>
            )}

            {vaultVerifyMethod === 'PATTERN' ? (
              <div className="flex flex-col items-center gap-2">
                <PatternGrid
                  size={200}
                  disabled={busy}
                  error={vaultPatternErr}
                  onComplete={(pts) => {
                    if (pts.length < 4) {
                      setVaultPatternErr(true);
                      setTimeout(() => setVaultPatternErr(false), 600);
                      return;
                    }
                    void runAction(async () => {
                      try {
                        const next = await window.kinetix.security.setVaultEncrypted(true, {
                          method: 'PATTERN',
                          value: pts.join('-'),
                        });
                        setVaultConfirmOpen(false);
                        return next;
                      } catch (err) {
                        setVaultPatternErr(true);
                        setTimeout(() => setVaultPatternErr(false), 600);
                        throw err;
                      }
                    }, t('security.vaultEnabledMsg'));
                  }}
                />
              </div>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void runAction(async () => {
                    const next = await window.kinetix.security.setVaultEncrypted(true, {
                      method: vaultVerifyMethod,
                      value: vaultVerifySecret,
                    });
                    setVaultConfirmOpen(false);
                    setVaultVerifySecret('');
                    return next;
                  }, t('security.vaultEnabledMsg'));
                }}
                className="flex flex-wrap items-center gap-2"
              >
                <input
                  type="password"
                  inputMode={vaultVerifyMethod === 'PIN' ? 'numeric' : undefined}
                  value={vaultVerifySecret}
                  onChange={(e) =>
                    setVaultVerifySecret(
                      vaultVerifyMethod === 'PIN'
                        ? e.target.value.replace(/\D/g, '')
                        : e.target.value
                    )
                  }
                  placeholder={
                    vaultVerifyMethod === 'PIN'
                      ? t('security.enterPinPrompt')
                      : t('security.enterPasswordPrompt')
                  }
                  required
                  className="min-w-[200px] flex-1 rounded-lg border border-[#222b3d] bg-[#111621] px-3 py-1.5 text-xs text-slate-100 outline-none"
                />
                <button
                  type="submit"
                  disabled={busy || !vaultVerifySecret}
                  className="rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-40"
                >
                  {t('common.confirm')}
                </button>
              </form>
            )}
          </div>
        )}
      </div>

      {/* 7. Disable App Lock */}
      {status.enabled && (
        <div className="rounded-xl border border-red-500/35 bg-red-950/20 p-4">
          {!confirmDisable ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-red-300">{t('security.disableLockBtn')}</span>
              <button
                type="button"
                onClick={() => setConfirmDisable(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{t('security.disableLockBtn')}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="text-xs text-red-200">{t('security.disableConfirmMsg')}</p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void runAction(async () => {
                      const next = await window.kinetix.security.disableLock();
                      setConfirmDisable(false);
                      return next;
                    })
                  }
                  className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-500"
                >
                  {t('common.confirm')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDisable(false)}
                  className="rounded-lg bg-[#161c2a] px-3.5 py-1.5 text-xs text-slate-300 hover:bg-[#1f293d]"
                >
                  {t('common.cancel')}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
