import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Eye,
  Trash2,
  X,
  ShieldAlert,
  Search,
  History,
  ShoppingBag,
  Sparkles,
  LifeBuoy,
  User,
  MapPin,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import { gullakService } from '../services/api';

const formatINR = (n) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(n || 0));

const formatDate = (d) =>
  d
    ? new Date(d).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '—';

const isPdfUrl = (url = '') => /\.pdf(\?|$)/i.test(String(url || ''));

const DocThumb = ({ label, url, onPreview }) => {
  if (!url) {
    return (
      <div className="p-2 rounded-xl border border-dashed border-stone-200 bg-white text-center text-[10px] text-stone-400">
        {label}: N/A
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onPreview({ label, url })}
      className="group relative rounded-xl overflow-hidden border border-stone-200 bg-white text-left cursor-pointer hover:border-[#930303]/60 transition-colors"
    >
      {isPdfUrl(url) ? (
        <div className="w-full h-16 bg-stone-100 flex items-center justify-center text-[10px] font-bold text-[#930303]">
          PDF Document
        </div>
      ) : (
        <img src={url} alt={label} className="w-full h-16 object-cover" />
      )}
      <span className="block px-1.5 py-1 text-[9.5px] font-semibold text-stone-700 truncate">
        {label}
      </span>
    </button>
  );
};

