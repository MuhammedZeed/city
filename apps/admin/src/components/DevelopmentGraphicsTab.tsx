import React, { useMemo, useState } from 'react';
import {
  Download,
  Eye,
  Image as ImageIcon,
  Layers,
  Layout,
  Map as MapIcon,
  Paintbrush,
  RotateCcw,
  Search,
  Sparkles,
  Upload,
  UserCircle2,
  X,
} from 'lucide-react';
import {
  AdminConfig,
  GAME_GRAPHIC_ASSETS_CATALOG,
  GameGraphicAssetKey,
  GameGraphicCategory,
  GameUiThemeConfig,
  formatKsaDateTime,
  resolveGameGraphicUrl,
} from '@enginora/shared';
import { UiThemeStudioPanel } from './UiThemeStudioPanel';

interface DevelopmentGraphicsTabProps {
  adminConfig: AdminConfig;
  apiBaseUrl: string;
  gameAppUrl: string;
  busyAction?: boolean;
  onUploadGraphic: (assetKey: GameGraphicAssetKey, file: File) => Promise<boolean>;
  onResetGraphic: (assetKey: GameGraphicAssetKey) => Promise<boolean>;
  onSaveUiTheme: (theme: GameUiThemeConfig, summary: string) => Promise<boolean>;
}

const CATEGORY_TABS: {
  id: 'all' | GameGraphicCategory;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'all', label: 'جميع الملفات', icon: Layers },
  { id: 'buildings', label: 'المباني', icon: Paintbrush },
  { id: 'maps', label: 'الخرائط والخلفيات', icon: MapIcon },
  { id: 'characters', label: 'الشخصيات والأيقونات', icon: UserCircle2 },
];

