import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  X,
  CheckCircle2,
  Upload,
  Lock,
  RotateCw,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  FileCheck2,
  MapPin,
  ExternalLink,
  Eye,
  FileText,
  ZoomIn,
  Mail,
  AlertCircle,
} from 'lucide-react';
import { api, gullakService, uploadService } from '../../services/api';
import { useAuthStore } from '../../store/authStore';
import { ShagunGullakLogoIcon } from './GullakIcons';

const getPhone10 = (val = '') => {
  const digits = String(val || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : '';
};

const formatINR = (val) => `₹${Number(val || 0).toLocaleString('en-IN')}`;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
const PINCODE_REGEX = /^\d{6}$/;

const formatAadhaarInput = (val = '') =>
  String(val || '')
    .replace(/\D/g, '')
    .slice(0, 12)
    .replace(/(\d{4})(?=\d)/g, '$1-');

const INDIAN_STATES = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Delhi (NCT)',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu & Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Chandigarh',
  'Andaman & Nicobar Islands',
  'Dadra & Nagar Haveli and Daman & Diu',
  'Lakshadweep',
];

const isPdfUrl = (url = '') => /\.pdf(\?|$)/i.test(String(url || ''));

const DocUploadTile = ({ label, url, uploading, onUpload, onPreview, hasError = false, required = true }) => (
  <div
    className={`p-3 rounded-xl bg-white border flex flex-col justify-between gap-2.5 transition-colors ${
      hasError ? 'border-red-500 ring-1 ring-red-400 bg-red-50/40' : 'border-stone-200'
    }`}
  >
    <div className="flex items-center justify-between gap-1.5">
      <span className="text-[11px] font-bold text-stone-800 leading-tight">
        {label} {required ? '*' : ''}
      </span>
      {url ? (
        <span className="text-[10px] font-bold text-emerald-700 inline-flex items-center gap-0.5 shrink-0">
          <FileCheck2 size={11} /> Ready
        </span>
      ) : hasError ? (
        <span className="text-[10px] font-bold text-red-700 shrink-0">Missing</span>
      ) : null}
    </div>

    {url && (
      <button
        type="button"
        onClick={() => onPreview({ label, url })}
        className="group relative w-full h-24 rounded-lg overflow-hidden border border-stone-200 bg-stone-50 flex items-center justify-center cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#930303]/40"
      >
        {isPdfUrl(url) ? (
          <div className="flex flex-col items-center justify-center gap-1 text-stone-700 p-2">
            <FileText size={24} className="text-[#930303]" />
            <span className="text-[10px] font-bold">PDF Document Uploaded</span>
          </div>
        ) : (
          <img
            src={url}
            alt={label}
            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
          />
        )}
        <span className="absolute inset-0 bg-black/0 group-hover:bg-black/35 transition-colors flex items-center justify-center">
          <span className="opacity-0 group-hover:opacity-100 transition-opacity px-2.5 py-1 rounded-full bg-white/95 text-stone-900 text-[10px] font-bold inline-flex items-center gap-1 shadow-sm">
            <ZoomIn size={11} /> Preview
          </span>
        </span>
      </button>
    )}

    <div className="flex items-center gap-1.5">
      <label
        className={`flex-1 px-2.5 py-2 rounded-lg text-[11px] font-semibold cursor-pointer flex items-center justify-center gap-1.5 border transition-colors ${
          url
            ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
            : 'bg-[#930303] text-white border-[#930303] hover:bg-[#7A0303]'
        }`}
      >
        {uploading ? <RotateCw size={12} className="animate-spin" /> : <Upload size={12} />}
        <span>{uploading ? 'Uploading...' : url ? 'Replace' : 'Upload Photo / PDF'}</span>
        <input type="file" accept="image/*,.pdf" className="hidden" onChange={onUpload} />
      </label>
      {url && (
        <button
          type="button"
          onClick={() => onPreview({ label, url })}
          title={`Preview ${label}`}
          className="px-2.5 py-2 rounded-lg text-[11px] font-semibold border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700 inline-flex items-center gap-1 cursor-pointer shrink-0"
        >
          <Eye size={12} />
        </button>
      )}
    </div>
  </div>
);

