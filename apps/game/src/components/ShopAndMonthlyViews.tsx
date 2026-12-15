import React, { useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck2,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock,
  CreditCard,
  Crown,
  FileText,
  Gem,
  Lock,
  Shield,
  ShoppingBag,
  Sparkles,
  Swords,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import {
  MARKET_RESOURCES_META,
  PAYMENT_METHODS_META,
  SHIELD_PACKAGES,
  SPEEDUP_CARDS_META,
  compressReceiptFile,
  formatDuration,
  formatKsaDateTime,
  formatNumber,
  getActiveShieldEndsAt,
  getKsaDayKey,
  getPaymentMethodDiscountedSar,
  getSecondsUntilKsaMidnight,
  getTotalGems,
  isAttackBoostActive,
  isDefenseBoostActive,
  isShieldActive,
  GameState,
  OrderProductType,
  PaymentMethodId,
  SpeedUpTierId,
} from '@enginora/shared';
import { LegalPoliciesModal } from './LegalPoliciesModal';
import {
  CommandButton,
  CommandDivider,
  CommandGroup,
  CommandMetricRow,
  CommandStatusTag,
  PanelHeader,
} from './PanelPrimitives';
import { PaymentDestinationCard } from './PaymentDestinationCard';

interface StoreViewProps {
  state: GameState;
  now: number;
  onSubmitPaymentOrder: (
    productType: OrderProductType,
    productId: string,
    paymentMethod: PaymentMethodId,
    transferRef: string,
    receiptName?: string,
    receiptPreviewUrl?: string
  ) => Promise<{ error?: string } | void> | { error?: string } | void;
  onBuySpeedUpCard: (tierId: SpeedUpTierId, qty: number) => void;
  onBuyCombatBuff: (kind: 'attack' | 'defense') => void;
  onBuyProtectionShield: (tier: '24h' | '3d' | '7d' | '30d') => void;
  onNavigateSupport?: () => void;
}

interface CheckoutTarget {
  productType: OrderProductType;
  productId: string;
  title: string;
  priceSar: number;
}

type PendingPurchaseConfirm =
  | {
      kind: 'checkout';
      title: string;
      details: string;
      priceLabel: string;
      target: CheckoutTarget;
    }
  | {
      kind: 'speedup';
      title: string;
      details: string;
      priceLabel: string;
      tierId: SpeedUpTierId;
      qty: number;
      costGems: number;
    }
  | {
      kind: 'buff';
      title: string;
      details: string;
      priceLabel: string;
      buffKind: 'attack' | 'defense';
      costGems: number;
    }
  | {
      kind: 'shield';
      title: string;
      details: string;
      priceLabel: string;
      pkgId: '24h' | '3d' | '7d' | '30d';
      costGems: number;
    };

export const StoreView: React.FC<StoreViewProps> = ({
  state,
  now,
  onSubmitPaymentOrder,
  onBuySpeedUpCard,
  onBuyCombatBuff,
  onBuyProtectionShield,
  onNavigateSupport,
}) => {
  const [tab, setTab] = useState<'packages' | 'speedups' | 'buffs'>('packages');
  const [checkout, setCheckout] = useState<CheckoutTarget | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingPurchaseConfirm | null>(null);
  const [payMethod, setPayMethod] = useState<PaymentMethodId>('apple_pay');
  const [transferRef, setTransferRef] = useState('');
  const [receiptName, setReceiptName] = useState<string | undefined>(undefined);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | undefined>(undefined);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [showPoliciesModal, setShowPoliciesModal] = useState(false);
  const [speedUpQtys, setSpeedUpQtys] = useState<Record<SpeedUpTierId, number>>({
    '1m': 1,
    '5m': 1,
    '30m': 1,
    '1h': 1,
    '24h': 1,
    '3d': 1,
    '7d': 1,
  });

  const totalGems = getTotalGems(state);
  const activeShieldEnd = getActiveShieldEndsAt(state, now);
  const shieldActive = isShieldActive(state, now);
  const atkActive = isAttackBoostActive(state, now);
  const defActive = isDefenseBoostActive(state, now);

  const vipActive = Boolean(
    state.vipSubscription.active &&
      state.vipSubscription.expiresAt &&
      state.vipSubscription.expiresAt > now
  );

  const enabledPaymentMethods = (Object.keys(PAYMENT_METHODS_META) as PaymentMethodId[]).filter(
    (mId) => state.adminConfig.paymentMethods?.[mId]?.enabled !== false
  );
  const activePayMethod: PaymentMethodId = enabledPaymentMethods.includes(payMethod)
    ? payMethod
    : enabledPaymentMethods[0] ?? 'apple_pay';
  const checkoutDiscount = checkout
    ? getPaymentMethodDiscountedSar(checkout.priceSar, activePayMethod, state.adminConfig)
    : { finalSar: 0, discountPct: 0, enabled: true };

  const handleReceiptChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setReceiptError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    compressReceiptFile(file)
      .then((out) => {
        setReceiptName(out.name);
        setReceiptPreviewUrl(out.dataUrl);
      })
      .catch((err: unknown) => {
        setReceiptError(
          err instanceof Error ? err.message : 'تعذر معالجة صورة الإيصال.'
        );
      });
  };

  const submitCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkout || submittingOrder) return;
    if (enabledPaymentMethods.length === 0) {
      setReceiptError('جميع وسائل الدفع متوقفة مؤقتًا من الإدارة.');
      return;
    }
    if ((activePayMethod === 'bank_transfer' || activePayMethod === 'binance') && !receiptPreviewUrl) {
      setReceiptError(
        activePayMethod === 'binance'
          ? 'يرجى إرفاق صورة إيصال تحويل بايننس لإتمام الطلب (رقم العملية المرجعي اختياري).'
          : 'يرجى إرفاق صورة الفاتورة / إيصال التحويل لإتمام الطلب (رقم العملية المرجعي اختياري).'
      );
      return;
    }
    setReceiptError(null);
    setSubmittingOrder(true);
    try {
      const result = await onSubmitPaymentOrder(
        checkout.productType,
        checkout.productId,
        activePayMethod,
        transferRef,
        receiptName,
        receiptPreviewUrl
      );
      if (result && typeof result === 'object' && 'error' in result && result.error) {
        setReceiptError(result.error);
        return;
      }
      setCheckout(null);
      setTransferRef('');
      setReceiptName(undefined);
      setReceiptPreviewUrl(undefined);
      setReceiptError(null);
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleProceedConfirm = () => {
    if (!pendingConfirm) return;
    const item = pendingConfirm;
    setPendingConfirm(null);
    if (item.kind === 'checkout') {
      setCheckout(item.target);
      return;
    }
    if (item.kind === 'speedup') {
      onBuySpeedUpCard(item.tierId, item.qty);
      return;
    }
    if (item.kind === 'buff') {
      onBuyCombatBuff(item.buffKind);
      return;
    }
    onBuyProtectionShield(item.pkgId);
  };

  const orderStatusTone = (
    status: GameState['paymentOrders'][number]['status']
  ): 'economy' | 'danger' | 'royal' | 'gold' => {
    switch (status) {
      case 'approved':
        return 'economy';
      case 'rejected':
        return 'danger';
      case 'refunded':
        return 'royal';
      default:
        return 'gold';
    }
  };

  const orderStatusLabel = (status: GameState['paymentOrders'][number]['status']) => {
    switch (status) {
      case 'approved':
        return 'معتمد وتمت الإضافة';
      case 'rejected':
        return 'مرفوض';
      case 'refunded':
        return 'ملغى';
      default:
        return 'قيد المراجعة';
    }
  };

  const totalPackCount = state.adminConfig.gemPackages.length;

  return (
    <div className="h-full overflow-y-auto p-3.5 sm:p-6 bg-[#060D1A]">
      <div className="max-w-6xl mx-auto space-y-5 pb-8">
        <PanelHeader
          icon={ShoppingBag}
          title="المتجر الرسمي والجواهر (ENGINORA GEMS)"
          subtitle="اشحن الجواهر، اشترك في المستشار الذكي حكيم أو الباقة الشهرية VIP، واشترِ بطاقات التسريع ودروع الحماية."
          rightSlot={
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full">
              {[
                { id: 'packages', label: 'الباقات والاشتراكات', icon: Gem },
                { id: 'speedups', label: 'بطاقات التسريع (7 فئات)', icon: Zap },
                { id: 'buffs', label: 'التعزيزات والدروع', icon: Shield },
              ].map((t) => (
                <CommandButton
                  key={t.id}
                  size="sm"
                  variant={tab === t.id ? 'primary' : 'secondary'}
                  selected={tab === t.id}
                  icon={t.icon}
                  onClick={() => setTab(t.id as typeof tab)}
                >
                  {t.label}
                </CommandButton>
              ))}
            </div>
          }
        />

        {/* Unified Hairline Financial Ledgers Bar (§8-§23) */}
        <section className="eci-surface rounded-lg border border-slate-800/90 grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-slate-800/85 text-xs">
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Gem className="w-5 h-5 text-amber-300 shrink-0" />
                <div>
                  <div className="font-bold text-sm text-amber-300">محفظة ENGINORA GEMS</div>
                  <div className="text-[11px] text-slate-400 font-num">
                    10 جواهر = 1 ريال سعودي · 1 دولار = 3.75 ريال
                  </div>
                </div>
              </div>
              <div className="text-left">
                <div className="text-[10px] text-slate-400">الإجمالي المتاح</div>
                <div className="text-lg sm:text-xl font-num font-bold text-amber-300">
                  {formatNumber(totalGems)} جوهرة
                </div>
              </div>
            </div>

            <div className="grid grid-cols-3 divide-x divide-x-reverse divide-slate-800/85 border-t border-slate-800/80 pt-2.5 font-num text-center">
              <div className="px-2">
                <div className="text-[10px] text-slate-400">جواهر الشحن</div>
                <div className="font-bold text-slate-100 mt-0.5">
                  {formatNumber(state.gemLedger.chargedGems)}
                </div>
              </div>
              <div className="px-2">
                <div className="text-[10px] text-slate-400">الجواهر الإضافية</div>
                <div className="font-bold text-sky-300 mt-0.5">
                  {formatNumber(state.gemLedger.bonusGems)}
                </div>
              </div>
              <div className="px-2">
                <div className="text-[10px] text-slate-400">جواهر السوق</div>
                <div className="font-bold text-emerald-300 mt-0.5">
                  {formatNumber(state.gemLedger.marketGems)}
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 flex flex-col justify-between gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Sparkles className="w-5 h-5 text-emerald-300 shrink-0" />
                <div>
                  <div className="font-bold text-sm text-emerald-300">
                    رصيد نقاط التجارة (دفتر منفصل تمامًا)
                  </div>
                  <div className="text-[11px] text-slate-400">
                    لا يُدمج أبدًا مع ENGINORA GEMS · يُكتسب حصريًا من مبيعات الموارد في السوق الرسمي
                  </div>
                </div>
              </div>
              <div className="text-lg font-num font-bold text-emerald-300 shrink-0">
                {formatNumber(state.ledger.tradeBalance)} نقطة
              </div>
            </div>

            <div className="border-t border-slate-800/80 pt-2 text-[11px] text-slate-300 leading-relaxed">
              تُحتسب نقاط التجارة وفق مبيعات الموارد الأساسية في سوق التجارة (بدءًا من المبنى الرئيسي مستوى 10) دون احتساب موارد النفط والغاز أو الإمدادات البحرية، وتبقى مفصولة تمامًا عن محفظة الجواهر.
            </div>
          </div>
        </section>

        {/* TAB 1: Gem Packages & Subscriptions + Checkout */}
        {tab === 'packages' && (
          <div className="space-y-6">
            {/* Tiered Gem Packs */}
            <CommandGroup
              title="باقات شحن ENGINORA GEMS (بالريال السعودي)"
              subtitle="اختر الباقة لعرض ملخص التأكيد قبل إرسال طلب الشحن الرسمي"
              icon={Gem}
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {state.adminConfig.gemPackages.map((pack, idx) => {
                  const totalPackGems = pack.baseGems + pack.bonusGems;
                  const isTopTier = idx === totalPackCount - 1;
                  const isHighTier = idx >= Math.max(1, totalPackCount - 2) && !isTopTier;
                  return (
                    <div
                      key={pack.id}
                      className={`rounded-lg p-4 flex flex-col justify-between gap-3.5 transition-colors border ${
                        isTopTier
                          ? 'eci-surface-elevated border-amber-400/70 border-r-[3px] border-r-amber-400'
                          : isHighTier
                            ? 'eci-surface border-sky-500/45 border-r-[3px] border-r-sky-400'
                            : 'eci-surface border-slate-800/90 hover:border-slate-700'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-slate-100">
                            {pack.name}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {isTopTier && (
                              <CommandStatusTag tone="gold">الأكثر قيمة</CommandStatusTag>
                            )}
                            {isHighTier && (
                              <CommandStatusTag tone="royal">فئة متقدمة</CommandStatusTag>
                            )}
                            <CommandStatusTag tone="neutral">
                              <span className="font-num">{pack.priceSar} ريال</span>
                            </CommandStatusTag>
                          </div>
                        </div>

                        <div className="text-2xl font-num font-bold text-amber-300">
                          {formatNumber(totalPackGems)}{' '}
                          <span className="text-xs font-normal text-slate-300">جوهرة</span>
                        </div>

                        <div className="text-[11px] text-slate-300 font-num flex flex-wrap gap-2 pt-1 border-t border-slate-800/75">
                          <span>أساسي: {formatNumber(pack.baseGems)}</span>
                          {pack.bonusGems > 0 && (
                            <span className="text-emerald-300 font-bold">
                              + {formatNumber(pack.bonusGems)} إضافية مجانًا
                            </span>
                          )}
                        </div>
                      </div>

                      <CommandButton
                        variant={isTopTier ? 'economy' : 'primary'}
                        size="md"
                        fullWidth
                        icon={CreditCard}
                        onClick={() =>
                          setPendingConfirm({
                            kind: 'checkout',
                            title: pack.name,
                            details: `${formatNumber(pack.baseGems)} جوهرة أساسية${
                              pack.bonusGems > 0 ? ` + ${formatNumber(pack.bonusGems)} جوهرة مجانية` : ''
                            }`,
                            priceLabel: `${pack.priceSar} ريال سعودي`,
                            target: {
                              productType: 'gem_package',
                              productId: pack.id,
                              title: `${pack.name} (${formatNumber(totalPackGems)} جوهرة)`,
                              priceSar: pack.priceSar,
                            },
                          })
                        }
                      >
                        شراء الباقة ({pack.priceSar} ريال)
                      </CommandButton>
                    </div>
                  );
                })}
              </div>
            </CommandGroup>

            {/* Hakim & VIP Subscriptions */}
            <CommandGroup
              title="الاشتراكات القيادية والامتيازات الشهرية"
              icon={Crown}
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs">
                <div className="eci-surface-elevated p-4 sm:p-5 rounded-lg border border-amber-500/45 border-r-[3px] border-r-amber-400 flex flex-col justify-between gap-3.5">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-bold text-amber-300 flex items-center gap-2">
                        <Sparkles className="w-5 h-5" />
                        <span>المستشار الذكي «حكيم»</span>
                      </span>
                      <CommandStatusTag tone="gold">
                        <span className="font-num">
                          {formatNumber(state.adminConfig.hakimPriceSar)} ريال /{' '}
                          {state.adminConfig.hakimDurationDays} يومًا
                        </span>
                      </CommandStatusTag>
                    </div>
                    <p className="text-slate-300 leading-relaxed">
                      يرفع الطوابير إلى 4 بناء + 2 بحث، يضيف +5% حصة سوق شهرية (حتى 35%)، يسمح بنشر عرضين نشطين في السوق، وينفذ التطوير والأبحاث والأسطول وغارات حقول الموارد تلقائيًا. بدون تجديد تلقائي.
                    </p>
                    {state.smartBotActive && state.smartBotExpiresAt && (
                      <CommandMetricRow
                        label="حالة الاشتراك"
                        value={`نشط · متبقي ${formatDuration((state.smartBotExpiresAt - now) / 1000)}`}
                        valueTone="economy"
                      />
                    )}
                  </div>

                  <CommandButton
                    variant="economy"
                    size="md"
                    fullWidth
                    icon={Sparkles}
                    onClick={() =>
                      setPendingConfirm({
                        kind: 'checkout',
                        title: `المستشار الذكي «حكيم»`,
                        details: `صلاحية ${state.adminConfig.hakimDurationDays} يومًا (4 خانات بناء · 2 بحث · +5% حصة سوق) بدون تجديد تلقائي`,
                        priceLabel: `${formatNumber(state.adminConfig.hakimPriceSar)} ريال سعودي`,
                        target: {
                          productType: 'hakim_sub',
                          productId: 'hakim_90d',
                          title: `اشتراك المستشار الذكي حكيم (${state.adminConfig.hakimDurationDays} يومًا)`,
                          priceSar: state.adminConfig.hakimPriceSar,
                        },
                      })
                    }
                  >
                    {state.smartBotActive ? 'تمديد اشتراك حكيم (+90 يومًا)' : 'طلب تفعيل المستشار حكيم'}
                  </CommandButton>
                </div>

                <div className="eci-surface-elevated p-4 sm:p-5 rounded-lg border border-sky-500/45 border-r-[3px] border-r-sky-400 flex flex-col justify-between gap-3.5">
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-bold text-sky-300 flex items-center gap-2">
                        <Crown className="w-5 h-5 text-amber-300" />
                        <span>الباقة الشهرية VIP</span>
                      </span>
                      <CommandStatusTag tone="royal">
                        <span className="font-num">
                          {state.adminConfig.vipPriceUsd}$ ({state.adminConfig.vipPriceSar} ريال) /{' '}
                          {state.adminConfig.vipDurationDays} يومًا
                        </span>
                      </CommandStatusTag>
                    </div>
                    <p className="text-slate-300 leading-relaxed">
                      تفتح المسار الإضافي اليومي لمدة 30 يومًا في الباقة الشهرية (موارد إضافية + جواهر في اليوم 30 + بطاقات تسريع مميزة) بالتوقيت العالمي UTC (تبدأ دورة اليوم عند 21:00 UTC). بدون تجديد تلقائي.
                    </p>
                    {vipActive && state.vipSubscription.expiresAt && (
                      <CommandMetricRow
                        label="حالة VIP"
                        value={`نشط · متبقي ${formatDuration((state.vipSubscription.expiresAt - now) / 1000)}`}
                        valueTone="economy"
                      />
                    )}
                  </div>

                  <CommandButton
                    variant="primary"
                    size="md"
                    fullWidth
                    icon={Crown}
                    onClick={() =>
                      setPendingConfirm({
                        kind: 'checkout',
                        title: 'الباقة الشهرية VIP',
                        details: `فتح مسار VIP الإضافي لمدة ${state.adminConfig.vipDurationDays} يومًا + جائزة اليوم 30 (100 جوهرة)`,
                        priceLabel: `${state.adminConfig.vipPriceSar} ريال سعودي (${state.adminConfig.vipPriceUsd}$)`,
                        target: {
                          productType: 'vip_sub',
                          productId: 'vip_30d',
                          title: `اشتراك الباقة الشهرية VIP (${state.adminConfig.vipDurationDays} يومًا)`,
                          priceSar: state.adminConfig.vipPriceSar,
                        },
                      })
                    }
                  >
                    {vipActive ? 'تمديد VIP (+30 يومًا)' : 'طلب تفعيل VIP الشهرية'}
                  </CommandButton>
                </div>
              </div>
            </CommandGroup>

            {/* Active Payment Methods Preview (from Admin Config) */}
            {!checkout && (
              <CommandGroup
                title="وسائل الدفع المفعّلة حاليًا"
                subtitle="تُحدَّث تلقائيًا من لوحة الإدارة وتظهر تفاصيل التحويل فور اختيار أي باقة"
                icon={CreditCard}
              >
                {enabledPaymentMethods.length === 0 ? (
                  <div className="p-3 rounded-lg border border-rose-500/45 bg-rose-950/40 text-rose-200 text-xs flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>جميع وسائل الدفع متوقفة مؤقتًا من الإدارة. يرجى التواصل مع الدعم الفني.</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
                    {enabledPaymentMethods.map((mId) => {
                      const meta = PAYMENT_METHODS_META[mId];
                      const cfg = state.adminConfig.paymentMethods?.[mId];
                      const discountPct = Number(cfg?.discountPct ?? 0);
                      const detailLabel =
                        cfg?.bankOrNetwork?.trim() ||
                        cfg?.accountTitle?.trim() ||
                        cfg?.accountNumber?.trim() ||
                        cfg?.ibanOrAddress?.trim() ||
                        'مفعّل — متاح عند الدفع';

                      return (
                        <div
                          key={mId}
                          className="eci-surface p-3 rounded-lg border border-slate-800/90 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="font-bold text-slate-100">{meta.name}</span>
                            {discountPct > 0 ? (
                              <CommandStatusTag tone="economy">
                                <span className="font-num">خصم {discountPct}%</span>
                              </CommandStatusTag>
                            ) : (
                              <CommandStatusTag tone="royal">مفعّل</CommandStatusTag>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">{detailLabel}</div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CommandGroup>
            )}

            {/* Checkout Form Panel when item selected */}
            {checkout && (
              <form
                onSubmit={submitCheckout}
                className="eci-surface-elevated p-5 rounded-lg border border-amber-400/65 space-y-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/90">
                  <div>
                    <div className="text-sm font-bold text-amber-300">
                      إتمام طلب الدفع: {checkout.title}
                    </div>
                    <div className="text-slate-300 font-num mt-0.5 flex flex-wrap items-center gap-2">
                      {checkoutDiscount.discountPct > 0 ? (
                        <>
                          <span className="line-through text-slate-500">{checkout.priceSar} ريال</span>
                          <span className="text-emerald-300 font-bold">
                            المبلغ بعد خصم {checkoutDiscount.discountPct}%: {checkoutDiscount.finalSar} ريال سعودي
                          </span>
                        </>
                      ) : (
                        <span>المبلغ المطلوب: {checkout.priceSar} ريال سعودي</span>
                      )}
                      <span>· الحالة الابتدائية: قيد المراجعة</span>
                    </div>
                  </div>
                  <CommandButton
                    variant="secondary"
                    size="xs"
                    icon={X}
                    onClick={() => setCheckout(null)}
                  >
                    إلغاء
                  </CommandButton>
                </div>

                {enabledPaymentMethods.length === 0 ? (
                  <div className="p-3 rounded border border-rose-500/50 bg-rose-950/40 text-rose-200 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>جميع وسائل الدفع متوقفة مؤقتًا من الإدارة. يرجى التواصل مع الدعم الفني.</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {(Object.keys(PAYMENT_METHODS_META) as PaymentMethodId[]).map((mId) => {
                      const pm = PAYMENT_METHODS_META[mId];
                      const pmPricing = getPaymentMethodDiscountedSar(
                        checkout.priceSar,
                        mId,
                        state.adminConfig
                      );
                      const selected = activePayMethod === mId && pmPricing.enabled;
                      return (
                        <button
                          key={mId}
                          type="button"
                          disabled={!pmPricing.enabled}
                          onClick={() => setPayMethod(mId)}
                          className={`min-h-[68px] p-3 rounded-md border text-right transition-colors flex flex-col justify-between gap-1 ${
                            !pmPricing.enabled
                              ? 'bg-[#070D19] border-slate-800 text-slate-500 opacity-60 cursor-not-allowed'
                              : selected
                                ? 'bg-[#10203D] border-amber-400 border-r-[3px] border-r-amber-400 text-slate-100'
                                : 'eci-surface-inset border-slate-800 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="font-bold text-sm">{pm.name}</span>
                            {!pmPricing.enabled ? (
                              <CommandStatusTag tone="danger">متوقف</CommandStatusTag>
                            ) : pmPricing.discountPct > 0 ? (
                              <CommandStatusTag tone="economy">
                                <span className="font-num">خصم {pmPricing.discountPct}%</span>
                              </CommandStatusTag>
                            ) : null}
                          </div>
                          <div className="text-[11px] text-slate-400 leading-snug">{pm.subtitle}</div>
                          {pmPricing.enabled && pmPricing.discountPct > 0 && (
                            <div className="text-[11px] font-num font-bold text-emerald-300">
                              السعر: {pmPricing.finalSar} ريال
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                <PaymentDestinationCard
                  methodId={activePayMethod}
                  config={state.adminConfig.paymentMethods?.[activePayMethod]}
                  amountSar={checkoutDiscount.finalSar}
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 mb-1.5">
                      رقم العملية المرجعي <span className="text-slate-400">(اختياري)</span>
                    </label>
                    <input
                      type="text"
                      value={transferRef}
                      onChange={(e) => setTransferRef(e.target.value)}
                      placeholder="اختياري — المهم إرفاق صورة الفاتورة"
                      className="w-full min-h-[42px] px-3 py-2 rounded-md bg-[#050B16] border border-slate-700/85 focus:border-amber-400/70 outline-none text-slate-100 font-num"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-300 mb-1.5">
                      صورة الفاتورة / إيصال الدفع{' '}
                      {activePayMethod === 'bank_transfer' || activePayMethod === 'binance'
                        ? '(مطلوبة)'
                        : '(اختيارية — يُفضّل إرفاقها)'}
                    </label>
                    <label className="min-h-[42px] px-3 py-2 rounded-md bg-[#050B16] border border-slate-700/85 hover:border-sky-400 text-slate-200 flex items-center justify-between gap-2 cursor-pointer">
                      <span className="truncate">{receiptName ?? 'اختر صورة الفاتورة (PNG/JPG/WEBP)...'}</span>
                      <Upload className="w-4 h-4 text-sky-300 shrink-0" />
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleReceiptChange}
                        className="hidden"
                      />
                    </label>
                    {receiptError && (
                      <div className="text-rose-400 mt-1">{receiptError}</div>
                    )}
                  </div>
                </div>

                {receiptPreviewUrl && (
                  <div className="flex items-center gap-3 p-2.5 rounded-md eci-surface-inset border border-slate-800">
                    <img
                      src={receiptPreviewUrl}
                      alt="معاينة الإيصال"
                      className="w-16 h-16 rounded object-cover border border-slate-700"
                    />
                    <div className="text-[11px] text-emerald-300">
                      تم إرفاق صورة الفاتورة بنجاح ({receiptName}) — سيتم مراجعتها وتفعيل الطلب.
                    </div>
                  </div>
                )}

                <div className="p-3 rounded-md bg-amber-950/20 border border-amber-500/35 text-amber-100 text-[11px] leading-relaxed space-y-1.5">
                  <div>
                    تنبيه هام: جميع المشتريات الرقمية والباقات والجواهر داخل اللعبة نهائية و<strong>غير قابلة للاسترداد المالي</strong>، واللعبة ترفيهية ولا تقدم أي وعود بتحقيق دخل أو أرباح.
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPoliciesModal(true)}
                    className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 underline font-semibold"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>مراجعة سياسة الخصوصية والشروط الكاملة</span>
                  </button>
                </div>

                <CommandButton
                  type="submit"
                  variant={enabledPaymentMethods.length === 0 ? 'disabled' : 'economy'}
                  disabled={enabledPaymentMethods.length === 0}
                  loading={submittingOrder}
                  size="md"
                  fullWidth
                  icon={Check}
                >
                  {submittingOrder
                    ? 'جارٍ إرسال الطلب وحفظه في قاعدة البيانات...'
                    : `إرسال الطلب والفاتورة للمراجعة (${checkoutDiscount.finalSar} ريال)`}
                </CommandButton>
              </form>
            )}

            {/* Player Payment Orders Log */}
            <CommandGroup
              title={`سجل طلبات الدفع الخاصة بك (${state.paymentOrders.length})`}
              icon={FileText}
              rightSlot={
                onNavigateSupport && (
                  <CommandButton
                    variant="secondary"
                    size="xs"
                    icon={ChevronLeft}
                    iconPosition="end"
                    onClick={onNavigateSupport}
                  >
                    استفسار عن دفعة؟ الدعم الفني
                  </CommandButton>
                )
              }
            >
              <div className="eci-surface rounded-lg border border-slate-800/90 overflow-hidden text-xs">
                {state.paymentOrders.length === 0 ? (
                  <div className="p-6 text-center text-slate-400">
                    لم تُرسل أي طلبات دفع بعد.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-800/80">
                    {state.paymentOrders.map((ord) => (
                      <div
                        key={ord.id}
                        className="p-3.5 sm:px-4 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-num font-bold text-slate-300">{ord.id}</span>
                            <span className="font-bold text-slate-100">{ord.productTitle}</span>
                          </div>
                          <div className="text-[11px] text-slate-400 font-num">
                            {PAYMENT_METHODS_META[ord.paymentMethod].name} · {ord.amountSar} ريال ·{' '}
                            {formatKsaDateTime(ord.createdAt)}
                            {ord.note ? ` · ${ord.note}` : ''}
                          </div>
                        </div>
                        <CommandStatusTag tone={orderStatusTone(ord.status)}>
                          {orderStatusLabel(ord.status)}
                        </CommandStatusTag>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </CommandGroup>
          </div>
        )}

        {/* TAB 2: 7 Speed-up Card Tiers */}
        {tab === 'speedups' && (
          <CommandGroup
            title="بطاقات التسريع السبع (مرتبطة بالحساب)"
            subtitle="جميع بطاقات التسريع السبعة غير قابلة للتداول في السوق وتُستخدم لتقليص أوقات البناء أو الأبحاث أو التدريب."
            icon={Zap}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {(Object.keys(SPEEDUP_CARDS_META) as SpeedUpTierId[]).map((tier) => {
                const meta = SPEEDUP_CARDS_META[tier];
                const unitGems = state.adminConfig.speedUpGemCosts[tier] ?? meta.gemCost;
                const qty = speedUpQtys[tier] ?? 1;
                const totalCost = unitGems * qty;
                const affordable = totalGems >= totalCost;

                return (
                  <div
                    key={tier}
                    className="eci-surface p-4 rounded-lg border border-slate-800/90 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold text-amber-300 flex items-center gap-1.5">
                          <Zap className="w-4 h-4" />
                          <span>{meta.name}</span>
                        </span>
                        <CommandStatusTag tone="neutral">
                          <span className="font-num">تملك: ×{state.speedUpCards[tier] ?? 0}</span>
                        </CommandStatusTag>
                      </div>
                      <CommandMetricRow
                        label="سعر البطاقة"
                        value={`${formatNumber(unitGems)} جوهرة`}
                        valueTone="gold"
                      />
                    </div>

                    <div className="space-y-2.5 pt-2 border-t border-slate-800/80">
                      <div className="flex items-center gap-2">
                        <label className="text-slate-400 shrink-0">الكمية:</label>
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={qty}
                          onChange={(e) =>
                            setSpeedUpQtys((prev) => ({
                              ...prev,
                              [tier]: Math.max(1, Math.min(50, Number(e.target.value) || 1)),
                            }))
                          }
                          className="w-full min-h-[38px] px-2.5 py-1 rounded-md bg-[#050B16] border border-slate-700/85 font-num text-slate-100 text-center"
                        />
                      </div>

                      <CommandButton
                        variant={affordable ? 'primary' : 'disabled'}
                        disabled={!affordable}
                        size="sm"
                        fullWidth
                        icon={Zap}
                        onClick={() =>
                          setPendingConfirm({
                            kind: 'speedup',
                            title: `بطاقة تسريع: ${meta.name} (×${qty})`,
                            details: `تُضاف فورًا إلى مخزون بطاقات التسريع المرتبطة بحسابك (${formatNumber(unitGems)} جوهرة للبطاقة).`,
                            priceLabel: `${formatNumber(totalCost)} جوهرة`,
                            tierId: tier,
                            qty,
                            costGems: totalCost,
                          })
                        }
                      >
                        شراء ({formatNumber(totalCost)} جوهرة)
                      </CommandButton>
                    </div>
                  </div>
                );
              })}
            </div>
          </CommandGroup>
        )}

        {/* TAB 3: Combat Buffs (+10%) & Protection Shields */}
        {tab === 'buffs' && (
          <div className="space-y-6 text-xs">
            {/* Combat Buffs */}
            <CommandGroup
              title="التعزيزات القتالية الفورية (+10%)"
              subtitle="تكرار الشراء يمدد المدة المتراكمة بدون حد أقصى دون زيادة النسبة عن 10%."
              icon={Swords}
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div className="eci-surface p-4 rounded-lg border border-rose-500/35 border-r-[3px] border-r-rose-500 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-rose-300 flex items-center gap-2">
                      <Swords className="w-4 h-4" />
                      <span>تعزيز الهجوم +10% (24 ساعة)</span>
                    </span>
                    <CommandStatusTag tone="gold">
                      <span className="font-num">{state.adminConfig.attackBoostGems} جوهرة</span>
                    </CommandStatusTag>
                  </div>
                  <p className="text-slate-300 leading-relaxed">
                    يرفع قوة الهجوم لجميع وحدات المدينة +10% لمدة 24 ساعة لكل تفعيل.
                  </p>
                  {atkActive && state.combatBuffs.attackBoostEndsAt && (
                    <CommandMetricRow
                      label="الحالة النشطة"
                      value={`متبقي ${formatDuration((state.combatBuffs.attackBoostEndsAt - now) / 1000)}`}
                      valueTone="economy"
                    />
                  )}
                  <CommandButton
                    variant={totalGems >= state.adminConfig.attackBoostGems ? 'military' : 'disabled'}
                    disabled={totalGems < state.adminConfig.attackBoostGems}
                    size="md"
                    fullWidth
                    icon={Swords}
                    onClick={() =>
                      setPendingConfirm({
                        kind: 'buff',
                        title: 'تعزيز الهجوم +10% (24 ساعة)',
                        details: 'يرفع قوة الهجوم القتالية +10% ويمدد المدة المتراكمة 24 ساعة إضافية.',
                        priceLabel: `${state.adminConfig.attackBoostGems} جوهرة`,
                        buffKind: 'attack',
                        costGems: state.adminConfig.attackBoostGems,
                      })
                    }
                  >
                    {atkActive
                      ? `تمديد +24 ساعة (${state.adminConfig.attackBoostGems} جوهرة)`
                      : `تفعيل الآن (${state.adminConfig.attackBoostGems} جوهرة)`}
                  </CommandButton>
                </div>

                <div className="eci-surface p-4 rounded-lg border border-sky-500/35 border-r-[3px] border-r-sky-400 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-sky-300 flex items-center gap-2">
                      <Shield className="w-4 h-4" />
                      <span>تعزيز الدفاع +10% (24 ساعة)</span>
                    </span>
                    <CommandStatusTag tone="gold">
                      <span className="font-num">{state.adminConfig.defenseBoostGems} جوهرة</span>
                    </CommandStatusTag>
                  </div>
                  <p className="text-slate-300 leading-relaxed">
                    يرفع قوة الدفاع للأسوار والحامية +10% لمدة 24 ساعة لكل تفعيل.
                  </p>
                  {defActive && state.combatBuffs.defenseBoostEndsAt && (
                    <CommandMetricRow
                      label="الحالة النشطة"
                      value={`متبقي ${formatDuration((state.combatBuffs.defenseBoostEndsAt - now) / 1000)}`}
                      valueTone="economy"
                    />
                  )}
                  <CommandButton
                    variant={totalGems >= state.adminConfig.defenseBoostGems ? 'primary' : 'disabled'}
                    disabled={totalGems < state.adminConfig.defenseBoostGems}
                    size="md"
                    fullWidth
                    icon={Shield}
                    onClick={() =>
                      setPendingConfirm({
                        kind: 'buff',
                        title: 'تعزيز الدفاع +10% (24 ساعة)',
                        details: 'يرفع قوة الدفاع بالمدينة +10% ويمدد المدة المتراكمة 24 ساعة إضافية.',
                        priceLabel: `${state.adminConfig.defenseBoostGems} جوهرة`,
                        buffKind: 'defense',
                        costGems: state.adminConfig.defenseBoostGems,
                      })
                    }
                  >
                    {defActive
                      ? `تمديد +24 ساعة (${state.adminConfig.defenseBoostGems} جوهرة)`
                      : `تفعيل الآن (${state.adminConfig.defenseBoostGems} جوهرة)`}
                  </CommandButton>
                </div>
              </div>
            </CommandGroup>

            {/* Protection Shields */}
            <CommandGroup
              title="دروع الحماية (تمديد متراكم)"
              subtitle="إرسال الاستطلاع يُبقي الدرع مفعلًا، بينما شن هجوم على مدينة لاعب آخر يُلغي درع الحماية فورًا بدون استرجاع."
              icon={Shield}
              rightSlot={
                shieldActive && activeShieldEnd ? (
                  <CommandStatusTag tone="royal" icon={Shield}>
                    <span className="font-num">
                      الدرع نشط · {formatDuration((activeShieldEnd - now) / 1000)}
                    </span>
                  </CommandStatusTag>
                ) : (
                  <CommandStatusTag tone="gold">لا يوجد درع حماية نشط</CommandStatusTag>
                )
              }
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {SHIELD_PACKAGES.map((pkg) => {
                  const costGems = state.adminConfig.shieldPricesGems[pkg.id] ?? pkg.defaultGems;
                  const affordable = totalGems >= costGems;
                  return (
                    <div
                      key={pkg.id}
                      className="eci-surface p-4 rounded-lg border border-slate-800/90 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="text-sm font-bold text-slate-100">{pkg.name}</div>
                        <div className="text-xl font-num font-bold text-amber-300">
                          {formatNumber(costGems)} جوهرة
                        </div>
                      </div>
                      <CommandButton
                        variant={affordable ? 'primary' : 'disabled'}
                        disabled={!affordable}
                        size="sm"
                        fullWidth
                        icon={Shield}
                        onClick={() =>
                          setPendingConfirm({
                            kind: 'shield',
                            title: pkg.name,
                            details: 'يفعّل أو يمدد درع الحماية للمدينة ضد الهجمات. الهجوم على مدن اللاعبين يُلغي الدرع فورًا.',
                            priceLabel: `${formatNumber(costGems)} جوهرة`,
                            pkgId: pkg.id,
                            costGems,
                          })
                        }
                      >
                        تفعيل / تمديد الدرع
                      </CommandButton>
                    </div>
                  );
                })}
              </div>
            </CommandGroup>
          </div>
        )}
      </div>

      {/* Pre-Purchase Confirmation Modal */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3"
          role="dialog"
          aria-modal="true"
          aria-label="تأكيد الشراء"
        >
          <div className="w-full max-w-md eci-surface-elevated rounded-lg border border-amber-400/60 overflow-hidden text-xs">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between bg-[#081224]">
              <div className="flex items-center gap-2 font-bold text-sm text-amber-300">
                <ShoppingBag className="w-4 h-4" />
                <span>تأكيد المتابعة للشراء</span>
              </div>
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="w-8 h-8 rounded hover:bg-slate-800 flex items-center justify-center text-slate-400 hover:text-slate-100"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3.5">
              <div className="space-y-1">
                <div className="text-sm font-bold text-slate-100">{pendingConfirm.title}</div>
                <p className="text-slate-300 leading-relaxed">{pendingConfirm.details}</p>
              </div>

              <CommandDivider />

              <div className="space-y-1">
                <CommandMetricRow
                  label="التكلفة"
                  value={pendingConfirm.priceLabel}
                  valueTone="gold"
                />
                {pendingConfirm.kind === 'checkout' ? (
                  <CommandMetricRow
                    label="آلية التنفيذ"
                    value="نموذج طلب دفع ومراجعة يدوية"
                    valueTone="royal"
                  />
                ) : (
                  <CommandMetricRow
                    label="رصيدك الحالي"
                    value={`${formatNumber(totalGems)} جوهرة`}
                    valueTone={totalGems >= pendingConfirm.costGems ? 'economy' : 'danger'}
                  />
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <CommandButton
                  variant={pendingConfirm.kind === 'checkout' ? 'primary' : 'economy'}
                  size="md"
                  icon={Check}
                  onClick={handleProceedConfirm}
                >
                  تأكيد المتابعة
                </CommandButton>
                <CommandButton
                  variant="secondary"
                  size="md"
                  icon={X}
                  onClick={() => setPendingConfirm(null)}
                >
                  إلغاء
                </CommandButton>
              </div>
            </div>
          </div>
        </div>
      )}

      {showPoliciesModal && (
        <LegalPoliciesModal onClose={() => setShowPoliciesModal(false)} />
      )}
    </div>
  );
};

export const MonthlyRewardsView: React.FC<{
  state: GameState;
  now: number;
  onClaimDay: (day: number) => void;
  onGoToStore: () => void;
}> = ({ state, now, onClaimDay, onGoToStore }) => {
  const todayKsa = getKsaDayKey(now);
  const alreadyClaimedToday = state.monthlyRewards.lastClaimKsaDayKey === todayKsa;
  const nextDay =
    state.monthlyRewards.claimedDays.length >= 30
      ? 1
      : state.monthlyRewards.claimedDays.length + 1;
  const secUntilReset = getSecondsUntilKsaMidnight(now);
  const vipActive = Boolean(
    state.vipSubscription.active &&
      state.vipSubscription.expiresAt &&
      state.vipSubscription.expiresAt > now
  );

  return (
    <div className="h-full overflow-y-auto p-3.5 sm:p-6 bg-[#060D1A]">
      <div className="max-w-6xl mx-auto space-y-5 pb-8">
        <PanelHeader
          icon={CalendarCheck2}
          title="الباقة الشهرية والمكافآت اليومية (30 يومًا)"
          subtitle="استلم مكافأة كل يوم بالتوقيت العالمي (UTC) — يبدأ اليوم الجديد الساعة 21:00 UTC عبر المسار المجاني ومسار VIP الإضافي."
          rightSlot={
            <CommandStatusTag tone="royal" icon={Clock}>
              <span className="font-num">التجديد بعد: {formatDuration(secUntilReset)}</span>
            </CommandStatusTag>
          }
        />

        {/* Unified VIP & Schedule Banner */}
        <section className="eci-surface rounded-lg border border-slate-800/90 grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-slate-800/85 text-xs">
          <div className="lg:col-span-2 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="font-bold text-sm text-sky-200 flex items-center gap-2">
                <Crown className="w-4 h-4 text-amber-300" />
                <span>
                  حالة مسار VIP:{' '}
                  {vipActive
                    ? 'نشط ومفعل الآن'
                    : 'غير مفعل — يمكنك الترقية مقابل 10$ (37.50 ريال) / 30 يومًا'}
                </span>
              </div>
              <div className="text-slate-300 font-num">
                التوقيت العالمي الحالي: {formatKsaDateTime(now)} · الأيام المستلمة:{' '}
                {state.monthlyRewards.claimedDays.length} / 30
              </div>
            </div>
            {!vipActive && (
              <CommandButton
                variant="primary"
                size="sm"
                icon={Crown}
                onClick={onGoToStore}
              >
                الاشتراك في VIP الآن
              </CommandButton>
            )}
          </div>

          <div className="p-4 flex items-center gap-2.5 text-amber-100 leading-relaxed">
            <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
            <span>
              الأيام 1 إلى 29 تقدم موارد وبطاقات تسريع دون جواهر، واليوم 30 فقط يمنح 100 جوهرة لمشتركي VIP.
            </span>
          </div>
        </section>

        {/* 30-Day Interactive Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 text-xs">
          {state.adminConfig.monthlyRewards.map((cfg) => {
            const isClaimed =
              state.monthlyRewards.claimedDays.includes(cfg.day) &&
              !(state.monthlyRewards.claimedDays.length >= 30 && nextDay === 1);
            const isCurrentReady = cfg.day === nextDay && !alreadyClaimedToday;
            const isFuture = cfg.day > nextDay || (cfg.day === nextDay && alreadyClaimedToday);

            return (
              <div
                key={cfg.day}
                className={`rounded-lg p-3.5 flex flex-col justify-between gap-3 border transition-colors ${
                  isCurrentReady
                    ? 'eci-surface-elevated border-amber-400/80 border-r-[3px] border-r-amber-400'
                    : isClaimed
                      ? 'eci-surface border-emerald-500/40 opacity-85'
                      : cfg.day === 30
                        ? 'eci-surface border-amber-500/45'
                        : 'eci-surface border-slate-800/90'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between pb-1.5 border-b border-slate-800/80">
                    <span className="font-num font-bold text-sm text-amber-300">
                      اليوم {cfg.day}
                    </span>
                    {isClaimed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    ) : isFuture ? (
                      <Lock className="w-3.5 h-3.5 text-slate-500" />
                    ) : (
                      <CommandStatusTag tone="gold">متاح</CommandStatusTag>
                    )}
                  </div>

                  {/* Free + VIP Tracks separated cleanly by hairline divider */}
                  <div className="divide-y divide-slate-800/80">
                    <div className="pb-2 space-y-1">
                      <div className="text-[10px] font-bold text-sky-300">المسار المجاني</div>
                      <div className="text-[11px] text-slate-100 leading-snug">{cfg.freeLabel}</div>
                      <div className="text-[10px] font-num text-slate-400">
                        {formatNumber(cfg.freeWheat)} قمح · {formatNumber(cfg.freeWood)} خشب ·{' '}
                        {formatNumber(cfg.freeIron)} حديد
                      </div>
                      {cfg.freeSpeedUpTier && (
                        <div className="text-[10px] text-amber-300 font-bold">
                          + {SPEEDUP_CARDS_META[cfg.freeSpeedUpTier].name}
                        </div>
                      )}
                    </div>

                    <div className={`pt-2 space-y-1 ${vipActive ? '' : 'opacity-75'}`}>
                      <div className="text-[10px] font-bold text-amber-300 flex items-center justify-between">
                        <span>مسار VIP</span>
                        {!vipActive && <Lock className="w-3 h-3 text-slate-500" />}
                      </div>
                      <div className="text-[11px] text-slate-200 leading-snug">{cfg.vipLabel}</div>
                      <div className="text-[10px] font-num text-slate-300">
                        {formatNumber(cfg.vipWheat)} قمح · {formatNumber(cfg.vipWood)} خشب ·{' '}
                        {formatNumber(cfg.vipIron)} حديد
                      </div>
                      {cfg.vipSpeedUpTier && (
                        <div className="text-[10px] text-sky-300 font-bold">
                          + {SPEEDUP_CARDS_META[cfg.vipSpeedUpTier].name}
                        </div>
                      )}
                      {cfg.vipGems > 0 && (
                        <div className="text-[11px] font-num font-bold text-amber-300">
                          +{cfg.vipGems} جوهرة (جائزة اليوم 30)
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {isClaimed ? (
                  <div className="min-h-[36px] rounded border border-emerald-500/35 bg-emerald-950/25 text-emerald-300 font-bold flex items-center justify-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>تم الاستلام</span>
                  </div>
                ) : isCurrentReady ? (
                  <CommandButton
                    variant="economy"
                    size="sm"
                    fullWidth
                    icon={Check}
                    onClick={() => onClaimDay(cfg.day)}
                  >
                    استلام مكافأة اليوم
                  </CommandButton>
                ) : (
                  <div className="min-h-[36px] rounded bg-[#070E1B] border border-slate-800 text-slate-400 font-semibold flex items-center justify-center text-[11px]">
                    {cfg.day === nextDay && alreadyClaimedToday
                      ? 'يتجدد عند 21:00 UTC'
                      : 'بانتظار اليوم السابق'}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="text-[11px] text-slate-400 text-center">
          تُضاف الموارد المستلمة فورًا إلى مخزون ({MARKET_RESOURCES_META.wheat.name}،{' '}
          {MARKET_RESOURCES_META.wood.name}، {MARKET_RESOURCES_META.iron.name}) دون توقف للإنتاج.
        </div>
      </div>
    </div>
  );
};
