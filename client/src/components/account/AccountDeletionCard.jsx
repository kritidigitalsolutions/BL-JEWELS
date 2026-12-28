import React, { useEffect, useState } from 'react';
import { ShieldAlert, MailCheck, Loader2, CheckCircle2, Clock, AlertCircle, Send } from 'lucide-react';
import { authService } from '../../services/api';
import OtpInput from '../common/OtpInput';

export default function AccountDeletionCard({ user }) {
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [existingRequest, setExistingRequest] = useState(null);
  const [expanded, setExpanded] = useState(false);

  const [reason, setReason] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [verifiedToken, setVerifiedToken] = useState('');

  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    authService
      .getMyDeletionRequest()
      .then((res) => {
        if (active) setExistingRequest(res?.request || null);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = setInterval(() => setOtpCooldown((c) => (c > 0 ? c - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [otpCooldown]);

  const handleSendOtp = async () => {
    setError('');
    setSuccess('');
    setSendingOtp(true);
    try {
      const res = await authService.sendDeletionRequestOtp();
      setOtpSent(true);
      setVerifiedToken('');
      setOtp('');
      setOtpCooldown(res?.retryAfter || 30);
      setSuccess(res?.message || `Verification OTP sent to ${user?.email}.`);
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to send verification OTP.');
      if (err.response?.data?.retryAfter) {
        setOtpCooldown(Number(err.response.data.retryAfter));
      }
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (otp.trim().length !== 6) {
      setError('Please enter the 6-digit OTP sent to your email.');
      return;
    }
    setError('');
    setSuccess('');
    setVerifyingOtp(true);
    try {
      const res = await authService.verifyDeletionRequestOtp(otp.trim());
      setVerifiedToken(res.deleteRequestOtpToken);
      setSuccess('Email OTP verified! You can now click "Send Deletion Request".');
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid or expired OTP.');
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleSubmit = async () => {
    if (reason.trim().length < 10) {
      setError('Please enter a clear reason (at least 10 characters).');
      return;
    }
    if (!verifiedToken) {
      setError('Please verify your email OTP before submitting your request.');
      return;
    }
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const res = await authService.submitDeletionRequest({
        reason: reason.trim(),
        deleteRequestOtpToken: verifiedToken,
      });
      setExistingRequest(res.request);
      setExpanded(false);
      setReason('');
      setOtp('');
      setOtpSent(false);
      setVerifiedToken('');
      setSuccess('Your account deletion request has been submitted for admin review.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit deletion request.');
    } finally {
      setSubmitting(false);
    }
  };

  if (user?.role === 'admin') return null;

  const isPending = existingRequest?.status === 'pending';
  const canSubmit = reason.trim().length >= 10 && Boolean(verifiedToken) && !submitting;

  return (
    <div className="p-5 sm:p-6 bg-white rounded-2xl border border-red-200/80 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-red-700" />
            <h3 className="font-display font-bold text-base sm:text-lg text-stone-900">
              Request Account Deletion
            </h3>
          </div>
          <p className="text-xs text-stone-600 mt-1 max-w-xl leading-relaxed">
            Account deletion is reviewed by BL Jewels Administration to protect your orders and Shagun Gullak savings. You must verify via email OTP before submitting a request.
          </p>
        </div>
        {!isPending && !expanded && !loadingStatus && (
          <button
            type="button"
            onClick={() => {
              setExpanded(true);
              setError('');
              setSuccess('');
            }}
            className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl border border-red-300 bg-red-50 hover:bg-red-100 text-red-800 text-xs font-semibold transition-colors cursor-pointer"
          >
            <ShieldAlert size={14} />
            <span>Request Deletion</span>
          </button>
        )}
      </div>

      {loadingStatus && (
        <div className="flex items-center gap-2 text-xs text-stone-500">
          <Loader2 size={14} className="animate-spin" />
          <span>Checking account status…</span>
        </div>
      )}

      {isPending && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-900">
              <Clock size={14} />
              Deletion Request Pending Admin Review
            </span>
            <span className="text-[11px] text-amber-800">
              Submitted {new Date(existingRequest.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
            </span>
          </div>
          <p className="text-xs text-amber-900/90">
            <strong>Your Reason:</strong> {existingRequest.reason}
          </p>
          <p className="text-[11px] text-amber-800 leading-relaxed">
            Our team will check your orders &amp; Shagun Gullak plans and send a final confirmation OTP to <strong>{user?.email}</strong> before taking action. You will have a 60-day recovery window if temporarily deactivated.
          </p>
        </div>
      )}

      {!isPending && existingRequest?.status === 'rejected' && !expanded && (
        <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 text-xs text-stone-700 space-y-1">
          <p className="font-semibold text-stone-900">Previous deletion request was declined</p>
          {existingRequest.adminNote && <p>Admin note: {existingRequest.adminNote}</p>}
        </div>
      )}

      {success && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 size={15} className="shrink-0" />
          <span>{success}</span>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertCircle size={15} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {expanded && !isPending && (
        <div className="pt-3 border-t border-red-100 space-y-4">
          <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 text-[11.5px] text-amber-900 leading-relaxed">
            <strong>Note:</strong> If approved, our team can either temporarily deactivate your account for <strong>60 days</strong> (recoverable on request) or permanently delete it after final email OTP confirmation.
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold uppercase tracking-wider text-stone-700">
                Reason for Account Deletion <span className="text-red-600">*</span>
              </label>
              <span className="text-[11px] text-stone-400">{reason.trim().length}/10 min chars</span>
            </div>
            <textarea
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                if (error) setError('');
              }}
              rows={3}
              placeholder="Please tell us why you wish to delete your BL Jewels account (mandatory)…"
              className="w-full p-3 rounded-xl border border-stone-200 bg-stone-50 focus:bg-white focus:border-[#930303] focus:outline-none text-xs text-stone-800 resize-none"
            />
          </div>

          {/* Step 2: Mandatory Email OTP Verification */}
          <div className="p-4 rounded-xl bg-[#FAF7F2] border border-[#E9DED2] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MailCheck size={16} className={verifiedToken ? 'text-emerald-700' : 'text-[#930303]'} />
                <span className="text-xs font-bold text-stone-900">
                  Email OTP Verification {verifiedToken ? '(Verified)' : '(Required)'}
                </span>
              </div>
              {verifiedToken ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[11px] font-bold">
                  <CheckCircle2 size={12} /> Verified
                </span>
              ) : (
                <button
                  type="button"
                  disabled={sendingOtp || otpCooldown > 0}
                  onClick={handleSendOtp}
                  className="px-3 py-1.5 rounded-lg bg-[#930303] hover:bg-[#740202] disabled:bg-stone-300 text-white text-[11px] font-semibold cursor-pointer disabled:cursor-not-allowed transition-colors"
                >
                  {sendingOtp
                    ? 'Sending…'
                    : otpCooldown > 0
                    ? `Resend in ${otpCooldown}s`
                    : otpSent
                    ? 'Resend OTP'
                    : 'Send Email OTP'}
                </button>
              )}
            </div>

            <p className="text-[11px] text-stone-600">
              We will send a 6-digit verification code to <strong>{user?.email}</strong>. Without OTP verification, the request cannot be sent.
            </p>

            {otpSent && !verifiedToken && (
              <div className="space-y-3 pt-1">
                <OtpInput value={otp} onChange={setOtp} length={6} disabled={verifyingOtp} />
                <button
                  type="button"
                  disabled={otp.trim().length !== 6 || verifyingOtp}
                  onClick={handleVerifyOtp}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-stone-900 hover:bg-stone-800 disabled:bg-stone-300 text-white text-xs font-semibold cursor-pointer disabled:cursor-not-allowed"
                >
                  {verifyingOtp ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />}
                  <span>Verify OTP</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                setExpanded(false);
                setError('');
              }}
              className="px-4 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canSubmit}
              onClick={handleSubmit}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-red-700 hover:bg-red-800 disabled:bg-stone-300 text-white text-xs font-bold cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              {submitting ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              <span>{submitting ? 'Submitting…' : 'Send Deletion Request'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
