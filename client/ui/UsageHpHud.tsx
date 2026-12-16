import type {
  AccountUsageLimits,
  AccountUsageWindow,
  CodexUsageLimits,
  GeminiUsageLimits,
  HookProvider,
} from '../../shared/protocol.ts';
import type { HpDirection } from './types.ts';

interface UsageHpHudProps {
  codexCount: number;
  antigravityCount: number;
  codexUsage: CodexUsageLimits | null | undefined;
  geminiUsage: GeminiUsageLimits | null | undefined;
  nowMs: number;
  direction: HpDirection;
  lowHpThreshold: number;
  codexLive: boolean;
  antigravityLive: boolean;
  onClickProvider?: (provider: HookProvider) => void;
}

function formatAccountReset(resetsAt: number | null, nowMs: number): string {
  if (resetsAt === null) return 'RESET TIME UNAVAILABLE';
  const minutes = Math.ceil(Math.max(0, resetsAt - nowMs) / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes / 60) % 24;
  const remainder = String(minutes % 60).padStart(2, '0');
  return `RST ${days ? `${days}d ` : ''}${hours}h${remainder}m`;
}

function formatWindowLabel(minutes: number | null | undefined, fallback: string): string {
  if (!minutes) return fallback;
  if (minutes === 10_080) return 'WEEKLY';
  if (minutes === 1_440) return 'DAILY';
  return minutes % 60 === 0 ? `${minutes / 60}H` : `${minutes}M`;
}

function hpColor(remainingPct: number, lowHpThreshold: number) {
  if (remainingPct <= lowHpThreshold) return { className: 'hp-val-crit', fill: '#ef4444' };
  if (remainingPct <= 50) return { className: 'hp-val-mid', fill: '#f59e0b' };
  return { className: 'hp-val-ok', fill: '#22c55e' };
}

function isUsageCritical(
  usage: AccountUsageLimits | null | undefined,
  lowHpThreshold: number,
): boolean {
  if (!usage) return false;
  const windows = [usage.primary, usage.secondary];
  return windows.some((w) => w !== null && 100 - w.usedPercent <= lowHpThreshold);
}

function HpEmblem({
  code,
  activeCount,
  live,
}: {
  code: 'CX' | 'AG';
  activeCount: number;
  live: boolean;
}) {
  return (
    <div className={`hp-emblem hp-emblem-${code.toLowerCase()}`}>
      <span className="hp-emblem-code">{code}</span>
      <span className="hp-emblem-count">&times;{activeCount}</span>
      <span className={`hp-emblem-led ${live || activeCount > 0 ? 'led-live' : 'led-idle'}`} />
    </div>
  );
}

function HpTrack({ percent, fill }: { percent: number; fill: string }) {
  const width = `${percent}%`;
  return (
    <div className="hp-track" aria-hidden="true">
      <div className="hp-trail" style={{ width }} />
      <div className="hp-fill" style={{ width, backgroundColor: fill }} />
      <div className="hp-ticks" />
    </div>
  );
}

function AccountLimitRow({
  limit,
  fallbackLabel,
  direction,
  lowHpThreshold,
  nowMs,
}: {
  limit: AccountUsageWindow | null;
  fallbackLabel: string;
  direction: HpDirection;
  lowHpThreshold: number;
  nowMs: number;
}) {
  const label = formatWindowLabel(limit?.durationMinutes, fallbackLabel);

  if (!limit) {
    return (
      <div className="hp-codex-window hp-footer-row">
        <span>{label}</span>
        <span>UNAVAILABLE</span>
      </div>
    );
  }

  const remaining = 100 - limit.usedPercent;
  const percent = direction === 'remaining' ? remaining : limit.usedPercent;
  const tone = hpColor(remaining, lowHpThreshold);
  return (
    <div className="hp-codex-window">
      <div className="hp-header-row">
        <span>{label}</span>
        <span className={`hp-val ${tone.className}`}>
          {Math.round(percent)}% {direction === 'remaining' ? 'LEFT' : 'USED'}
        </span>
      </div>
      <HpTrack percent={percent} fill={tone.fill} />
      <div
        className="hp-footer-row"
        title={limit.resetsAt ? new Date(limit.resetsAt).toLocaleString() : undefined}
      >
        {formatAccountReset(limit.resetsAt, nowMs)}
      </div>
    </div>
  );
}

function AccountUsagePlate({
  code,
  title,
  titleClass,
  usageLabel,
  activeCount,
  live,
  usage,
  primaryFallback,
  secondaryFallback,
  direction,
  lowHpThreshold,
  nowMs,
  onClick,
}: {
  code: 'CX' | 'AG';
  title: string;
  titleClass: string;
  usageLabel: string;
  activeCount: number;
  live: boolean;
  usage: AccountUsageLimits | null | undefined;
  primaryFallback: string;
  secondaryFallback: string;
  direction: HpDirection;
  lowHpThreshold: number;
  nowMs: number;
  onClick?: () => void;
}) {
  const critical = isUsageCritical(usage, lowHpThreshold);

  return (
    <button
      type="button"
      className={`game-panel hp-unit-plate ${critical ? 'hp-critical-frame' : ''}`}
      onClick={onClick}
    >
      <HpEmblem code={code} activeCount={activeCount} live={live} />
      <div className="hp-body">
        <div className="hp-header-row">
          <span className={`hp-title ${titleClass}`}>{title}</span>
        </div>
        {usage ? (
          <>
            <AccountLimitRow
              limit={usage.primary}
              fallbackLabel={primaryFallback}
              direction={direction}
              lowHpThreshold={lowHpThreshold}
              nowMs={nowMs}
            />
            <AccountLimitRow
              limit={usage.secondary}
              fallbackLabel={secondaryFallback}
              direction={direction}
              lowHpThreshold={lowHpThreshold}
              nowMs={nowMs}
            />
          </>
        ) : (
          <div className="hp-footer-row">
            {usage === undefined
              ? `READING ${usageLabel} USAGE`
              : `${usageLabel} USAGE UNAVAILABLE`}
          </div>
        )}
      </div>
    </button>
  );
}

export function UsageHpHud({
  codexCount,
  antigravityCount,
  codexUsage,
  geminiUsage,
  nowMs,
  direction,
  lowHpThreshold,
  codexLive,
  antigravityLive,
  onClickProvider,
}: UsageHpHudProps) {
  return (
    <div className="hud-top-left">
      <AccountUsagePlate
        code="CX"
        title="CODEX"
        titleClass="text-cx"
        usageLabel="CODEX"
        activeCount={codexCount}
        live={codexLive}
        usage={codexUsage}
        primaryFallback="5H"
        secondaryFallback="WEEKLY"
        direction={direction}
        lowHpThreshold={lowHpThreshold}
        nowMs={nowMs}
        onClick={() => onClickProvider?.('codex')}
      />
      <AccountUsagePlate
        code="AG"
        title="GEMINI"
        titleClass="text-ag"
        usageLabel="GEMINI"
        activeCount={antigravityCount}
        live={antigravityLive}
        usage={geminiUsage}
        primaryFallback="5H"
        secondaryFallback="WEEKLY"
        direction={direction}
        lowHpThreshold={lowHpThreshold}
        nowMs={nowMs}
        onClick={() => onClickProvider?.('antigravity')}
      />
    </div>
  );
}
