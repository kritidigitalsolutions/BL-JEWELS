import React, { useEffect, useState } from 'react';
import {
  ShieldAlert,
  Clock,
  CheckCircle2,
  RotateCcw,
  Eye,
} from 'lucide-react';
import { toast } from 'sonner';
import { userService } from '../services/api';
import { UnifiedAccountDeletionModal } from './UnifiedAccountDeletionModal';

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
  const [busy, setBusy] = useState(false);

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

  const handleRecoverUser = async (userId, reqId = null, name = 'customer') => {
    setBusy(true);
    try {
      const res = reqId
        ? await userService.recoverDeletionRequest(reqId, 'Recovered by administrator within 60-day window')
        : await userService.recoverUser(userId, 'Recovered by administrator within 60-day window');
      toast.success(res?.message || `Account for ${name} recovered!`);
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
              All requests use the single unified OTP-verified deletion flow. Inspect full order &amp; Shagun Gullak history before approving.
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
                            onClick={() => setSelectedReq(r)}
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

      {/* Reuses the exact same unified modal as All Customers */}
      <UnifiedAccountDeletionModal
        open={Boolean(selectedReq)}
        userId={selectedReq?.user}
        request={selectedReq}
        onClose={() => setSelectedReq(null)}
        onCompleted={loadAll}
      />
    </div>
  );
};