export const GullakEnrollModal = ({
  isOpen,
  onClose,
  config,
  initialAmount = 5000,
  initialPhone = '',
  onEnrolled,
}) => {
  const { user, isAuthenticated, setSession } = useAuthStore();
  const navigate = useNavigate();

  const minAmt = Number(config?.minInstallmentAmount || 1000);
  const stepAmt = Number(config?.installmentStep || 100);
  const maxAmt = Number(config?.maxInstallmentAmount || 500000);

  const [step, setStep] = useState(1); // 1: Subscriber Address & KYC | 2: Nominee Address & KYC | 3: Submitted
  const [monthlyAmount, setMonthlyAmount] = useState(initialAmount || 5000);
  const autoDueDay = Math.min(28, Math.max(1, new Date().getDate()));

  // Subscriber Details + Address + Real Docs
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState(initialPhone || '');
  const [email, setEmail] = useState('');
  const [dob, setDob] = useState('');
  const [isResidentIndian, setIsResidentIndian] = useState(true);
  const [subAddressLine, setSubAddressLine] = useState('');
  const [subCity, setSubCity] = useState('');
  const [subState, setSubState] = useState('');
  const [subPincode, setSubPincode] = useState('');
  const [subAadhaarNumber, setSubAadhaarNumber] = useState('');
  const [subAadhaarFront, setSubAadhaarFront] = useState({ url: '', publicId: '' });
  const [subAadhaarBack, setSubAadhaarBack] = useState({ url: '', publicId: '' });
  const [subPanNumber, setSubPanNumber] = useState('');
  const [subPanCard, setSubPanCard] = useState({ url: '', publicId: '' });

  // Nominee Details + Address + Real Docs
  const [nomineeName, setNomineeName] = useState('');
  const [nomineeRelationship, setNomineeRelationship] = useState('Spouse');
  const [nomineePhone, setNomineePhone] = useState('');
  const [nomineeEmail, setNomineeEmail] = useState('');
  const [nomineeDob, setNomineeDob] = useState('');
  const [sameAsSubAddress, setSameAsSubAddress] = useState(true);
  const [nomAddressLine, setNomAddressLine] = useState('');
  const [nomCity, setNomCity] = useState('');
  const [nomState, setNomState] = useState('');
  const [nomPincode, setNomPincode] = useState('');
  const [nomAadhaarNumber, setNomAadhaarNumber] = useState('');
  const [nomAadhaarFront, setNomAadhaarFront] = useState({ url: '', publicId: '' });
  const [nomAadhaarBack, setNomAadhaarBack] = useState({ url: '', publicId: '' });
  const [nomPanNumber, setNomPanNumber] = useState('');
  const [nomPanCard, setNomPanCard] = useState({ url: '', publicId: '' });

  const [uploadingField, setUploadingField] = useState('');
  const [previewDoc, setPreviewDoc] = useState(null); // { label, url }
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [errorMsg, setErrorMsg] = useState('');
  const [missingFields, setMissingFields] = useState([]);
  const [fieldErrors, setFieldErrors] = useState({});
  const [skipNomineeForNow, setSkipNomineeForNow] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [enrolledPlan, setEnrolledPlan] = useState(null);
  const [checkingDraft, setCheckingDraft] = useState(false);
  const [resumedNotice, setResumedNotice] = useState('');
  const [draftSavedHint, setDraftSavedHint] = useState(false);

  const modalBodyRef = useRef(null);
  const alertBoxRef = useRef(null);

  // Email-only OTP verification state (no mobile OTP)
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailOtpInput, setEmailOtpInput] = useState('');
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [otpInfoMsg, setOtpInfoMsg] = useState('');
  const [verifiedEmail, setVerifiedEmail] = useState('');
  const [emailVerificationToken, setEmailVerificationToken] = useState('');

  const checkedPhoneRef = useRef('');
  const isHydratingRef = useRef(false);
  const lastSavedHashRef = useRef('');
  const saveTimerRef = useRef(null);
  const latestPayloadRef = useRef(null);

  useEffect(() => {
    if (otpCooldown <= 0) return undefined;
    const t = setTimeout(() => setOtpCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(t);
  }, [otpCooldown]);

  const resetFormFields = useCallback((keepPhone = '', keepAmount = 5000) => {
    setStep(1);
    setMonthlyAmount(keepAmount || 5000);
    setFullName('');
    setPhone(keepPhone || '');
    setEmail('');
    setDob('');
    setIsResidentIndian(true);
    setSubAddressLine('');
    setSubCity('');
    setSubState('');
    setSubPincode('');
    setSubAadhaarNumber('');
    setSubAadhaarFront({ url: '', publicId: '' });
    setSubAadhaarBack({ url: '', publicId: '' });
    setSubPanNumber('');
    setSubPanCard({ url: '', publicId: '' });

    setNomineeName('');
    setNomineeRelationship('Spouse');
    setNomineePhone('');
    setNomineeEmail('');
    setNomineeDob('');
    setSameAsSubAddress(true);
    setNomAddressLine('');
    setNomCity('');
    setNomState('');
    setNomPincode('');
    setNomAadhaarNumber('');
    setNomAadhaarFront({ url: '', publicId: '' });
    setNomAadhaarBack({ url: '', publicId: '' });
    setNomPanNumber('');
    setNomPanCard({ url: '', publicId: '' });

    setAcceptedTerms(false);
    setSkipNomineeForNow(false);
    setMissingFields([]);
    setFieldErrors({});
    setVerifiedEmail('');
    setEmailVerificationToken('');
    setEmailOtpSent(false);
    setEmailOtpInput('');
    setOtpInfoMsg('');
  }, []);

  const buildDraftPayload = useCallback(
    (overrides = {}) => {
      const subAadhaarClean = String(subAadhaarNumber || '').replace(/\D/g, '');
      const nomAadhaarClean = String(nomAadhaarNumber || '').replace(/\D/g, '');
      return {
        phone: (overrides.phone ?? phone).trim(),
        monthlyAmount: Number(overrides.monthlyAmount ?? monthlyAmount) || minAmt,
        dueDayOfMonth: autoDueDay,
        currentStep: overrides.currentStep ?? (step === 2 ? 2 : 1),
        eventAction: overrides.eventAction || '',
        emailVerificationToken: overrides.emailVerificationToken ?? emailVerificationToken,
        acceptedTerms: overrides.acceptedTerms ?? acceptedTerms,
        subscriberDetails: {
          fullName: fullName.trim(),
          phone: (overrides.phone ?? phone).trim(),
          email: email.trim().toLowerCase(),
          dob,
          isResidentIndian,
          aadhaarNumber: subAadhaarClean,
          aadhaarFrontUrl: overrides.subAadhaarFrontUrl ?? subAadhaarFront.url,
          aadhaarFrontPublicId: overrides.subAadhaarFrontPublicId ?? subAadhaarFront.publicId,
          aadhaarBackUrl: overrides.subAadhaarBackUrl ?? subAadhaarBack.url,
          aadhaarBackPublicId: overrides.subAadhaarBackPublicId ?? subAadhaarBack.publicId,
          panNumber: subPanNumber.toUpperCase().replace(/\s+/g, ''),
          panCardUrl: overrides.subPanCardUrl ?? subPanCard.url,
          panCardPublicId: overrides.subPanCardPublicId ?? subPanCard.publicId,
          address: {
            addressLine: subAddressLine.trim(),
            city: subCity.trim(),
            state: subState.trim(),
            pincode: subPincode.trim(),
          },
        },
        nomineeDetails: {
          name: nomineeName.trim(),
          relationship: nomineeRelationship.trim() || 'Spouse',
          phone: nomineePhone.trim(),
          email: nomineeEmail.trim().toLowerCase(),
          dob: nomineeDob,
          sameAsSubscriberAddress: sameAsSubAddress,
          aadhaarNumber: nomAadhaarClean,
          aadhaarFrontUrl: overrides.nomAadhaarFrontUrl ?? nomAadhaarFront.url,
          aadhaarFrontPublicId: overrides.nomAadhaarFrontPublicId ?? nomAadhaarFront.publicId,
          aadhaarBackUrl: overrides.nomAadhaarBackUrl ?? nomAadhaarBack.url,
          aadhaarBackPublicId: overrides.nomAadhaarBackPublicId ?? nomAadhaarBack.publicId,
          panNumber: nomPanNumber.toUpperCase().replace(/\s+/g, ''),
          panCardUrl: overrides.nomPanCardUrl ?? nomPanCard.url,
          panCardPublicId: overrides.nomPanCardPublicId ?? nomPanCard.publicId,
          address: {
            addressLine: nomAddressLine.trim(),
            city: nomCity.trim(),
            state: nomState.trim(),
            pincode: nomPincode.trim(),
          },
        },
      };
    },
    [
      phone,
      monthlyAmount,
      minAmt,
      autoDueDay,
      step,
      emailVerificationToken,
      acceptedTerms,
      fullName,
      email,
      dob,
      isResidentIndian,
      subAadhaarNumber,
      subAadhaarFront,
      subAadhaarBack,
      subPanNumber,
      subPanCard,
      subAddressLine,
      subCity,
      subState,
      subPincode,
      nomineeName,
      nomineeRelationship,
      nomineePhone,
      nomineeEmail,
      nomineeDob,
      sameAsSubAddress,
      nomAadhaarNumber,
      nomAadhaarFront,
      nomAadhaarBack,
      nomPanNumber,
      nomPanCard,
      nomAddressLine,
      nomCity,
      nomState,
      nomPincode,
    ]
  );

  const applyDraftToForm = useCallback(
    (draft, serverEmailToken = '', fallbackPhone = '', fallbackAmount = 5000) => {
      const sub = draft?.subscriberDetails || {};
      const subAddr = sub.address || {};
      const nom = draft?.nomineeDetails || {};
      const nomAddr = nom.address || {};

      setMonthlyAmount(Number(draft?.monthlyAmount) || fallbackAmount || 5000);
      setFullName(sub.fullName || '');
      setPhone(sub.phone || draft?.phoneRaw || fallbackPhone || '');
      setEmail(sub.email || '');
      setDob(sub.dob || '');
      setIsResidentIndian(sub.isResidentIndian !== undefined ? Boolean(sub.isResidentIndian) : true);
      setSubAddressLine(subAddr.addressLine || '');
      setSubCity(subAddr.city || '');
      setSubState(subAddr.state || '');
      setSubPincode(subAddr.pincode || '');
      setSubAadhaarNumber(formatAadhaarInput(sub.aadhaarNumber || ''));
      setSubAadhaarFront({ url: sub.aadhaarFrontUrl || '', publicId: sub.aadhaarFrontPublicId || '' });
      setSubAadhaarBack({ url: sub.aadhaarBackUrl || '', publicId: sub.aadhaarBackPublicId || '' });
      setSubPanNumber(sub.panNumber || '');
      setSubPanCard({ url: sub.panCardUrl || '', publicId: sub.panCardPublicId || '' });

      setNomineeName(nom.name || '');
      setNomineeRelationship(nom.relationship || 'Spouse');
      setNomineePhone(nom.phone || '');
      setNomineeEmail(nom.email || '');
      setNomineeDob(nom.dob || '');
      setSameAsSubAddress(nom.sameAsSubscriberAddress !== undefined ? Boolean(nom.sameAsSubscriberAddress) : true);
      setNomAddressLine(nomAddr.addressLine || '');
      setNomCity(nomAddr.city || '');
      setNomState(nomAddr.state || '');
      setNomPincode(nomAddr.pincode || '');
      setNomAadhaarNumber(formatAadhaarInput(nom.aadhaarNumber || ''));
      setNomAadhaarFront({ url: nom.aadhaarFrontUrl || '', publicId: nom.aadhaarFrontPublicId || '' });
      setNomAadhaarBack({ url: nom.aadhaarBackUrl || '', publicId: nom.aadhaarBackPublicId || '' });
      setNomPanNumber(nom.panNumber || '');
      setNomPanCard({ url: nom.panCardUrl || '', publicId: nom.panCardPublicId || '' });

      setAcceptedTerms(Boolean(draft?.acceptedTerms));

      if (draft?.emailVerified && draft?.verifiedEmail) {
        setVerifiedEmail(draft.verifiedEmail);
        setEmailVerificationToken(serverEmailToken || '');
        setOtpInfoMsg('Email verified in your saved application.');
      } else {
        setVerifiedEmail('');
        setEmailVerificationToken('');
      }

      const targetStep = Number(draft?.currentStep) === 2 ? 2 : 1;
      setStep(targetStep);
      const p10 = getPhone10(sub.phone || draft?.phoneRaw || fallbackPhone);
      setResumedNotice(
        `Welcome back! Resumed your pending application for +91 ${p10} at Page ${targetStep} of 2 (${draft?.stoppedAtStage || 'Pending Progress'}).`
      );
    },
    []
  );

  const saveDraftNow = useCallback(
    async (overrides = {}) => {
      const payload = buildDraftPayload(overrides);
      const p10 = getPhone10(payload.phone);
      if (!p10 || step >= 3) return;
      const hash = JSON.stringify({ ...payload, phone10: p10, eventAction: undefined });
      lastSavedHashRef.current = hash;
      try {
        await gullakService.saveEnrollDraft(payload);
        setDraftSavedHint(true);
      } catch {
        // Silent background save failure; next edit retries
      }
    },
    [buildDraftPayload, step]
  );

  // Hydrate or create initial draft when modal opens
  useEffect(() => {
    if (!isOpen) {
      checkedPhoneRef.current = '';
      lastSavedHashRef.current = '';
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      return;
    }

    let cancelled = false;
    const seedAmount = initialAmount || 5000;
    const seedPhone = initialPhone || user?.phone || '';
    const seedPhone10 = getPhone10(seedPhone);

    setErrorMsg('');
    setMissingFields([]);
    setFieldErrors({});
    setEnrolledPlan(null);
    setResumedNotice('');
    setDraftSavedHint(false);
    resetFormFields(seedPhone, seedAmount);

    if (user && !seedPhone10) {
      setFullName(user.name || '');
      setEmail(user.email || '');
      setSubPanNumber(user.panNumber || '');
    }

    if (seedPhone10) {
      isHydratingRef.current = true;
      setCheckingDraft(true);
      gullakService
        .getEnrollDraft(seedPhone10)
        .then((res) => {
          if (cancelled) return;
          checkedPhoneRef.current = seedPhone10;
          if (res?.found && res?.draft) {
            applyDraftToForm(res.draft, res.emailVerificationToken || '', seedPhone, seedAmount);
            lastSavedHashRef.current = '';
          } else {
            if (user) {
              setFullName(user.name || '');
              setEmail(user.email || '');
              setSubPanNumber(user.panNumber || '');
            }
            // Immediately capture initial phone + amount in Admin even if stopped right after clicking Start Now
            gullakService
              .saveEnrollDraft({
                phone: seedPhone,
                monthlyAmount: Number(seedAmount) || minAmt,
                dueDayOfMonth: autoDueDay,
                currentStep: 1,
                eventAction: 'Opened Enrollment Form (Page 1)',
                subscriberDetails: {
                  fullName: user?.name || '',
                  phone: seedPhone,
                  email: (user?.email || '').toLowerCase(),
                  panNumber: user?.panNumber || '',
                  isResidentIndian: true,
                },
              })
              .then(() => setDraftSavedHint(true))
              .catch(() => {});
          }
        })
        .catch(() => {
          if (!cancelled) checkedPhoneRef.current = seedPhone10;
        })
        .finally(() => {
          if (!cancelled) {
            setCheckingDraft(false);
            setTimeout(() => {
              isHydratingRef.current = false;
            }, 50);
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [isOpen, initialAmount, initialPhone, user, minAmt, autoDueDay, resetFormFields, applyDraftToForm]);

  // Also check & resume automatically if user types an existing 10-digit phone inside Step 1
  const currentPhone10 = getPhone10(phone);
  useEffect(() => {
    if (!isOpen || step >= 3 || isHydratingRef.current) return;
    if (!currentPhone10 || currentPhone10 === checkedPhoneRef.current) return;

    let cancelled = false;
    isHydratingRef.current = true;
    setCheckingDraft(true);

    gullakService
      .getEnrollDraft(currentPhone10)
      .then((res) => {
        if (cancelled) return;
        checkedPhoneRef.current = currentPhone10;
        if (res?.found && res?.draft) {
          applyDraftToForm(res.draft, res.emailVerificationToken || '', phone, monthlyAmount);
        }
      })
      .catch(() => {
        if (!cancelled) checkedPhoneRef.current = currentPhone10;
      })
      .finally(() => {
        if (!cancelled) {
          setCheckingDraft(false);
          setTimeout(() => {
            isHydratingRef.current = false;
          }, 50);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, step, currentPhone10, phone, monthlyAmount, applyDraftToForm]);

  // Debounced auto-save of every mid-step field
  useEffect(() => {
    if (!isOpen || step >= 3 || isHydratingRef.current || checkingDraft) return;
    const payload = buildDraftPayload();
    latestPayloadRef.current = payload;
    const p10 = getPhone10(payload.phone);
    if (!p10 || checkedPhoneRef.current !== p10) return;

    const hash = JSON.stringify({ ...payload, phone10: p10 });
    if (hash === lastSavedHashRef.current) return;

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      lastSavedHashRef.current = hash;
      gullakService
        .saveEnrollDraft(payload)
        .then(() => setDraftSavedHint(true))
        .catch(() => {});
    }, 600);

    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, [isOpen, step, checkingDraft, buildDraftPayload]);

  // Flush draft via fetch keepalive if user closes or navigates away abruptly
  useEffect(() => {
    if (!isOpen || step >= 3) return undefined;
    const handleBeforeUnload = () => {
      const payload = latestPayloadRef.current;
      const p10 = getPhone10(payload?.phone);
      if (!p10 || checkedPhoneRef.current !== p10) return;
      try {
        fetch(`${api.defaults.baseURL}/gullak/enroll/draft`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, eventAction: `Left Page / Closed Tab at Page ${step}` }),
          credentials: 'include',
          keepalive: true,
        });
      } catch {
        // ignore unload flush failures
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isOpen, step]);

  // Live Gullak ID preview matching GULLAK-XXXX-AAAAA-MMMMMM
  const gullakIdPreview = useMemo(() => {
    const cleanAlpha = String(fullName || '')
      .toUpperCase()
      .replace(/[^A-Z]/g, '');
    const fiveLetters = cleanAlpha ? cleanAlpha.padEnd(5, 'X').slice(0, 5) : 'XXXXX';
    const digits = String(phone || '').replace(/\D/g, '');
    const lastSix = digits.length >= 6 ? digits.slice(-6) : 'XXXXXX';
    return `GULLAK-XXXX-${fiveLetters}-${lastSix}`;
  }, [fullName, phone]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCloseModal = () => {
    if (step < 3 && getPhone10(phone) && checkedPhoneRef.current === getPhone10(phone)) {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveDraftNow({ eventAction: `Closed / Cancelled Popup at Page ${step}` });
    }
    onClose();
  };

  const handleStartFreshForPhone = async () => {
    const keepPhone = phone;
    const keepAmt = monthlyAmount;
    resetFormFields(keepPhone, keepAmt);
    setResumedNotice('');
    setErrorMsg('');
    if (getPhone10(keepPhone)) {
      try {
        await gullakService.saveEnrollDraft({
          phone: keepPhone,
          monthlyAmount: Number(keepAmt) || minAmt,
          dueDayOfMonth: autoDueDay,
          currentStep: 1,
          subscriberDetails: { phone: keepPhone, isResidentIndian: true },
          nomineeDetails: { relationship: 'Spouse', sameAsSubscriberAddress: true },
          acceptedTerms: false,
        });
      } catch {
        // ignore
      }
    }
  };

  const cleanSubEmail = email.trim().toLowerCase();
  const isEmailAlreadyVerified =
    (Boolean(isAuthenticated && user?.email && cleanSubEmail === String(user.email).toLowerCase())) ||
    (Boolean(emailVerificationToken) && cleanSubEmail === verifiedEmail);

  const handleSendEmailOtp = async () => {
    if (!cleanSubEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanSubEmail)) {
      setErrorMsg('Please enter a valid Email Address first to receive Email OTP.');
      return;
    }
    setErrorMsg('');
    setOtpInfoMsg('');
    setOtpSending(true);
    try {
      const res = await gullakService.sendEnrollEmailOtp({
        email: cleanSubEmail,
        name: fullName.trim() || 'Patron',
      });
      setEmailOtpSent(true);
      setOtpCooldown(30);
      setOtpInfoMsg(res.message || `6-digit OTP sent to ${cleanSubEmail}`);
      if (getPhone10(phone)) {
        saveDraftNow({ eventAction: 'Requested Email OTP (Page 1)' });
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Unable to send Email OTP.');
    } finally {
      setOtpSending(false);
    }
  };

  const handleVerifyEmailOtp = async () => {
    if (!emailOtpInput.trim()) {
      setErrorMsg('Please enter the 6-digit Email OTP.');
      return;
    }
    setErrorMsg('');
    setOtpVerifying(true);
    try {
      const res = await gullakService.verifyEnrollEmailOtp({
        email: cleanSubEmail,
        otp: emailOtpInput.trim(),
        phone: phone.trim(),
      });
      const token = res.emailVerificationToken || '';
      const vEmail = res.verifiedEmail || cleanSubEmail;
      setVerifiedEmail(vEmail);
      setEmailVerificationToken(token);
      setEmailOtpSent(false);
      setEmailOtpInput('');
      setOtpInfoMsg('Email verified successfully!');
      if (getPhone10(phone)) {
        saveDraftNow({ emailVerificationToken: token, eventAction: 'Verified Email OTP (Page 1)' });
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Invalid or expired Email OTP.');
    } finally {
      setOtpVerifying(false);
    }
  };

  const scrollAlertIntoView = () => {
    setTimeout(() => {
      alertBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 30);
  };

  const validateSubscriberStep = () => {
    const errs = {};
    const missing = [];

    if (!fullName.trim()) {
      errs.fullName = true;
      missing.push('Subscriber Full Name');
    }
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10) {
      errs.phone = true;
      missing.push('10-digit Mobile Number');
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanSubEmail)) {
      errs.email = true;
      missing.push('Valid Email Address');
    } else if (!isEmailAlreadyVerified) {
      errs.emailOtp = true;
      missing.push('Email OTP Verification');
    }
    if (!dob) {
      errs.dob = true;
      missing.push('Date of Birth (18+)');
    } else {
      const birth = new Date(dob);
      const now = new Date();
      let age = now.getFullYear() - birth.getFullYear();
      const m = now.getMonth() - birth.getMonth();
      if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age--;
      if (age < 18) {
        errs.dob = true;
        missing.push('Age must be 18+ years');
      }
    }
    if (!isResidentIndian) {
      errs.isResidentIndian = true;
      missing.push('Resident Indian Confirmation');
    }
    if (!subAddressLine.trim()) {
      errs.subAddressLine = true;
      missing.push('Residential Address Line');
    }
    if (!subCity.trim()) {
      errs.subCity = true;
      missing.push('City / District');
    }
    if (!subState.trim()) {
      errs.subState = true;
      missing.push('State');
    }
    if (!PINCODE_REGEX.test(subPincode.trim())) {
      errs.subPincode = true;
      missing.push('6-digit PIN Code');
    }
    const cleanAadhaar = subAadhaarNumber.replace(/\D/g, '');
    if (!/^\d{12}$/.test(cleanAadhaar)) {
      errs.subAadhaarNumber = true;
      missing.push('12-digit Aadhaar Number');
    }
    if (!subAadhaarFront.url) {
      errs.subAadhaarFront = true;
      missing.push('Aadhaar Front Side Photo');
    }
    if (!subAadhaarBack.url) {
      errs.subAadhaarBack = true;
      missing.push('Aadhaar Back Side Photo');
    }
    const cleanPan = subPanNumber.toUpperCase().replace(/\s+/g, '');
    if (!PAN_REGEX.test(cleanPan)) {
      errs.subPanNumber = true;
      missing.push('Valid PAN Number (ABCDE1234F)');
    }
    if (!subPanCard.url) {
      errs.subPanCard = true;
      missing.push('PAN Card Photo');
    }

    if (missing.length > 0) {
      setFieldErrors(errs);
      setMissingFields(missing);
      setErrorMsg(`Please complete the missing Page 1 field(s): ${missing.join(', ')}.`);
      scrollAlertIntoView();
      return false;
    }

    setFieldErrors({});
    setMissingFields([]);
    setErrorMsg('');
    return true;
  };

  const handleUploadKycDoc = async (fieldKey, e, setter) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingField(fieldKey);
    setErrorMsg('');
    try {
      const res = await uploadService.uploadImage(file, 'bl-jewels/gullak-kyc');
      if (res?.url) {
        setter({ url: res.url, publicId: res.publicId || '' });
        const overrideMap = {
          sub_aadhaar_front: { subAadhaarFrontUrl: res.url, subAadhaarFrontPublicId: res.publicId || '', eventAction: 'Uploaded Subscriber Aadhaar Front' },
          sub_aadhaar_back: { subAadhaarBackUrl: res.url, subAadhaarBackPublicId: res.publicId || '', eventAction: 'Uploaded Subscriber Aadhaar Back' },
          sub_pan: { subPanCardUrl: res.url, subPanCardPublicId: res.publicId || '', eventAction: 'Uploaded Subscriber PAN Card' },
          nom_aadhaar_front: { nomAadhaarFrontUrl: res.url, nomAadhaarFrontPublicId: res.publicId || '', eventAction: 'Uploaded Nominee Aadhaar Front' },
          nom_aadhaar_back: { nomAadhaarBackUrl: res.url, nomAadhaarBackPublicId: res.publicId || '', eventAction: 'Uploaded Nominee Aadhaar Back' },
          nom_pan: { nomPanCardUrl: res.url, nomPanCardPublicId: res.publicId || '', eventAction: 'Uploaded Nominee PAN Card' },
        };
        if (getPhone10(phone) && overrideMap[fieldKey]) {
          saveDraftNow(overrideMap[fieldKey]);
        }
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Document upload failed. Please try a clear JPG/PNG/PDF.');
    } finally {
      setUploadingField('');
    }
  };

  const handleCompleteEnrollment = async (e) => {
    e.preventDefault();

    const errs = {};
    const missing = [];

    const hasOptionalNomineeData =
      !skipNomineeForNow &&
      Boolean(
        nomineeName.trim() ||
          nomineePhone.trim() ||
          nomineeEmail.trim() ||
          nomAadhaarNumber.replace(/\D/g, '') ||
          nomPanNumber.trim() ||
          nomAadhaarFront.url ||
          nomAadhaarBack.url ||
          nomPanCard.url
      );

    // Validate only the optional nominee fields the user actually entered
    if (hasOptionalNomineeData) {
      if (nomineePhone.trim() && nomineePhone.replace(/\D/g, '').length < 10) {
        errs.nomineePhone = true;
        missing.push('Valid 10-digit Nominee Mobile Number');
      }
      const cleanNomAadhaarCheck = nomAadhaarNumber.replace(/\D/g, '');
      if (cleanNomAadhaarCheck && !/^\d{12}$/.test(cleanNomAadhaarCheck)) {
        errs.nomAadhaarNumber = true;
        missing.push('Valid 12-digit Nominee Aadhaar Number');
      }
      const cleanNomPanCheck = nomPanNumber.toUpperCase().replace(/\s+/g, '');
      if (cleanNomPanCheck && !PAN_REGEX.test(cleanNomPanCheck)) {
        errs.nomPanNumber = true;
        missing.push('Valid Nominee PAN Number (ABCDE1234F)');
      }
      if (!sameAsSubAddress && nomPincode.trim() && !PINCODE_REGEX.test(nomPincode.trim())) {
        errs.nomPincode = true;
        missing.push('Valid 6-digit Nominee PIN Code');
      }
    }

    if (!acceptedTerms) {
      errs.acceptedTerms = true;
      missing.push('Terms & Conditions Confirmation');
    }

    if (missing.length > 0) {
      setFieldErrors(errs);
      setMissingFields(missing);
      setErrorMsg(`Please complete the required Page 2 item(s): ${missing.join(', ')}.`);
      scrollAlertIntoView();
      return;
    }

    const effAddrLine = hasOptionalNomineeData
      ? sameAsSubAddress
        ? subAddressLine.trim()
        : nomAddressLine.trim()
      : '';
    const effCity = hasOptionalNomineeData
      ? sameAsSubAddress
        ? subCity.trim()
        : nomCity.trim()
      : '';
    const effState = hasOptionalNomineeData
      ? sameAsSubAddress
        ? subState.trim()
        : nomState.trim()
      : '';
    const effPin = hasOptionalNomineeData
      ? sameAsSubAddress
        ? subPincode.trim()
        : nomPincode.trim()
      : '';
    const cleanNomAadhaar = hasOptionalNomineeData ? nomAadhaarNumber.replace(/\D/g, '') : '';
    const cleanNomPan = hasOptionalNomineeData ? nomPanNumber.toUpperCase().replace(/\s+/g, '') : '';

    setFieldErrors({});
    setMissingFields([]);
    setErrorMsg('');
    setSubmitting(true);
    try {
      const amt = Number(monthlyAmount);
      if (!Number.isFinite(amt) || amt < minAmt || amt > maxAmt || amt % stepAmt !== 0) {
        setErrorMsg(
          `Monthly installment must be between ${formatINR(minAmt)} and ${formatINR(maxAmt)} in multiples of ₹${stepAmt}.`
        );
        return;
      }

      const enrollRes = await gullakService.enroll({
        monthlyAmount: amt,
        dueDayOfMonth: autoDueDay,
        subscriberDetails: {
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim(),
          dob,
          isResidentIndian,
          aadhaarNumber: subAadhaarNumber.replace(/\D/g, ''),
          aadhaarFrontUrl: subAadhaarFront.url,
          aadhaarFrontPublicId: subAadhaarFront.publicId,
          aadhaarBackUrl: subAadhaarBack.url,
          aadhaarBackPublicId: subAadhaarBack.publicId,
          panNumber: subPanNumber.toUpperCase().replace(/\s+/g, ''),
          panCardUrl: subPanCard.url,
          panCardPublicId: subPanCard.publicId,
          address: {
            addressLine: subAddressLine.trim(),
            city: subCity.trim(),
            state: subState.trim(),
            pincode: subPincode.trim(),
          },
        },
        nomineeDetails: hasOptionalNomineeData
          ? {
              name: nomineeName.trim(),
              relationship: nomineeRelationship.trim() || 'Spouse',
              phone: nomineePhone.trim(),
              email: nomineeEmail.trim(),
              dob: nomineeDob || null,
              sameAsSubscriberAddress: sameAsSubAddress,
              aadhaarNumber: cleanNomAadhaar,
              aadhaarFrontUrl: nomAadhaarFront.url,
              aadhaarFrontPublicId: nomAadhaarFront.publicId,
              aadhaarBackUrl: nomAadhaarBack.url,
              aadhaarBackPublicId: nomAadhaarBack.publicId,
              panNumber: cleanNomPan,
              panCardUrl: nomPanCard.url,
              panCardPublicId: nomPanCard.publicId,
              address: {
                addressLine: effAddrLine,
                city: effCity,
                state: effState,
                pincode: effPin,
              },
            }
          : {},
        emailVerificationToken,
      });

      if (enrollRes?.accessToken && enrollRes?.user) {
        setSession({ accessToken: enrollRes.accessToken, user: enrollRes.user });
      }
      setEnrolledPlan(enrollRes.plan);
      setStep(3);
      if (onEnrolled) onEnrolled(enrollRes.plan);
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Unable to submit KYC application.');
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[999] flex items-end sm:items-center justify-center p-0 sm:p-5 bg-black/65 backdrop-blur-xs">
      <div
        role="dialog"
        aria-modal="true"
        className="relative bg-white rounded-t-3xl sm:rounded-3xl max-w-2xl w-full shadow-2xl border-t sm:border border-stone-200 flex flex-col max-h-[95dvh] sm:max-h-[90vh] overflow-hidden"
      >
        {/* Sticky Mobile-Friendly Header */}
        <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-xs flex items-start justify-between gap-2 border-b border-stone-200 px-4 py-3.5 sm:px-7 sm:py-4 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-[#FAF0ED] text-[#930303] flex items-center justify-center border border-[#930303]/15 shrink-0">
              <ShagunGullakLogoIcon size={22} />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-base sm:text-xl font-bold text-stone-900 leading-tight truncate">
                Start Your Shagun Gullak (10+1)
              </h3>
              <p className="text-[11px] text-stone-500 mt-0.5 leading-snug">
                {step < 3
                  ? `Page ${step} of 2 • KYC verifies in 24–48 hrs`
                  : 'KYC Application Submitted'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleCloseModal}
            aria-label="Close enrollment modal"
            className="p-2 rounded-full text-stone-500 hover:text-stone-900 hover:bg-stone-100 cursor-pointer shrink-0 -mr-1"
          >
            <X size={18} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div
          ref={modalBodyRef}
          className="flex-1 overflow-y-auto overflow-x-hidden touch-pan-y overscroll-contain w-full max-w-full min-w-0 px-4 py-4 sm:px-7 sm:py-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-4"
        >

        {checkingDraft && (
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 font-medium flex items-center gap-2">
            <RotateCw size={14} className="animate-spin text-[#930303] shrink-0" />
            <span>Checking for saved enrollment progress on this mobile number...</span>
          </div>
        )}

        {resumedNotice && step < 3 && (
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-medium">
              <CheckCircle2 size={15} className="text-emerald-700 shrink-0" />
              <span>{resumedNotice}</span>
            </div>
            <button
              type="button"
              onClick={handleStartFreshForPhone}
              className="text-[11px] font-bold text-[#930303] underline hover:text-[#7A0303] cursor-pointer shrink-0"
            >
              Start Fresh
            </button>
          </div>
        )}

        {draftSavedHint && step < 3 && getPhone10(phone) && !checkingDraft && (
          <div className="flex flex-wrap items-center justify-between gap-1.5 px-3 py-1.5 rounded-lg bg-stone-50 border border-stone-200/80 text-[10.5px] text-stone-500">
            <span className="min-w-0">Progress auto-saved for +91 {getPhone10(phone)} — resume anytime from this number.</span>
            <span className="font-semibold text-emerald-700 shrink-0">✓ Saved</span>
          </div>
        )}

        {errorMsg && (
          <div ref={alertBoxRef} role="alert" className="p-3.5 bg-red-50 border border-red-300 rounded-xl text-xs text-red-800 space-y-1">
            <div className="font-bold flex items-center gap-1.5">
              <AlertCircle size={15} className="text-red-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            {missingFields.length > 0 && (
              <ul className="list-disc pl-5 text-[11px] text-red-700 space-y-0.5">
                {missingFields.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* PAGE 1: SUBSCRIBER ADDRESS & REAL KYC DOCUMENTS */}
        {step === 1 && (
          <div className="space-y-4 text-xs">
            {/* Compact Selected Plan Summary Strip */}
            <div className="px-4 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#E5D7C3] flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="text-stone-700">
                Selected Plan:{' '}
                <strong className="text-[#930303]">{formatINR(monthlyAmount)}/month</strong>
                <span className="text-stone-400 mx-1.5">•</span>
                <span>10 Monthly Payments</span>
              </span>
              <span className="font-bold text-[#930303]">
                Jewellery Worth {formatINR(Number(monthlyAmount || 0) * 11)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full min-w-0">
              <div className="min-w-0">
                <label className="block font-semibold text-stone-700 mb-1">Subscriber Full Name *</label>
                <input
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="As per Aadhaar / PAN"
                  className={`w-full max-w-full min-w-0 box-border px-3 py-2.5 text-[15px] sm:text-xs bg-stone-50 border rounded-xl ${fieldErrors.fullName ? 'border-red-500 ring-1 ring-red-400 bg-red-50/30' : 'border-stone-200'}`}
                />
              </div>
              <div className="min-w-0">
                <label className="block font-semibold text-stone-700 mb-1">
                  Mobile Number * <span className="font-normal text-stone-400">(No Mobile OTP)</span>
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10-digit mobile number"
                  className={`w-full max-w-full min-w-0 box-border px-3 py-2.5 text-[15px] sm:text-xs bg-stone-50 border rounded-xl ${fieldErrors.phone ? 'border-red-500 ring-1 ring-red-400 bg-red-50/30' : 'border-stone-200'}`}
                />
              </div>
              <div className={`min-w-0 sm:col-span-2 p-3.5 rounded-2xl bg-[#FAF7F2] border space-y-2.5 ${fieldErrors.email || fieldErrors.emailOtp ? 'border-red-500 ring-1 ring-red-400' : 'border-stone-200'}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="font-semibold text-stone-800 flex items-center gap-1.5">
                    <Mail size={13} className="text-[#930303]" />
                    <span>Email Address (Email OTP Verified • No Mobile OTP) *</span>
                  </label>
                  {isEmailAlreadyVerified && (
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">
                      ✓ Email Verified
                    </span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2 min-w-0">
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setEmailOtpSent(false);
                      setOtpInfoMsg('');
                    }}
                    placeholder="Enter valid email for OTP & KYC updates"
                    className="flex-1 w-full max-w-full min-w-0 box-border px-3 py-2.5 text-[15px] sm:text-xs bg-white border border-stone-200 rounded-xl"
                  />
                  {!isEmailAlreadyVerified && (
                    <button
                      type="button"
                      disabled={otpSending || otpCooldown > 0}
                      onClick={handleSendEmailOtp}
                      className="px-4 py-2.5 bg-[#930303] hover:bg-[#7A0303] text-white rounded-xl font-bold text-xs cursor-pointer disabled:opacity-60 shrink-0"
                    >
                      {otpSending
                        ? 'Sending OTP...'
                        : otpCooldown > 0
                        ? `Resend in ${otpCooldown}s`
                        : emailOtpSent
                        ? 'Resend Email OTP'
                        : 'Send Email OTP'}
                    </button>
                  )}
                </div>

                {otpInfoMsg && (
                  <p className="text-[11px] font-medium text-emerald-700">{otpInfoMsg}</p>
                )}

                {!isEmailAlreadyVerified && emailOtpSent && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={emailOtpInput}
                      onChange={(e) => setEmailOtpInput(e.target.value.replace(/\D/g, ''))}
                      placeholder="Enter 6-digit Email OTP"
                      className="flex-1 px-3 py-2 bg-white border border-[#930303]/40 rounded-xl font-mono text-sm tracking-widest"
                    />
                    <button
                      type="button"
                      disabled={otpVerifying}
                      onClick={handleVerifyEmailOtp}
                      className="px-5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl font-bold text-xs cursor-pointer disabled:opacity-60 shrink-0"
                    >
                      {otpVerifying ? 'Verifying...' : 'Verify Email OTP'}
                    </button>
                  </div>
                )}
              </div>
              <div className="min-w-0 sm:col-span-2">
                <label className="block font-semibold text-stone-700 mb-1">Date of Birth (18+ Mandatory) *</label>
                <div className="w-full max-w-full overflow-hidden rounded-xl">
                  <input
                    type="date"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className={`block w-full max-w-full min-w-0 min-h-[42px] appearance-none box-border px-3 py-2.5 text-[15px] sm:text-xs bg-stone-50 border rounded-xl ${fieldErrors.dob ? 'border-red-500 ring-1 ring-red-400 bg-red-50/30' : 'border-stone-200'}`}
                  />
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <span className="text-[11px] text-amber-900 font-medium">Preview Gullak ID Format:</span>
              <span className="font-mono font-bold text-[#930303] text-[11px] sm:text-xs break-all">{gullakIdPreview}</span>
            </div>

            <label className={`flex items-start gap-2.5 font-medium cursor-pointer leading-snug ${fieldErrors.isResidentIndian ? 'text-red-700' : 'text-stone-700'}`}>
              <input
                type="checkbox"
                checked={isResidentIndian}
                onChange={(e) => setIsResidentIndian(e.target.checked)}
                className="accent-[#930303] w-4 h-4 shrink-0 mt-0.5"
              />
              <span className="min-w-0 flex-1">I confirm I am a Resident Indian aged 18 years or above.</span>
            </label>

            {/* Subscriber Address */}
            <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200 space-y-3">
              <p className="font-bold text-stone-900 flex items-center gap-1.5">
                <MapPin size={14} className="text-[#930303]" />
                Subscriber Residential Address *
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-stone-600 mb-1">House No., Building, Street / Area *</label>
                  <input
                    type="text"
                    value={subAddressLine}
                    onChange={(e) => setSubAddressLine(e.target.value)}
                    placeholder="Full residential address matching Aadhaar"
                    className={`w-full px-3 py-2 bg-white border rounded-xl ${fieldErrors.subAddressLine ? 'border-red-500 ring-1 ring-red-400' : 'border-stone-200'}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-1">City / District *</label>
                  <input
                    type="text"
                    value={subCity}
                    onChange={(e) => setSubCity(e.target.value)}
                    placeholder="e.g. Jaipur"
                    className={`w-full px-3 py-2 bg-white border rounded-xl ${fieldErrors.subCity ? 'border-red-500 ring-1 ring-red-400' : 'border-stone-200'}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-1">State *</label>
                  <select
                    value={subState}
                    onChange={(e) => setSubState(e.target.value)}
                    className={`w-full px-3 py-2 bg-white border rounded-xl ${fieldErrors.subState ? 'border-red-500 ring-1 ring-red-400' : 'border-stone-200'}`}
                  >
                    <option value="">Select State / UT</option>
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-1">PIN Code (6 Digits) *</label>
                  <input
                    type="text"
                    maxLength={6}
                    value={subPincode}
                    onChange={(e) => setSubPincode(e.target.value.replace(/\D/g, ''))}
                    placeholder="e.g. 302001"
                    className={`w-full px-3 py-2 bg-white border rounded-xl font-mono ${fieldErrors.subPincode ? 'border-red-500 ring-1 ring-red-400' : 'border-stone-200'}`}
                  />
                </div>
              </div>
            </div>

            {/* Subscriber Aadhaar Front + Back + PAN Card */}
            <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-stone-200 space-y-3">
              <div>
                <p className="font-bold text-stone-900">Subscriber Real KYC Documents (Mandatory) *</p>
                <p className="text-[11px] text-stone-500">Upload clear photos or PDFs of Aadhaar Front &amp; Back and PAN Card.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-1">Aadhaar Card Number (12 Digits) *</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={14}
                    value={subAadhaarNumber}
                    onChange={(e) => setSubAadhaarNumber(formatAadhaarInput(e.target.value))}
                    placeholder="1234-5678-9012"
                    className={`w-full px-3 py-2 bg-white border rounded-xl font-mono ${fieldErrors.subAadhaarNumber ? 'border-red-500 ring-1 ring-red-400' : 'border-stone-200'}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-1">PAN Card Number *</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={subPanNumber}
                    onChange={(e) => setSubPanNumber(e.target.value.toUpperCase())}
                    placeholder="ABCDE1234F"
                    className={`w-full px-3 py-2 bg-white border rounded-xl font-mono uppercase ${fieldErrors.subPanNumber ? 'border-red-500 ring-1 ring-red-400' : 'border-stone-200'}`}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <DocUploadTile
                  label="Aadhaar Front Side"
                  url={subAadhaarFront.url}
                  uploading={uploadingField === 'sub_aadhaar_front'}
                  onUpload={(e) => handleUploadKycDoc('sub_aadhaar_front', e, setSubAadhaarFront)}
                  onPreview={setPreviewDoc}
                  hasError={Boolean(fieldErrors.subAadhaarFront)}
                />
                <DocUploadTile
                  label="Aadhaar Back Side"
                  url={subAadhaarBack.url}
                  uploading={uploadingField === 'sub_aadhaar_back'}
                  onUpload={(e) => handleUploadKycDoc('sub_aadhaar_back', e, setSubAadhaarBack)}
                  onPreview={setPreviewDoc}
                  hasError={Boolean(fieldErrors.subAadhaarBack)}
                />
                <div className="col-span-2 sm:col-span-1">
                  <DocUploadTile
                    label="PAN Card Photo"
                    url={subPanCard.url}
                    uploading={uploadingField === 'sub_pan'}
                    onUpload={(e) => handleUploadKycDoc('sub_pan', e, setSubPanCard)}
                    onPreview={setPreviewDoc}
                    hasError={Boolean(fieldErrors.subPanCard)}
                  />
                </div>
              </div>
            </div>

            {missingFields.length > 0 && errorMsg && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-[11px] text-red-800 font-semibold">
                ⚠️ Missing on Page 1: {missingFields.join(', ')}
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleCloseModal}
                className="w-full sm:w-auto px-4 py-2.5 border border-stone-200 rounded-xl font-semibold text-stone-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (validateSubscriberStep()) {
                    setStep(2);
                    saveDraftNow({ currentStep: 2, eventAction: 'Proceeded to Page 2 (Nominee Optional)' });
                  }
                }}
                className="w-full sm:w-auto justify-center px-6 py-3 bg-[#930303] hover:bg-[#7A0303] text-white rounded-xl font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <span>Next: Page 2 (Nominee Optional)</span>
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        )}

        {/* PAGE 2: NOMINEE DETAILS (OPTIONAL NOW — REQUIRED LATER) & SUBMIT */}
        {step === 2 && (
          <form onSubmit={handleCompleteEnrollment} className="space-y-4 text-xs">
            <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] text-amber-950">
                <strong className="text-[#930303]">Nominee is Optional Right Now:</strong> You can fill Nominee details below or skip for now. Nominee details &amp; KYC are <strong>required later before maturity / redemption</strong> (add anytime in My Account).
              </div>
              <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-amber-300 font-bold text-[#930303] cursor-pointer text-[11px] shrink-0">
                <input
                  type="checkbox"
                  checked={skipNomineeForNow}
                  onChange={(e) => setSkipNomineeForNow(e.target.checked)}
                  className="accent-[#930303] w-4 h-4"
                />
                <span>Skip Nominee for Now (Add Later)</span>
              </label>
            </div>

            {!skipNomineeForNow && (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-stone-700 mb-1">Nominee Full Name <span className="text-stone-400 font-normal">(Optional)</span></label>
                    <input
                      type="text"
                      value={nomineeName}
                      onChange={(e) => setNomineeName(e.target.value)}
                      placeholder="As per Nominee Aadhaar / PAN"
                      className="w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-stone-700 mb-1">Relationship with Subscriber <span className="text-stone-400 font-normal">(Optional)</span></label>
                    <select
                      value={nomineeRelationship}
                      onChange={(e) => setNomineeRelationship(e.target.value)}
                      className="w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl"
                    >
                      <option value="Spouse">Spouse</option>
                      <option value="Mother">Mother</option>
                      <option value="Father">Father</option>
                      <option value="Son">Son</option>
                      <option value="Daughter">Daughter</option>
                      <option value="Sibling">Sibling</option>
                      <option value="Other Legal Heir">Other Legal Heir</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-stone-700 mb-1">Nominee Contact Number <span className="text-stone-400 font-normal">(Optional)</span></label>
                    <input
                      type="tel"
                      value={nomineePhone}
                      onChange={(e) => setNomineePhone(e.target.value)}
                      placeholder="10-digit mobile number"
                      className={`w-full px-3 py-2.5 bg-stone-50 border rounded-xl ${fieldErrors.nomineePhone ? 'border-red-500 ring-1 ring-red-400' : 'border-stone-200'}`}
                    />
                  </div>
              <div className="min-w-0">
                <label className="block font-semibold text-stone-700 mb-1">Nominee Date of Birth (Optional)</label>
                <div className="w-full max-w-full overflow-hidden rounded-xl">
                  <input
                    type="date"
                    value={nomineeDob}
                    onChange={(e) => setNomineeDob(e.target.value)}
                    className="block w-full max-w-full min-w-0 min-h-[42px] appearance-none box-border px-3 py-2.5 text-[15px] sm:text-xs bg-stone-50 border border-stone-200 rounded-xl"
                  />
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold text-stone-700 mb-1">Nominee Email (Optional)</label>
                <input
                  type="email"
                  value={nomineeEmail}
                  onChange={(e) => setNomineeEmail(e.target.value)}
                  placeholder="nominee@example.com"
                  className="w-full px-3 py-2.5 bg-stone-50 border border-stone-200 rounded-xl"
                />
              </div>
            </div>

            {/* Nominee Address */}
            <div className="p-4 rounded-2xl bg-stone-50 border border-stone-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-stone-900 flex items-center gap-1.5">
                  <MapPin size={14} className="text-[#930303]" />
                  Nominee Address (Optional now)
                </p>
                <label className="flex items-center gap-1.5 text-[11px] font-semibold text-[#930303] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sameAsSubAddress}
                    onChange={(e) => setSameAsSubAddress(e.target.checked)}
                    className="accent-[#930303]"
                  />
                  <span>Same as Subscriber Address</span>
                </label>
              </div>

              {sameAsSubAddress ? (
                <div className="p-3 rounded-xl bg-white border border-stone-200 text-[11px] text-stone-700">
                  <strong>Nominee Address:</strong> {subAddressLine}, {subCity}, {subState} — <strong>{subPincode}</strong>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">Nominee Address Line</label>
                    <input
                      type="text"
                      value={nomAddressLine}
                      onChange={(e) => setNomAddressLine(e.target.value)}
                      placeholder="Full residential address"
                      className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">City / District</label>
                    <input
                      type="text"
                      value={nomCity}
                      onChange={(e) => setNomCity(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">State</label>
                    <select
                      value={nomState}
                      onChange={(e) => setNomState(e.target.value)}
                      className="w-full px-3 py-2 bg-white border border-stone-200 rounded-xl"
                    >
                      <option value="">Select State / UT</option>
                      {INDIAN_STATES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-stone-600 mb-1">PIN Code (6 Digits)</label>
                    <input
                      type="text"
                      maxLength={6}
                      value={nomPincode}
                      onChange={(e) => setNomPincode(e.target.value.replace(/\D/g, ''))}
                      className={`w-full px-3 py-2 bg-white border rounded-xl font-mono ${fieldErrors.nomPincode ? 'border-red-500 ring-1 ring-red-400' : 'border-stone-200'}`}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Nominee Real KYC Documents */}
            <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-stone-200 space-y-3">
              <div>
                <p className="font-bold text-stone-900">Nominee KYC Documents (Optional now — required before redemption)</p>
                <p className="text-[11px] text-stone-500">Upload now or complete later anytime from My Account → Shagun Gullak.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-1">Nominee Aadhaar Number (12 Digits)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={14}
                    value={nomAadhaarNumber}
                    onChange={(e) => setNomAadhaarNumber(formatAadhaarInput(e.target.value))}
                    placeholder="1234-5678-9012"
                    className={`w-full px-3 py-2 bg-white border rounded-xl font-mono ${fieldErrors.nomAadhaarNumber ? 'border-red-500 ring-1 ring-red-400' : 'border-stone-200'}`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-1">Nominee PAN Number</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={nomPanNumber}
                    onChange={(e) => setNomPanNumber(e.target.value.toUpperCase())}
                    placeholder="ABCDE1234F"
                    className={`w-full px-3 py-2 bg-white border rounded-xl font-mono uppercase ${fieldErrors.nomPanNumber ? 'border-red-500 ring-1 ring-red-400' : 'border-stone-200'}`}
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <DocUploadTile
                  label="Nominee Aadhaar Front"
                  url={nomAadhaarFront.url}
                  uploading={uploadingField === 'nom_aadhaar_front'}
                  onUpload={(e) => handleUploadKycDoc('nom_aadhaar_front', e, setNomAadhaarFront)}
                  onPreview={setPreviewDoc}
                  required={false}
                />
                <DocUploadTile
                  label="Nominee Aadhaar Back"
                  url={nomAadhaarBack.url}
                  uploading={uploadingField === 'nom_aadhaar_back'}
                  onUpload={(e) => handleUploadKycDoc('nom_aadhaar_back', e, setNomAadhaarBack)}
                  onPreview={setPreviewDoc}
                  required={false}
                />
                <div className="col-span-2 sm:col-span-1">
                  <DocUploadTile
                    label="Nominee PAN Card"
                    url={nomPanCard.url}
                    uploading={uploadingField === 'nom_pan'}
                    onUpload={(e) => handleUploadKycDoc('nom_pan', e, setNomPanCard)}
                    onPreview={setPreviewDoc}
                    required={false}
                  />
                </div>
              </div>
            </div>
              </>
            )}

            <div className="p-3.5 rounded-xl bg-[#FAF0ED] border border-[#930303]/20 text-[11px] text-stone-700 flex items-start gap-2">
              <Lock size={15} className="text-[#930303] shrink-0 mt-0.5" />
              <span>
                <strong>24–48 Hour Verification &amp; Payment Flow:</strong> No payment is collected right now. After we verify your Subscriber KYC documents (within 24–48 hours), you will receive an approval email to pay your <strong>1st installment ({formatINR(monthlyAmount)})</strong>.
              </span>
            </div>

            <label className={`flex items-start gap-2 text-[11px] cursor-pointer ${fieldErrors.acceptedTerms ? 'text-red-700 font-semibold' : 'text-stone-700'}`}>
              <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="accent-[#930303] w-4 h-4 mt-0.5"
              />
              <span>
                I confirm all Aadhaar, PAN &amp; Address details are genuine and accept all BL Jewels Shagun Gullak 10+1 Terms &amp; Conditions.
              </span>
            </label>

            {missingFields.length > 0 && errorMsg && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-[11px] text-red-800 font-semibold">
                ⚠️ Missing / Invalid on Page 2: {missingFields.join(', ')}
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-between gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setFieldErrors({});
                  setMissingFields([]);
                  setErrorMsg('');
                  setStep(1);
                  saveDraftNow({ currentStep: 1, eventAction: 'Went Back (Page 2 → Page 1)' });
                }}
                className="w-full sm:w-auto justify-center px-4 py-2.5 border border-stone-200 rounded-xl font-semibold text-stone-700 flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft size={14} /> Back to Page 1
              </button>
              <button
                type="submit"
                disabled={submitting || Boolean(uploadingField)}
                className="w-full sm:w-auto justify-center px-6 py-3 bg-gradient-to-r from-[#930303] to-[#7A0303] text-white rounded-xl font-bold flex items-center gap-2 cursor-pointer shadow-md disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <RotateCw size={15} className="animate-spin" />
                    <span>Submitting KYC Documents...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck size={15} />
                    <span>Submit KYC for 24–48 Hr Verification →</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {/* STEP 3: KYC SUBMITTED CONFIRMATION */}
        {step === 3 && enrolledPlan && (
          <div className="p-6 bg-[#FAF7F2] border border-[#C9A44A]/40 rounded-2xl text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 mx-auto flex items-center justify-center">
              <CheckCircle2 size={32} />
            </div>
            <div>
              <span className="inline-block px-3 py-1 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold uppercase tracking-wider mb-2">
                ⏳ KYC Verification In Progress (24–48 Hours)
              </span>
              <h4 className="font-mono text-2xl font-black text-[#930303] mt-1">{enrolledPlan.gullakId}</h4>
              <p className="text-xs text-stone-700 mt-2 max-w-md mx-auto leading-relaxed">
                Your Subscriber &amp; Nominee KYC documents (Aadhaar Front &amp; Back, PAN &amp; Address) have been submitted. Once verified in <strong>24–48 hours</strong>, we will send a confirmation email to <strong>{enrolledPlan.subscriberDetails?.email}</strong> with a direct link to pay your 1st installment ({formatINR(enrolledPlan.monthlyAmount)}).
              </p>
            </div>

            <div className="flex flex-wrap justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  navigate('/account?tab=gullak');
                }}
                className="px-6 py-2.5 bg-[#930303] hover:bg-[#7A0303] text-white rounded-xl text-xs font-bold cursor-pointer shadow-sm"
              >
                Track KYC Status in My Account →
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 bg-white border border-stone-200 text-stone-700 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
        </div>
      </div>

      {/* Inline Full-Resolution Document Preview Lightbox */}
      {previewDoc && (
        <div
          className="fixed inset-0 z-[1010] flex items-center justify-center p-4 bg-black/80 backdrop-blur-xs"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="relative bg-white rounded-2xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden shadow-2xl border border-stone-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-stone-200 bg-[#FAF7F2]">
              <div className="flex items-center gap-2">
                <FileCheck2 size={16} className="text-emerald-700" />
                <span className="text-xs font-bold text-stone-900">{previewDoc.label} — Preview</span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={previewDoc.url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-2.5 py-1 rounded-lg bg-white border border-stone-200 text-[11px] font-semibold text-stone-700 hover:text-[#930303] inline-flex items-center gap-1"
                >
                  <ExternalLink size={12} /> Open Tab
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-1.5 rounded-lg text-stone-500 hover:text-stone-900 hover:bg-stone-200/70 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-stone-900/95 flex items-center justify-center p-3">
              {isPdfUrl(previewDoc.url) ? (
                <iframe
                  src={previewDoc.url}
                  title={previewDoc.label}
                  className="w-full h-[72vh] rounded-lg bg-white"
                />
              ) : (
                <img
                  src={previewDoc.url}
                  alt={previewDoc.label}
                  className="max-w-full max-h-[75vh] object-contain rounded-lg shadow-lg"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
};
