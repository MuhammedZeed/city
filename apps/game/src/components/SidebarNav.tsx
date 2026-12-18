import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Building2,
  ClipboardCheck,
  FileText,
  FlaskConical,
  Globe2,
  Hammer,
  Headphones,
  LayoutGrid,
  Lock,
  PanelRightClose,
  PanelRightOpen,
  Settings,
  ShieldAlert,
  Store,
  Users,
  X,
} from 'lucide-react';
import {
  QUESTS_CATALOG,
  getMainBuildingLevel,
  isQuestConditionMet,
  normalizeGameUiTheme,
  GameState,
  NavSection,
} from '@enginora/shared';

interface SidebarNavProps {
  state: GameState;
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onOpenSettings?: () => void;
}

interface NavItem {
  id: NavSection;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  unlockMainLv?: number;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

export const SidebarNav: React.FC<SidebarNavProps> = ({
  state,
  activeSection,
  onSelectSection,
  onOpenSettings,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' &&
    window.innerWidth > window.innerHeight &&
    window.innerHeight <= 540
  );

  useEffect(() => {
    const syncLandscapeCollapse = () => {
      if (window.innerWidth > window.innerHeight && window.innerHeight <= 540) {
        setCollapsed(true);
        setMoreOpen(false);
      }
    };
    window.addEventListener('orientationchange', syncLandscapeCollapse);
    window.addEventListener('resize', syncLandscapeCollapse);
    return () => {
      window.removeEventListener('orientationchange', syncLandscapeCollapse);
      window.removeEventListener('resize', syncLandscapeCollapse);
    };
  }, []);

  const mainLv = getMainBuildingLevel(state);
  const unreadReports = state.reports.filter((r) => !r.read).length;
  const unreadSupport = state.supportTickets.filter((t) => t.unreadByPlayer).length;
  const claimableQuests = QUESTS_CATALOG.filter(
    (q) => !state.questClaims[q.id] && isQuestConditionMet(state, q.id)
  ).length;

  const uiTheme = normalizeGameUiTheme(state.adminConfig?.uiTheme);
  const isTopDock = uiTheme.menuLayout === 'top_dock';
  const isCompactSide = uiTheme.menuLayout === 'compact_side';
  const isFloatingCards = uiTheme.menuLayout === 'floating_cards';
  const isLeftSide = uiTheme.sidebarPosition === 'left';

  const groups: NavGroup[] = [
    {
      title: 'إدارة المدينة',
      items: [
        { id: 'city', label: 'خريطة المدينة', shortLabel: 'المدينة', icon: Building2 },
        { id: 'build', label: 'البناء والتطوير', shortLabel: 'البناء', icon: Hammer },
        { id: 'military', label: 'الجيش والدفاع', shortLabel: 'الجيش', icon: ShieldAlert },
        { id: 'research', label: 'الأبحاث والتقنية', shortLabel: 'الأبحاث', icon: FlaskConical, unlockMainLv: 6 },
      ],
    },
    {
      title: 'القيادة والعالم',
      items: [
        { id: 'world_map', label: 'خريطة العالم', shortLabel: 'العالم', icon: Globe2 },
        { id: 'alliances', label: 'التحالفات', shortLabel: 'التحالفات', icon: Users, unlockMainLv: 10 },
        { id: 'market', label: 'سوق التجارة', shortLabel: 'السوق', icon: Store, unlockMainLv: 10 },
      ],
    },
    {
      title: 'المتابعة والنظام',
      items: [
        { id: 'quests', label: 'المهام', shortLabel: 'المهام', icon: ClipboardCheck, badge: claimableQuests },
        { id: 'reports', label: 'التقارير', shortLabel: 'التقارير', icon: FileText, badge: unreadReports },
        { id: 'stats', label: 'إدارة المدينة والإحصاء', shortLabel: 'الإدارة', icon: BarChart3 },
        { id: 'support', label: 'الدعم والتذاكر', shortLabel: 'الدعم', icon: Headphones, badge: unreadSupport },
      ],
    },
  ];

  const primaryMobileIds: NavSection[] = ['city', 'build', 'world_map', 'military'];
  const allItems = groups.flatMap((g) => g.items);
  const primaryMobileItems = primaryMobileIds
    .map((id) => allItems.find((item) => item.id === id))
    .filter((item): item is NavItem => Boolean(item));
  const secondaryMobileItems = allItems.filter(
    (item) => !primaryMobileIds.includes(item.id)
  );
  const secondaryBadgeTotal = secondaryMobileItems.reduce(
    (sum, item) => sum + (item.badge ?? 0),
    0
  );
  const isSecondaryActive = secondaryMobileItems.some(
    (item) => item.id === activeSection
  );

  const handleSelect = (section: NavSection) => {
    setMoreOpen(false);
    onSelectSection(section);
  };

  if (isTopDock) {
    return (
      <nav
        aria-label="القائمة الرئيسية"
        className="eng-sidebar w-full shrink-0 bg-[#070E1C] eci-hairline-b flex flex-row items-center overflow-x-auto no-scrollbar px-2.5 py-1.5 gap-1.5 relative z-20"
      >
        {allItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          const isLocked = item.unlockMainLv !== undefined && mainLv < item.unlockMainLv;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`eng-nav-btn min-h-[34px] px-2.5 py-1 rounded flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                isActive
                  ? 'eng-nav-btn-active bg-[#1D4ED8]/30 text-white border-b-2 border-[#D4A338]'
                  : isLocked
                    ? 'text-slate-500 hover:bg-[#0F1D35]/60'
                    : 'text-slate-300 hover:bg-[#0F1D35] hover:text-amber-300'
              }`}
            >
              <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-amber-300' : 'text-slate-400'}`} />
              <span>{item.shortLabel}</span>
              {item.badge !== undefined && item.badge > 0 && (
                <span className="px-1.5 py-0.2 rounded-sm bg-[#D4A338] text-slate-950 font-num text-[10px] font-bold">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
        {onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="eng-nav-btn min-h-[34px] px-2.5 py-1 rounded flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:bg-[#0F1D35] hover:text-amber-300 whitespace-nowrap shrink-0 ms-auto"
          >
            <Settings className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span>الإعدادات</span>
          </button>
        )}
      </nav>
    );
  }

  return (
    <nav
      aria-label="القائمة الرئيسية"
      className={`eng-sidebar w-full ${
        collapsed
          ? 'md:w-16 landscape-phone:w-12'
          : isCompactSide
            ? 'md:w-40 lg:w-44 landscape-phone:w-40'
            : 'md:w-48 lg:w-52 landscape-phone:w-44'
      } shrink-0 bg-[#070E1C] border-b md:border-b-0 landscape-phone:border-b-0 landscape-phone:h-full ${
        isLeftSide ? 'md:border-r landscape-phone:border-r' : 'md:border-l landscape-phone:border-l'
      } border-slate-800/80 relative z-20 transition-[width] duration-200`}
    >
      {/* Portrait Mobile (< md & non-landscape): Clean 5-slot thumb bar without boxed clutter */}
      <div className="md:hidden landscape-phone:hidden grid grid-cols-5 gap-1 px-2 py-1">
        {primaryMobileItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`eng-nav-btn relative min-h-[42px] flex flex-col items-center justify-center gap-0.5 px-1 py-1 rounded text-[10px] font-bold transition-colors ${
                isActive
                  ? 'eng-nav-btn-active bg-[#1D4ED8]/25 text-white'
                  : 'text-slate-300 hover:bg-[#0F1D35] hover:text-amber-300'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-0 inset-x-2 h-[2px] bg-[#D4A338]"
                />
              )}
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isActive ? 'text-amber-300' : 'text-slate-400'
                }`}
              />
              <span className="truncate max-w-full">{item.shortLabel}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMoreOpen((v) => !v)}
          className={`relative min-h-[42px] flex flex-col items-center justify-center gap-0.5 px-1 py-1 rounded text-[10px] font-bold transition-colors ${
            moreOpen || isSecondaryActive
              ? 'bg-amber-500/15 text-amber-200'
              : 'text-slate-300 hover:bg-[#0F1D35] hover:text-amber-300'
          }`}
        >
          <LayoutGrid
            className={`w-4 h-4 shrink-0 ${
              moreOpen || isSecondaryActive ? 'text-amber-300' : 'text-slate-400'
            }`}
          />
          <span>المزيد</span>
          {secondaryBadgeTotal > 0 && (
            <span className="absolute top-0.5 left-1.5 min-w-[15px] h-4 px-1 rounded-sm bg-[#D4A338] text-slate-950 font-num text-[9px] font-extrabold flex items-center justify-center">
              {secondaryBadgeTotal}
            </span>
          )}
        </button>
      </div>

      {/* Mobile Secondary Menu Drawer */}
      {moreOpen && (
        <div className="md:hidden landscape-phone:hidden">
          <div
            onClick={() => setMoreOpen(false)}
            className="fixed inset-0 z-30 bg-black/60 backdrop-blur-xs"
          />
          <div className="fixed inset-x-2.5 top-[116px] z-40 rounded-md eci-surface-elevated p-3 space-y-2.5 max-h-[calc(100dvh-130px)] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 eci-hairline-b">
              <span className="text-xs font-bold text-amber-300">
                أقسام القيادة والنظام
              </span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="w-8 h-8 rounded hover:bg-[#152542] text-slate-300 flex items-center justify-center"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {secondaryMobileItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                const isLocked =
                  item.unlockMainLv !== undefined && mainLv < item.unlockMainLv;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    className={`min-h-[44px] flex items-center justify-between gap-2 px-2.5 py-2 rounded text-xs font-semibold transition-colors ${
                      isActive
                        ? 'bg-[#1D4ED8]/30 text-white border-r-[3px] border-r-[#D4A338]'
                        : isLocked
                          ? 'text-slate-500 hover:bg-[#0A1426]'
                          : 'text-slate-200 hover:bg-[#152542]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive
                            ? 'text-amber-300'
                            : isLocked
                              ? 'text-slate-600'
                              : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate">{item.shortLabel}</span>
                    </span>
                    {item.badge !== undefined && item.badge > 0 ? (
                      <span className="px-1.5 py-0.5 text-[10px] font-num font-bold rounded-sm bg-[#D4A338] text-slate-950 shrink-0">
                        {item.badge}
                      </span>
                    ) : isLocked ? (
                      <span className="inline-flex items-center gap-0.5 text-[9px] font-num text-slate-500 shrink-0">
                        <Lock className="w-3 h-3" />
                        <span>{item.unlockMainLv}</span>
                      </span>
                    ) : null}
                  </button>
                );
              })}
              {onOpenSettings && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    onOpenSettings();
                  }}
                  className="min-h-[44px] flex items-center gap-2 px-2.5 py-2 rounded text-xs font-semibold text-slate-200 hover:bg-[#152542] transition-colors"
                >
                  <Settings className="w-4 h-4 text-slate-400 shrink-0" />
                  <span>الإعدادات</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Desktop, Tablet & Landscape Phone: Collapsible Strategic Command Rail */}
      <div className="hidden md:flex landscape-phone:flex flex-col h-full justify-between">
        {/* Collapse / Expand Header */}
        <div
          className={`flex items-center ${
            collapsed ? 'justify-center px-1.5 landscape-phone:px-1' : 'justify-between px-3'
          } py-2 landscape-phone:py-1 eci-hairline-b shrink-0`}
        >
          {!collapsed && (
            <span className="text-[10px] font-bold tracking-wider text-amber-300/90">
              قائمة القيادة
            </span>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="w-7 h-7 landscape-phone:w-6 landscape-phone:h-6 rounded flex items-center justify-center text-slate-400 hover:text-amber-300 hover:bg-[#0F1D35] transition-colors"
            title={collapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'}
            aria-label={collapsed ? 'توسيع القائمة' : 'طي القائمة'}
          >
            {collapsed ? (
              <PanelRightOpen className="w-4 h-4" />
            ) : (
              <PanelRightClose className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Logical Groups */}
        <div className="flex-1 overflow-y-auto no-scrollbar py-2 landscape-phone:py-1 px-1.5 landscape-phone:px-1 space-y-3 landscape-phone:space-y-1">
          {groups.map((group, groupIdx) => (
            <div key={group.title} className="space-y-0.5">
              {!collapsed && !isCompactSide ? (
                <div className="px-2.5 pt-1 pb-1 text-[10px] font-bold text-slate-500 tracking-wide">
                  {group.title}
                </div>
              ) : (
                groupIdx > 0 && <div className="mx-2 my-1.5 landscape-phone:my-1 h-px bg-slate-800/80" />
              )}

              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                const isLocked =
                  item.unlockMainLv !== undefined && mainLv < item.unlockMainLv;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    title={
                      collapsed
                        ? `${item.label}${isLocked ? ` (يتطلب رئيسي ${item.unlockMainLv})` : ''}`
                        : undefined
                    }
                    className={`eng-nav-btn relative w-full min-h-[38px] landscape-phone:min-h-[30px] flex items-center ${
                      collapsed ? 'justify-center px-1' : 'justify-between px-2.5'
                    } py-1.5 landscape-phone:py-1 rounded text-xs font-semibold transition-colors whitespace-nowrap ${
                      isActive
                        ? 'eng-nav-btn-active bg-[#1D4ED8]/25 text-white'
                        : isFloatingCards
                          ? 'bg-[#0A1426] border border-slate-800/80 text-slate-200 hover:bg-[#0F1D35] hover:text-amber-300'
                          : isLocked
                            ? 'text-slate-500 hover:bg-[#0F1D35]/60 hover:text-slate-300'
                            : 'text-slate-300 hover:bg-[#0F1D35] hover:text-amber-300'
                    }`}
                  >
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute right-0 top-1 bottom-1 w-[3px] rounded-l bg-[#D4A338]"
                      />
                    )}
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          isActive
                            ? 'text-amber-300'
                            : isLocked
                              ? 'text-slate-600'
                              : 'text-slate-400'
                        }`}
                      />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </span>

                    {!collapsed && item.badge !== undefined && item.badge > 0 ? (
                      <span className="px-1.5 py-0.5 text-[10px] font-num font-bold rounded-sm bg-[#D4A338] text-slate-950 shrink-0">
                        {item.badge}
                      </span>
                    ) : !collapsed && !isCompactSide && isLocked ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-num text-slate-500 shrink-0">
                        <Lock className="w-3 h-3 shrink-0" />
                        <span>{item.unlockMainLv}</span>
                      </span>
                    ) : null}

                    {collapsed && item.badge !== undefined && item.badge > 0 && (
                      <span className="absolute top-1 left-1 w-2 h-2 rounded-sm bg-[#D4A338]" />
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Footer Settings Shortcut */}
        {onOpenSettings && (
          <div className="p-1.5 landscape-phone:p-1 eci-hairline-t shrink-0">
            <button
              type="button"
              onClick={onOpenSettings}
              title={collapsed ? 'الإعدادات' : undefined}
              className={`w-full min-h-[36px] landscape-phone:min-h-[30px] flex items-center ${
                collapsed ? 'justify-center px-1' : 'gap-2.5 px-2.5'
              } py-1.5 landscape-phone:py-1 rounded text-xs font-semibold text-slate-300 hover:bg-[#0F1D35] hover:text-amber-300 transition-colors`}
            >
              <Settings className="w-4 h-4 text-slate-400 shrink-0" />
              {!collapsed && <span>الإعدادات</span>}
            </button>
          </div>
        )}
      </div>
    </nav>
  );
};
