import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Code2,
  Crown,
  Download,
  Eye,
  Hammer,
  Layout,
  Palette,
  RotateCcw,
  Save,
  ShieldAlert,
  Sparkles,
  Store,
  Upload,
} from 'lucide-react';
import {
  AdminConfig,
  DEFAULT_GAME_UI_THEME,
  GAME_UI_THEME_PRESETS,
  GameUiThemeConfig,
  UiButtonShape,
  UiCardSurfaceStyle,
  UiMenuLayoutMode,
  UiVisualPresetId,
  formatKsaDateTime,
  normalizeGameUiTheme,
  sanitizeCustomUiCss,
} from '@enginora/shared';

interface UiThemeStudioPanelProps {
  adminConfig: AdminConfig;
  busyAction?: boolean;
  onSaveUiTheme: (theme: GameUiThemeConfig, summary: string) => Promise<boolean>;
}

const MENU_LAYOUT_OPTIONS: {
  id: UiMenuLayoutMode;
  label: string;
  desc: string;
}[] = [
  {
    id: 'classic_side',
    label: 'قائمة جانبية قياسية',
    desc: 'شريط جانبي كامل بأسماء الأقسام والمجموعات الواضحة.',
  },
  {
    id: 'compact_side',
    label: 'قائمة جانبية مضغوطة',
    desc: 'شريط جانبي رشيق يعرض الأيقونات مع عناوين مختصرة لتوسيع الخريطة.',
  },
  {
    id: 'top_dock',
    label: 'شريط تنقل أفقي علوي',
    desc: 'نقل قائمة الأقسام إلى شريط أفقي أنيق أعلى الشاشة.',
  },
  {
    id: 'floating_cards',
    label: 'بطاقات قوائم بارزة',
    desc: 'أزرار قوائم منفصلة بإطارات وظلال بارزة وحدود واضحة.',
  },
];

const CARD_STYLE_OPTIONS: { id: UiCardSurfaceStyle; label: string }[] = [
  { id: 'glass_dark', label: 'زجاجي داكن شفاف' },
  { id: 'solid_royal', label: 'داكن معتم صلب' },
  { id: 'obsidian_gold', label: 'أوبسيديان بإطار ذهبي' },
  { id: 'emerald_steel', label: 'فولاذي زمردي' },
];

const BUTTON_SHAPE_OPTIONS: { id: UiButtonShape; label: string }[] = [
  { id: 'rounded', label: 'حواف ناعمة' },
  { id: 'sharp', label: 'زوايا هندسية حادة' },
  { id: 'pill', label: 'أزرار كبسولية مستديرة' },
];

const CSS_SNIPPETS: { label: string; code: string }[] = [
  {
    label: 'أزرار ذهبية بارزة',
    code: `.eng-nav-btn-active, .eng-btn-primary {\n  box-shadow: 0 6px 18px -4px rgba(245, 158, 11, 0.45);\n  border: 1px solid var(--eng-accent);\n}\n.eng-nav-btn:hover {\n  transform: translateX(-2px);\n}`,
  },
  {
    label: 'بطاقات فاخرة بحدود متوهجة',
    code: `.glass-panel {\n  border-color: var(--eng-accent);\n  box-shadow: 0 12px 32px -10px rgba(0, 0, 0, 0.75);\n}\n.eng-topbar {\n  border-bottom: 2px solid var(--eng-accent);\n}`,
  },
  {
    label: 'شريط قوائم بتدرج ملكي',
    code: `.eng-sidebar {\n  background: linear-gradient(180deg, var(--eng-surface), var(--eng-panel));\n}\n.eng-nav-btn {\n  transition: all 0.2s ease;\n}`,
  },
];

