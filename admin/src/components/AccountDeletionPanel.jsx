import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ShieldAlert,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Mail,
  RotateCcw,
  Trash2,
  X,
  Loader2,
  ShoppingBag,
  Sparkles,
  LifeBuoy,
  Ban,
  Eye,
} from 'lucide-react';
import { toast } from 'sonner';
import { userService } from '../services/api';

const money = (val) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(val || 0);

const STATUS_STYLE = {
  pending: 'bg-amber-100 text-amber-900 border-amber-300',
  deactivated_60d: 'bg-orange-100 text-orange-900 border-orange-300',
  deleted_immediate: 'bg-rose-100 text-rose-900 border-rose-300',
  recovered: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  rejected: 'bg-stone-100 text-stone-700 border-stone-300',
};

const STATUS_LABEL = {
  pending: 'Pending Review',
  deactivated_60d: '60-Day Deactivated',
  deleted_immediate: 'Permanently Deleted',
  recovered: 'Recovered',
  rejected: 'Rejected',
};

export const AccountDeletionPanel = ({ mode = 'requests', onCountsChange }) => {
  const [requests, setRequests] = useState([]);
  const [deactivatedUsers, setDeactivatedUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('all');

  const [selectedReq, setSelectedReq] = useState(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditData, setAuditData] = useState({ user: null, orders: [], gullakPlans: [], gullakVouchers: [], tickets: [] });

  const [otpInput, setOtpInput] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [adminNote, setAdminNote] = useState('');
  const [busy, setBusy] = useState(false);

  // Confirm Immediate Deletion Popup
  const [confirmImmediateOpen, setConfirmImmediateOpen] = useState(false);
  const [confirmChecked, setConfirmChecked] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const res = await userService.getDeletionRequests(filterStatus);
      setRequests(res.requests || []);
      setDeactivatedUsers(res.deactivatedUsers || []);
      if (onCountsChange && res.counts) onCountsChange(res.counts);
      window.dispatchEvent(new CustomEvent('bl-badges-refresh'));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not load deletion requests.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [filterStatus]);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = setInterval(() => setOtpCooldown((c) => (c > 0 ? c - 1 : 0)), 1000);
    return () => clearInterval(t);
  }, [otpCooldown]);

  const openReview = async (req) => {
    setSelectedReq(req);
    setOtpInput('');
    setOtpSent(false);
    setOtpCooldown(0);
    setAdminNote(req.adminNote || '');
    setConfirmImmediateOpen(false);
    setConfirmChecked(false);
    setAuditLoading(true);
    try {
      const res = await userService.getUserById(req.user);
      setAuditData({
        user: res.user || null,
        orders: res.orders || [],
        gullakPlans: res.gullakPlans || [],
        gullakVouchers: res.gullakVouchers || [],
        tickets: res.tickets || [],
      });
    } catch {
      setAuditData({ user: null, orders: [], gullakPlans: [], gullakVouchers: [], tickets: [] });
    } finally {
      setAuditLoading(false);
    }
  };

  const handleSendAdminOtp = async () => {
    if (!selectedReq) return;
    setBusy(true);
    try {
      const res = await userService.sendAdminDeletionOtp(selectedReq._id);
      setOtpSent(true);
      setOtpCooldown(res?.retryAfter || 30);
      toast.success(res?.message || `Confirmation OTP sent to ${selectedReq.email}`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not send confirmation OTP.');
      if (err.response?.data?.retryAfter) setOtpCooldown(Number(err.response.data.retryAfter));
    } finally {
      setBusy(false);
    }
  };

  const handleDeactivate60d = async () => {
    if (!selectedReq) return;
    if (!/^\d{6}$/.test(otpInput.trim())) {
      toast.error('Enter the 6-digit OTP shared by the customer from their email.');
      return;
    }
    setBusy(true);
    try {
      const res = await userService.deactivateAccount60d(selectedReq._id, {
        otp: otpInput.trim(),
        adminNote: adminNote.trim(),
      });
      toast.success(res?.message || 'Account temporarily deactivated for 60 days.');
      setSelectedReq(null);
      await loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not deactivate account.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmImmediateDelete = async () => {
    if (!selectedReq) return;
    if (!confirmChecked) {
      toast.error('Please tick the confirmation checkbox first.');
      return;
    }
    if (!/^\d{6}$/.test(otpInput.trim())) {
      toast.error('Enter the 6-digit OTP shared by the customer first.');
      return;
    }
    setBusy(true);
    try {
      const res = await userService.deleteAccountImmediate(selectedReq._id, {
        otp: otpInput.trim(),
        adminNote: adminNote.trim(),
        confirmedAsPerUser: true,
      });
      toast.success(res?.message || 'Account permanently deleted as per user request.');
      setConfirmImmediateOpen(false);
      setSelectedReq(null);
      await loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not delete account.');
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    if (!selectedReq) return;
    if (adminNote.trim().length < 3) {
      toast.error('Please enter an admin note explaining why the request is rejected.');
      return;
    }
    setBusy(true);
    try {
      const res = await userService.rejectDeletionRequest(selectedReq._id, adminNote.trim());
      toast.success(res?.message || 'Deletion request rejected.');
      setSelectedReq(null);
      await loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not reject request.');
    } finally {
      setBusy(false);
    }
  };

  const handleRecoverUser = async (userId, reqId = null, name = 'customer') => {
    setBusy(true);
    try {
      const res = reqId
        ? await userService.recoverDeletionRequest(reqId, 'Recovered by administrator within 60-day window')
        : await userService.recoverUser(userId, 'Recovered by administrator within 60-day window');
      toast.success(res?.message || `Account for ${name} recovered!`);
      setSelectedReq(null);
      await loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not recover account.');
    } finally {
      setBusy(false);
    }
  };

  // ── 60-Day Deactivated Tab ──
  if (mode === 'deactivated') {
    return (
      <div className="bg-white rounded-2xl border border-stone-200/90 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-stone-100 flex flex-wrap items-center justify-between gap-2 bg-orange-50/40">
          <div>
            <h3 className="text-sm font-bold text-stone-900">60-Day Temporarily Deactivated Accounts</h3>
            <p className="text-xs text-stone-600">
              These accounts cannot log in or use the website. Click <strong>Recover Account</strong> anytime within 60 days to restore full access.
            </p>
          </div>
          <span className="px-3 py-1 rounded-full bg-orange-100 border border-orange-300 text-orange-900 text-xs font-bold">
            {deactivatedUsers.length} Recoverable
          </span>
        </div>

        {loading ? (
          <div className="p-10 text-center text-stone-500 text-xs">Loading deactivated accounts…</div>
        ) : deactivatedUsers.length === 0 ? (
          <div className="p-12 text-center text-stone-500 text-xs">
            <CheckCircle2 className="w-8 h-8 mx-auto text-emerald-400 mb-2" />
            No accounts are currently in the 60-day deactivation period.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF7F2] text-stone-600 uppercase text-[11px] font-semibold border-b border-stone-200">
                <tr>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Reason</th>
                  <th className="py-3 px-4">History Snapshot</th>
                  <th className="py-3 px-4">60-Day Countdown</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {deactivatedUsers.map((u) => (
                  <tr key={u._id} className="hover:bg-stone-50/80">
                    <td className="py-3.5 px-4">
                      <p className="font-bold text-stone-900">{u.name || 'Customer'}</p>
                      <p className="text-[11px] text-stone-500">{u.email}</p>
                      {u.phone && <p className="text-[10.5px] text-stone-400">{u.phone}</p>}
                    </td>
                    <td className="py-3.5 px-4 max-w-[240px]">
                      <p className="text-stone-700 line-clamp-2">{u.deactivationReason || 'User requested account deletion'}</p>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex flex-wrap gap-1.5 text-[10.5px]">
                        <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-700 font-semibold">
                          Orders: {u.summary?.totalOrders ?? 0}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                          Gullak: {u.summary?.activeGullakCount ?? 0} active
                        </span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-orange-100 text-orange-900 border border-orange-300 font-bold text-[11px]">
                        <Clock size={12} />
                        {u.daysRemaining ?? 60} day(s) left
                      </span>
                      {u.scheduledDeleteAt && (
                        <p className="text-[10px] text-stone-400 mt-1">
                          Scheduled: {new Date(u.scheduledDeleteAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleRecoverUser(u._id, null, u.name || u.email)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer shadow-xs"
                      >
                        <RotateCcw size={13} />
                        <span>Recover Account</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  }

  // ── Deletion Requests Tab ──
  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-stone-200/90 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-stone-100 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-stone-900">Account Deletion Requests</h3>
            <p className="text-xs text-stone-500">
              All requests are verified by customer email OTP. Inspect full order &amp; Shagun Gullak history before approving.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {['all', 'pending', 'deactivated_60d', 'recovered', 'deleted_immediate', 'rejected'].map((st) => (
              <button
                key={st}
                onClick={() => setFilterStatus(st)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                  filterStatus === st ? 'bg-[#930303] text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                {st === 'all' ? 'All' : STATUS_LABEL[st]}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-stone-500 text-xs">Loading deletion requests…</div>
        ) : requests.length === 0 ? (
          <div className="p-12 text-center text-stone-500 text-xs">
            <ShieldAlert className="w-8 h-8 mx-auto text-stone-300 mb-2" />
            No account deletion requests found.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF7F2] text-stone-600 uppercase text-[11px] font-semibold border-b border-stone-200">
                <tr>
                  <th className="py-3 px-4">Customer & Date</th>
                  <th className="py-3 px-4">Mandatory Reason</th>
                  <th className="py-3 px-4">Live Account Summary</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {requests.map((r) => {
                  const hasActiveRisk = (r.summary?.activeOrders || 0) > 0 || (r.summary?.activeGullakCount || 0) > 0;
                  return (
                    <tr key={r._id} className="hover:bg-stone-50/80">
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-stone-900">{r.name || 'Customer'}</p>
                        <p className="text-[11px] text-stone-500">{r.email}</p>
                        <div className="flex items-center gap-1.5 mt-1">
                          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[9.5px] font-bold">
                            <CheckCircle2 size={10} /> OTP Verified
                          </span>
                          <span className="text-[10px] text-stone-400">
                            {new Date(r.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 max-w-[260px]">
                        <p className="text-stone-700 line-clamp-3">{r.reason}</p>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap gap-1 text-[10.5px]">
                          <span className="px-2 py-0.5 rounded bg-stone-100 text-stone-700 font-semibold">
                            Orders: {r.summary?.totalOrders ?? 0}
                          </span>
                          {(r.summary?.activeOrders || 0) > 0 && (
                            <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200 font-bold">
                              {r.summary.activeOrders} active order(s)
                            </span>
                          )}
                          {(r.summary?.activeGullakCount || 0) > 0 && (
                            <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-300 font-bold">
                              Gullak: {money(r.summary.totalGullakPaid)}
                            </span>
                          )}
                          {!hasActiveRisk && (
                            <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                              No active dues
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className={`inline-flex px-2.5 py-1 rounded-full text-[10.5px] font-bold border ${STATUS_STYLE[r.status] || STATUS_STYLE.pending}`}>
                          {STATUS_LABEL[r.status] || r.status}
                        </span>
                        {r.status === 'deactivated_60d' && r.daysRemaining !== null && (
                          <p className="text-[10px] text-orange-700 font-semibold mt-1">{r.daysRemaining} day(s) left</p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {r.status === 'deactivated_60d' && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleRecoverUser(r.user, r._id, r.name || r.email)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              <RotateCcw size={12} /> Recover
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openReview(r)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#930303] hover:bg-[#740202] text-white text-[11px] font-semibold cursor-pointer"
                          >
                            <Eye size={12} /> Review
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Audit & Admin Action Modal ── */}
      {selectedReq &&
        createPortal(
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
            <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-stone-200 p-6 space-y-5 my-auto">
              <div className="flex items-start justify-between gap-3 border-b border-stone-100 pb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-heading text-xl font-bold text-stone-900">
                      Account Deletion Audit — {selectedReq.name || selectedReq.email}
                    </h2>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border ${STATUS_STYLE[selectedReq.status]}`}>
                      {STATUS_LABEL[selectedReq.status]}
                    </span>
                  </div>
                  <p className="text-xs text-stone-500 mt-1">
                    {selectedReq.email} {selectedReq.phone ? `• ${selectedReq.phone}` : ''} • User Email OTP Verified on{' '}
                    {new Date(selectedReq.userOtpVerifiedAt || selectedReq.createdAt).toLocaleString('en-IN')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedReq(null)}
                  className="p-2 rounded-full hover:bg-stone-100 text-stone-500 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Reason Box */}
              <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#E9DEC9] text-xs space-y-1">
                <p className="font-bold uppercase tracking-wider text-stone-600 text-[10.5px]">Customer's Mandatory Reason</p>
                <p className="text-stone-900 text-sm leading-relaxed">{selectedReq.reason}</p>
              </div>

              {/* Active Warnings */}
              {((selectedReq.summary?.activeOrders || 0) > 0 || (selectedReq.summary?.activeGullakCount || 0) > 0) && (
                <div className="p-4 rounded-2xl bg-red-50 border border-red-200 flex items-start gap-3 text-xs text-red-900">
                  <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-bold">Active Obligations Detected! Review Carefully Before Deleting:</p>
                    {(selectedReq.summary?.activeOrders || 0) > 0 && (
                      <p>• <strong>{selectedReq.summary.activeOrders}</strong> active/in-progress order(s) found.</p>
                    )}
                    {(selectedReq.summary?.activeGullakCount || 0) > 0 && (
                      <p>• <strong>{selectedReq.summary.activeGullakCount}</strong> active Shagun Gullak plan(s) with total deposited <strong>{money(selectedReq.summary.totalGullakPaid)}</strong>.</p>
                    )}
                  </div>
                </div>
              )}

              {/* Full User Audit History */}
              {auditLoading ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-stone-500">
                  <Loader2 size={16} className="animate-spin" /> Loading complete customer history…
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {/* Orders */}
                  <div className="p-4 rounded-2xl border border-stone-200 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-stone-900 flex items-center gap-1.5">
                        <ShoppingBag size={14} className="text-[#930303]" /> All Orders ({auditData.orders.length})
                      </span>
                      <span className="text-[11px] font-semibold text-stone-500">
                        Total: {money(selectedReq.summary?.totalOrderValue)}
                      </span>
                    </div>
                    {auditData.orders.length === 0 ? (
                      <p className="text-stone-400 italic">No orders placed.</p>
                    ) : (
                      <div className="max-h-48 overflow-y-auto space-y-2 pr-1">
                        {auditData.orders.map((o) => (
                          <div key={o._id} className="p-2.5 rounded-xl bg-stone-50 border border-stone-200/80 flex items-center justify-between gap-2">
                            <div>
                              <p className="font-mono font-bold text-stone-900 text-[11px]">#{o.orderNumber || o._id.slice(-8)}</p>
                              <p className="text-[10px] text-stone-500">
                                {new Date(o.createdAt).toLocaleDateString('en-IN')} • {o.items?.length || 1} item(s)
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="font-bold text-[#930303]">{money(o.pricing?.total)}</p>
                              <span className="text-[10px] font-semibold uppercase text-stone-600">{o.status?.replaceAll('_', ' ')}</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Shagun Gullak & Tickets */}
                  <div className="space-y-4">
                    <div className="p-4 rounded-2xl border border-stone-200 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-stone-900 flex items-center gap-1.5">
                          <Sparkles size={14} className="text-amber-600" /> Shagun Gullak Plans ({auditData.gullakPlans.length})
                        </span>
                        <span className="text-[11px] font-semibold text-amber-800">
                          Paid: {money(selectedReq.summary?.totalGullakPaid)}
                        </span>
                      </div>
                      {auditData.gullakPlans.length === 0 ? (
                        <p className="text-stone-400 italic">No Shagun Gullak enrollments.</p>
                      ) : (
                        <div className="max-h-32 overflow-y-auto space-y-2 pr-1">
                          {auditData.gullakPlans.map((g) => (
                            <div key={g._id} className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-200 flex items-center justify-between gap-2">
                              <div>
                                <p className="font-mono font-bold text-amber-900 text-[11px]">{g.gullakId}</p>
                                <p className="text-[10px] text-amber-800">
                                  {money(g.monthlyAmount)}/mo • {(g.installments || []).filter((i) => i.status === 'paid' || i.status === 'late_paid').length} paid
                                </p>
                              </div>
                              <span className="px-2 py-0.5 rounded bg-white border border-amber-300 text-[10px] font-bold uppercase text-amber-900">
                                {g.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="p-3.5 rounded-2xl border border-stone-200 flex items-center justify-between">
                      <span className="font-bold text-stone-800 flex items-center gap-1.5">
                        <LifeBuoy size={14} className="text-blue-600" /> Support Tickets
                      </span>
                      <span className="text-xs font-semibold text-stone-700">
                        {auditData.tickets.length} total ({selectedReq.summary?.openTickets || 0} open)
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Admin Confirmation OTP & Decision Controls */}
              {['pending', 'deactivated_60d'].includes(selectedReq.status) && (
                <div className="p-4 sm:p-5 rounded-2xl bg-stone-50 border border-stone-200 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-stone-800">
                        Final Customer Email OTP Confirmation (Option A)
                      </h3>
                      <p className="text-[11px] text-stone-500 mt-0.5">
                        Send a confirmation OTP to <strong>{selectedReq.email}</strong>, ask the customer to share it, then enter it below to deactivate or permanently delete.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy || otpCooldown > 0}
                      onClick={handleSendAdminOtp}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 disabled:bg-stone-300 text-white text-xs font-semibold cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Mail size={13} />
                      <span>{otpCooldown > 0 ? `Resend in ${otpCooldown}s` : otpSent ? 'Resend OTP' : 'Send OTP to User Email'}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                        6-Digit Confirmation OTP from Customer
                      </label>
                      <input
                        type="text"
                        maxLength={6}
                        placeholder="Enter 6-digit OTP"
                        value={otpInput}
                        onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        className="w-full px-3 py-2 bg-white border border-stone-300 rounded-xl text-sm font-mono tracking-widest focus:outline-none focus:border-[#930303]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-stone-700 mb-1">
                        Admin Note / Decision Reason
                      </label>
                      <input
                        type="text"
                        placeholder="Optional for delete/deactivate, required for reject"
                        value={adminNote}
                        onChange={(e) => setAdminNote(e.target.value)}
                        className="w-full px-3 py-2 bg-white border border-stone-300 rounded-xl text-xs focus:outline-none focus:border-[#930303]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-200">
                    <div className="flex flex-wrap gap-2">
                      {selectedReq.status === 'pending' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleReject}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-stone-300 hover:bg-stone-100 text-stone-700 text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <Ban size={13} /> Reject Request
                        </button>
                      )}
                      {selectedReq.status === 'deactivated_60d' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleRecoverUser(selectedReq.user, selectedReq._id, selectedReq.name)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          <RotateCcw size={13} /> Recover Account
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {selectedReq.status === 'pending' && (
                        <button
                          type="button"
                          disabled={busy || otpInput.length !== 6}
                          onClick={handleDeactivate60d}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:bg-stone-300 text-white text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Clock size={13} /> 60-Day Temporary Deactivate
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busy || otpInput.length !== 6}
                        onClick={() => {
                          setConfirmChecked(false);
                          setConfirmImmediateOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-700 hover:bg-red-800 disabled:bg-stone-300 text-white text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
                      >
                        <Trash2 size={13} /> Immediate Permanent Delete
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}

      {/* ── Mandatory Confirmation Popup for Immediate Permanent Delete ── */}
      {confirmImmediateOpen &&
        selectedReq &&
        createPortal(
          <div className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-red-200 space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                  <ShieldAlert size={22} />
                </div>
                <div>
                  <h3 className="font-heading text-lg font-bold text-stone-900">
                    Confirm Deletion as per User Request
                  </h3>
                  <p className="text-xs text-stone-500 mt-0.5">
                    Account: <strong>{selectedReq.email}</strong>
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 leading-relaxed">
                This will <strong>immediately remove</strong> the customer's live account, orders, Gullak plans, and tickets. A backup snapshot will be retained in the <strong>60-Day Trace Vault</strong> for audit compliance.
              </div>

              <label className="flex items-start gap-2.5 text-xs text-stone-800 cursor-pointer p-3 rounded-xl border border-stone-200 bg-stone-50">
                <input
                  type="checkbox"
                  checked={confirmChecked}
                  onChange={(e) => setConfirmChecked(e.target.checked)}
                  className="mt-0.5 accent-red-700"
                />
                <span>
                  I confirm this permanent deletion is being performed strictly <strong>as per the user's verified request</strong> and email OTP confirmation.
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setConfirmImmediateOpen(false)}
                  className="px-4 py-2 rounded-xl border border-stone-200 text-xs font-semibold text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!confirmChecked || busy}
                  onClick={handleConfirmImmediateDelete}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-red-700 hover:bg-red-800 disabled:bg-stone-300 text-white text-xs font-bold cursor-pointer disabled:cursor-not-allowed"
                >
                  {busy ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                  <span>Confirm & Delete Permanently</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
