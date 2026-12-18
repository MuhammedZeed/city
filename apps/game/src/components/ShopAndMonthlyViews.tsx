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
  Landmark,
  Lock,
  Shield,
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
  getPaymentMethodMeta,
  getSecondsUntilKsaMidnight,
  getTotalGems,
  isAttackBoostActive,
  isDefenseBoostActive,
  isShieldActive,
  ActivePaymentMethodId,
  GameState,
  GemPackageConfig,
  OrderProductType,
  PaymentMethodId,
  SpeedUpTierId,
} from '@enginora/shared';
import { LegalPoliciesModal } from './LegalPoliciesModal';
import {
  CommandButton,
  CommandSectionBar,
  CommandStatusTag,
  CommandTabRail,
  CommandTelemetryStrip,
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
  pendingTapProof?: {
    orderId?: string;
    chargeId: string;
    productType?: OrderProductType;
    productTitle?: string;
    amountSar?: number;
    chargeStatus?: string;
  } | null;
  onDismissPendingTapProof?: () => void;
  onAttachTapProof?: (payload: {
    orderId?: string;
    chargeId?: string;
    receiptName: string;
    receiptPreviewUrl: string;
    transferRef?: string;
  }) => Promise<{ error?: string }>;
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

type PackCategoryId = 'all' | 'starter' | 'medium' | 'advanced' | 'large' | 'royal';

type PendingPurchaseConfirm =
  | {
      kind: 'checkout';
      title: string;
      details: string;
      priceLabel: string;
      target: CheckoutTarget;
      gemPackMeta?: {
        pack: GemPackageConfig;
        rankLabel: string;
      };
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

function classifyGemPack(pack: GemPackageConfig): Exclude<PackCategoryId, 'all'> {
  if (pack.id === 'pack-royal' || pack.baseGems >= 5000) return 'royal';
  if (pack.id === 'pack-large' || pack.baseGems >= 2000) return 'large';
  if (pack.id === 'pack-advanced' || pack.baseGems >= 1000) return 'advanced';
  if (pack.id === 'pack-medium' || pack.baseGems >= 500) return 'medium';
  return 'starter';
}

const PACK_RANK_META: Record<
  Exclude<PackCategoryId, 'all'>,
  { rankTitle: string; tierTone: 'neutral' | 'royal' | 'gold' }
> = {
  starter: { rankTitle: 'فئة تأسيسية', tierTone: 'neutral' },
  medium: { rankTitle: 'فئة متوسطة', tierTone: 'neutral' },
  advanced: { rankTitle: 'فئة متقدمة', tierTone: 'royal' },
  large: { rankTitle: 'فئة قيادية كبيرة', tierTone: 'gold' },
  royal: { rankTitle: 'الفئة الملكية · أعلى عائد', tierTone: 'gold' },
};

const GemTierEmblem: React.FC<{
  category: Exclude<PackCategoryId, 'all'>;
}> = ({ category }) => {
  const isGold = category === 'royal' || category === 'large';
  const isRoyal = category === 'advanced';
  const frameClass = isGold
    ? 'bg-[#171207] border-[#D4A338]/65 text-[#D4A338]'
    : isRoyal
      ? 'bg-[#0B1936] border-blue-500/55 text-sky-300'
      : 'bg-[#0A1529] border-slate-700/80 text-amber-300';

  return (
    <div
      className={`w-9 h-9 sm:w-10 sm:h-10 rounded-[3px] border flex items-center justify-center shrink-0 relative ${frameClass}`}
      aria-hidden="true"
    >
      {category === 'royal' ? (
        <Crown className="w-4 h-4 sm:w-5 sm:h-5" />
      ) : (
        <Gem className="w-4 h-4 sm:w-5 sm:h-5" />
      )}
      {isGold && (
        <span className="absolute -top-0.5 -end-0.5 w-2 h-2 bg-[#D4A338] rounded-[1px]" />
      )}
    </div>
  );
};

export const StoreView: React.FC<StoreViewProps> = ({
  state,
  now,
  onSubmitPaymentOrder,
  pendingTapProof = null,
  onDismissPendingTapProof,
  onAttachTapProof,
  onBuySpeedUpCard,
  onBuyCombatBuff,
  onBuyProtectionShield,
  onNavigateSupport,
}) => {
  const [tab, setTab] = useState<'packages' | 'speedups' | 'buffs'>('packages');
  const [packFilter, setPackFilter] = useState<PackCategoryId>('all');
  const [checkout, setCheckout] = useState<CheckoutTarget | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingPurchaseConfirm | null>(null);
  const [payMethod, setPayMethod] = useState<PaymentMethodId>('tap');
  const [transferRef, setTransferRef] = useState('');
  const [receiptName, setReceiptName] = useState<string | undefined>(undefined);
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState<string | undefined>(undefined);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [selectedProofOrderId, setSelectedProofOrderId] = useState<string | null>(null);
  const [proofTransferRef, setProofTransferRef] = useState('');
  const [proofReceiptName, setProofReceiptName] = useState<string | undefined>(undefined);
  const [proofReceiptUrl, setProofReceiptUrl] = useState<string | undefined>(undefined);
  const [proofError, setProofError] = useState<string | null>(null);
  const [submittingProof, setSubmittingProof] = useState(false);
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
  const freeGemsTotal = state.gemLedger.bonusGems + state.gemLedger.marketGems;
  const activeShieldEnd = getActiveShieldEndsAt(state, now);
  const shieldActive = isShieldActive(state, now);
  const atkActive = isAttackBoostActive(state, now);
  const defActive = isDefenseBoostActive(state, now);

  const vipActive = Boolean(
    state.vipSubscription.active &&
      state.vipSubscription.expiresAt &&
      state.vipSubscription.expiresAt > now
  );

  const enabledPaymentMethods = (Object.keys(PAYMENT_METHODS_META) as ActivePaymentMethodId[]).filter(
    (mId) => state.adminConfig.paymentMethods?.[mId]?.enabled !== false
  );
  const activePayMethod: ActivePaymentMethodId = enabledPaymentMethods.includes(
    payMethod as ActivePaymentMethodId
  )
    ? (payMethod as ActivePaymentMethodId)
    : enabledPaymentMethods[0] ?? 'tap';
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
    if (activePayMethod === 'binance' && !receiptPreviewUrl) {
      setReceiptError(
        'يرجى إرفاق صورة إيصال تحويل بايننس لإتمام الطلب (رقم العملية المرجعي اختياري).'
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

  const selectedProofOrder = selectedProofOrderId
    ? state.paymentOrders.find(
        (o) =>
          o.id === selectedProofOrderId &&
          o.status === 'pending' &&
          (o.paymentMethod === 'tap' || o.gatewayProvider === 'tap')
      ) ?? null
    : null;

  const pendingTapRedirectOrder = pendingTapProof
    ? state.paymentOrders.find(
        (o) =>
          (pendingTapProof.orderId && o.id === pendingTapProof.orderId) ||
          (pendingTapProof.chargeId && o.tapChargeId === pendingTapProof.chargeId)
      ) ?? null
    : null;

  const tapOrdersAwaitingProof = state.paymentOrders.filter(
    (o) =>
      o.status === 'pending' &&
      (o.paymentMethod === 'tap' || o.gatewayProvider === 'tap') &&
      !o.receiptId
  );

  const activeProofTarget = selectedProofOrder
    ? {
        orderId: selectedProofOrder.id,
        chargeId: selectedProofOrder.tapChargeId ?? '',
        productTitle: selectedProofOrder.productTitle,
        amountSar: selectedProofOrder.amountSar,
        chargeStatus: selectedProofOrder.gatewayStatus,
      }
    : pendingTapProof && (!pendingTapRedirectOrder || pendingTapRedirectOrder.status === 'pending')
      ? {
          orderId: pendingTapRedirectOrder?.id ?? pendingTapProof.orderId,
          chargeId: pendingTapProof.chargeId,
          productTitle: pendingTapRedirectOrder?.productTitle ?? pendingTapProof.productTitle,
          amountSar: pendingTapRedirectOrder?.amountSar ?? pendingTapProof.amountSar,
          chargeStatus: pendingTapRedirectOrder?.gatewayStatus ?? pendingTapProof.chargeStatus,
        }
      : null;

  const handleProofFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setProofError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    compressReceiptFile(file)
      .then((out) => {
        setProofReceiptName(out.name);
        setProofReceiptUrl(out.dataUrl);
      })
      .catch((err: unknown) => {
        setProofError(
          err instanceof Error ? err.message : 'تعذر معالجة صورة إثبات الدفع.'
        );
      });
  };

  const submitTapProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProofTarget || !onAttachTapProof || submittingProof) return;
    if (!proofReceiptUrl) {
      setProofError('يرجى اختيار صورة إثبات عملية الدفع عبر Tap Payments أولاً.');
      return;
    }
    setProofError(null);
    setSubmittingProof(true);
    try {
      const res = await onAttachTapProof({
        orderId: activeProofTarget.orderId,
        chargeId: activeProofTarget.chargeId || undefined,
        receiptName: proofReceiptName || 'إثبات دفع Tap Payments',
        receiptPreviewUrl: proofReceiptUrl,
        transferRef: proofTransferRef.trim() || undefined,
      });
      if (res?.error) {
        setProofError(res.error);
        return;
      }
      setSelectedProofOrderId(null);
      setProofTransferRef('');
      setProofReceiptName(undefined);
      setProofReceiptUrl(undefined);
      setProofError(null);
    } finally {
      setSubmittingProof(false);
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
        return 'بانتظار المراجعة';
    }
  };

  const filteredGemPackages = state.adminConfig.gemPackages.filter((pack) =>
    packFilter === 'all' ? true : classifyGemPack(pack) === packFilter
  );

  const confirmPackPricing =
    pendingConfirm?.kind === 'checkout' && pendingConfirm.gemPackMeta
      ? getPaymentMethodDiscountedSar(
          pendingConfirm.gemPackMeta.pack.priceSar,
          activePayMethod,
          state.adminConfig
        )
      : null;

  return (
    <div className="h-full overflow-y-auto bg-[#060D1A]">
      <div className="max-w-6xl mx-auto min-h-full flex flex-col border-x border-slate-800/70 bg-[#060D1A]">
        {/* Strategic Treasury Header */}
        <header className="eci-console-bar px-3.5 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[3px] bg-[#0B172C] border border-[#D4A338]/55 flex items-center justify-center shrink-0">
              <Landmark className="w-5 h-5 text-[#D4A338]" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <h2 className="text-base sm:text-lg font-bold text-slate-100 leading-tight truncate">
                الخزينة الاستراتيجية
              </h2>
              <p className="text-[11px] text-slate-400 font-num truncate">
                ENGINORA GEMS · 10 جواهر = 1 ريال سعودي · 1 دولار = 3.75 ريال
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            <span>دفتر نقاط التجارة منفصل عن الجواهر</span>
          </div>
        </header>

        {/* Connected Treasury Telemetry Strip (Compact Horizontal — Zero Cards) */}
        <CommandTelemetryStrip
          columnsClassName="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
          items={[
            {
              id: 'total-gems',
              label: 'إجمالي الجواهر',
              icon: Gem,
              value: formatNumber(totalGems),
              unit: 'جوهرة',
              tone: 'gold',
            },
            {
              id: 'charged-gems',
              label: 'جواهر الشحن',
              icon: CreditCard,
              value: formatNumber(state.gemLedger.chargedGems),
              tone: 'neutral',
            },
            {
              id: 'free-bonus-gems',
              label: 'مجانية ومكافآت',
              icon: Sparkles,
              value: formatNumber(freeGemsTotal),
              tone: 'royal',
            },
            {
              id: 'market-gems',
              label: 'جواهر السوق',
              icon: Landmark,
              value: formatNumber(state.gemLedger.marketGems),
              tone: 'economy',
            },
            {
              id: 'trade-points',
              label: 'نقاط التجارة',
              icon: Crown,
              value: formatNumber(state.ledger.tradeBalance),
              unit: 'نقطة',
              tone: 'economy',
            },
          ]}
        />

        {/* Connected Top Section Navigation Rail */}
        <CommandTabRail<'packages' | 'speedups' | 'buffs'>
          accent="gold"
          activeId={tab}
          onChange={setTab}
          className="shrink-0"
          items={[
            {
              id: 'packages',
              label: 'باقات الجواهر والاشتراكات',
              icon: Gem,
              badge: state.adminConfig.gemPackages.length,
            },
            {
              id: 'speedups',
              label: 'بطاقات التسريع',
              icon: Zap,
              badge: 7,
            },
            {
              id: 'buffs',
              label: 'التعزيزات والدروع',
              icon: Shield,
            },
          ]}
        />

        {/* TAB 1: Gem Supply Ledger & Subscriptions */}
        {tab === 'packages' && (
          <div className="flex-1 flex flex-col text-xs">
            {/* Post-Payment Tap Proof Upload Banner (Opened after Tap redirect or clicking upload) */}
            {activeProofTarget && onAttachTapProof ? (
              <form
                onSubmit={submitTapProof}
                className="bg-[#0B172C] border-b border-amber-400/60 px-3.5 sm:px-6 py-4 space-y-3.5 text-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-slate-800/90">
                  <div className="space-y-0.5">
                    <div className="text-sm font-bold text-amber-300 flex items-center gap-2">
                      <Upload className="w-4 h-4 shrink-0" />
                      <span>
                        رفع صورة إثبات الدفع عبر Tap Payments
                        {activeProofTarget.productTitle
                          ? ` — ${activeProofTarget.productTitle}`
                          : ''}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-300 font-num flex flex-wrap items-center gap-2">
                      {activeProofTarget.orderId && (
                        <span>رقم الطلب: {activeProofTarget.orderId}</span>
                      )}
                      {typeof activeProofTarget.amountSar === 'number' &&
                        activeProofTarget.amountSar > 0 && (
                          <span className="text-emerald-300 font-bold">
                            · المبلغ: {activeProofTarget.amountSar} ريال
                          </span>
                        )}
                      {activeProofTarget.chargeStatus === 'CAPTURED' && (
                        <span className="text-sky-300 font-bold">
                          · تم تأكيد السداد لدى Tap
                        </span>
                      )}
                    </div>
                  </div>
                  <CommandButton
                    variant="secondary"
                    size="xs"
                    icon={X}
                    onClick={() => {
                      setSelectedProofOrderId(null);
                      setProofError(null);
                      onDismissPendingTapProof?.();
                    }}
                  >
                    إغلاق
                  </CommandButton>
                </div>

                <p className="text-[11px] text-slate-200 leading-relaxed">
                  أرفق لقطة شاشة أو إيصال عملية الدفع الناجحة من Tap Payments حتى يصل طلبك إلى لوحة الإدارة بحالة <strong>«بانتظار المراجعة»</strong> ويتم التحقق والاعتماد يدويًا.
                </p>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-300 mb-1.5">
                      رقم المرجع / العملية <span className="text-slate-400">(اختياري)</span>
                    </label>
                    <input
                      type="text"
                      value={proofTransferRef}
                      onChange={(e) => setProofTransferRef(e.target.value)}
                      placeholder="اختياري — مثل رقم مرجع Tap"
                      className="w-full min-h-[40px] px-3 py-2 rounded-[3px] bg-[#050B16] border border-slate-700/85 focus:border-amber-400/70 outline-none text-slate-100 font-num"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-300 mb-1.5">
                      صورة إثبات الدفع عبر Tap (مطلوبة) *
                    </label>
                    <label className="min-h-[40px] px-3 py-2 rounded-[3px] bg-[#050B16] border border-slate-700/85 hover:border-amber-400 text-slate-200 flex items-center justify-between gap-2 cursor-pointer">
                      <span className="truncate">
                        {proofReceiptName ?? 'اختر صورة إثبات الدفع (PNG/JPG/WEBP)...'}
                      </span>
                      <Upload className="w-4 h-4 text-amber-300 shrink-0" />
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleProofFileChange}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {proofReceiptUrl && (
                  <div className="flex items-center gap-3 p-2.5 bg-[#071020] border border-slate-800">
                    <img
                      src={proofReceiptUrl}
                      alt="معاينة إثبات Tap"
                      className="w-14 h-14 rounded-[3px] object-cover border border-slate-700"
                    />
                    <div className="text-[11px] text-emerald-300">
                      الصورة جاهزة للإرسال ({proofReceiptName}) — سيتم تحويل الطلب للمراجعة اليدوية.
                    </div>
                  </div>
                )}

                {proofError && (
                  <div className="text-rose-400 text-[11px] font-semibold">{proofError}</div>
                )}

                <CommandButton
                  type="submit"
                  variant="economy"
                  loading={submittingProof}
                  size="md"
                  fullWidth
                  icon={Check}
                >
                  {submittingProof
                    ? 'جارٍ رفع إثبات الدفع وتحديث الطلب...'
                    : 'إرسال صورة إثبات الدفع للمراجعة'}
                </CommandButton>
              </form>
            ) : tapOrdersAwaitingProof.length > 0 && onAttachTapProof ? (
              <div className="bg-[#0B172C] border-b border-amber-500/45 px-3.5 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-amber-200">
                  <Clock className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>
                    لديك <strong>{tapOrdersAwaitingProof.length}</strong> طلب عبر Tap Payments بانتظار رفع صورة إثبات الدفع للمراجعة اليدوية ({tapOrdersAwaitingProof[0].productTitle}).
                  </span>
                </div>
                <CommandButton
                  variant="economy"
                  size="xs"
                  icon={Upload}
                  onClick={() => {
                    setProofError(null);
                    setSelectedProofOrderId(tapOrdersAwaitingProof[0].id);
                  }}
                >
                  رفع إثبات الدفع الآن
                </CommandButton>
              </div>
            ) : null}
            {/* Horizontal Package Tier Classification Rail */}
            <div
              role="tablist"
              aria-label="تصنيف باقات الجواهر"
              className="bg-[#071020] border-b border-slate-800/90 flex items-stretch overflow-x-auto no-scrollbar shrink-0"
            >
              {(
                [
                  { id: 'all', label: 'جميع الفئات' },
                  { id: 'starter', label: 'المبتدئة' },
                  { id: 'medium', label: 'المتوسطة' },
                  { id: 'advanced', label: 'المتقدمة' },
                  { id: 'large', label: 'الكبيرة' },
                  { id: 'royal', label: 'الملكية' },
                ] as const
              ).map((cat) => {
                const active = packFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setPackFilter(cat.id)}
                    className={`min-h-[40px] px-3.5 sm:px-4 py-2 text-[11px] font-bold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                      active
                        ? 'border-b-[#D4A338] text-amber-200 bg-[#0B172C]'
                        : 'border-b-transparent text-slate-400 hover:text-slate-200 hover:bg-[#091428]'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {/* Desktop Ledger Column Headers */}
            <div className="hidden md:grid grid-cols-12 items-center px-6 py-2 bg-[#081224] border-b border-slate-800/90 text-[11px] font-bold text-slate-400">
              <div className="col-span-4">الباقة والرتبة</div>
              <div className="col-span-3">الأساسي والإضافي المجاني</div>
              <div className="col-span-2">الإجمالي النهائي</div>
              <div className="col-span-2">السعر (ر.س)</div>
              <div className="col-span-1 text-end">الإجراء</div>
            </div>

            {/* Strategic Supply Rows (Non-Card Architecture) */}
            <div className="divide-y divide-slate-800/80 border-b border-slate-800/90">
              {filteredGemPackages.length === 0 ? (
                <div className="px-3.5 sm:px-6 py-5 text-slate-400 text-[11px]">
                  لا توجد باقات متاحة ضمن هذا التصنيف حاليًا.
                </div>
              ) : (
                filteredGemPackages.map((pack, idx) => {
                  const category = classifyGemPack(pack);
                  const rankMeta = PACK_RANK_META[category];
                  const totalPackGems = pack.baseGems + pack.bonusGems;
                  const bonusPct =
                    pack.baseGems > 0 && pack.bonusGems > 0
                      ? Math.round((pack.bonusGems / pack.baseGems) * 100)
                      : 0;
                  const isRoyal = category === 'royal';
                  const isElevated = category === 'royal' || category === 'large';
                  const rowNumber = String(idx + 1).padStart(2, '0');

                  return (
                    <div
                      key={pack.id}
                      className={`px-3.5 sm:px-6 py-3 transition-colors ${
                        isRoyal
                          ? 'bg-[#0D182E] hover:bg-[#101F3B]'
                          : isElevated
                            ? 'bg-[#091426] hover:bg-[#0C1A33]'
                            : 'bg-[#060D1A] hover:bg-[#091529]'
                      }`}
                    >
                      {/* Desktop Structured Supply Row */}
                      <div className="hidden md:grid grid-cols-12 items-center gap-3">
                        <div className="col-span-4 flex items-center gap-3 min-w-0">
                          <span className="font-num text-[11px] font-bold text-slate-500 w-5 shrink-0">
                            {rowNumber}
                          </span>
                          <GemTierEmblem category={category} />
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`text-sm font-bold truncate ${
                                  isRoyal ? 'text-amber-300' : 'text-slate-100'
                                }`}
                              >
                                {pack.name}
                              </span>
                              {isElevated && (
                                <span className="text-[10px] font-bold text-[#D4A338] whitespace-nowrap">
                                  {isRoyal ? '· مميزة' : '· قيمة عالية'}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {rankMeta.rankTitle}
                            </div>
                          </div>
                        </div>

                        <div className="col-span-3 font-num space-y-0.5">
                          <div className="text-slate-200">
                            أساسي: <span className="font-bold">{formatNumber(pack.baseGems)}</span>
                          </div>
                          <div className="text-[11px]">
                            {pack.bonusGems > 0 ? (
                              <span className="text-emerald-300 font-bold">
                                + {formatNumber(pack.bonusGems)} مجانية (+{bonusPct}%)
                              </span>
                            ) : (
                              <span className="text-slate-500">بدون مكافأة إضافية</span>
                            )}
                          </div>
                        </div>

                        <div className="col-span-2 flex items-center gap-1.5 font-num">
                          <Gem
                            className={`w-4 h-4 shrink-0 ${
                              isElevated ? 'text-[#D4A338]' : 'text-amber-300'
                            }`}
                          />
                          <span
                            className={`text-base font-bold ${
                              isRoyal ? 'text-[#D4A338]' : 'text-amber-300'
                            }`}
                          >
                            {formatNumber(totalPackGems)}
                          </span>
                          <span className="text-[11px] text-slate-400">جوهرة</span>
                        </div>

                        <div className="col-span-2 font-num">
                          <span className="text-sm font-bold text-slate-100">
                            {formatNumber(pack.priceSar)}
                          </span>{' '}
                          <span className="text-[11px] text-slate-400">ريال</span>
                        </div>

                        <div className="col-span-1 flex justify-end">
                          <CommandButton
                            variant={isElevated ? 'economy' : 'primary'}
                            size="xs"
                            icon={CreditCard}
                            onClick={() =>
                              setPendingConfirm({
                                kind: 'checkout',
                                title: pack.name,
                                details: `${formatNumber(pack.baseGems)} جوهرة أساسية${
                                  pack.bonusGems > 0
                                    ? ` + ${formatNumber(pack.bonusGems)} جوهرة مجانية`
                                    : ''
                                }`,
                                priceLabel: `${formatNumber(pack.priceSar)} ريال سعودي`,
                                target: {
                                  productType: 'gem_package',
                                  productId: pack.id,
                                  title: `${pack.name} (${formatNumber(totalPackGems)} جوهرة)`,
                                  priceSar: pack.priceSar,
                                },
                                gemPackMeta: {
                                  pack,
                                  rankLabel: rankMeta.rankTitle,
                                },
                              })
                            }
                          >
                            شراء
                          </CommandButton>
                        </div>
                      </div>

                      {/* Mobile Responsive Supply Row (Zero Horizontal Scroll, Zero Card Soup) */}
                      <div className="md:hidden space-y-2.5">
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <GemTierEmblem category={category} />
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className={`text-sm font-bold truncate ${
                                    isRoyal ? 'text-amber-300' : 'text-slate-100'
                                  }`}
                                >
                                  {pack.name}
                                </span>
                                {isElevated && (
                                  <span className="text-[10px] font-bold text-[#D4A338] whitespace-nowrap">
                                    {isRoyal ? '· ملكية' : '· مميزة'}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {rankMeta.rankTitle}
                              </div>
                            </div>
                          </div>

                          <div className="text-end shrink-0 font-num">
                            <div className="text-base font-bold text-amber-300 leading-tight">
                              {formatNumber(totalPackGems)}
                            </div>
                            <div className="text-[10px] text-slate-400">إجمالي الجواهر</div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-800/65">
                          <div className="font-num text-[11px] flex flex-wrap items-center gap-x-2.5 gap-y-0.5 min-w-0">
                            <span className="text-slate-300">
                              أساسي: {formatNumber(pack.baseGems)}
                            </span>
                            {pack.bonusGems > 0 && (
                              <span className="text-emerald-300 font-bold">
                                +{formatNumber(pack.bonusGems)} مجانية
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="font-num text-xs font-bold text-slate-100">
                              {formatNumber(pack.priceSar)} ريال
                            </span>
                            <CommandButton
                              variant={isElevated ? 'economy' : 'primary'}
                              size="xs"
                              icon={CreditCard}
                              onClick={() =>
                                setPendingConfirm({
                                  kind: 'checkout',
                                  title: pack.name,
                                  details: `${formatNumber(pack.baseGems)} جوهرة أساسية${
                                    pack.bonusGems > 0
                                      ? ` + ${formatNumber(pack.bonusGems)} جوهرة مجانية`
                                      : ''
                                  }`,
                                  priceLabel: `${formatNumber(pack.priceSar)} ريال سعودي`,
                                  target: {
                                    productType: 'gem_package',
                                    productId: pack.id,
                                    title: `${pack.name} (${formatNumber(totalPackGems)} جوهرة)`,
                                    priceSar: pack.priceSar,
                                  },
                                  gemPackMeta: {
                                    pack,
                                    rankLabel: rankMeta.rankTitle,
                                  },
                                })
                              }
                            >
                              شراء
                            </CommandButton>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Leadership Subscriptions (Border-Divided Dual Sectors) */}
            <CommandSectionBar
              icon={Crown}
              title="الاشتراكات القيادية والامتيازات الشهرية"
              meta="تفعيل يدوي بدون تجديد تلقائي"
            />
            <div className="grid grid-cols-1 md:grid-cols-2 border-b border-slate-800/90 divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-slate-800/85">
              {/* Hakim Subscription */}
              <div className="px-3.5 sm:px-6 py-4 flex flex-col justify-between gap-3 bg-[#071020]">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-amber-300 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 shrink-0" />
                      <span>المستشار الذكي «حكيم»</span>
                    </span>
                    <span className="font-num text-xs font-bold text-slate-100">
                      {formatNumber(state.adminConfig.hakimPriceSar)} ريال /{' '}
                      {state.adminConfig.hakimDurationDays} يومًا
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    يرفع الطوابير إلى 4 بناء + 2 بحث، يضيف +5% حصة سوق شهرية (حتى 35%)، يسمح بنشر عرضين نشطين في السوق، وينفذ التطوير والأبحاث والأسطول وغارات حقول الموارد تلقائيًا.
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/75">
                  <span className="text-[11px] font-num text-emerald-300">
                    {state.smartBotActive && state.smartBotExpiresAt
                      ? `نشط · متبقي ${formatDuration((state.smartBotExpiresAt - now) / 1000)}`
                      : 'غير مفعل حاليًا'}
                  </span>
                  <CommandButton
                    variant="economy"
                    size="xs"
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
                    {state.smartBotActive ? 'تمديد الاشتراك' : 'طلب التفعيل'}
                  </CommandButton>
                </div>
              </div>

              {/* VIP Monthly Pass */}
              <div className="px-3.5 sm:px-6 py-4 flex flex-col justify-between gap-3 bg-[#060D1A]">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-sky-300 flex items-center gap-2">
                      <Crown className="w-4 h-4 text-[#D4A338] shrink-0" />
                      <span>الباقة الشهرية VIP</span>
                    </span>
                    <span className="font-num text-xs font-bold text-slate-100">
                      {state.adminConfig.vipPriceUsd}$ ({state.adminConfig.vipPriceSar} ريال) /{' '}
                      {state.adminConfig.vipDurationDays} يومًا
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    تفتح المسار الإضافي اليومي لمدة 30 يومًا في الباقة الشهرية (موارد إضافية + 100 جوهرة في اليوم 30 + بطاقات تسريع مميزة) بتوقيت UTC (21:00 UTC).
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/75">
                  <span className="text-[11px] font-num text-sky-300">
                    {vipActive && state.vipSubscription.expiresAt
                      ? `نشط · متبقي ${formatDuration((state.vipSubscription.expiresAt - now) / 1000)}`
                      : 'المسار الإضافي مغلق'}
                  </span>
                  <CommandButton
                    variant="primary"
                    size="xs"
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
                    {vipActive ? 'تمديد VIP' : 'طلب التفعيل'}
                  </CommandButton>
                </div>
              </div>
            </div>

            {/* Active Payment Methods Strip (Connected Border-Divided Band) */}
            {!checkout && (
              <>
                <CommandSectionBar
                  icon={CreditCard}
                  title="وسائل الدفع المعتمدة"
                  subtitle="بوابة Tap Payments الإلكترونية أو Binance وفق إعدادات الإدارة"
                  meta={`${enabledPaymentMethods.length} مفعّلة`}
                />
                {enabledPaymentMethods.length === 0 ? (
                  <div className="px-3.5 sm:px-6 py-3 border-b border-rose-500/40 bg-rose-950/30 text-rose-200 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>جميع وسائل الدفع متوقفة مؤقتًا من الإدارة. يرجى التواصل مع الدعم الفني.</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 border-b border-slate-800/90 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-800/80 bg-[#071020]">
                    {enabledPaymentMethods.map((mId) => {
                      const meta = PAYMENT_METHODS_META[mId];
                      const cfg = state.adminConfig.paymentMethods?.[mId];
                      const discountPct = Number(cfg?.discountPct ?? 0);
                      const detailLabel =
                        mId === 'tap'
                          ? cfg?.instructions?.trim() ||
                            'مدى · Apple Pay · البطاقات (دفع إلكتروني مباشر SAR)'
                          : cfg?.bankOrNetwork?.trim() ||
                            cfg?.accountTitle?.trim() ||
                            cfg?.accountNumber?.trim() ||
                            cfg?.ibanOrAddress?.trim() ||
                            'مفعّل — متاح عند الدفع';

                      return (
                        <div key={mId} className="px-3.5 sm:px-4 py-2.5 space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-slate-100 text-xs">{meta.name}</span>
                            {discountPct > 0 ? (
                              <span className="font-num text-[10px] font-bold text-emerald-300">
                                خصم {discountPct}%
                              </span>
                            ) : (
                              <span className="text-[10px] font-bold text-sky-300">مفعّل</span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 truncate">{detailLabel}</div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {/* Active Checkout Form (Real Order Submission + PaymentDestinationCard) */}
            {checkout && (
              <form
                onSubmit={submitCheckout}
                className="bg-[#091428] border-b border-amber-500/40 px-3.5 sm:px-6 py-4 space-y-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800/90">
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
                      <span>
                        {activePayMethod === 'tap'
                          ? '· بعد الدفع يتم رفع صورة الإثبات وتدخل حالة «بانتظار المراجعة»'
                          : '· الحالة الابتدائية: بانتظار المراجعة'}
                      </span>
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
                  <div className="p-3 border border-rose-500/50 bg-rose-950/40 text-rose-200 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>جميع وسائل الدفع متوقفة مؤقتًا من الإدارة. يرجى التواصل مع الدعم الفني.</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 border border-slate-800 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse divide-slate-800">
                    {(Object.keys(PAYMENT_METHODS_META) as ActivePaymentMethodId[]).map((mId) => {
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
                          onClick={() => {
                            setReceiptError(null);
                            setPayMethod(mId);
                          }}
                          className={`min-h-[64px] p-3 text-right transition-colors flex flex-col justify-between gap-1 cursor-pointer ${
                            !pmPricing.enabled
                              ? 'bg-[#070D19] text-slate-500 opacity-60 cursor-not-allowed'
                              : selected
                                ? 'bg-[#0E203F] shadow-[inset_0_2px_0_#D4A338] text-slate-100'
                                : 'bg-[#060D1A] text-slate-300 hover:bg-[#091529]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="font-bold text-xs">{pm.name}</span>
                            {!pmPricing.enabled ? (
                              <span className="text-[10px] font-bold text-rose-400">متوقف</span>
                            ) : pmPricing.discountPct > 0 ? (
                              <span className="font-num text-[10px] font-bold text-emerald-300">
                                خصم {pmPricing.discountPct}%
                              </span>
                            ) : null}
                          </div>
                          <div className="text-[11px] text-slate-400 leading-snug">{pm.subtitle}</div>
                          {pmPricing.enabled && pmPricing.discountPct > 0 && (
                            <div className="text-[11px] font-num font-bold text-emerald-300">
                              {pmPricing.finalSar} ريال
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

                {activePayMethod === 'binance' && (
                  <>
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
                          className="w-full min-h-[40px] px-3 py-2 rounded-[3px] bg-[#050B16] border border-slate-700/85 focus:border-amber-400/70 outline-none text-slate-100 font-num"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-300 mb-1.5">
                          صورة الفاتورة / إيصال الدفع (مطلوبة)
                        </label>
                        <label className="min-h-[40px] px-3 py-2 rounded-[3px] bg-[#050B16] border border-slate-700/85 hover:border-sky-400 text-slate-200 flex items-center justify-between gap-2 cursor-pointer">
                          <span className="truncate">{receiptName ?? 'اختر صورة الفاتورة (PNG/JPG/WEBP)...'}</span>
                          <Upload className="w-4 h-4 text-sky-300 shrink-0" />
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={handleReceiptChange}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>

                    {receiptPreviewUrl && (
                      <div className="flex items-center gap-3 p-2.5 bg-[#071020] border border-slate-800">
                        <img
                          src={receiptPreviewUrl}
                          alt="معاينة الإيصال"
                          className="w-14 h-14 rounded-[3px] object-cover border border-slate-700"
                        />
                        <div className="text-[11px] text-emerald-300">
                          تم إرفاق صورة الفاتورة بنجاح ({receiptName}) — سيتم مراجعتها وتفعيل الطلب.
                        </div>
                      </div>
                    )}
                  </>
                )}

                {receiptError && (
                  <div className="text-rose-400 text-[11px] font-semibold">{receiptError}</div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-amber-200">
                  <div>
                    جميع المشتريات الرقمية نهائية و<strong>غير قابلة للاسترداد المالي</strong>.
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPoliciesModal(true)}
                    className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200 underline font-semibold cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>مراجعة الشروط الكاملة</span>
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
                    ? activePayMethod === 'tap'
                      ? 'جارٍ تجهيز رابط الدفع عبر Tap Payments...'
                      : 'جارٍ إرسال الطلب وحفظه في قاعدة البيانات...'
                    : activePayMethod === 'tap'
                      ? `المتابعة للدفع الآمن عبر Tap Payments (${checkoutDiscount.finalSar} ريال)`
                      : `إرسال الطلب والفاتورة للمراجعة (${checkoutDiscount.finalSar} ريال)`}
                </CommandButton>
              </form>
            )}

            {/* Payment Orders Ledger */}
            <CommandSectionBar
              icon={FileText}
              title="سجل طلبات الدفع"
              meta={`${state.paymentOrders.length} طلب`}
              rightSlot={
                onNavigateSupport && (
                  <CommandButton
                    variant="secondary"
                    size="xs"
                    icon={ChevronLeft}
                    iconPosition="end"
                    onClick={onNavigateSupport}
                  >
                    الدعم الفني
                  </CommandButton>
                )
              }
            />
            {state.paymentOrders.length === 0 ? (
              <div className="px-3.5 sm:px-6 py-5 text-slate-400 text-[11px] border-b border-slate-800/80">
                لم تُرسل أي طلبات دفع حتى الآن.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/75 border-b border-slate-800/80">
                {state.paymentOrders.map((ord, i) => {
                  const isTapPending =
                    ord.status === 'pending' &&
                    (ord.paymentMethod === 'tap' || ord.gatewayProvider === 'tap');
                  return (
                    <div
                      key={ord.id}
                      className="px-3.5 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 hover:bg-[#091529]"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <span className="font-num text-[11px] text-slate-500 font-bold pt-0.5 w-5 shrink-0">
                          {String(i + 1).padStart(2, '0')}
                        </span>
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-num font-bold text-slate-300">{ord.id}</span>
                            <span className="font-bold text-slate-100">{ord.productTitle}</span>
                            {isTapPending && ord.receiptId && (
                              <span className="text-[10px] font-bold text-emerald-300">
                                · تم إرفاق الإثبات
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400 font-num">
                            {getPaymentMethodMeta(ord.paymentMethod).name} · {ord.amountSar} ريال ·{' '}
                            {formatKsaDateTime(ord.createdAt)}
                            {ord.note ? ` · ${ord.note}` : ''}
                          </div>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {isTapPending && onAttachTapProof && (
                          <CommandButton
                            variant={ord.receiptId ? 'secondary' : 'economy'}
                            size="xs"
                            icon={Upload}
                            onClick={() => {
                              setProofError(null);
                              setProofReceiptName(undefined);
                              setProofReceiptUrl(undefined);
                              setProofTransferRef(ord.transferRef ?? '');
                              setSelectedProofOrderId(ord.id);
                            }}
                          >
                            {ord.receiptId ? 'تحديث الإثبات' : 'رفع إثبات الدفع'}
                          </CommandButton>
                        )}
                        <CommandStatusTag tone={orderStatusTone(ord.status)}>
                          {orderStatusLabel(ord.status)}
                        </CommandStatusTag>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: 7 Speed-up Card Tiers (Supply Ledger Rows) */}
        {tab === 'speedups' && (
          <div className="flex-1 flex flex-col text-xs">
            <CommandSectionBar
              icon={Zap}
              title="بطاقات التسريع السبع (مرتبطة بالحساب)"
              subtitle="غير قابلة للتداول في السوق وتُستخدم لتقليص أوقات البناء والأبحاث والتدريب."
              meta="7 فئات"
            />
            <div className="divide-y divide-slate-800/80 border-b border-slate-800/90">
              {(Object.keys(SPEEDUP_CARDS_META) as SpeedUpTierId[]).map((tier, idx) => {
                const meta = SPEEDUP_CARDS_META[tier];
                const unitGems = state.adminConfig.speedUpGemCosts[tier] ?? meta.gemCost;
                const qty = speedUpQtys[tier] ?? 1;
                const totalCost = unitGems * qty;
                const affordable = totalGems >= totalCost;

                return (
                  <div
                    key={tier}
                    className="px-3.5 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-[#091529] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span className="font-num text-[11px] font-bold text-slate-500 w-5 shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="w-8 h-8 rounded-[3px] bg-[#0B172C] border border-amber-500/40 flex items-center justify-center shrink-0">
                        <Zap className="w-4 h-4 text-amber-300" />
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-bold text-slate-100 text-xs sm:text-sm truncate">
                          {meta.name}
                        </div>
                        <div className="font-num text-[11px] text-slate-400">
                          السعر للبطاقة: {formatNumber(unitGems)} جوهرة · الرصيد لديك:{' '}
                          <span className="text-slate-200 font-bold">
                            ×{state.speedUpCards[tier] ?? 0}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0 ms-auto">
                      <div className="flex items-center gap-1.5">
                        <label className="text-[11px] text-slate-400">الكمية</label>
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
                          className="w-16 min-h-[34px] px-2 py-1 rounded-[3px] bg-[#050B16] border border-slate-700/85 font-num text-slate-100 text-center"
                        />
                      </div>

                      <CommandButton
                        variant={affordable ? 'primary' : 'disabled'}
                        disabled={!affordable}
                        size="xs"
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
          </div>
        )}

        {/* TAB 3: Combat Buffs (+10%) & Protection Shields */}
        {tab === 'buffs' && (
          <div className="flex-1 flex flex-col text-xs">
            <CommandSectionBar
              icon={Swords}
              title="التعزيزات القتالية الفورية (+10%)"
              subtitle="تكرار الشراء يمدد المدة المتراكمة بدون حد أقصى دون زيادة النسبة عن 10%."
            />
            <div className="grid grid-cols-1 md:grid-cols-2 border-b border-slate-800/90 divide-y md:divide-y-0 md:divide-x md:divide-x-reverse divide-slate-800/85">
              {/* Attack Boost */}
              <div className="px-3.5 sm:px-6 py-4 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-rose-300 flex items-center gap-2">
                      <Swords className="w-4 h-4 shrink-0" />
                      <span>تعزيز الهجوم +10% (24 ساعة)</span>
                    </span>
                    <span className="font-num font-bold text-amber-300">
                      {state.adminConfig.attackBoostGems} جوهرة
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    يرفع قوة الهجوم لجميع وحدات المدينة +10% لمدة 24 ساعة لكل تفعيل.
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/75">
                  <span className="font-num text-[11px] text-emerald-300">
                    {atkActive && state.combatBuffs.attackBoostEndsAt
                      ? `نشط · متبقي ${formatDuration((state.combatBuffs.attackBoostEndsAt - now) / 1000)}`
                      : 'غير مفعل'}
                  </span>
                  <CommandButton
                    variant={totalGems >= state.adminConfig.attackBoostGems ? 'military' : 'disabled'}
                    disabled={totalGems < state.adminConfig.attackBoostGems}
                    size="xs"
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
                    {atkActive ? 'تمديد +24 ساعة' : 'تفعيل الآن'}
                  </CommandButton>
                </div>
              </div>

              {/* Defense Boost */}
              <div className="px-3.5 sm:px-6 py-4 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-sky-300 flex items-center gap-2">
                      <Shield className="w-4 h-4 shrink-0" />
                      <span>تعزيز الدفاع +10% (24 ساعة)</span>
                    </span>
                    <span className="font-num font-bold text-amber-300">
                      {state.adminConfig.defenseBoostGems} جوهرة
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    يرفع قوة الدفاع للأسوار والحامية +10% لمدة 24 ساعة لكل تفعيل.
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-800/75">
                  <span className="font-num text-[11px] text-emerald-300">
                    {defActive && state.combatBuffs.defenseBoostEndsAt
                      ? `نشط · متبقي ${formatDuration((state.combatBuffs.defenseBoostEndsAt - now) / 1000)}`
                      : 'غير مفعل'}
                  </span>
                  <CommandButton
                    variant={totalGems >= state.adminConfig.defenseBoostGems ? 'primary' : 'disabled'}
                    disabled={totalGems < state.adminConfig.defenseBoostGems}
                    size="xs"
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
                    {defActive ? 'تمديد +24 ساعة' : 'تفعيل الآن'}
                  </CommandButton>
                </div>
              </div>
            </div>

            {/* Protection Shields Ledger */}
            <CommandSectionBar
              icon={Shield}
              title="دروع الحماية (تمديد متراكم)"
              subtitle="الاستطلاع يُبقي الدرع، بينما الهجوم على مدينة لاعب يلغيه فورًا."
              meta={
                shieldActive && activeShieldEnd
                  ? `الدرع نشط · ${formatDuration((activeShieldEnd - now) / 1000)}`
                  : 'بدون درع نشط'
              }
            />
            <div className="divide-y divide-slate-800/80 border-b border-slate-800/90">
              {SHIELD_PACKAGES.map((pkg, idx) => {
                const costGems = state.adminConfig.shieldPricesGems[pkg.id] ?? pkg.defaultGems;
                const affordable = totalGems >= costGems;
                return (
                  <div
                    key={pkg.id}
                    className="px-3.5 sm:px-6 py-3 flex items-center justify-between gap-3 hover:bg-[#091529] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-num text-[11px] font-bold text-slate-500 w-5 shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <Shield className="w-4 h-4 text-sky-300 shrink-0" />
                      <span className="font-bold text-slate-100 truncate">{pkg.name}</span>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-num font-bold text-amber-300">
                        {formatNumber(costGems)} جوهرة
                      </span>
                      <CommandButton
                        variant={affordable ? 'primary' : 'disabled'}
                        disabled={!affordable}
                        size="xs"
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
                        تفعيل / تمديد
                      </CommandButton>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Purchase Confirmation Modal */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-50 bg-[#02060E]/82 flex items-center justify-center p-3"
          role="dialog"
          aria-modal="true"
          aria-label="تأكيد الشراء"
          onClick={() => setPendingConfirm(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-[#060D1A] rounded-[4px] border border-[#D4A338]/60 overflow-hidden text-xs"
          >
            <div className="eci-console-bar px-4 py-3 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm text-amber-300">
                <Landmark className="w-4 h-4 shrink-0" />
                <span>
                  {pendingConfirm.kind === 'checkout' && pendingConfirm.gemPackMeta
                    ? 'تأكيد تجهيز باقة الجواهر'
                    : 'تأكيد المتابعة للشراء'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                className="w-8 h-8 rounded-[3px] border border-slate-800 bg-[#0B162B] hover:bg-[#132340] flex items-center justify-center text-slate-400 hover:text-slate-100 cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {pendingConfirm.kind === 'checkout' && pendingConfirm.gemPackMeta ? (
              <div className="divide-y divide-slate-800/80">
                <div className="px-4 py-3 flex items-center justify-between gap-2 bg-[#081224]">
                  <div>
                    <div className="text-sm font-bold text-slate-100">
                      {pendingConfirm.gemPackMeta.pack.name}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {pendingConfirm.gemPackMeta.rankLabel}
                    </div>
                  </div>
                  <Gem className="w-5 h-5 text-[#D4A338] shrink-0" />
                </div>

                <div className="px-4 py-2.5 flex items-center justify-between">
                  <span className="text-slate-400">الجواهر الأساسية</span>
                  <span className="font-num font-bold text-slate-100">
                    {formatNumber(pendingConfirm.gemPackMeta.pack.baseGems)} جوهرة
                  </span>
                </div>

                <div className="px-4 py-2.5 flex items-center justify-between">
                  <span className="text-slate-400">الجواهر الإضافية المجانية</span>
                  <span className="font-num font-bold text-emerald-300">
                    {pendingConfirm.gemPackMeta.pack.bonusGems > 0
                      ? `+${formatNumber(pendingConfirm.gemPackMeta.pack.bonusGems)} جوهرة`
                      : '0 جوهرة'}
                  </span>
                </div>

                <div className="px-4 py-2.5 flex items-center justify-between bg-[#091428]">
                  <span className="font-bold text-slate-200">الإجمالي النهائي</span>
                  <span className="font-num text-base font-bold text-[#D4A338]">
                    {formatNumber(
                      pendingConfirm.gemPackMeta.pack.baseGems +
                        pendingConfirm.gemPackMeta.pack.bonusGems
                    )}{' '}
                    جوهرة
                  </span>
                </div>

                {/* Payment Method Pre-Selection */}
                <div className="px-4 py-3 space-y-2">
                  <div className="text-[11px] text-slate-400">وسيلة الدفع</div>
                  {enabledPaymentMethods.length === 0 ? (
                    <div className="text-[11px] text-rose-400">
                      لا توجد وسائل دفع مفعلة حاليًا.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-1.5">
                      {(Object.keys(PAYMENT_METHODS_META) as ActivePaymentMethodId[]).map((mId) => {
                        const pm = PAYMENT_METHODS_META[mId];
                        const pmPricing = getPaymentMethodDiscountedSar(
                          pendingConfirm.gemPackMeta!.pack.priceSar,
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
                            className={`px-2.5 py-2 rounded-[3px] border text-right text-[11px] transition-colors cursor-pointer ${
                              !pmPricing.enabled
                                ? 'bg-[#070D19] border-slate-800 text-slate-600 cursor-not-allowed'
                                : selected
                                  ? 'bg-[#0E203F] border-[#D4A338] text-amber-200 font-bold'
                                  : 'bg-[#071020] border-slate-800 text-slate-300 hover:border-slate-600'
                            }`}
                          >
                            <div className="truncate">{pm.name}</div>
                            {pmPricing.enabled && pmPricing.discountPct > 0 && (
                              <div className="font-num text-[10px] text-emerald-300">
                                خصم {pmPricing.discountPct}%
                              </div>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="px-4 py-2.5 flex items-center justify-between">
                  <span className="text-slate-400">السعر بالريال السعودي</span>
                  <div className="font-num text-end">
                    {confirmPackPricing && confirmPackPricing.discountPct > 0 ? (
                      <div className="flex items-center gap-2">
                        <span className="line-through text-slate-500">
                          {formatNumber(pendingConfirm.gemPackMeta.pack.priceSar)} ريال
                        </span>
                        <span className="font-bold text-emerald-300 text-sm">
                          {formatNumber(confirmPackPricing.finalSar)} ريال
                        </span>
                      </div>
                    ) : (
                      <span className="font-bold text-slate-100 text-sm">
                        {formatNumber(pendingConfirm.gemPackMeta.pack.priceSar)} ريال
                      </span>
                    )}
                  </div>
                </div>

                <div className="px-4 py-3 grid grid-cols-2 gap-2.5 bg-[#081224]">
                  <CommandButton
                    variant="economy"
                    size="md"
                    icon={Check}
                    onClick={handleProceedConfirm}
                  >
                    تأكيد المتابعة للدفع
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
            ) : (
              <div className="p-4 space-y-3.5">
                <div className="space-y-1">
                  <div className="text-sm font-bold text-slate-100">{pendingConfirm.title}</div>
                  <p className="text-slate-300 leading-relaxed">{pendingConfirm.details}</p>
                </div>

                <div className="border-y border-slate-800/80 divide-y divide-slate-800/75">
                  <div className="py-2 flex items-center justify-between">
                    <span className="text-slate-400">التكلفة</span>
                    <span className="font-num font-bold text-amber-300">
                      {pendingConfirm.priceLabel}
                    </span>
                  </div>
                  {pendingConfirm.kind === 'checkout' ? (
                    <div className="py-2 flex items-center justify-between">
                      <span className="text-slate-400">آلية التنفيذ</span>
                      <span className="font-bold text-sky-300">الدفع عبر Tap Payments أو Binance</span>
                    </div>
                  ) : (
                    <div className="py-2 flex items-center justify-between">
                      <span className="text-slate-400">رصيدك الحالي</span>
                      <span
                        className={`font-num font-bold ${
                          totalGems >= pendingConfirm.costGems
                            ? 'text-emerald-300'
                            : 'text-rose-400'
                        }`}
                      >
                        {formatNumber(totalGems)} جوهرة
                      </span>
                    </div>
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
            )}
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