export const TraceVaultPanel = ({ onCountChange, refreshKey = 0 }) => {
  const [traces, setTraces] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all'); // all | user_bundle | gullak_plan
  const [selectedTrace, setSelectedTrace] = useState(null);
  const [permDeleteModal, setPermDeleteModal] = useState({ open: false, trace: null });
  const [previewDoc, setPreviewDoc] = useState(null);

  const loadTraces = async () => {
    setLoading(true);
    try {
      const res = await gullakService.getTraces();
      const list = res?.traces || [];
      setTraces(list);
      if (onCountChange) onCountChange(list.length);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load 60-Day Trace Vault.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTraces();
  }, [refreshKey]);

  const filteredTraces = useMemo(() => {
    const q = search.trim().toLowerCase();
    return traces.filter((tr) => {
      if (typeFilter !== 'all' && tr.entityType !== typeFilter) return false;
      if (!q) return true;
      return (
        String(tr.displayName || '').toLowerCase().includes(q) ||
        String(tr.identifier || '').toLowerCase().includes(q) ||
        String(tr.deleteReason || '').toLowerCase().includes(q) ||
        String(tr.summary || '').toLowerCase().includes(q)
      );
    });
  }, [traces, search, typeFilter]);

  const userCount = useMemo(() => traces.filter((t) => t.entityType === 'user_bundle').length, [traces]);
  const gullakCount = useMemo(() => traces.filter((t) => t.entityType === 'gullak_plan').length, [traces]);

  const confirmPermanentDelete = async () => {
    if (!permDeleteModal.trace) return;
    setBusy(true);
    try {
      const res = await gullakService.permanentDeleteTrace(permDeleteModal.trace._id);
      toast.success(res?.message || 'Trace record permanently purged.');
      const nextList = traces.filter((t) => t._id !== permDeleteModal.trace._id);
      setTraces(nextList);
      if (onCountChange) onCountChange(nextList.length);
      if (selectedTrace?._id === permDeleteModal.trace._id) {
        setSelectedTrace(null);
      }
      setPermDeleteModal({ open: false, trace: null });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not permanently delete trace record.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
      {/* Header & Controls */}
      <div className="p-5 border-b border-stone-200 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <History size={18} className="text-[#930303]" />
              <h2 className="text-base font-bold text-stone-900">60-Day Deletion Trace Vault</h2>
            </div>
            <p className="text-xs text-stone-500 mt-0.5">
              Deleted customers and Shagun Gullak plans are wiped from live tables and preserved here with full details for 60 days before auto-purge.
            </p>
          </div>
          <button
            type="button"
            onClick={loadTraces}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-700 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw size={13} className={loading ? 'animate-spin text-[#930303]' : ''} />
            <span>Refresh</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-stone-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, Gullak ID, or reason..."
              className="w-full pl-9 pr-8 py-2 bg-stone-50 border border-stone-200 rounded-xl text-xs focus:outline-none focus:border-[#930303] focus:bg-white"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 text-xs">
            {[
              { id: 'all', label: `All (${traces.length})` },
              { id: 'user_bundle', label: `Deleted Users (${userCount})` },
              { id: 'gullak_plan', label: `Shagun Gullak (${gullakCount})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setTypeFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${
                  typeFilter === f.id
                    ? 'bg-[#930303] text-white'
                    : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="p-12 text-center text-xs text-stone-500 flex items-center justify-center gap-2">
          <Loader2 size={15} className="animate-spin text-[#930303]" /> Loading 60-Day Trace Vault...
        </div>
      ) : filteredTraces.length === 0 ? (
        <div className="p-12 text-center text-xs text-stone-500">
          No deleted user or Gullak trace records found in the last 60 days.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF7F2] text-stone-600 font-semibold uppercase tracking-wider text-[10px] border-b border-stone-200">
              <tr>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Customer / Identifier</th>
                <th className="py-3 px-4">Summary &amp; Reason</th>
                <th className="py-3 px-4">Deleted By / Date</th>
                <th className="py-3 px-4">Auto-Purge</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filteredTraces.map((tr) => {
                const daysLeft = Math.max(
                  0,
                  Math.ceil((new Date(tr.purgeAt).getTime() - Date.now()) / (24 * 60 * 60 * 1000))
                );
                return (
                  <tr key={tr._id} className="hover:bg-stone-50/70">
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                          tr.entityType === 'user_bundle'
                            ? 'bg-red-50 text-[#930303] border-red-200'
                            : 'bg-amber-50 text-amber-900 border-amber-200'
                        }`}
                      >
                        {tr.entityType === 'user_bundle' ? 'User Account' : 'Shagun Gullak'}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-stone-900">{tr.displayName}</div>
                      <div className="font-mono text-[11px] text-stone-500">{tr.identifier}</div>
                    </td>
                    <td className="py-3 px-4 max-w-[260px]">
                      <div className="text-stone-800">{tr.summary}</div>
                      <div className="text-[10.5px] text-stone-500 line-clamp-2">
                        Reason: {tr.deleteReason || 'Deleted by administrator'}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="text-stone-800 font-medium">{tr.deletedByAdminName}</div>
                      <div className="text-[10px] text-stone-400">{formatDate(tr.deletedAt)}</div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-semibold text-[10px]">
                        {daysLeft} day(s) left
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setSelectedTrace(tr)}
                          className="px-3 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-800 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye size={12} /> View Details
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setPermDeleteModal({ open: true, trace: tr })}
                          title="Permanently Delete Trace"
                          className="px-2.5 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 size={12} /> Purge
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

      {/* ── Trace Snapshot Detail Modal (Full User & Gullak Details) ── */}
      {selectedTrace &&
        createPortal(
          <div
            className="fixed inset-0 z-[10000] flex items-center justify-center p-4 bg-black/65 backdrop-blur-xs"
            onClick={() => setSelectedTrace(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-stone-200"
            >
              <div className="sticky top-0 z-10 bg-white/95 backdrop-blur-xs px-6 py-4 border-b border-stone-200 flex items-center justify-between gap-3">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FAF0ED] text-[#930303] border border-[#930303]/20 text-[10px] font-bold uppercase tracking-wider mb-1">
                    {selectedTrace.entityType === 'user_bundle' ? 'Deleted Customer Account' : 'Deleted Shagun Gullak'} &bull; 60-Day Archive
                  </span>
                  <h3 className="text-base font-bold text-stone-900">
                    {selectedTrace.displayName}{' '}
                    <span className="font-mono text-xs text-stone-500 font-normal">({selectedTrace.identifier})</span>
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTrace(null)}
                  className="p-1.5 rounded-lg text-stone-400 hover:text-stone-800 hover:bg-stone-100 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="p-6 space-y-5 text-xs">
                {/* Deletion Audit Bar */}
                <div className="p-4 rounded-2xl bg-red-50/75 border border-red-200 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-700">
                    <span><strong>Deleted By:</strong> {selectedTrace.deletedByAdminName}</span>
                    <span><strong>Deleted On:</strong> {formatDate(selectedTrace.deletedAt)}</span>
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold">
                      Auto-Purge: {formatDate(selectedTrace.purgeAt)}
                    </span>
                  </div>
                  <div className="pt-1 border-t border-red-200/70 text-red-900">
                    <strong>Deletion Reason:</strong> {selectedTrace.deleteReason || 'Deleted by administrator'}
                  </div>
                </div>

                {/* Case 1: Shagun Gullak Snapshot */}
                {selectedTrace.snapshot?.plan && (() => {
                  const p = selectedTrace.snapshot.plan;
                  const vList = selectedTrace.snapshot.vouchers || [];
                  const sub = p.subscriberDetails || {};
                  const nom = p.nomineeDetails || {};
                  return (
                    <>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="p-3 rounded-xl bg-[#FAF7F2] border border-stone-200">
                          <p className="text-[10px] text-stone-500 uppercase font-semibold">Monthly Plan</p>
                          <p className="text-sm font-bold text-stone-900 mt-0.5">{formatINR(p.monthlyAmount)}</p>
                        </div>
                        <div className="p-3 rounded-xl bg-[#FAF7F2] border border-stone-200">
                          <p className="text-[10px] text-stone-500 uppercase font-semibold">Total Paid</p>
                          <p className="text-sm font-bold text-[#930303] mt-0.5">{formatINR(p.totalPrincipalPaid)}</p>
                        </div>
                        <div className="p-3 rounded-xl bg-[#FAF7F2] border border-stone-200">
                          <p className="text-[10px] text-stone-500 uppercase font-semibold">Installments</p>
                          <p className="text-sm font-bold text-stone-900 mt-0.5">{p.paidCount || 0} / {p.tenureMonths || 10}</p>
                        </div>
                        <div className="p-3 rounded-xl bg-[#FAF7F2] border border-stone-200">
                          <p className="text-[10px] text-stone-500 uppercase font-semibold">Last Status</p>
                          <p className="text-xs font-bold text-stone-900 uppercase mt-1">{String(p.status || 'archived').replaceAll('_', ' ')}</p>
                        </div>
                      </div>

                      <div className="grid md:grid-cols-2 gap-4">
                        <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-stone-200 space-y-1.5">
                          <p className="font-bold text-[#930303] text-[10px] uppercase tracking-wider">Subscriber Details</p>
                          <p><strong>Full Name:</strong> {sub.fullName || '—'}</p>
                          <p><strong>Mobile:</strong> {sub.phone || '—'}</p>
                          <p><strong>Email:</strong> {sub.email || '—'}</p>
                          <p><strong>Aadhaar No.:</strong> <span className="font-mono">{sub.aadhaarNumber || sub.idProofNumber || '—'}</span></p>
                          <p><strong>PAN No.:</strong> <span className="font-mono">{sub.panNumber || '—'}</span></p>
                          {sub.address?.addressLine && (
                            <p><strong>Address:</strong> {sub.address.addressLine}, {sub.address.city}, {sub.address.state} — {sub.address.pincode}</p>
                          )}
                          <p><strong>KYC Status:</strong> <span className="uppercase font-bold">{sub.kycStatus || '—'}</span></p>
                          <div className="grid grid-cols-3 gap-2 pt-1.5">
                            <DocThumb label="Aadhaar Front" url={sub.aadhaarFrontUrl} onPreview={setPreviewDoc} />
                            <DocThumb label="Aadhaar Back" url={sub.aadhaarBackUrl} onPreview={setPreviewDoc} />
                            <DocThumb label="PAN Card" url={sub.panCardUrl} onPreview={setPreviewDoc} />
                          </div>
                        </div>

                        <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-stone-200 space-y-1.5">
                          <p className="font-bold text-[#930303] text-[10px] uppercase tracking-wider">Nominee Details</p>
                          <p><strong>Nominee Name:</strong> {nom.name || '—'}</p>
                          <p><strong>Relationship:</strong> {nom.relationship || '—'}</p>
                          <p><strong>Mobile:</strong> {nom.phone || '—'}</p>
                          <p><strong>Nominee Aadhaar:</strong> <span className="font-mono">{nom.aadhaarNumber || nom.idNumber || '—'}</span></p>
                          <p><strong>Nominee PAN:</strong> <span className="font-mono">{nom.panNumber || '—'}</span></p>
                          {nom.address?.addressLine && (
                            <p><strong>Address:</strong> {nom.address.addressLine}, {nom.address.city}, {nom.address.state} — {nom.address.pincode}</p>
                          )}
                          <div className="grid grid-cols-3 gap-2 pt-1.5">
                            <DocThumb label="Nominee Front" url={nom.aadhaarFrontUrl} onPreview={setPreviewDoc} />
                            <DocThumb label="Nominee Back" url={nom.aadhaarBackUrl} onPreview={setPreviewDoc} />
                            <DocThumb label="Nominee PAN" url={nom.panCardUrl} onPreview={setPreviewDoc} />
                          </div>
                        </div>
                      </div>

                      {vList.length > 0 && (
                        <div className="p-4 rounded-2xl border border-stone-200 space-y-2">
                          <p className="font-bold text-stone-900">Archived Vouchers ({vList.length})</p>
                          <div className="flex flex-wrap gap-2">
                            {vList.map((v, i) => (
                              <span key={i} className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 font-mono text-[11px]">
                                {v.code} • {formatINR(v.totalValue)} ({v.isUsed ? 'Used' : 'Unused'})
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </>
                  );
                })()}

                {/* Case 2: Deleted Customer Full Bundle Snapshot */}
                {!selectedTrace.snapshot?.plan && selectedTrace.snapshot?.user && (() => {
                  const u = selectedTrace.snapshot.user;
                  const orders = selectedTrace.snapshot.orders || [];
                  const gullakPlans = selectedTrace.snapshot.gullakPlans || [];
                  const gullakVouchers = selectedTrace.snapshot.gullakVouchers || [];
                  const tickets = selectedTrace.snapshot.tickets || [];
                  const addresses = u.addresses || [];
                  return (
                    <>
                      {/* User Profile + Address */}
                      <div className="grid md:grid-cols-2 gap-4">
                        <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-stone-200 space-y-1.5">
                          <p className="font-bold text-[#930303] text-[10px] uppercase tracking-wider flex items-center gap-1.5">
                            <User size={12} /> Customer Profile
                          </p>
                          <p><strong>Name:</strong> {u.name || '—'}</p>
                          <p><strong>Email:</strong> {u.email || '—'}</p>
                          <p><strong>Phone:</strong> {u.phone || '—'}</p>
                          <p><strong>PAN Number:</strong> <span className="font-mono">{u.panNumber || 'Not added'}</span></p>
                          <p><strong>Member Since:</strong> {formatDate(u.createdAt)}</p>
                          {u.panCardImage && (
                            <div className="w-36 pt-1.5">
                              <DocThumb label="PAN Document" url={u.panCardImage} onPreview={setPreviewDoc} />
                            </div>
                          )}
                        </div>

                        <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-stone-200 space-y-1.5">
                          <p className="font-bold text-[#930303] text-[10px] uppercase tracking-wider flex items-center gap-1.5">
                            <MapPin size={12} /> Saved Addresses ({addresses.length})
                          </p>
                          {addresses.length === 0 ? (
                            <p className="text-stone-400 italic">No saved addresses.</p>
                          ) : (
                            <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                              {addresses.map((a, idx) => (
                                <div key={idx} className="p-2.5 rounded-xl bg-white border border-stone-200 text-[11px]">
                                  <p className="font-bold text-stone-900">{a.label || 'Address'} — {a.name}</p>
                                  <p className="text-stone-600">{a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.city}, {a.state} - {a.pincode}</p>
                                  <p className="text-stone-400">{a.phone}</p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Archived Orders & Gullak Plans */}
                      <div className="grid md:grid-cols-2 gap-4">
                        <div className="p-4 rounded-2xl border border-stone-200 space-y-2.5">
                          <p className="font-bold text-stone-900 flex items-center gap-1.5">
                            <ShoppingBag size={14} className="text-[#930303]" /> Archived Orders ({orders.length})
                          </p>
                          {orders.length === 0 ? (
                            <p className="text-stone-400 italic">No orders in archive.</p>
                          ) : (
                            <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                              {orders.map((o, idx) => (
                                <div key={idx} className="p-2.5 rounded-xl bg-stone-50 border border-stone-200 flex items-center justify-between gap-2">
                                  <div>
                                    <p className="font-mono font-bold text-stone-900 text-[11px]">#{o.orderNumber || String(o._id || '').slice(-8)}</p>
                                    <p className="text-[10px] text-stone-500">
                                      {formatDate(o.createdAt)} • {o.items?.length || 1} item(s)
                                      {o.items?.[0]?.snapshot?.name ? ` • ${o.items[0].snapshot.name}` : ''}
                                    </p>
                                  </div>
                                  <div className="text-right shrink-0">
                                    <p className="font-bold text-[#930303]">{formatINR(o.pricing?.total)}</p>
                                    <span className="text-[10px] uppercase font-semibold text-stone-600">
                                      {String(o.status || '').replaceAll('_', ' ')}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="space-y-3">
                          <div className="p-4 rounded-2xl border border-stone-200 space-y-2.5">
                            <p className="font-bold text-stone-900 flex items-center gap-1.5">
                              <Sparkles size={14} className="text-amber-600" /> Archived Shagun Gullak ({gullakPlans.length})
                            </p>
                            {gullakPlans.length === 0 ? (
                              <p className="text-stone-400 italic">No Gullak plans in archive.</p>
                            ) : (
                              <div className="space-y-2 max-h-36 overflow-y-auto pr-1">
                                {gullakPlans.map((g, idx) => (
                                  <div key={idx} className="p-2.5 rounded-xl bg-amber-50/60 border border-amber-200 flex items-center justify-between gap-2">
                                    <div>
                                      <p className="font-mono font-bold text-amber-900 text-[11px]">{g.gullakId}</p>
                                      <p className="text-[10px] text-amber-800">
                                        {formatINR(g.monthlyAmount)}/mo • Paid: {formatINR(g.totalPrincipalPaid)}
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

                          {gullakVouchers.length > 0 && (
                            <div className="p-3.5 rounded-2xl border border-stone-200 space-y-1.5">
                              <p className="font-bold text-stone-900">Vouchers ({gullakVouchers.length})</p>
                              <div className="flex flex-wrap gap-1.5">
                                {gullakVouchers.map((v, i) => (
                                  <span key={i} className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 font-mono text-[10.5px]">
                                    {v.code} • {formatINR(v.totalValue)}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="p-3.5 rounded-2xl border border-stone-200 flex items-center justify-between">
                            <span className="font-bold text-stone-800 flex items-center gap-1.5">
                              <LifeBuoy size={14} className="text-blue-600" /> Support Tickets
                            </span>
                            <span className="font-semibold text-stone-700">{tickets.length} archived</span>
                          </div>
                        </div>
                      </div>
                    </>
                  );
                })()}

                {/* Collapsible Technical Audit JSON */}
                <details className="text-[11px] text-stone-500">
                  <summary className="cursor-pointer font-semibold hover:text-stone-800">
                    Technical Audit Raw Data (Optional)
                  </summary>
                  <pre className="mt-2 p-3 bg-stone-900 text-stone-100 rounded-xl text-[10.5px] overflow-x-auto max-h-60">
                    {JSON.stringify(selectedTrace.snapshot, null, 2)}
                  </pre>
                </details>

                <div className="pt-3 border-t border-stone-200 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setPermDeleteModal({ open: true, trace: selectedTrace })}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 size={14} /> Permanently Delete from Vault
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedTrace(null)}
                    className="px-4 py-2 border border-stone-200 text-stone-700 rounded-xl text-xs font-semibold cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ── Permanent Delete Confirmation Popup ── */}
      {permDeleteModal.open && permDeleteModal.trace &&
        createPortal(
          <div
            className="fixed inset-0 z-[10015] flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
            onClick={() => !busy && setPermDeleteModal({ open: false, trace: null })}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-red-200 space-y-4 text-xs"
            >
              <div className="flex items-start justify-between border-b border-stone-200 pb-3">
                <div className="flex items-center gap-2 text-red-700">
                  <ShieldAlert size={20} />
                  <h3 className="text-base font-bold text-stone-900">Permanent Delete Confirmation</h3>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPermDeleteModal({ open: false, trace: null })}
                  className="p-1 text-stone-400 hover:text-stone-800 cursor-pointer"
                >
                  <X size={16} />
                </button>
              </div>
              <p className="text-stone-700 leading-relaxed">
                Are you sure you want to <strong>permanently purge</strong>{' '}
                <span className="font-mono font-bold text-[#930303]">{permDeleteModal.trace.identifier}</span> ({permDeleteModal.trace.displayName}) from the 60-Day Trace Vault?
                <br />
                <span className="text-red-700 font-semibold">This action removes the trace snapshot immediately and cannot be undone.</span>
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setPermDeleteModal({ open: false, trace: null })}
                  className="px-4 py-2 border border-stone-200 rounded-xl font-semibold text-stone-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={confirmPermanentDelete}
                  className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  <Trash2 size={14} />
                  <span>{busy ? 'Purging...' : 'Yes, Permanently Delete'}</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* ── Document Fullscreen Preview ── */}
      {previewDoc &&
        createPortal(
          <div
            className="fixed inset-0 z-[10020] bg-black/85 flex items-center justify-center p-4"
            onClick={() => setPreviewDoc(null)}
          >
            <div className="relative max-w-2xl w-full" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="absolute -top-10 right-0 text-white hover:text-amber-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <X size={16} /> Close
              </button>
              <p className="text-white text-xs font-semibold mb-2">{previewDoc.label}</p>
              {isPdfUrl(previewDoc.url) ? (
                <div className="bg-white rounded-xl p-6 text-center space-y-3">
                  <p className="text-sm font-bold text-stone-900">PDF Document Preview</p>
                  <a
                    href={previewDoc.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex px-4 py-2 rounded-xl bg-[#930303] text-white text-xs font-bold"
                  >
                    Open PDF in New Tab
                  </a>
                </div>
              ) : (
                <img src={previewDoc.url} alt={previewDoc.label} className="w-full max-h-[80vh] object-contain rounded-xl bg-white" />
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
