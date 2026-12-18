import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Crown,
  Eye,
  FileCheck2,
  FileText,
  IdCard,
  KeyRound,
  Lock,
  LogIn,
  LogOut,
  Mail,
  Phone,
  Receipt,
  RefreshCw,
  Server,
  Upload,
  User,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import sovereignHeroImg from '../assets/images/login_sovereign_command_1795519264931.jpg';
import {
  ActivePaymentMethodId,
  GameState,
  PaymentMethodId,
  PAYMENT_METHODS_META,
  RegistrationSubmitPayload,
  compressReceiptFile,
  fetchReceiptBlobUrl,
  formatKsaDateTime,
  getPaymentMethodDiscountedSar,
  getPaymentMethodMeta,
  resolveGameGraphicUrl,
} from '@enginora/shared';
import { LegalPoliciesModal } from './LegalPoliciesModal';
import { PaymentDestinationCard } from './PaymentDestinationCard';

export interface PlayerRegisterPayload extends RegistrationSubmitPayload {
  password?: string;
}

interface PlayerAuthScreenProps {
  state: GameState;
  authToken?: string | null;
  apiBaseUrl?: string;
  isAuthenticated?: boolean;
  isBusy?: boolean;
  onSubmitRegistration: (
    payload: PlayerRegisterPayload
  ) => Promise<{ error?: string }> | { error?: string };
  onLoginApproved: (
    identifier: string,
    password: string
  ) => Promise<{ error?: string }> | { error?: string };
  onSelectServer: (serverId: string) => void;
  onRefreshStatus?: () => Promise<void> | void;
  onLogout?: () => Promise<void> | void;
  onAttachTapRegistrationProof?: (payload: {
    orderId?: string;
    chargeId?: string;
    receiptName: string;
    receiptPreviewUrl: string;
    transferRef?: string;
  }) => Promise<{ error?: string }>;
}

