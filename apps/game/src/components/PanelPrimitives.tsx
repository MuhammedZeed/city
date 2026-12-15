import React from 'react';
import { Clock, Loader2, Pickaxe, Trees, Wheat } from 'lucide-react';
import { formatDurationArabic, formatNumber, ResourceBundle } from '@enginora/shared';

/* -------------------------------------------------------------------------- */
/*  ENGINORA COMMAND INTERFACE — Unified Command Button System (6 Variants)   */
/* -------------------------------------------------------------------------- */

export type CommandButtonVariant =
  | 'primary'
  | 'secondary'
  | 'military'
  | 'economy'
  | 'danger'
  | 'disabled';

export type CommandButtonSize = 'xs' | 'sm' | 'md';

export interface CommandButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: CommandButtonVariant;
  size?: CommandButtonSize;
  icon?: React.ComponentType<{ className?: string }>;
  iconPosition?: 'start' | 'end';
  selected?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
}

const SIZE_CLASSES: Record<CommandButtonSize, string> = {
  xs: 'min-h-[32px] px-2.5 py-1 text-[11px] gap-1.5 rounded',
  sm: 'min-h-[38px] px-3.5 py-1.5 text-xs gap-2 rounded-md',
  md: 'min-h-[44px] px-4 py-2 text-xs gap-2 rounded-md',
};

export const CommandButton: React.FC<CommandButtonProps> = ({
  variant = 'primary',
  size = 'sm',
  icon: Icon,
  iconPosition = 'start',
  selected = false,
  loading = false,
  fullWidth = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}) => {
  const isDisabled = Boolean(disabled || loading || variant === 'disabled');
  const effectiveVariant: CommandButtonVariant = isDisabled ? 'disabled' : variant;

  const variantClasses: Record<CommandButtonVariant, string> = {
    primary: selected
      ? 'bg-[#2563EB] text-white border border-amber-300/80 ring-1 ring-amber-400/40'
      : 'bg-[#1D4ED8] hover:bg-[#2563EB] active:bg-[#1E40AF] text-white border border-blue-400/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]',
    secondary: selected
      ? 'bg-[#152542] text-amber-200 border border-amber-400/65'
      : 'bg-[#0C172B] hover:bg-[#13223D] active:bg-[#091223] text-slate-200 border border-slate-700/85 hover:border-slate-500/80',
    military: selected
      ? 'bg-[#991B1B] text-white border border-amber-400/80 border-r-[3px] border-r-amber-400'
      : 'bg-[#7F1D1D]/90 hover:bg-[#991B1B] active:bg-[#6B1818] text-rose-50 border border-rose-500/45 border-r-[3px] border-r-rose-400',
    economy: selected
      ? 'bg-[#14532D] text-amber-200 border border-amber-400/75'
      : 'bg-[#0C3B28]/90 hover:bg-[#115137] active:bg-[#092E1F] text-emerald-100 border border-emerald-500/45 border-r-[3px] border-r-amber-400/80',
    danger: selected
      ? 'bg-[#B91C1C] text-white border border-rose-300'
      : 'bg-[#3F1219]/85 hover:bg-[#7F1D1D] active:bg-[#5F131A] text-rose-200 hover:text-white border border-rose-500/50',
    disabled:
      'bg-[#0A1221] text-slate-500 border border-slate-800/90 cursor-not-allowed opacity-75',
  };

  const iconEl = loading ? (
    <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
  ) : Icon ? (
    <Icon className="w-3.5 h-3.5 shrink-0" />
  ) : null;

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      aria-pressed={selected || undefined}
      className={`inline-flex items-center justify-center font-bold tracking-tight transition-colors duration-150 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70 ${
        !isDisabled ? 'active:translate-y-px cursor-pointer' : ''
      } ${SIZE_CLASSES[size]} ${variantClasses[effectiveVariant]} ${
        fullWidth ? 'w-full' : ''
      } ${className}`}
      {...rest}
    >
      {iconPosition === 'start' && iconEl}
      {children}
      {iconPosition === 'end' && iconEl}
    </button>
  );
};

/* -------------------------------------------------------------------------- */
/*  Hairline Dividers, Command Groups & Tactical Status Indicators            */
/* -------------------------------------------------------------------------- */

interface CommandDividerProps {
  label?: string;
  rightSlot?: React.ReactNode;
  className?: string;
}

export const CommandDivider: React.FC<CommandDividerProps> = ({
  label,
  rightSlot,
  className = '',
}) => {
  if (!label && !rightSlot) {
    return <div className={`h-px w-full bg-slate-800/85 ${className}`} role="separator" />;
  }
  return (
    <div className={`flex items-center gap-3 ${className}`} role="separator">
      {label && (
        <span className="text-[11px] font-bold tracking-wide text-amber-300/95 shrink-0">
          {label}
        </span>
      )}
      <div className="h-px flex-1 bg-slate-800/90" />
      {rightSlot && <div className="shrink-0 flex items-center gap-2">{rightSlot}</div>}
    </div>
  );
};