export const UiThemeStudioPanel: React.FC<UiThemeStudioPanelProps> = ({
  adminConfig,
  busyAction = false,
  onSaveUiTheme,
}) => {
  const savedTheme = useMemo(
    () => normalizeGameUiTheme(adminConfig.uiTheme),
    [adminConfig.uiTheme]
  );

  const [draft, setDraft] = useState<GameUiThemeConfig>(savedTheme);
  const [dirty, setDirty] = useState(false);
  const [studioMode, setStudioMode] = useState<'visual' | 'code'>('visual');
  const [previewScope, setPreviewScope] = useState<'inside' | 'outside'>('inside');
  const [jsonCodeText, setJsonCodeText] = useState(() =>
    JSON.stringify(savedTheme, null, 2)
  );
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(
    null
  );

  useEffect(() => {
    if (!dirty) {
      setDraft(savedTheme);
      setJsonCodeText(JSON.stringify(savedTheme, null, 2));
    }
  }, [savedTheme, dirty]);

  const updateDraft = (patch: Partial<GameUiThemeConfig>) => {
    setDirty(true);
    setFeedback(null);
    setDraft((prev) => {
      const next = { ...prev, ...patch };
      setJsonCodeText(JSON.stringify(next, null, 2));
      return next;
    });
  };

  const applyPreset = (presetId: UiVisualPresetId) => {
    const preset = GAME_UI_THEME_PRESETS[presetId];
    if (!preset) return;
    updateDraft(preset.patch);
  };

  const effectiveButtonRadius =
    draft.buttonShape === 'pill'
      ? 999
      : draft.buttonShape === 'sharp'
        ? 4
        : draft.buttonRadiusPx;

  const safePreviewCss = useMemo(() => {
    const raw = sanitizeCustomUiCss(draft.customCss);
    // Scope preview rules cleanly inside .eng-preview-scope
    return raw.replace(
      /(^|\})\s*([^{}@]+)\s*\{/g,
      (_m, closeBrace: string, selector: string) => {
        const scopedSelectors = selector
          .split(',')
          .map((s) => {
            const trimmed = s.trim();
            if (!trimmed) return trimmed;
            if (trimmed.startsWith('.eng-preview-scope')) return trimmed;
            if (trimmed === ':root' || trimmed === 'body' || trimmed === 'html') {
              return '.eng-preview-scope';
            }
            return `.eng-preview-scope ${trimmed}`;
          })
          .join(', ');
        return `${closeBrace}\n${scopedSelectors} {`;
      }
    );
  }, [draft.customCss]);

  const handleSave = async () => {
    setFeedback(null);
    const normalized = normalizeGameUiTheme(draft);
    const ok = await onSaveUiTheme(
      normalized,
      'تحديث تصميم القوائم والأزرار وطريقة عرض صفحات اللعبة'
    );
    if (ok) {
      setDirty(false);
      setDraft(normalized);
      setFeedback({
        text: 'تم حفظ تصميم القوائم والأزرار وطريقة العرض وتطبيقه مباشرة في اللعبة.',
      });
    } else {
      setFeedback({
        text: 'تعذر حفظ تصميم الواجهة. يرجى المحاولة مرة أخرى.',
        isError: true,
      });
    }
  };

  const handleResetDefault = async () => {
    setFeedback(null);
    const resetTheme = normalizeGameUiTheme(DEFAULT_GAME_UI_THEME);
    setDraft(resetTheme);
    setJsonCodeText(JSON.stringify(resetTheme, null, 2));
    const ok = await onSaveUiTheme(
      resetTheme,
      'استعادة المظهر الافتراضي لقوائم وأزرار اللعبة'
    );
    if (ok) {
      setDirty(false);
      setFeedback({ text: 'تمت استعادة المظهر الافتراضي للقوائم والأزرار بنجاح.' });
    }
  };

  const handleApplyJsonCode = () => {
    try {
      const parsed = JSON.parse(jsonCodeText) as Partial<GameUiThemeConfig>;
      const normalized = normalizeGameUiTheme(parsed);
      setDraft(normalized);
      setJsonCodeText(JSON.stringify(normalized, null, 2));
      setDirty(true);
      setFeedback({
        text: 'تمت قراءة كود المظهر وتطبيقه في المعاينة الحية. اضغط «حفظ وتطبيق» لاعتماده للاعبين.',
      });
    } catch {
      setFeedback({
        text: 'صيغة كود JSON غير صالحة. تأكد من الأقواس والفواصل ثم أعد المحاولة.',
        isError: true,
      });
    }
  };

  const handleExportThemeJson = () => {
    const blob = new Blob([JSON.stringify(draft, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'enginora-ui-theme.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const previewCardBg =
    draft.cardStyle === 'solid_royal'
      ? draft.panelBgColor
      : draft.cardStyle === 'obsidian_gold'
        ? '#141210E6'
        : draft.cardStyle === 'emerald_steel'
          ? '#071F1AE6'
          : `${draft.panelBgColor}CC`;

  return (
    <div className="space-y-4 text-xs">
      {/* Studio Top Bar */}
      <div className="glass-panel p-4 rounded-2xl border border-amber-500/35 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold text-amber-300 flex items-center gap-2">
            <Layout className="w-4 h-4" />
            <span>استوديو القوائم والأزرار وطريقة عرض صفحات اللعبة</span>
          </h4>
          <p className="text-[11px] text-slate-300 mt-1">
            تعديل شكل القوائم من الداخل والخارج، تصميم الأزرار والبطاقات، الألوان، وأسلوب عرض الصفحات عبر المعاينة التفاعلية أو عبر الكود المخصص.
          </p>
          {savedTheme.updatedAt && (
            <div className="text-[10px] text-emerald-300 mt-1 font-num">
              آخر تحديث محفوظ: {savedTheme.updatedBy || 'الإدارة'} ·{' '}
              {formatKsaDateTime(savedTheme.updatedAt)}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800">
            <button
              type="button"
              onClick={() => setStudioMode('visual')}
              className={`min-h-[34px] px-3 py-1 rounded-lg font-bold flex items-center gap-1.5 ${
                studioMode === 'visual'
                  ? 'bg-[#1D4ED8] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>محرر المعاينة المرئي</span>
            </button>
            <button
              type="button"
              onClick={() => setStudioMode('code')}
              className={`min-h-[34px] px-3 py-1 rounded-lg font-bold flex items-center gap-1.5 ${
                studioMode === 'code'
                  ? 'bg-[#1D4ED8] text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>وضع الكود (CSS / JSON)</span>
            </button>
          </div>

          <button
            type="button"
            disabled={busyAction}
            onClick={() => void handleResetDefault()}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-rose-950/65 hover:bg-rose-900/75 border border-rose-500/45 text-rose-200 font-bold flex items-center gap-1.5 disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>افتراضي</span>
          </button>

          <button
            type="button"
            disabled={busyAction}
            onClick={() => void handleSave()}
            className="min-h-[38px] px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold flex items-center gap-1.5 shadow"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{busyAction ? 'جارٍ الحفظ...' : 'حفظ وتطبيق في اللعبة'}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            feedback.isError
              ? 'bg-rose-950/60 border-rose-500/50 text-rose-200'
              : 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Workspace Split: Controls/Code + Live Interactive Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* Left/Right Controls Column */}
        <div className="xl:col-span-6 space-y-4">
          {studioMode === 'visual' ? (
            <>
              {/* 1. Quick Presets */}
              <div className="glass-panel p-4 rounded-2xl border border-slate-700/70 space-y-3">
                <div className="font-bold text-slate-100 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>قوالب مظهر سريعة</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(Object.keys(GAME_UI_THEME_PRESETS) as UiVisualPresetId[]).map(
                    (pid) => {
                      const preset = GAME_UI_THEME_PRESETS[pid];
                      const active = draft.presetId === pid;
                      return (
                        <button
                          key={pid}
                          type="button"
                          onClick={() => applyPreset(pid)}
                          className={`p-3 rounded-xl border text-right transition-colors space-y-1 ${
                            active
                              ? 'bg-amber-500/15 border-amber-400 text-amber-100'
                              : 'bg-slate-950/75 border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold">{preset.name}</span>
                            <span className="flex items-center gap-1">
                              <span
                                className="w-3 h-3 rounded-full border border-white/25"
                                style={{ backgroundColor: preset.patch.primaryColor }}
                              />
                              <span
                                className="w-3 h-3 rounded-full border border-white/25"
                                style={{ backgroundColor: preset.patch.accentColor }}
                              />
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {preset.subtitle}
                          </div>
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              {/* 2. Menu Layout & Page Arrangement */}
              <div className="glass-panel p-4 rounded-2xl border border-slate-700/70 space-y-3">
                <div className="font-bold text-slate-100 flex items-center gap-1.5">
                  <Layout className="w-4 h-4 text-sky-300" />
                  <span>طريقة عرض القوائم والصفحات</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {MENU_LAYOUT_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateDraft({ menuLayout: opt.id })}
                      className={`p-2.5 rounded-xl border text-right transition-colors ${
                        draft.menuLayout === opt.id
                          ? 'bg-[#1D4ED8]/25 border-blue-400 text-white'
                          : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <div className="font-bold">{opt.label}</div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {opt.desc}
                      </div>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">
                      موضع القائمة الجانبية
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { id: 'right', label: 'يمين الشاشة' },
                          { id: 'left', label: 'يسار الشاشة' },
                        ] as const
                      ).map((pos) => (
                        <button
                          key={pos.id}
                          type="button"
                          onClick={() => updateDraft({ sidebarPosition: pos.id })}
                          className={`min-h-[34px] rounded-lg border font-bold ${
                            draft.sidebarPosition === pos.id
                              ? 'bg-sky-600 border-sky-400 text-white'
                              : 'bg-slate-950 border-slate-800 text-slate-300'
                          }`}
                        >
                          {pos.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">
                      شكل الشريط العلوي
                    </label>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'standard', label: 'قياسي' },
                          { id: 'compact', label: 'مضغوط' },
                          { id: 'elevated', label: 'بارز' },
                        ] as const
                      ).map((tb) => (
                        <button
                          key={tb.id}
                          type="button"
                          onClick={() => updateDraft({ topbarStyle: tb.id })}
                          className={`min-h-[34px] rounded-lg border font-bold text-[11px] ${
                            draft.topbarStyle === tb.id
                              ? 'bg-sky-600 border-sky-400 text-white'
                              : 'bg-slate-950 border-slate-800 text-slate-300'
                          }`}
                        >
                          {tb.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. Surfaces, Buttons, Colors & Radii */}
              <div className="glass-panel p-4 rounded-2xl border border-slate-700/70 space-y-3.5">
                <div className="font-bold text-slate-100">
                  شكل الأزرار والبطاقات والألوان
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">
                      ملمس البطاقات والقوائم
                    </label>
                    <select
                      value={draft.cardStyle}
                      onChange={(e) =>
                        updateDraft({
                          cardStyle: e.target.value as UiCardSurfaceStyle,
                        })
                      }
                      className="w-full min-h-[38px] px-2.5 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 font-bold"
                    >
                      {CARD_STYLE_OPTIONS.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1">
                      شكل الأزرار
                    </label>
                    <select
                      value={draft.buttonShape}
                      onChange={(e) =>
                        updateDraft({
                          buttonShape: e.target.value as UiButtonShape,
                        })
                      }
                      className="w-full min-h-[38px] px-2.5 rounded-xl bg-slate-950 border border-slate-700 text-slate-100 font-bold"
                    >
                      {BUTTON_SHAPE_OPTIONS.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Color Pickers */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-800">
                  {(
                    [
                      { key: 'primaryColor', label: 'لون الأزرار الرئيسي' },
                      { key: 'accentColor', label: 'لون التمييز والذهب' },
                      { key: 'surfaceBgColor', label: 'خلفية القوائم' },
                      { key: 'panelBgColor', label: 'خلفية البطاقات' },
                      { key: 'borderColor', label: 'لون الحدود' },
                      { key: 'textColor', label: 'لون النصوص' },
                    ] as const
                  ).map((item) => (
                    <label
                      key={item.key}
                      className="p-2 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="text-[11px] font-semibold text-slate-200">
                        {item.label}
                      </span>
                      <input
                        type="color"
                        value={draft[item.key]}
                        onChange={(e) => updateDraft({ [item.key]: e.target.value })}
                        className="w-7 h-7 rounded border border-slate-600 bg-transparent cursor-pointer shrink-0"
                      />
                    </label>
                  ))}
                </div>

                {/* Sliders */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800 font-num">
                  <div>
                    <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                      <span>استدارة القوائم والبطاقات</span>
                      <strong className="text-amber-300">{draft.panelRadiusPx}px</strong>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={28}
                      value={draft.panelRadiusPx}
                      onChange={(e) =>
                        updateDraft({ panelRadiusPx: Number(e.target.value) })
                      }
                      className="w-full accent-amber-400"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                      <span>استدارة الأزرار</span>
                      <strong className="text-amber-300">{draft.buttonRadiusPx}px</strong>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      value={draft.buttonRadiusPx}
                      onChange={(e) =>
                        updateDraft({ buttonRadiusPx: Number(e.target.value) })
                      }
                      className="w-full accent-amber-400"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                      <span>ضبابية الخلفية الزجاجية</span>
                      <strong className="text-sky-300">{draft.glassBlurPx}px</strong>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={24}
                      value={draft.glassBlurPx}
                      onChange={(e) =>
                        updateDraft({ glassBlurPx: Number(e.target.value) })
                      }
                      className="w-full accent-sky-400"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] text-slate-300 mb-1">
                      <span>حجم القوائم والنصوص</span>
                      <strong className="text-emerald-300">{draft.uiScalePct}%</strong>
                    </div>
                    <input
                      type="range"
                      min={90}
                      max={112}
                      value={draft.uiScalePct}
                      onChange={(e) =>
                        updateDraft({ uiScalePct: Number(e.target.value) })
                      }
                      className="w-full accent-emerald-400"
                    />
                  </div>
                </div>
              </div>
            </>
          ) : (
            /* Code Editing Mode (CSS + JSON) */
            <div className="space-y-4">
              <div className="glass-panel p-4 rounded-2xl border border-slate-700/70 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-slate-100 flex items-center gap-1.5">
                      <Code2 className="w-4 h-4 text-sky-300" />
                      <span>كود تنسيق القوائم والأزرار والصفحات (CSS)</span>
                    </div>
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      اكتب قواعد CSS مخصصة للتحكم الدقيق في شكل القوائم والأزرار والبطاقات والصفحات من الداخل والخارج.
                    </p>
                  </div>
                </div>

                {/* Quick Snippets */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] text-slate-400">نماذج سريعة:</span>
                  {CSS_SNIPPETS.map((snip) => (
                    <button
                      key={snip.label}
                      type="button"
                      onClick={() =>
                        updateDraft({
                          customCss: draft.customCss
                            ? `${draft.customCss.trim()}\n\n${snip.code}`
                            : snip.code,
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-[10px] text-amber-300 font-semibold"
                    >
                      + {snip.label}
                    </button>
                  ))}
                </div>

                <div
                  dir="ltr"
                  className="p-2.5 rounded-xl bg-slate-950/90 border border-slate-800 text-[10px] font-mono text-sky-300 leading-relaxed"
                >
                  Classes: .eng-topbar .eng-sidebar .eng-nav-btn .eng-nav-btn-active .eng-main-stage .glass-panel .glass-subpanel .eng-btn-primary .eng-auth-screen .eng-auth-card
                  <br />
                  Vars: var(--eng-primary) var(--eng-accent) var(--eng-surface) var(--eng-panel) var(--eng-radius-panel) var(--eng-radius-btn)
                </div>

                <textarea
                  dir="ltr"
                  rows={10}
                  value={draft.customCss}
                  onChange={(e) => updateDraft({ customCss: e.target.value })}
                  placeholder={`/* مثال لتطوير شكل الأزرار والقوائم */\n.eng-nav-btn-active {\n  border: 1px solid var(--eng-accent);\n  box-shadow: 0 4px 16px rgba(245, 158, 11, 0.3);\n}`}
                  className="w-full p-3 rounded-xl bg-[#040812] border border-slate-700 text-emerald-200 font-mono text-[11px] leading-relaxed"
                />
              </div>

              {/* Theme JSON Import/Export */}
              <div className="glass-panel p-4 rounded-2xl border border-slate-700/70 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-slate-200">
                    ملف إعدادات المظهر (JSON) — تصدير / استيراد
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleExportThemeJson}
                      className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sky-300 font-bold flex items-center gap-1 text-[10px]"
                    >
                      <Download className="w-3 h-3" />
                      <span>تصدير JSON</span>
                    </button>
                    <label className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300 font-bold flex items-center gap-1 text-[10px] cursor-pointer">
                      <Upload className="w-3 h-3" />
                      <span>استيراد JSON</span>
                      <input
                        type="file"
                        accept=".json,application/json"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            setJsonCodeText(String(reader.result ?? ''));
                          };
                          reader.readAsText(file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>

                <textarea
                  dir="ltr"
                  rows={6}
                  value={jsonCodeText}
                  onChange={(e) => setJsonCodeText(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#040812] border border-slate-800 text-slate-200 font-mono text-[10px]"
                />
                <button
                  type="button"
                  onClick={handleApplyJsonCode}
                  className="min-h-[34px] px-3 py-1.5 rounded-lg bg-[#1D4ED8] hover:bg-blue-600 text-white font-bold text-[11px]"
                >
                  تطبيق كود JSON على المعاينة
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Live Interactive Preview Column */}
        <div className="xl:col-span-6 space-y-3 sticky top-3">
          <div className="glass-panel p-3.5 rounded-2xl border border-amber-500/35 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-bold text-amber-300 flex items-center gap-1.5">
                <Eye className="w-4 h-4" />
                <span>المعاينة الحية التفاعلية للعبة</span>
              </div>

              <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-950 border border-slate-800">
                <button
                  type="button"
                  onClick={() => setPreviewScope('inside')}
                  className={`px-2.5 py-1 rounded-md text-[10px] font-bold ${
                    previewScope === 'inside'
                      ? 'bg-[#1D4ED8] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  اللعبة من الداخل (القوائم)
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewScope('outside')}
                  className={`px-2.5 py-1 rounded-md text-[10px] font-bold ${
                    previewScope === 'outside'
                      ? 'bg-[#1D4ED8] text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  شاشة الدخول من الخارج
                </button>
              </div>
            </div>

            {/* Scoped Dynamic Preview CSS */}
            {safePreviewCss && <style>{safePreviewCss}</style>}

            <div
              className="eng-preview-scope rounded-xl overflow-hidden border"
              style={
                {
                  '--eng-primary': draft.primaryColor,
                  '--eng-accent': draft.accentColor,
                  '--eng-surface': draft.surfaceBgColor,
                  '--eng-panel': draft.panelBgColor,
                  '--eng-border': draft.borderColor,
                  '--eng-text': draft.textColor,
                  '--eng-radius-panel': `${draft.panelRadiusPx}px`,
                  '--eng-radius-btn': `${effectiveButtonRadius}px`,
                  backgroundColor: draft.surfaceBgColor,
                  borderColor: draft.borderColor,
                  color: draft.textColor,
                  fontSize: `${draft.uiScalePct}%`,
                } as React.CSSProperties
              }
            >
              {previewScope === 'inside' ? (
                <div className="min-h-[380px] flex flex-col">
                  {/* Mock Topbar */}
                  <div
                    className={`eng-topbar flex items-center justify-between gap-2 px-3 border-b ${
                      draft.topbarStyle === 'compact'
                        ? 'py-1.5'
                        : draft.topbarStyle === 'elevated'
                          ? 'py-3 shadow-lg'
                          : 'py-2'
                    }`}
                    style={{
                      backgroundColor: draft.surfaceBgColor,
                      borderColor:
                        draft.topbarStyle === 'elevated'
                          ? draft.accentColor
                          : draft.borderColor,
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-7 h-7 flex items-center justify-center"
                        style={{
                          backgroundColor: draft.primaryColor,
                          borderRadius: `${effectiveButtonRadius}px`,
                          border: `1px solid ${draft.accentColor}`,
                        }}
                      >
                        <Crown className="w-4 h-4 text-amber-200" />
                      </span>
                      <span className="font-bold text-xs" style={{ color: draft.accentColor }}>
                        ENGINORA CITY
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        className="eng-btn-primary px-2.5 py-1 text-[10px] font-bold text-white"
                        style={{
                          backgroundColor: draft.primaryColor,
                          borderRadius: `${effectiveButtonRadius}px`,
                        }}
                      >
                        المتجر والباقات
                      </button>
                    </div>
                  </div>

                  {/* Mock Middle Body */}
                  <div
                    className={`flex-1 flex ${
                      draft.menuLayout === 'top_dock'
                        ? 'flex-col'
                        : draft.sidebarPosition === 'left'
                          ? 'flex-row-reverse'
                          : 'flex-row'
                    }`}
                  >
                    {/* Mock Sidebar / Top Dock */}
                    <div
                      className={`eng-sidebar border-slate-800 p-2 flex gap-1.5 ${
                        draft.menuLayout === 'top_dock'
                          ? 'flex-row overflow-x-auto border-b'
                          : draft.menuLayout === 'compact_side'
                            ? 'w-20 flex-col border-l border-r'
                            : 'w-40 flex-col border-l border-r'
                      }`}
                      style={{
                        backgroundColor: draft.surfaceBgColor,
                        borderColor: draft.borderColor,
                      }}
                    >
                      {[
                        { label: 'خريطة المدينة', icon: Building2, active: true },
                        { label: 'البناء', icon: Hammer, active: false },
                        { label: 'الجيش', icon: ShieldAlert, active: false },
                        { label: 'السوق', icon: Store, active: false },
                      ].map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.label}
                            type="button"
                            className={`flex items-center gap-1.5 px-2.5 py-1.5 text-[10px] font-bold transition-all ${
                              item.active
                                ? 'eng-nav-btn eng-nav-btn-active text-white'
                                : 'eng-nav-btn text-slate-300'
                            } ${
                              draft.menuLayout === 'compact_side'
                                ? 'flex-col justify-center text-center'
                                : ''
                            }`}
                            style={{
                              backgroundColor: item.active
                                ? draft.primaryColor
                                : draft.menuLayout === 'floating_cards'
                                  ? previewCardBg
                                  : 'transparent',
                              border: `1px solid ${
                                item.active
                                  ? draft.accentColor
                                  : draft.menuLayout === 'floating_cards'
                                    ? draft.borderColor
                                    : 'transparent'
                              }`,
                              borderRadius: `${effectiveButtonRadius}px`,
                            }}
                          >
                            <Icon className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Mock Main Stage */}
                    <div className="eng-main-stage flex-1 p-3 space-y-2.5">
                      <div
                        className="glass-panel p-3 space-y-2"
                        style={{
                          background: previewCardBg,
                          borderColor: draft.borderColor,
                          borderRadius: `${draft.panelRadiusPx}px`,
                          backdropFilter: `blur(${draft.glassBlurPx}px)`,
                        }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-xs" style={{ color: draft.accentColor }}>
                            المبنى الرئيسي — مستوى 10
                          </span>
                          <span className="text-[10px] opacity-75">معاينة البطاقة</span>
                        </div>
                        <p className="text-[10px] opacity-85 leading-relaxed">
                          هكذا ستظهر القوائم الداخلية والنوافذ وأزرار التفاعل للاعبين داخل اللعبة بعد الحفظ.
                        </p>
                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            className="eng-btn-primary px-3 py-1.5 text-[10px] font-bold text-white"
                            style={{
                              backgroundColor: draft.primaryColor,
                              borderRadius: `${effectiveButtonRadius}px`,
                            }}
                          >
                            ترقية المبنى الآن
                          </button>
                          <button
                            type="button"
                            className="px-3 py-1.5 text-[10px] font-bold border"
                            style={{
                              borderColor: draft.accentColor,
                              color: draft.accentColor,
                              borderRadius: `${effectiveButtonRadius}px`,
                            }}
                          >
                            تفاصيل الموارد
                          </button>
                        </div>
                      </div>

                      <div
                        className="glass-subpanel p-2.5 flex items-center justify-between text-[10px]"
                        style={{
                          backgroundColor: `${draft.surfaceBgColor}B3`,
                          borderColor: draft.borderColor,
                          borderRadius: `${Math.max(6, draft.panelRadiusPx - 4)}px`,
                        }}
                      >
                        <span>شريط الحالة والمعلومات الفرعية</span>
                        <span style={{ color: draft.accentColor }}>نشط</span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                /* Outside Login / Auth Screen Preview */
                <div className="eng-auth-screen min-h-[380px] p-5 flex items-center justify-center bg-[radial-gradient(circle_at_top,rgba(29,78,216,0.22),transparent_60%)]">
                  <div
                    className="eng-auth-card w-full max-w-sm p-4 space-y-3 border"
                    style={{
                      background: previewCardBg,
                      borderColor: draft.borderColor,
                      borderRadius: `${draft.panelRadiusPx}px`,
                      backdropFilter: `blur(${draft.glassBlurPx}px)`,
                    }}
                  >
                    <div className="flex items-center gap-2">
                      <Crown className="w-5 h-5" style={{ color: draft.accentColor }} />
                      <div>
                        <div className="font-bold text-xs" style={{ color: draft.accentColor }}>
                          ENGINORA CITY — بوابة الدخول
                        </div>
                        <div className="text-[10px] opacity-75">
                          معاينة الشكل الخارجي لبطاقة التسجيل والدخول
                        </div>
                      </div>
                    </div>

                    <div
                      className="p-2 text-[10px] border opacity-80"
                      style={{
                        backgroundColor: draft.surfaceBgColor,
                        borderColor: draft.borderColor,
                        borderRadius: `${effectiveButtonRadius}px`,
                      }}
                    >
                      اسم القائد أو البريد الإلكتروني...
                    </div>

                    <button
                      type="button"
                      className="eng-btn-primary w-full py-2 text-[11px] font-bold text-white"
                      style={{
                        backgroundColor: draft.primaryColor,
                        borderRadius: `${effectiveButtonRadius}px`,
                      }}
                    >
                      دخول إلى المدينة
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