export const PlayerAuthScreen: React.FC<PlayerAuthScreenProps> = ({
  state,
  authToken = null,
  apiBaseUrl,
  isAuthenticated = false,
  isBusy = false,
  onSubmitRegistration,
  onLoginApproved,
  onSelectServer,
  onRefreshStatus,
  onLogout,
  onAttachTapRegistrationProof,
}) => {
  const reg = state.registration;
  const baseFeeSar = state.adminConfig.registrationFeeSar || 200;
  const servers = state.adminConfig.servers ?? [];
  const activeServer =
    servers.find((s) => s.id === state.selectedServerId) ?? servers[0];
  const isServerOpen = Boolean(activeServer?.isOpen);

  const enabledPayMethods = (Object.keys(PAYMENT_METHODS_META) as ActivePaymentMethodId[]).filter(
    (id) => state.adminConfig.paymentMethods?.[id]?.enabled !== false
  );

  const [mode, setMode] = useState<'register' | 'login'>(
    reg.status === 'approved' ? 'login' : 'login'
  );
  const [nickname, setNickname] = useState(reg.nickname || '');
  const [fullName, setFullName] = useState(reg.fullName || '');
  const [nationalId, setNationalId] = useState(reg.nationalId || '');
  const [email, setEmail] = useState(reg.email || '');
  const [phone, setPhone] = useState(reg.phone || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [transferRef, setTransferRef] = useState(reg.transferRef || '');
  const [receiptName, setReceiptName] = useState(reg.receiptName || '');
  const [receiptPreviewUrl, setReceiptPreviewUrl] = useState(reg.receiptPreviewUrl || '');
  const [acceptedPolicies, setAcceptedPolicies] = useState<boolean>(
    Boolean(reg.acceptedPolicies)
  );
  const [showPoliciesModal, setShowPoliciesModal] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>(
    reg.paymentMethod && enabledPayMethods.includes(reg.paymentMethod as ActivePaymentMethodId)
      ? reg.paymentMethod
      : enabledPayMethods[0] ?? 'tap'
  );
  const activePayMethod: ActivePaymentMethodId = enabledPayMethods.includes(
    paymentMethod as ActivePaymentMethodId
  )
    ? (paymentMethod as ActivePaymentMethodId)
    : enabledPayMethods[0] ?? 'tap';
  const regDiscount = getPaymentMethodDiscountedSar(
    baseFeeSar,
    activePayMethod,
    state.adminConfig
  );
  const feeSar = regDiscount.finalSar;

  const [loginIdentifier, setLoginIdentifier] = useState(reg.email || reg.phone || '');
  const [loginPassword, setLoginPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [previewLightbox, setPreviewLightbox] = useState<string | null>(null);
  const [serverReceiptUrl, setServerReceiptUrl] = useState<string | null>(null);
  const [allowResubmit, setAllowResubmit] = useState(false);
  const [localSubmitting, setLocalSubmitting] = useState(false);
  const [tapProofName, setTapProofName] = useState('');
  const [tapProofUrl, setTapProofUrl] = useState('');
  const [tapProofRef, setTapProofRef] = useState('');
  const [tapProofError, setTapProofError] = useState<string | null>(null);
  const [tapProofBusy, setTapProofBusy] = useState(false);

  useEffect(() => {
    if (reg.nickname) setNickname(reg.nickname);
    if (reg.fullName) setFullName(reg.fullName);
    if (reg.nationalId) setNationalId(reg.nationalId);
    if (reg.email) setEmail(reg.email);
    if (reg.phone) setPhone(reg.phone);
    if (reg.transferRef) setTransferRef(reg.transferRef);
    if (reg.receiptName) setReceiptName(reg.receiptName);
    if (reg.receiptPreviewUrl) setReceiptPreviewUrl(reg.receiptPreviewUrl);
    if (reg.acceptedPolicies) setAcceptedPolicies(true);
  }, [
    reg.acceptedPolicies,
    reg.email,
    reg.fullName,
    reg.nationalId,
    reg.nickname,
    reg.phone,
    reg.receiptName,
    reg.receiptPreviewUrl,
    reg.transferRef,
  ]);

  useEffect(() => {
    if (!authToken || !reg.receiptId || reg.receiptPreviewUrl) {
      setServerReceiptUrl(null);
      return;
    }
    let cancelled = false;
    let objectUrl: string | null = null;
    void (async () => {
      const url = await fetchReceiptBlobUrl(authToken, reg.receiptId!, apiBaseUrl);
      if (cancelled) {
        if (url) URL.revokeObjectURL(url);
        return;
      }
      objectUrl = url;
      setServerReceiptUrl(url);
    })();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [authToken, reg.receiptId, reg.receiptPreviewUrl, apiBaseUrl]);

  const busy = isBusy || localSubmitting;
  const isPending = isAuthenticated && reg.status === 'pending' && !allowResubmit;
  const isRejected = isAuthenticated && reg.status === 'rejected' && !allowResubmit;
  const isApprovedClosed = isAuthenticated && reg.status === 'approved' && !isServerOpen;
  const effectiveReceiptUrl = reg.receiptPreviewUrl || serverReceiptUrl || '';
  const pendingTapRegOrder = state.paymentOrders.find(
    (o) =>
      o.productType === 'registration_fee' &&
      (o.paymentMethod === 'tap' || o.gatewayProvider === 'tap') &&
      o.status === 'pending'
  );
  const tapRegNeedsProof =
    isPending &&
    reg.paymentMethod === 'tap' &&
    !(effectiveReceiptUrl || reg.receiptId || pendingTapRegOrder?.receiptId);

  const handleTapProofFile = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    try {
      const optimized = await compressReceiptFile(file);
      setTapProofError(null);
      setTapProofName(optimized.name);
      setTapProofUrl(optimized.dataUrl);
    } catch (err) {
      setTapProofError(
        err instanceof Error ? err.message : 'تعذر قراءة صورة إثبات الدفع المختارة.'
      );
    }
  };

  const handleSubmitTapProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAttachTapRegistrationProof || tapProofBusy) return;
    if (!tapProofUrl) {
      setTapProofError('يرجى اختيار صورة إثبات عملية الدفع عبر Tap Payments أولاً.');
      return;
    }
    setTapProofError(null);
    setTapProofBusy(true);
    try {
      const res = await onAttachTapRegistrationProof({
        orderId: pendingTapRegOrder?.id,
        chargeId: pendingTapRegOrder?.tapChargeId,
        receiptName: tapProofName || 'إثبات دفع Tap للتسجيل',
        receiptPreviewUrl: tapProofUrl,
        transferRef: tapProofRef.trim() || undefined,
      });
      if (res?.error) {
        setTapProofError(res.error);
      } else {
        setTapProofName('');
        setTapProofUrl('');
        setTapProofRef('');
      }
    } finally {
      setTapProofBusy(false);
    }
  };

  const handleReceiptChange = async (fileList: FileList | null) => {
    const file = fileList?.[0];
    if (!file) return;
    try {
      const optimized = await compressReceiptFile(file);
      setFormError(null);
      setReceiptName(optimized.name);
      setReceiptPreviewUrl(optimized.dataUrl);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'تعذر قراءة صورة الفاتورة المختارة.'
      );
    }
  };

  const handleSubmitReg = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!isAuthenticated) {
      if (password.length < 8) {
        setFormError('كلمة المرور يجب أن تكون 8 أحرف أو أرقام على الأقل.');
        return;
      }
      if (password !== confirmPassword) {
        setFormError('تأكيد كلمة المرور غير مطابق.');
        return;
      }
    }
    if (activePayMethod === 'binance' && !receiptPreviewUrl && !reg.receiptId) {
      setFormError(`يرجى إرفاق صورة فاتورة دفع الـ ${feeSar} ريال عبر Binance لإتمام الطلب.`);
      return;
    }
    if (!acceptedPolicies) {
      setFormError(
        'يجب قراءة والموافقة على سياسة الخصوصية والشروط والأحكام (لا يوجد استرداد ولا وعد بتحقيق دخل) للمتابعة.'
      );
      return;
    }

    setLocalSubmitting(true);
    try {
      const res = await onSubmitRegistration({
        nickname,
        fullName,
        nationalId,
        email,
        phone,
        password: !isAuthenticated ? password : undefined,
        paymentMethod: activePayMethod,
        serverId: activeServer?.id,
        transferRef,
        receiptName,
        receiptId: receiptPreviewUrl ? undefined : reg.receiptId,
        receiptPreviewUrl: receiptPreviewUrl || undefined,
        acceptedPolicies,
      });
      if (res.error) {
        setFormError(res.error);
      } else {
        setAllowResubmit(false);
      }
    } finally {
      setLocalSubmitting(false);
    }
  };

  const handleSubmitLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!loginIdentifier.trim()) {
      setFormError('أدخل البريد الإلكتروني أو رقم الجوال أو معرّف الحساب.');
      return;
    }
    if (!loginPassword) {
      setFormError('أدخل كلمة المرور.');
      return;
    }
    setLocalSubmitting(true);
    try {
      const res = await onLoginApproved(loginIdentifier, loginPassword);
      if (res.error) {
        setFormError(res.error);
      }
    } finally {
      setLocalSubmitting(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="eng-auth-screen relative min-h-[100dvh] w-full overflow-x-clip bg-[#050A16] text-slate-100 flex flex-col touch-auto"
    >
      {/* Sovereign Head-of-State Strategic Background */}
      <div className="absolute inset-0 pointer-events-none select-none overflow-hidden">
        <img
          src={resolveGameGraphicUrl(
            'login_hero',
            sovereignHeroImg,
            state.adminConfig,
            apiBaseUrl
          )}
          alt="مركز القيادة السيادي لمدينة ENGINORA CITY"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover object-center lg:object-left opacity-75"
        />
        <div className="absolute inset-0 bg-gradient-to-l from-[#040914]/95 via-[#071022]/85 to-[#040914]/50" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#040914] via-transparent to-[#040914]/75" />
      </div>

      {/* Main Content */}
      <div className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 py-4 sm:py-8 flex flex-col justify-between gap-6 sm:gap-8">
        {/* Clean Player Header */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-amber-500/15 border border-amber-400/50 flex items-center justify-center shadow-lg shrink-0">
              <Crown className="w-5 h-5 sm:w-6 sm:h-6 text-amber-300" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-xl font-bold tracking-tight text-amber-300 truncate">
                ENGINORA CITY
              </h1>
              <p className="text-[11px] sm:text-xs text-slate-300 leading-snug">
                لعبة البناء الاستراتيجي وإدارة المدن والموارد
              </p>
            </div>
          </div>

          <div className="flex items-center sm:shrink-0">
            <button
              type="button"
              onClick={() => setShowPoliciesModal(true)}
              className="w-full sm:w-auto min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900/85 hover:bg-slate-800/90 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <FileText className="w-4 h-4 text-amber-300 shrink-0" />
              <span>سياسة الخصوصية والشروط والأحكام</span>
            </button>
          </div>
        </header>

        {/* Primary Split: Auth/Registration Card + Strategic Narrative */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start lg:items-center my-auto">
          {/* Right Column (RTL): Registration / Login Gate */}
          <div className="lg:col-span-7 xl:col-span-6 min-w-0 w-full">
            <div className="eng-auth-card rounded-2xl bg-[#0B1325]/95 md:bg-[#0B1325]/92 md:backdrop-blur-md border border-slate-700/65 shadow-2xl p-4 sm:p-6 md:p-7 space-y-4 sm:space-y-5">
              {/* Server Selector & Live Gate Status */}
              {servers.length > 0 && (
                <div className="p-3.5 rounded-xl bg-slate-950/75 border border-slate-800 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-200 flex items-center gap-1.5">
                      <Server className="w-4 h-4 text-sky-300 shrink-0" />
                      <span>اختر السيرفر:</span>
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-lg border font-bold text-[11px] flex items-center gap-1 ${
                        isServerOpen
                          ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                          : 'bg-rose-500/15 border-rose-400/50 text-rose-300'
                      }`}
                    >
                      {!isServerOpen && <Lock className="w-3 h-3" />}
                      <span>{isServerOpen ? 'السيرفر مفتوح للدخول' : 'السيرفر مغلق حاليًا'}</span>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {servers.map((srv) => {
                      const selected = activeServer?.id === srv.id;
                      return (
                        <button
                          key={srv.id}
                          type="button"
                          onClick={() => {
                            setFormError(null);
                            onSelectServer(srv.id);
                          }}
                          className={`p-2.5 rounded-xl border text-right transition-colors flex items-center justify-between gap-2 ${
                            selected
                              ? 'bg-blue-950/55 border-amber-400/75 text-slate-100'
                              : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-600'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="font-bold truncate">
                              [{srv.code}] {srv.name}
                            </div>
                            <div className="text-[10px] text-slate-400 font-num">
                              السعة الاستيعابية: {srv.capacity} لاعب
                            </div>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                              srv.isOpen
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : 'bg-rose-500/20 text-rose-300'
                            }`}
                          >
                            {srv.isOpen ? 'مفتوح' : 'مغلق'}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {!isServerOpen && (
                    <div className="p-2.5 rounded-lg bg-rose-950/50 border border-rose-500/45 text-rose-200 text-[11px] leading-relaxed">
                      <strong>السيرفر مغلق حاليًا:</strong> لا يتم فتح الدخول إلى المدينة إلا بعد تفعيل السيرفر للجميع من الإدارة. يمكنك تسجيل حسابك وإرفاق الفاتورة مسبقًا لتجهيز الاعتماد.
                    </div>
                  )}
                </div>
              )}
              {/* Approved but Server Closed View */}
              {isApprovedClosed && (
                <div className="space-y-4">
                  <div className="flex items-start gap-3 pb-4 border-b border-slate-800">
                    <div className="w-11 h-11 rounded-xl bg-emerald-500/15 border border-emerald-400/50 flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-6 h-6 text-emerald-300" />
                    </div>
                    <div className="space-y-1">
                      <h2 className="text-base sm:text-lg font-bold text-emerald-300">
                        حسابك معتمد وجاهز للدخول
                      </h2>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        أهلاً بالقائد <strong>{reg.nickname || state.commanderName}</strong> (معرّف الحساب:{' '}
                        <span className="font-num text-amber-300">{state.accountId}</span>). السيرفر{' '}
                        <strong>{activeServer?.name}</strong> مغلق حاليًا من الإدارة — سيُفتح تلقائيًا فور تفعيله.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {onRefreshStatus && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onRefreshStatus()}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-[#1D4ED8] hover:bg-blue-600 text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
                        <span>تحديث حالة السيرفر الآن</span>
                      </button>
                    )}
                    {onLogout && (
                      <button
                        type="button"
                        onClick={() => onLogout()}
                        className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>تسجيل الخروج</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Pending Approval View */}
              {isPending && (
                <div className="space-y-4">
                  <div className="flex items-start gap-3 pb-4 border-b border-slate-800">
                    <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-400/50 flex items-center justify-center shrink-0">
                      <Clock className="w-6 h-6 text-amber-300" />
                    </div>
                    <div className="space-y-1">
                      <h2 className="text-base sm:text-lg font-bold text-amber-300">
                        {tapRegNeedsProof
                          ? 'مطلوب رفع صورة إثبات الدفع عبر Tap'
                          : 'طلب التسجيل بانتظار المراجعة'}
                      </h2>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {reg.paymentMethod === 'tap'
                          ? tapRegNeedsProof
                            ? `بعد إتمام الدفع (${reg.feeAmountSar} ريال) عبر Tap Payments، يرجى رفع صورة إثبات العملية أدناه ليصل الطلب للإدارة بحالة «بانتظار المراجعة» والاعتماد اليدوي. رقم حسابك: `
                            : `تم استلام طلب تسجيلك وصورة إثبات الدفع (${reg.feeAmountSar} ريال) عبر Tap Payments بحالة «بانتظار المراجعة» لدى الإدارة. رقم حسابك: `
                          : `تم استلام بياناتك وصورة فاتورة دفع رسوم التفعيل (${reg.feeAmountSar} ريال) على السحابة. رقم حسابك: `}
                        <strong className="font-num text-amber-200">{state.accountId}</strong>.
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-950/65 border border-slate-800 rounded-xl p-4">
                    <div>
                      <span className="text-slate-400">الاسم المستعار باللعبة:</span>
                      <div className="font-bold text-slate-100 mt-0.5">{reg.nickname}</div>
                    </div>
                    <div>
                      <span className="text-slate-400">الاسم الحقيقي:</span>
                      <div className="font-bold text-slate-100 mt-0.5">{reg.fullName}</div>
                    </div>
                    <div>
                      <span className="text-slate-400">رقم الهوية:</span>
                      <div className="font-num font-bold text-slate-100 mt-0.5">{reg.nationalId}</div>
                    </div>
                    <div>
                      <span className="text-slate-400">رقم الجوال:</span>
                      <div className="font-num font-bold text-slate-100 mt-0.5">{reg.phone}</div>
                    </div>
                    <div>
                      <span className="text-slate-400">البريد الإلكتروني:</span>
                      <div className="font-num text-sky-300 mt-0.5 break-all">{reg.email}</div>
                    </div>
                    <div>
                      <span className="text-slate-400">رسوم التسجيل المرفقة:</span>
                      <div className="font-num font-bold text-emerald-300 mt-0.5">
                        {reg.feeAmountSar} ريال سعودي
                      </div>
                    </div>
                  </div>

                  {(effectiveReceiptUrl || reg.receiptId) && (
                    <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-slate-900/75 border border-slate-700/70 text-xs">
                      <div className="flex items-center gap-3">
                        {effectiveReceiptUrl ? (
                          <img
                            src={effectiveReceiptUrl}
                            alt="فاتورة التسجيل"
                            className="w-12 h-12 rounded-lg object-cover border border-slate-600"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-lg bg-slate-800 border border-slate-600 flex items-center justify-center text-[10px] text-slate-400">
                            صورة
                          </div>
                        )}
                        <div>
                          <div className="font-bold text-slate-100">
                            {reg.receiptName || 'فاتورة السداد'}
                          </div>
                          {reg.submittedAt && (
                            <div className="text-[11px] text-slate-400 font-num">
                              {formatKsaDateTime(reg.submittedAt)}
                            </div>
                          )}
                        </div>
                      </div>
                      {effectiveReceiptUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewLightbox(effectiveReceiptUrl)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 font-bold flex items-center gap-1.5"
                        >
                          <Eye className="w-4 h-4" />
                          <span>معاينة الفاتورة</span>
                        </button>
                      )}
                    </div>
                  )}

                  {tapRegNeedsProof && onAttachTapRegistrationProof && (
                    <form
                      onSubmit={handleSubmitTapProof}
                      className="p-4 rounded-xl bg-amber-500/10 border border-amber-400/55 space-y-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-amber-300 flex items-center gap-1.5">
                          <Upload className="w-4 h-4 shrink-0" />
                          <span>
                            رفع صورة إثبات دفع Tap Payments ({reg.feeAmountSar} ريال) *
                          </span>
                        </span>
                        {pendingTapRegOrder?.gatewayStatus === 'CAPTURED' && (
                          <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold text-[10px]">
                            تم السداد لدى Tap
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          type="text"
                          value={tapProofRef}
                          onChange={(e) => setTapProofRef(e.target.value)}
                          placeholder="رقم المرجع (اختياري)"
                          className="w-full min-h-[40px] px-3 py-2 rounded-lg bg-slate-950/90 border border-slate-700 font-num text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                        />
                        <label className="min-h-[40px] px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sky-200 font-bold flex items-center justify-between gap-2 cursor-pointer">
                          <span className="truncate">
                            {tapProofName || 'اختر صورة إثبات الدفع (PNG/JPG/WEBP)...'}
                          </span>
                          <Upload className="w-4 h-4 text-amber-300 shrink-0" />
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={(e) => void handleTapProofFile(e.target.files)}
                            className="hidden"
                          />
                        </label>
                      </div>

                      {tapProofUrl && (
                        <div className="flex items-center gap-3 p-2.5 rounded-lg bg-slate-950/80 border border-slate-700">
                          <img
                            src={tapProofUrl}
                            alt="معاينة إثبات الدفع"
                            className="w-12 h-12 rounded-lg object-cover border border-slate-600"
                          />
                          <span className="text-[11px] text-emerald-300 font-semibold">
                            الصورة جاهزة للإرسال ({tapProofName})
                          </span>
                        </div>
                      )}

                      {tapProofError && (
                        <div className="text-rose-300 text-[11px] font-semibold">
                          {tapProofError}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={tapProofBusy}
                        className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold transition-colors"
                      >
                        {tapProofBusy
                          ? 'جارٍ رفع إثبات الدفع...'
                          : 'إرسال صورة إثبات الدفع للمراجعة اليدوية'}
                      </button>
                    </form>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {onRefreshStatus && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onRefreshStatus()}
                          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#1D4ED8] hover:bg-blue-600 text-white text-xs font-bold flex items-center gap-1.5"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                          <span>تحديث حالة الطلب</span>
                        </button>
                      )}
                      {onLogout && (
                        <button
                          type="button"
                          onClick={() => onLogout()}
                          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>خروج / تبديل الحساب</span>
                        </button>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setAllowResubmit(true)}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold"
                    >
                      تعديل البيانات أو الفاتورة
                    </button>
                  </div>
                </div>
              )}

              {/* Rejected Banner */}
              {isRejected && (
                <div className="p-4 rounded-xl bg-rose-950/55 border border-rose-500/60 space-y-3 text-xs">
                  <div className="flex items-center gap-2 font-bold text-rose-200 text-sm">
                    <XCircle className="w-5 h-5 text-rose-400 shrink-0" />
                    <span>تعذر اعتماد طلب التسجيل السابق ({state.accountId})</span>
                  </div>
                  <p className="text-slate-200 leading-relaxed">
                    السبب: {reg.reviewNote || 'يرجى التحقق من وضوح صورة فاتورة دفع الـ 200 ريال ومطابقة البيانات وإعادة الإرسال.'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAllowResubmit(true)}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold"
                    >
                      تعديل وإعادة إرسال الطلب
                    </button>
                    {onLogout && (
                      <button
                        type="button"
                        onClick={() => onLogout()}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold flex items-center gap-1.5"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>تسجيل الخروج</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Registration / Login Tabs */}
              {!isPending && !isRejected && !isApprovedClosed && (
                <>
                  <div className="space-y-2">
                    <h2 className="text-lg sm:text-xl font-bold text-slate-100">
                      بوابة دخول القادة وتفعيل العضوية
                    </h2>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      سجّل حسابًا جديدًا وأتمّ دفع رسوم التفعيل ({feeSar} ريال سعودي) عبر Tap Payments أو Binance، أو ادخل مباشرة بحسابك المسجل في الخادم.
                    </p>
                  </div>

                  {!isAuthenticated && (
                    <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-950/85 border border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setFormError(null);
                          setMode('register');
                        }}
                        className={`min-h-[48px] px-2 sm:px-3 py-2 rounded-lg text-xs font-bold flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 text-center leading-tight transition-colors ${
                          mode === 'register'
                            ? 'bg-[#1D4ED8] text-white shadow'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        <span className="flex items-center justify-center gap-1.5">
                          <UserPlus className="w-4 h-4 shrink-0" />
                          <span>تسجيل حساب جديد</span>
                        </span>
                        <span className="text-[10px] font-num opacity-90">({feeSar} ريال)</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setFormError(null);
                          setMode('login');
                        }}
                        className={`min-h-[48px] px-2 sm:px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 text-center leading-tight transition-colors ${
                          mode === 'login'
                            ? 'bg-[#1D4ED8] text-white shadow'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        <LogIn className="w-4 h-4 shrink-0" />
                        <span>دخول حساب مسجل</span>
                      </button>
                    </div>
                  )}

                  {formError && (
                    <div
                      role="alert"
                      className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/60 text-rose-200 text-xs font-semibold"
                    >
                      {formError}
                    </div>
                  )}

                  {mode === 'register' || isAuthenticated ? (
                    <form onSubmit={handleSubmitReg} className="space-y-3.5 text-xs">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-slate-300 font-semibold mb-1">
                            الاسم المستعار باللعبة *
                          </label>
                          <div className="relative">
                            <User className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              required
                              value={nickname}
                              onChange={(e) => setNickname(e.target.value)}
                              placeholder="مثال: القائد سيف"
                              className="w-full min-h-[44px] pr-9 pl-3 py-2 rounded-xl bg-slate-950/90 border border-slate-700 text-base sm:text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-slate-300 font-semibold mb-1">
                            الاسم الحقيقي الكامل *
                          </label>
                          <div className="relative">
                            <User className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              required
                              value={fullName}
                              onChange={(e) => setFullName(e.target.value)}
                              placeholder="الاسم الثلاثي كما في الهوية"
                              className="w-full min-h-[44px] pr-9 pl-3 py-2 rounded-xl bg-slate-950/90 border border-slate-700 text-base sm:text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-slate-300 font-semibold mb-1">
                            رقم الهوية الوطنية / الإقامة *
                          </label>
                          <div className="relative">
                            <IdCard className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              required
                              value={nationalId}
                              onChange={(e) => setNationalId(e.target.value)}
                              placeholder="10 أرقام"
                              className="w-full min-h-[44px] pr-9 pl-3 py-2 rounded-xl bg-slate-950/90 border border-slate-700 font-num text-base sm:text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-slate-300 font-semibold mb-1">
                            رقم الجوال *
                          </label>
                          <div className="relative">
                            <Phone className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="tel"
                              required
                              value={phone}
                              onChange={(e) => setPhone(e.target.value)}
                              placeholder="05XXXXXXXX"
                              className="w-full min-h-[44px] pr-9 pl-3 py-2 rounded-xl bg-slate-950/90 border border-slate-700 font-num text-base sm:text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                            />
                          </div>
                        </div>
                      </div>

                      <div
                        className={`grid grid-cols-1 ${
                          activePayMethod === 'binance' ? 'sm:grid-cols-2' : ''
                        } gap-3`}
                      >
                        <div>
                          <label className="block text-slate-300 font-semibold mb-1">
                            البريد الإلكتروني *
                          </label>
                          <div className="relative">
                            <Mail className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="email"
                              required
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              placeholder="name@example.com"
                              className="w-full min-h-[44px] pr-9 pl-3 py-2 rounded-xl bg-slate-950/90 border border-slate-700 font-num text-base sm:text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                            />
                          </div>
                        </div>

                        {activePayMethod === 'binance' && (
                          <div>
                            <label className="block text-slate-300 font-semibold mb-1">
                              رقم العملية المرجعي <span className="text-slate-400 font-normal">(اختياري)</span>
                            </label>
                            <div className="relative">
                              <Receipt className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                              <input
                                type="text"
                                value={transferRef}
                                onChange={(e) => setTransferRef(e.target.value)}
                                placeholder="اختياري — المهم إرفاق الفاتورة"
                                className="w-full min-h-[44px] pr-9 pl-3 py-2 rounded-xl bg-slate-950/90 border border-slate-700 font-num text-base sm:text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      {!isAuthenticated && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-slate-300 font-semibold mb-1">
                              كلمة المرور (8 أحرف فأكثر) *
                            </label>
                            <div className="relative">
                              <KeyRound className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                              <input
                                type="password"
                                required
                                minLength={8}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder="••••••••"
                                className="w-full min-h-[44px] pr-9 pl-3 py-2 rounded-xl bg-slate-950/90 border border-slate-700 text-base sm:text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="block text-slate-300 font-semibold mb-1">
                              تأكيد كلمة المرور *
                            </label>
                            <div className="relative">
                              <KeyRound className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                              <input
                                type="password"
                                required
                                minLength={8}
                                value={confirmPassword}
                                onChange={(e) => setConfirmPassword(e.target.value)}
                                placeholder="••••••••"
                                className="w-full min-h-[44px] pr-9 pl-3 py-2 rounded-xl bg-slate-950/90 border border-slate-700 text-base sm:text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Payment Method Selection with Per-Method Discounts */}
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="text-slate-200 font-bold">
                            وسيلة الدفع المفضلة *
                          </label>
                          <span className="font-num text-[11px] text-emerald-300 font-bold">
                            {regDiscount.discountPct > 0
                              ? `الإجمالي بعد خصم ${regDiscount.discountPct}%: ${feeSar} ريال (بدلاً من ${baseFeeSar} ريال)`
                              : `المبلغ المطلوب: ${baseFeeSar} ريال سعودي`}
                          </span>
                        </div>
                        {enabledPayMethods.length === 0 ? (
                          <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/50 text-rose-200">
                            جميع وسائل الدفع متوقفة مؤقتًا من الإدارة.
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {(Object.keys(PAYMENT_METHODS_META) as ActivePaymentMethodId[]).map((mId) => {
                              const pm = PAYMENT_METHODS_META[mId];
                              const disc = getPaymentMethodDiscountedSar(
                                baseFeeSar,
                                mId,
                                state.adminConfig
                              );
                              const selected = activePayMethod === mId && disc.enabled;
                              return (
                                <button
                                  key={mId}
                                  type="button"
                                  disabled={!disc.enabled}
                                  onClick={() => {
                                    setFormError(null);
                                    setPaymentMethod(mId);
                                  }}
                                  className={`min-h-[46px] p-2.5 rounded-xl border text-right transition-colors flex flex-col justify-between gap-0.5 ${
                                    !disc.enabled
                                      ? 'bg-slate-950/50 border-slate-800 text-slate-500 opacity-60 cursor-not-allowed'
                                      : selected
                                        ? 'bg-blue-950/70 border-amber-400 text-slate-100'
                                        : 'bg-slate-950/85 border-slate-700 text-slate-300 hover:border-slate-500'
                                  }`}
                                >
                                  <span className="font-bold text-[11px] leading-tight">
                                    {pm.name}
                                  </span>
                                  {!disc.enabled ? (
                                    <span className="text-[10px] text-rose-300">متوقفة</span>
                                  ) : disc.discountPct > 0 ? (
                                    <span className="text-[10px] font-num font-bold text-emerald-300">
                                      خصم {disc.discountPct}% ({disc.finalSar} ر)
                                    </span>
                                  ) : (
                                    <span className="text-[10px] font-num text-slate-400">
                                      {disc.finalSar} ريال
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        <PaymentDestinationCard
                          methodId={activePayMethod}
                          config={state.adminConfig.paymentMethods?.[activePayMethod]}
                          amountSar={feeSar}
                        />
                      </div>

                      {/* Mandatory Registration Invoice Upload for Binance */}
                      {activePayMethod === 'binance' && (
                        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-400/45 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-amber-300 flex items-center gap-1.5">
                              <FileCheck2 className="w-4 h-4 shrink-0" />
                              <span>
                                صورة فاتورة دفع الـ {feeSar} ريال سعودي عبر{' '}
                                {getPaymentMethodMeta(activePayMethod).name} (مطلوبة) *
                              </span>
                            </span>
                            <span className="text-[11px] text-slate-300">PNG / JPG / WEBP</span>
                          </div>

                          <div className="flex flex-wrap items-center gap-3">
                            <label className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sky-200 font-bold flex items-center gap-2 cursor-pointer transition-colors">
                              <Upload className="w-4 h-4 text-amber-300 shrink-0" />
                              <span>
                                {receiptPreviewUrl || effectiveReceiptUrl
                                  ? 'تغيير صورة الفاتورة'
                                  : `إرفاق صورة فاتورة الـ ${feeSar} ريال`}
                              </span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                onChange={(e) => void handleReceiptChange(e.target.files)}
                                className="hidden"
                              />
                            </label>

                            {(receiptPreviewUrl || effectiveReceiptUrl) && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewLightbox(receiptPreviewUrl || effectiveReceiptUrl)
                                }
                                className="min-h-[44px] px-3 py-1.5 rounded-xl bg-emerald-950/60 border border-emerald-500/45 text-emerald-200 flex items-center gap-2"
                              >
                                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                                <span className="max-w-[160px] truncate">{receiptName || 'تم إرفاق الفاتورة'}</span>
                                <Eye className="w-3.5 h-3.5 shrink-0" />
                              </button>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Mandatory Privacy Policy, No-Refund, & No-Income Agreement */}
                      <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-700/80 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-slate-100 flex items-center gap-1.5">
                            <FileText className="w-4 h-4 text-amber-300 shrink-0" />
                            <span>الإقرار بسياسة الخصوصية والشروط والأحكام *</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowPoliciesModal(true)}
                            className="text-[11px] font-bold text-sky-300 hover:text-sky-200 underline underline-offset-4"
                          >
                            قراءة الوثيقة الكاملة (8 بنود)
                          </button>
                        </div>

                        <ul className="text-[11px] text-slate-300 space-y-1 leading-relaxed list-disc pr-4">
                          <li>تُستخدم بياناتك الشخصية وصورة الفاتورة لتوثيق الحساب وتفعيله وحمايته فقط.</li>
                          <li>
                            <strong className="text-rose-300">لا يوجد استرداد مالي نهائيًا</strong> مقابل رسوم التسجيل ({feeSar} ريال) أو أي جواهر أو باقات أو عناصر رقمية يتم شراؤها.
                          </li>
                          <li>
                            <strong className="text-amber-300">لعبة ترفيهية فقط — لا توجد أي وعود بتحقيق دخل</strong> أو أرباح أو عوائد مالية من اللعب أو العناصر الافتراضية.
                          </li>
                        </ul>

                        <label className="flex items-start gap-2.5 pt-1 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={acceptedPolicies}
                            onChange={(e) => setAcceptedPolicies(e.target.checked)}
                            className="mt-0.5 w-4 h-4 accent-amber-500 rounded cursor-pointer shrink-0"
                          />
                          <span className="text-[11px] font-semibold text-slate-100 leading-relaxed">
                            أقر بأنني قرأت ووافقت على{' '}
                            <button
                              type="button"
                              onClick={() => setShowPoliciesModal(true)}
                              className="text-amber-300 underline hover:text-amber-200"
                            >
                              سياسة الخصوصية والشروط والأحكام الكاملة
                            </button>{' '}
                            بما يشمل عدم الاسترداد النهائي وعدم وجود أي وعد بتحقيق دخل أو أرباح.
                          </span>
                        </label>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          type="submit"
                          disabled={busy}
                          className="flex-1 min-h-[46px] px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 font-bold text-sm shadow-lg transition-colors"
                        >
                          {busy
                            ? activePayMethod === 'tap'
                              ? 'جارٍ تجهيز بوابة الدفع عبر Tap...'
                              : 'جارٍ الإرسال إلى الخادم...'
                            : activePayMethod === 'tap'
                              ? allowResubmit
                                ? `الانتقال للدفع عبر Tap Payments (${feeSar} ريال)`
                                : `إنشاء الحساب والانتقال للدفع عبر Tap Payments (${feeSar} ريال)`
                              : allowResubmit
                                ? `إعادة إرسال الطلب وفاتورة الـ ${feeSar} ريال للمراجعة`
                                : `إرسال طلب التسجيل وفاتورة الـ ${feeSar} ريال للمراجعة`}
                        </button>
                        {allowResubmit && (
                          <button
                            type="button"
                            onClick={() => setAllowResubmit(false)}
                            className="min-h-[46px] px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs"
                          >
                            رجوع
                          </button>
                        )}
                      </div>
                    </form>
                  ) : (
                    <form onSubmit={handleSubmitLogin} className="space-y-4 text-xs">
                      <div>
                        <label className="block text-slate-300 font-semibold mb-1.5">
                          البريد الإلكتروني أو رقم الجوال أو معرّف الحساب (ENG-...)
                        </label>
                        <input
                          type="text"
                          required
                          value={loginIdentifier}
                          onChange={(e) => setLoginIdentifier(e.target.value)}
                          placeholder="name@example.com أو 05XXXXXXXX أو ENG-..."
                          className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 text-base sm:text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                        />
                      </div>

                      <div>
                        <label className="block text-slate-300 font-semibold mb-1.5">
                          كلمة المرور
                        </label>
                        <div className="relative">
                          <KeyRound className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="password"
                            required
                            value={loginPassword}
                            onChange={(e) => setLoginPassword(e.target.value)}
                            placeholder="••••••••"
                            className="w-full min-h-[44px] pr-9 pl-3.5 py-2.5 rounded-xl bg-slate-950/90 border border-slate-700 text-base sm:text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                          />
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">
                          نسيت كلمة المرور؟ تواصل مع الإدارة لتعديل كلمة المرور يدويًا من لوحة الإدارة.
                        </p>
                      </div>

                      <button
                        type="submit"
                        disabled={busy}
                        className="eng-btn-primary w-full min-h-[46px] px-5 py-3 rounded-xl font-bold text-sm shadow-lg transition-colors bg-[#1D4ED8] hover:bg-blue-600 disabled:opacity-60 text-white"
                      >
                        {busy ? 'جارٍ التحقق والدخول...' : 'دخول إلى الحساب'}
                      </button>
                    </form>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Left Column (RTL): Strategic Narrative Anchor */}
          <div className="lg:col-span-5 xl:col-span-6 space-y-4 sm:space-y-5 text-right lg:pr-4 min-w-0">
            <div className="space-y-2.5 sm:space-y-3">
              <div className="text-xs font-bold text-amber-300 tracking-wide">
                البناء الاستراتيجي · التوسع البحري · التحالفات
              </div>
              <h2
                className="text-xl sm:text-3xl lg:text-4xl font-bold text-white leading-snug"
                style={{ textWrap: 'balance' }}
              >
                ابنِ عاصمتك الاستراتيجية وتزعّم أسواق الموارد والطاقة
              </h2>
              <p className="text-xs sm:text-base text-slate-200/90 leading-relaxed max-w-xl">
                إدارة متكاملة للمباني والموانئ البحرية، استكشاف آبار النفط والغاز، تداول منظم للموارد داخل اللعبة، وتطوير مستمر لأبحاثك وجيشك بالتوقيت العالمي الموحّد (UTC).
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div className="eng-auth-card rounded-xl bg-[#0B1325]/90 md:bg-[#0B1325]/80 md:backdrop-blur-md border border-slate-700/60 p-3.5 space-y-1">
                <div className="text-xs font-bold text-amber-300">بداية متكافئة</div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  المبنى الرئيسي مستوى 1 وحماية مبتدئ 14 يومًا لجميع القادة الجدد.
                </p>
              </div>
              <div className="eng-auth-card rounded-xl bg-[#0B1325]/90 md:bg-[#0B1325]/80 md:backdrop-blur-md border border-slate-700/60 p-3.5 space-y-1">
                <div className="text-xs font-bold text-sky-300">توثيق العضوية</div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  مراجعة كل طلب تسجيل وصورة الفاتورة لضمان بيئة تنافسية منظمة.
                </p>
              </div>
              <div className="eng-auth-card rounded-xl bg-[#0B1325]/90 md:bg-[#0B1325]/80 md:backdrop-blur-md border border-slate-700/60 p-3.5 space-y-1">
                <div className="text-xs font-bold text-emerald-300">لعب وتنافس مستمر</div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  مستشارون متاحون على مدار الساعة، تحالفات، وأسطول بحري وتجاري متكامل.
                </p>
              </div>
            </div>
          </div>
        </div>

        <footer className="text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/60">
          <div className="flex flex-wrap items-center gap-3">
            <span>ENGINORA CITY — جميع الحقوق محفوظة</span>
            <button
              type="button"
              onClick={() => setShowPoliciesModal(true)}
              className="text-amber-300/90 hover:text-amber-200 underline underline-offset-4"
            >
              سياسة الخصوصية والشروط والأحكام
            </button>
          </div>
          <span>التوقيت الرسمي المعتمد: التوقيت العالمي (UTC) — بداية اليوم الجديد 21:00 UTC</span>
        </footer>
      </div>

      {/* Receipt Preview Lightbox */}
      {previewLightbox && (
        <div
          onClick={() => setPreviewLightbox(null)}
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-2xl max-h-[85dvh]"
          >
            <button
              type="button"
              onClick={() => setPreviewLightbox(null)}
              className="absolute -top-3 -left-3 w-9 h-9 rounded-full bg-slate-900 border border-slate-600 text-white flex items-center justify-center"
              aria-label="إغلاق المعاينة"
            >
              <X className="w-4 h-4" />
            </button>
            <img
              src={previewLightbox}
              alt="معاينة فاتورة رسوم التسجيل 200 ريال"
              className="max-h-[82dvh] rounded-xl border border-slate-700"
            />
          </div>
        </div>
      )}

      {/* Full Legal Policies & Privacy Modal */}
      {showPoliciesModal && (
        <LegalPoliciesModal
          onClose={() => setShowPoliciesModal(false)}
          alreadyAccepted={acceptedPolicies}
          onAccept={() => {
            setAcceptedPolicies(true);
            setFormError(null);
          }}
        />
      )}
    </div>
  );
};