export const DevelopmentGraphicsTab: React.FC<DevelopmentGraphicsTabProps> = ({
  adminConfig,
  apiBaseUrl,
  gameAppUrl,
  busyAction = false,
  onUploadGraphic,
  onResetGraphic,
  onSaveUiTheme,
}) => {
  const [subTab, setSubTab] = useState<'ui_studio' | 'graphics'>('ui_studio');
  const [category, setCategory] = useState<'all' | GameGraphicCategory>('all');
  const [search, setSearch] = useState('');
  const [activeAssetKey, setActiveAssetKey] = useState<GameGraphicAssetKey | null>(null);
  const [lightbox, setLightbox] = useState<{ url: string; title: string } | null>(null);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(
    null
  );

  const overrides = adminConfig.graphicOverrides ?? {};
  const customizedCount = useMemo(
    () =>
      GAME_GRAPHIC_ASSETS_CATALOG.filter(
        (asset) => (overrides[asset.key]?.version ?? 0) > 0
      ).length,
    [overrides]
  );

  const filteredAssets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return GAME_GRAPHIC_ASSETS_CATALOG.filter((asset) => {
      if (category !== 'all' && asset.category !== category) return false;
      if (!q) return true;
      return (
        asset.title.toLowerCase().includes(q) ||
        asset.key.toLowerCase().includes(q) ||
        asset.usageNote.toLowerCase().includes(q)
      );
    });
  }, [category, search]);

  const handleFileChange = async (
    assetKey: GameGraphicAssetKey,
    title: string,
    file?: File | null
  ) => {
    if (!file) return;
    setFeedback(null);
    setActiveAssetKey(assetKey);
    try {
      const ok = await onUploadGraphic(assetKey, file);
      if (ok) {
        setFailedImages((prev) => ({ ...prev, [assetKey]: false }));
        setFeedback({
          text: `تم تحديث «${title}» وتفعيله فورًا ليظهر للاعبين داخل اللعبة.`,
        });
      }
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'تعذر رفع ملف الجرافيك.',
        isError: true,
      });
    } finally {
      setActiveAssetKey(null);
    }
  };

  const handleReset = async (assetKey: GameGraphicAssetKey, title: string) => {
    setFeedback(null);
    setActiveAssetKey(assetKey);
    try {
      const ok = await onResetGraphic(assetKey);
      if (ok) {
        setFailedImages((prev) => ({ ...prev, [assetKey]: false }));
        setFeedback({
          text: `تمت استعادة «${title}» إلى النسخة الافتراضية الأصلية.`,
        });
      }
    } finally {
      setActiveAssetKey(null);
    }
  };

  const handleDownloadAsset = async (
    assetKey: GameGraphicAssetKey,
    url: string,
    mime?: string
  ) => {
    const ext = mime?.includes('png')
      ? 'png'
      : mime?.includes('webp')
        ? 'webp'
        : 'jpg';
    const fileName = `${assetKey}.${ext}`;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('download failed');
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(objUrl), 1500);
    } catch {
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noreferrer';
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
  };

  return (
    <div className="space-y-4 text-xs">
      {/* Sub-Tab Switcher inside Development & Maintenance */}
      <div className="glass-panel p-3 sm:p-4 rounded-2xl border border-amber-500/35 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-amber-300 flex items-center gap-2">
            <Paintbrush className="w-4 h-4" />
            <span>استوديو التطوير والصيانة المرئية للعبة</span>
          </h3>
          <p className="text-[11px] text-slate-300 mt-0.5">
            تطوير الجرافيك وتخصيص القوائم والأزرار وطريقة عرض صفحات اللعبة من الداخل والخارج، مع تطبيق فوري في اللعبة.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('ui_studio')}
            className={`min-h-[40px] px-3.5 py-2 rounded-xl font-bold flex items-center gap-2 border transition-colors ${
              subTab === 'ui_studio'
                ? 'bg-[#1D4ED8] border-blue-400 text-white shadow'
                : 'bg-slate-900/90 border-slate-700 text-slate-300 hover:text-white'
            }`}
          >
            <Layout className="w-4 h-4" />
            <span>تصميم القوائم والأزرار والصفحات (معاينة + كود)</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('graphics')}
            className={`min-h-[40px] px-3.5 py-2 rounded-xl font-bold flex items-center gap-2 border transition-colors ${
              subTab === 'graphics'
                ? 'bg-[#1D4ED8] border-blue-400 text-white shadow'
                : 'bg-slate-900/90 border-slate-700 text-slate-300 hover:text-white'
            }`}
          >
            <ImageIcon className="w-4 h-4" />
            <span>ملفات الجرافيك والصور ({GAME_GRAPHIC_ASSETS_CATALOG.length})</span>
          </button>
        </div>
      </div>

      {subTab === 'ui_studio' ? (
        <UiThemeStudioPanel
          adminConfig={adminConfig}
          busyAction={busyAction}
          onSaveUiTheme={onSaveUiTheme}
        />
      ) : (
        <>
          {/* Header & Guidelines */}
          <div className="glass-panel p-4 sm:p-5 rounded-2xl border border-amber-500/35 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold text-amber-300 flex items-center gap-2">
                  <Paintbrush className="w-4 h-4" />
                  <span>ملفات الجرافيك للمباني والخرائط والشخصيات</span>
                </h4>
                <p className="text-[11px] text-slate-300 mt-1">
                  معاينة وتنزيل وتحديث جميع الأصول البصرية في اللعبة (المباني، الخرائط، والشخصيات). أي ملف يتم رفعه هنا ينعكس تلقائيًا داخل اللعبة لجميع اللاعبين.
                </p>
              </div>

              <div className="flex items-center gap-2 font-num">
                <div className="px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-slate-200">
                  إجمالي الملفات: <strong className="text-amber-300">{GAME_GRAPHIC_ASSETS_CATALOG.length}</strong>
                </div>
                <div className="px-3 py-1.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200">
                  ملفات مطوّرة: <strong>{customizedCount}</strong>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-sky-950/35 border border-sky-500/30 text-[11px] text-sky-200 leading-relaxed flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
              <div>
                <strong>ملاحظة التطوير:</strong> لصور المباني يُنصح برفع ملف PNG بخلفية شفافة أو JPG بخلفية بيضاء موحّدة ليتم دمجها بسلاسة فوق خريطة المدينة. ولصورة «أرضية وخريطة المدينة الرئيسية» حافظ على توزيع مواضع المربعات حتى تتطابق المباني مع مواقعها بدقة.
              </div>
            </div>

            {/* Category Filter + Search */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORY_TABS.map((ct) => {
              const Icon = ct.icon;
              const active = category === ct.id;
              return (
                <button
                  key={ct.id}
                  type="button"
                  onClick={() => setCategory(ct.id)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl font-bold flex items-center gap-1.5 border transition-colors ${
                    active
                      ? 'bg-[#1D4ED8] border-blue-400 text-white'
                      : 'bg-slate-900/90 border-slate-700 text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{ct.label}</span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث باسم المبنى أو الخريطة..."
              className="w-full min-h-[38px] pr-8 pl-3 py-1.5 rounded-xl bg-slate-950/90 border border-slate-700 text-slate-100"
            />
          </div>
        </div>

        {feedback && (
          <div
            className={`p-3 rounded-xl border text-xs font-semibold ${
              feedback.isError
                ? 'bg-rose-950/60 border-rose-500/50 text-rose-200'
                : 'bg-emerald-950/60 border-emerald-500/50 text-emerald-200'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </div>

      {/* Assets Grid */}
      {filteredAssets.length === 0 ? (
        <div className="glass-panel p-8 rounded-2xl text-center text-slate-400">
          لا توجد ملفات جرافيك مطابقة للبحث الحالي.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredAssets.map((asset) => {
            const override = overrides[asset.key];
            const isCustomized = Boolean(override && override.version > 0);
            const fallbackDefaultUrl = `${gameAppUrl.replace(/\/+$/, '')}${asset.defaultPath}`;
            const activeUrl = resolveGameGraphicUrl(
              asset.key,
              fallbackDefaultUrl,
              adminConfig,
              apiBaseUrl
            );
            const isRowBusy = activeAssetKey === asset.key;
            const imgFailed = Boolean(failedImages[asset.key]);

            return (
              <div
                key={asset.key}
                className={`glass-panel rounded-2xl border overflow-hidden flex flex-col justify-between ${
                  isCustomized ? 'border-emerald-500/55' : 'border-slate-700/70'
                }`}
              >
                <div>
                  {/* Preview Container */}
                  <div className="relative h-44 bg-[#0B1222] bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:14px_14px] border-b border-slate-800 flex items-center justify-center overflow-hidden p-2">
                    {!imgFailed ? (
                      <img
                        src={activeUrl}
                        alt={asset.title}
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [asset.key]: true }))
                        }
                        className="max-w-full max-h-full object-contain rounded-lg"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-1.5 text-slate-500">
                        <ImageIcon className="w-8 h-8" />
                        <span className="text-[11px]">تعذرت المعاينة الحالية — يمكنك رفع ملف جديد</span>
                      </div>
                    )}

                    <div className="absolute top-2 right-2 flex items-center gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                          isCustomized
                            ? 'bg-emerald-950/90 border-emerald-400/60 text-emerald-300'
                            : 'bg-slate-900/90 border-slate-600 text-slate-300'
                        }`}
                      >
                        {isCustomized ? `نسخة مطوّرة v${override?.version}` : 'النسخة الافتراضية'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setLightbox({ url: activeUrl, title: asset.title })}
                      title="تكبير المعاينة"
                      className="absolute bottom-2 left-2 w-8 h-8 rounded-lg bg-slate-950/85 hover:bg-slate-900 border border-slate-700 text-slate-200 flex items-center justify-center"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Metadata */}
                  <div className="p-3.5 space-y-2">
                    <div>
                      <h4 className="font-bold text-sm text-slate-100">{asset.title}</h4>
                      <div className="text-[10px] font-num text-slate-500 mt-0.5">
                        {asset.key}
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      {asset.usageNote}
                    </p>

                    <div className="text-[10px] text-amber-300/90 bg-amber-950/25 border border-amber-500/25 rounded-lg px-2.5 py-1.5">
                      المقاس الموصى به: <span className="font-num">{asset.recommendedSize}</span>
                    </div>

                    {isCustomized && override && (
                      <div className="text-[10px] text-emerald-300/90 bg-emerald-950/30 border border-emerald-500/30 rounded-lg px-2.5 py-1.5 space-y-0.5 font-num">
                        <div>
                          آخر تطوير بواسطة: <strong>{override.updatedBy}</strong> ·{' '}
                          {formatKsaDateTime(override.updatedAt)}
                        </div>
                        {(override.width || override.byteSize) && (
                          <div className="text-slate-300">
                            {override.width && override.height
                              ? `${override.width}×${override.height} px · `
                              : ''}
                            {override.byteSize
                              ? `${Math.max(1, Math.round(override.byteSize / 1024))} KB`
                              : ''}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Actions */}
                <div className="px-3.5 pb-3.5 pt-2 border-t border-slate-800/80 flex flex-wrap items-center gap-2">
                  <label
                    className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-xl font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      isRowBusy || busyAction
                        ? 'bg-slate-800 text-slate-400 cursor-not-allowed'
                        : 'bg-[#1D4ED8] hover:bg-blue-600 text-white'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5 shrink-0" />
                    <span>{isRowBusy ? 'جارٍ الرفع...' : 'رفع / تطوير الملف'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={isRowBusy || busyAction}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        void handleFileChange(asset.key, asset.title, file);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>

                  <button
                    type="button"
                    disabled={isRowBusy}
                    onClick={() =>
                      void handleDownloadAsset(asset.key, activeUrl, override?.mime)
                    }
                    title="تنزيل الملف الحالي للتعديل"
                    className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sky-300 font-bold flex items-center gap-1"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>تنزيل</span>
                  </button>

                  {isCustomized && (
                    <button
                      type="button"
                      disabled={isRowBusy || busyAction}
                      onClick={() => void handleReset(asset.key, asset.title)}
                      title="استعادة الصورة الافتراضية"
                      className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-rose-950/60 hover:bg-rose-900/70 border border-rose-500/45 text-rose-200 font-bold flex items-center gap-1 disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>افتراضي</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Lightbox Modal */}
      {lightbox && (
        <div
          onClick={() => setLightbox(null)}
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-4xl max-h-[88dvh] bg-[#0B1222] p-3 rounded-2xl border border-slate-700 space-y-2"
          >
            <div className="flex items-center justify-between gap-3 px-1">
              <span className="font-bold text-sm text-amber-300">{lightbox.title}</span>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label="إغلاق المعاينة"
                className="w-8 h-8 rounded-full bg-slate-900 border border-slate-700 text-white flex items-center justify-center hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={lightbox.url}
              alt={lightbox.title}
              className="max-h-[76dvh] max-w-full rounded-xl border border-slate-800 object-contain mx-auto"
            />
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};