interface CommandGroupProps {
  title: string;
  subtitle?: string;
  icon?: React.ComponentType<{ className?: string }>;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const CommandGroup: React.FC<CommandGroupProps> = ({
  title,
  subtitle,
  icon: Icon,
  rightSlot,
  children,
  className = '',
}) => {
  return (
    <section className={`space-y-3 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800/90">
        <div className="flex items-center gap-2 min-w-0">
          {Icon && <Icon className="w-4 h-4 text-amber-400 shrink-0" />}
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-100 truncate">{title}</h3>
            {subtitle && (
              <p className="text-[11px] text-slate-400 leading-snug">{subtitle}</p>
            )}
          </div>
        </div>
        {rightSlot && <div className="shrink-0 flex items-center gap-2">{rightSlot}</div>}
      </div>
      <div>{children}</div>
    </section>
  );
};

export type CommandTagTone = 'gold' | 'royal' | 'economy' | 'danger' | 'neutral';

interface CommandStatusTagProps {
  tone?: CommandTagTone;
  icon?: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
  className?: string;
}

const TAG_TONE_CLASSES: Record<CommandTagTone, string> = {
  gold: 'bg-amber-500/12 text-amber-300 border-amber-500/35',
  royal: 'bg-blue-500/12 text-sky-300 border-blue-500/35',
  economy: 'bg-emerald-500/12 text-emerald-300 border-emerald-500/35',
  danger: 'bg-rose-500/12 text-rose-300 border-rose-500/35',
  neutral: 'bg-slate-800/75 text-slate-300 border-slate-700/80',
};

export const CommandStatusTag: React.FC<CommandStatusTagProps> = ({
  tone = 'neutral',
  icon: Icon,
  children,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[11px] font-semibold leading-tight whitespace-nowrap ${TAG_TONE_CLASSES[tone]} ${className}`}
    >
      {Icon && <Icon className="w-3 h-3 shrink-0" />}
      <span>{children}</span>
    </span>
  );
};

interface CommandMetricRowProps {
  label: string;
  value: React.ReactNode;
  valueTone?: CommandTagTone;
  className?: string;
}

const VALUE_TONE_CLASSES: Record<CommandTagTone, string> = {
  gold: 'text-amber-300',
  royal: 'text-sky-300',
  economy: 'text-emerald-300',
  danger: 'text-rose-300',
  neutral: 'text-slate-100',
};

export const CommandMetricRow: React.FC<CommandMetricRowProps> = ({
  label,
  value,
  valueTone = 'neutral',
  className = '',
}) => {
  return (
    <div
      className={`flex items-center justify-between gap-3 py-1.5 border-b border-slate-800/70 last:border-b-0 text-xs ${className}`}
    >
      <span className="text-slate-400">{label}</span>
      <span className={`font-num font-bold ${VALUE_TONE_CLASSES[valueTone]}`}>{value}</span>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  Command Header & Resource Cost Row (De-carded Architectural Layout)       */
/* -------------------------------------------------------------------------- */

interface PanelHeaderProps {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  subtitle: string;
  rightSlot?: React.ReactNode;
}

export const PanelHeader: React.FC<PanelHeaderProps> = ({
  icon: Icon,
  title,
  subtitle,
  rightSlot,
}) => {
  return (
    <header className="pb-3.5 border-b border-slate-800/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-md bg-[#0B172C] border border-amber-500/40 border-r-[3px] border-r-amber-400 flex items-center justify-center shrink-0">
          <Icon className="w-5 h-5 text-amber-300" />
        </div>
        <div className="min-w-0 space-y-0.5">
          <h2 className="text-base sm:text-xl font-bold text-slate-100 leading-snug tracking-tight">
            {title}
          </h2>
          <p className="text-xs text-slate-400 leading-relaxed max-w-2xl">
            {subtitle}
          </p>
        </div>
      </div>

      {rightSlot && (
        <div className="shrink-0 flex flex-wrap items-center gap-2 max-w-full">
          {rightSlot}
        </div>
      )}
    </header>
  );
};

interface ResourceCostRowProps {
  cost: ResourceBundle;
  currentResources: ResourceBundle;
  durationSec?: number;
}

export const ResourceCostRow: React.FC<ResourceCostRowProps> = ({
  cost,
  currentResources,
  durationSec,
}) => {
  const hasWheat = currentResources.wheat >= cost.wheat;
  const hasWood = currentResources.wood >= cost.wood;
  const hasIron = currentResources.iron >= cost.iron;

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-num">
      <span
        className={`inline-flex items-center gap-1 font-semibold ${
          hasWheat ? 'text-amber-300' : 'text-rose-400'
        }`}
        title="القمح المطلوب"
      >
        <Wheat className="w-3.5 h-3.5 shrink-0" />
        <span>{formatNumber(cost.wheat)}</span>
      </span>
      <span className="h-3 w-px bg-slate-800" aria-hidden="true" />
      <span
        className={`inline-flex items-center gap-1 font-semibold ${
          hasWood ? 'text-emerald-300' : 'text-rose-400'
        }`}
        title="الخشب المطلوب"
      >
        <Trees className="w-3.5 h-3.5 shrink-0" />
        <span>{formatNumber(cost.wood)}</span>
      </span>
      <span className="h-3 w-px bg-slate-800" aria-hidden="true" />
      <span
        className={`inline-flex items-center gap-1 font-semibold ${
          hasIron ? 'text-sky-300' : 'text-rose-400'
        }`}
        title="الحديد المطلوب"
      >
        <Pickaxe className="w-3.5 h-3.5 shrink-0" />
        <span>{formatNumber(cost.iron)}</span>
      </span>
      {durationSec !== undefined && (
        <span className="inline-flex items-center gap-1 text-slate-300 ms-auto">
          <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span>{formatDurationArabic(durationSec)}</span>
        </span>
      )}
    </div>
  );
};
