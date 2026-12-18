'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity,
  BookOpen,
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  KeyRound,
  LayoutDashboard,
  Link2,
  LogOut,
  Mail,
  MessageSquare,
  PauseCircle,
  PlayCircle,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Wallet,
  Webhook,
} from 'lucide-react';

interface SessionUser {
  email: string;
  role: 'SUPERADMIN' | 'BUSINESS';
  businessId?: string;
  businessName?: string;
}

interface Business {
  id: string;
  name: string;
  slug: string;
  upiId: string;
  upiName: string;
  ownerEmail: string | null;
  publicKey: string;
  webhookUrl: string | null;
  isActive: boolean;
  _count?: { orders: number };
}

interface Order {
  id: string;
  orderId: string;
  businessId: string;
  amount: number;
  currency: string;
  status: string;
  utr: string | null;
  verifiedVia: string | null;
  createdAt: string;
  business?: { name: string; slug: string };
}

interface CreatedCredentials {
  secretKey: string;
  listenerToken: string;
  webhookSecret: string;
}

type BizTab = 'overview' | 'transactions' | 'payment-links' | 'developers' | 'docs';

export default function BrozPeDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [selectedBusinessId, setSelectedBusinessId] = useState<string>('');
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [bizTab, setBizTab] = useState<BizTab>('overview');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PAID' | 'PENDING' | 'EXPIRED'>('ALL');
  const [copiedText, setCopiedText] = useState('');

  // New Business Modal (Super Admin)
  const [showNewBiz, setShowNewBiz] = useState(false);
  const [bizForm, setBizForm] = useState({
    name: '',
    slug: '',
    upiId: '',
    upiName: '',
    ownerEmail: '',
    ownerPassword: '',
    webhookUrl: '',
  });
  const [createdCreds, setCreatedCreds] = useState<CreatedCredentials | null>(null);
  const [bizError, setBizError] = useState('');

  // Business Payment Link / QR Generator
  const [testAmount, setTestAmount] = useState('199');
  const [generatedQr, setGeneratedQr] = useState<{
    orderId: string;
    qrDataUrl: string;
    upiDeepLink: string;
  } | null>(null);

  async function loadAll(bizIdFilter = selectedBusinessId) {
    setLoading(true);
    try {
      const meRes = await fetch('/api/auth/me');
      if (!meRes.ok) {
        router.push('/login');
        return;
      }
      const meData = await meRes.json();
      setUser(meData.user);

      const effectiveBizId =
        meData.user.role === 'BUSINESS' ? meData.user.businessId : bizIdFilter;

      const [bizRes, ordRes] = await Promise.all([
        fetch('/api/businesses'),
        fetch(`/api/orders${effectiveBizId ? `?businessId=${effectiveBizId}` : ''}`),
      ]);
      const bizData = await bizRes.json();
      const ordData = await ordRes.json();
      setBusinesses(bizData.businesses ?? []);
      setOrders(ordData.orders ?? []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedBusinessId]);

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  }

  async function handleCreateBusiness(e: React.FormEvent) {
    e.preventDefault();
    setBizError('');
    const res = await fetch('/api/businesses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bizForm),
    });
    const data = await res.json();
    if (!res.ok) {
      setBizError(data.error ?? 'Failed to create business');
      return;
    }
    setCreatedCreds(data.credentials);
    setBizForm({
      name: '',
      slug: '',
      upiId: '',
      upiName: '',
      ownerEmail: '',
      ownerPassword: '',
      webhookUrl: '',
    });
    loadAll();
  }

  async function handleToggleBusiness(biz: Business) {
    await fetch(`/api/businesses/${biz.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !biz.isActive }),
    });
    loadAll();
  }

  async function handleDeleteBusiness(biz: Business) {
    if (!confirm(`Delete "${biz.name}" and all its orders?`)) return;
    await fetch(`/api/businesses/${biz.id}`, { method: 'DELETE' });
    if (selectedBusinessId === biz.id) setSelectedBusinessId('');
    loadAll();
  }

  async function handleResetBusinessPassword(biz: Business) {
    const newPass = prompt(`Enter new login password for "${biz.name}" (min 6 chars):`);
    if (!newPass) return;
    if (newPass.length < 6) {
      alert('Password must be at least 6 characters.');
      return;
    }
    const res = await fetch(`/api/businesses/${biz.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ownerPassword: newPass }),
    });
    if (res.ok) {
      alert(`Password updated for ${biz.name}!`);
    } else {
      alert('Failed to update password.');
    }
  }

  async function handleSetTelegramGroup(biz: Business) {
    const chatId = prompt(`Enter Telegram Group Chat ID for "${biz.name}" (e.g. -1001234567890):`);
    if (chatId === null) return;
    const res = await fetch(`/api/businesses/${biz.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ telegramChatId: chatId.trim() }),
    });
    if (res.ok) {
      alert(`Telegram Group updated for ${biz.name}!`);
      loadAll();
    } else {
      alert('Failed to update Telegram Group.');
    }
  }

  async function handleEditBusinessEmail(biz: Business) {
    const newEmail = prompt(`Enter new email for "${biz.name}":`, biz.ownerEmail ?? '');
    if (!newEmail) return;
    const res = await fetch(`/api/businesses/${biz.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ownerEmail: newEmail.trim() }),
    });
    if (res.ok) {
      alert(`Email updated for ${biz.name}!`);
      loadAll();
    } else {
      alert('Failed to update email (might already be in use).');
    }
  }

  async function handleSetWebhookUrl(biz: Business) {
    const url = prompt(`Enter Webhook URL for "${biz.name}":`, biz.webhookUrl ?? '');
    if (url === null) return;
    const res = await fetch(`/api/businesses/${biz.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ webhookUrl: url.trim() }),
    });
    if (res.ok) {
      alert(`Webhook URL updated for ${biz.name}!`);
      loadAll();
    } else {
      alert('Failed to update Webhook URL.');
    }
  }

  async function handleGenerateQr(e: React.FormEvent) {
    e.preventDefault();
    const targetBiz = user?.businessId || selectedBusinessId || businesses[0]?.id;
    if (!targetBiz) return;

    const res = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        businessId: targetBiz,
        amount: Number(testAmount),
        customerRef: 'dashboard_link',
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setGeneratedQr({
        orderId: data.order.orderId,
        qrDataUrl: data.order.qrDataUrl,
        upiDeepLink: data.order.upiDeepLink,
      });
      loadAll();
    }
  }

  const paidOrders = orders.filter((o) => o.status === 'PAID');
  const totalVolume = paidOrders.reduce((sum, o) => sum + o.amount, 0);
  const pendingCount = orders.filter((o) => o.status === 'PENDING').length;
  const successRate = orders.length > 0 ? Math.round((paidOrders.length / orders.length) * 100) : 0;

  const filteredOrders = orders.filter((o) => {
    const matchesStatus = statusFilter === 'ALL' || o.status === statusFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchesQuery =
      !q ||
      o.orderId.toLowerCase().includes(q) ||
      (o.utr ?? '').toLowerCase().includes(q) ||
      (o.business?.name ?? '').toLowerCase().includes(q);
    return matchesStatus && matchesQuery;
  });

  function copyWithToast(text: string) {
    navigator.clipboard.writeText(text);
    setCopiedText(text);
    setTimeout(() => setCopiedText(''), 1500);
  }

  function exportOrdersCsv() {
    const header = 'Order ID,Business,Amount,Status,UTR,Verified Via,Created At\n';
    const rows = filteredOrders
      .map(
        (o) =>
          `${o.orderId},${o.business?.name ?? ''},${o.amount},${o.status},${o.utr ?? ''},${
            o.verifiedVia ?? ''
          },${o.createdAt}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `brozpe-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading BrozPe...
      </div>
    );
  }

  // ============================================================================
  // SUPER ADMIN VIEW: Only Businesses (Add / Stop) & All Transactions
  // ============================================================================
  if (user.role === 'SUPERADMIN') {
    return (
      <div className="min-h-screen bg-neutral-100 text-neutral-900">
        <header className="border-b-2 border-neutral-900 bg-white">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-orange-600 text-white">
                <ShieldCheck className="h-6 w-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-xl font-black tracking-tight text-neutral-900">BrozPe</h1>
                  <span className="rounded bg-neutral-900 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                    Super Admin
                  </span>
                </div>
                <p className="text-xs text-neutral-500">{user.email}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={() => {
                  setCreatedCreds(null);
                  setShowNewBiz(true);
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-neutral-900"
              >
                <Plus className="h-4 w-4" />
                Add Business
              </button>
              <button
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 rounded-lg border-2 border-neutral-900 bg-white px-3 py-1.5 text-sm font-bold text-neutral-900 transition hover:bg-neutral-900 hover:text-white"
              >
                <LogOut className="h-4 w-4" />
                Logout
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl space-y-8 px-6 py-8">
          {/* Hero Banner */}
          <div className="animate-enter rounded-xl border-2 border-neutral-900 bg-neutral-950 p-6 text-white">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full bg-orange-500/20 px-3 py-1 text-xs font-semibold text-orange-300 ring-1 ring-orange-500/30">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                  BrozPe Gateway Online
                </div>
                <h2 className="mt-3 text-2xl font-bold tracking-tight">
                  Command Center
                </h2>
                <p className="mt-1 text-sm text-slate-300">
                  Manage {businesses.length} businesses &amp; ₹{totalVolume.toFixed(2)} captured volume.
                </p>
              </div>
              <div className="flex gap-3">
                <div className="rounded-xl bg-white/10 px-4 py-3 backdrop-blur">
                  <p className="text-[11px] uppercase text-slate-300">Paid Orders</p>
                  <p className="text-xl font-bold">{paidOrders.length}</p>
                </div>
                <div className="rounded-xl bg-white/10 px-4 py-3 backdrop-blur">
                  <p className="text-[11px] uppercase text-slate-300">Success Rate</p>
                  <p className="text-xl font-bold text-orange-300">{successRate}%</p>
                </div>
              </div>
            </div>
          </div>

          {/* Businesses Management */}
          <section className="animate-enter-delay-1 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">
                Businesses ({businesses.length})
              </h2>
              <button
                onClick={() => loadAll()}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-orange-600"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Refresh
              </button>
            </div>

            {businesses.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">
                No businesses yet. Click <strong className="text-orange-700">Add Business</strong> to
                create Craver, Mediabroz, or Editbroz with their own login.
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {businesses.map((biz) => (
                  <div
                    key={biz.id}
                    className={`rounded-xl border border-b-4 p-4 shadow-[0_8px_20px_-6px_rgba(15,23,42,0.1)] transition hover:-translate-y-1 ${
                      biz.isActive
                        ? 'border-slate-200 border-b-slate-300 bg-white hover:border-b-orange-500'
                        : 'border-rose-200 border-b-rose-300 bg-rose-50/40 opacity-85'
                    }`}
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="font-bold text-slate-900">{biz.name}</h3>
                        <p className="text-xs text-slate-500">{biz.ownerEmail ?? 'No login set'}</p>
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          biz.isActive
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-rose-100 text-rose-700'
                        }`}
                      >
                        {biz.isActive ? 'Active' : 'Stopped'}
                      </span>
                    </div>

                    <div className="mt-3 space-y-1 text-xs text-slate-600">
                      <p>UPI: {biz.upiId}</p>
                      <p>Orders: {biz._count?.orders ?? 0}</p>
                    </div>

                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                      <button
                        onClick={() =>
                          setSelectedBusinessId(selectedBusinessId === biz.id ? '' : biz.id)
                        }
                        className="text-xs font-semibold text-orange-600 hover:text-orange-700"
                      >
                        {selectedBusinessId === biz.id ? 'Show All Txns' : 'Filter Txns →'}
                      </button>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleToggleBusiness(biz)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                            biz.isActive
                              ? 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                              : 'bg-emerald-100 text-emerald-700 hover:bg-emerald-200'
                          }`}
                        >
                          {biz.isActive ? (
                            <>
                              <PauseCircle className="h-3.5 w-3.5" /> Stop
                            </>
                          ) : (
                            <>
                              <PlayCircle className="h-3.5 w-3.5" /> Activate
                            </>
                          )}
                        </button>
                        <button
                          onClick={() => handleSetWebhookUrl(biz)}
                          title="Set Webhook URL"
                          className="inline-flex items-center rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:border-orange-300 hover:bg-orange-50 hover:text-orange-600"
                        >
                          <Webhook className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleEditBusinessEmail(biz)}
                          title="Change Business Email"
                          className="inline-flex items-center rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:border-orange-300 hover:bg-orange-50 hover:text-orange-600"
                        >
                          <Mail className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleSetTelegramGroup(biz)}
                          title="Set Telegram Group ID"
                          className="inline-flex items-center rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:border-orange-300 hover:bg-orange-50 hover:text-orange-600"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleResetBusinessPassword(biz)}
                          title="Change Password"
                          className="inline-flex items-center rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:border-orange-300 hover:bg-orange-50 hover:text-orange-600"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDeleteBusiness(biz)}
                          title="Delete Business"
                          className="inline-flex items-center rounded-lg border border-slate-200 p-1.5 text-slate-500 transition hover:border-rose-300 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* All Transactions */}
          <section className="animate-enter-delay-2 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-lg font-semibold text-slate-900">
                All Transactions {selectedBusinessId ? '(Filtered)' : ''}
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search Order ID / UTR..."
                    className="rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 focus:border-orange-600 focus:outline-none"
                  />
                </div>
                {(['ALL', 'PAID', 'PENDING', 'EXPIRED'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                      statusFilter === st
                        ? 'bg-orange-600 text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {st}
                  </button>
                ))}
                <button
                  onClick={exportOrdersCsv}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="pb-3">Order ID</th>
                    <th className="pb-3">Business</th>
                    <th className="pb-3">Amount</th>
                    <th className="pb-3">Status</th>
                    <th className="pb-3">UTR</th>
                    <th className="pb-3">Verified Via</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">
                        Loading transactions...
                      </td>
                    </tr>
                  ) : filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">
                        No matching transactions.
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((ord) => (
                      <tr key={ord.id} className="hover:bg-orange-50/40">
                        <td className="py-3 font-mono text-xs text-slate-700">
                          <button
                            onClick={() => copyWithToast(ord.orderId)}
                            className="inline-flex items-center gap-1 hover:text-orange-600"
                            title="Copy Order ID"
                          >
                            {ord.orderId}
                            <Copy className="h-3 w-3 opacity-50" />
                          </button>
                        </td>
                        <td className="py-3 font-medium text-slate-800">
                          {ord.business?.name ?? '-'}
                        </td>
                        <td className="py-3 font-semibold text-slate-900">
                          ₹{ord.amount.toFixed(2)}
                        </td>
                        <td className="py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              ord.status === 'PAID'
                                ? 'bg-emerald-100 text-emerald-700'
                                : ord.status === 'PENDING'
                                ? 'bg-orange-100 text-orange-700'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {ord.status}
                          </span>
                        </td>
                        <td className="py-3 font-mono text-xs text-slate-500">{ord.utr ?? '—'}</td>
                        <td className="py-3 text-xs text-slate-500">{ord.verifiedVia ?? '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </main>

        {/* Add Business Modal */}
        {showNewBiz && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
              <h3 className="text-lg font-bold text-slate-900">Add New Business</h3>
              <p className="mt-1 text-xs text-slate-500">
                Create an isolated business workspace with its own login & UPI ID.
              </p>

              {createdCreds ? (
                <div className="mt-4 space-y-3">
                  <div className="rounded-lg border border-orange-200 bg-orange-50 p-3 text-xs text-orange-800">
                    Save these API credentials now — they will <strong>not</strong> be shown again.
                  </div>
                  {Object.entries(createdCreds).map(([key, val]) => (
                    <div key={key} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <div className="flex items-center justify-between text-xs text-slate-500">
                        <span className="flex items-center gap-1 font-semibold uppercase">
                          <KeyRound className="h-3.5 w-3.5 text-orange-600" /> {key}
                        </span>
                        <button
                          onClick={() => navigator.clipboard.writeText(val)}
                          className="text-orange-600 hover:text-orange-700"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <p className="mt-1 break-all font-mono text-xs text-slate-900">{val}</p>
                    </div>
                  ))}
                  <button
                    onClick={() => setShowNewBiz(false)}
                    className="mt-2 w-full rounded-lg bg-orange-600 py-2 text-sm font-semibold text-white hover:bg-orange-700"
                  >
                    Done
                  </button>
                </div>
              ) : (
                <form onSubmit={handleCreateBusiness} className="mt-4 space-y-3">
                  {bizError && (
                    <div className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">
                      {bizError}
                    </div>
                  )}
                  <input
                    placeholder="Business Name (e.g. Craver)"
                    value={bizForm.name}
                    onChange={(e) =>
                      setBizForm({
                        ...bizForm,
                        name: e.target.value,
                        slug: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                      })
                    }
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    required
                  />
                  <input
                    placeholder="Slug (e.g. craver)"
                    value={bizForm.slug}
                    onChange={(e) => setBizForm({ ...bizForm, slug: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    required
                  />
                  <input
                    placeholder="UPI ID (e.g. craver@okaxis)"
                    value={bizForm.upiId}
                    onChange={(e) => setBizForm({ ...bizForm, upiId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    required
                  />
                  <input
                    placeholder="Payee Name (e.g. Craver Foods)"
                    value={bizForm.upiName}
                    onChange={(e) => setBizForm({ ...bizForm, upiName: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    required
                  />
                  <input
                    type="email"
                    placeholder="Business Login Email (e.g. craver@brozpe.in)"
                    value={bizForm.ownerEmail}
                    onChange={(e) => setBizForm({ ...bizForm, ownerEmail: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    required
                  />
                  <input
                    type="password"
                    placeholder="Business Login Password (min 6 chars)"
                    value={bizForm.ownerPassword}
                    onChange={(e) => setBizForm({ ...bizForm, ownerPassword: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    required
                  />
                  <input
                    placeholder="Webhook URL (optional)"
                    value={bizForm.webhookUrl}
                    onChange={(e) => setBizForm({ ...bizForm, webhookUrl: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowNewBiz(false)}
                      className="w-1/2 rounded-lg border border-slate-300 py-2 text-sm text-slate-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="w-1/2 rounded-lg bg-orange-600 py-2 text-sm font-semibold text-white hover:bg-orange-700"
                    >
                      Create
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // BUSINESS VIEW: Razorpay-style Dashboard with Left Sidebar
  // ============================================================================
  const myBiz = businesses[0];

  return (
    <div className="flex min-h-screen bg-slate-50 text-slate-900">
      {/* Left Sidebar */}
      <aside className="flex w-64 flex-col border-r border-slate-200 bg-white">
        <div className="flex items-center gap-3 border-b border-slate-200 px-6 py-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-600 text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold text-slate-900">{user.businessName ?? 'BrozPe'}</h1>
            <p className="text-[11px] text-slate-500">Powered by BrozPe</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-4">
          {[
            { id: 'overview', label: 'Overview', icon: LayoutDashboard },
            { id: 'transactions', label: 'Transactions', icon: Activity },
            { id: 'payment-links', label: 'Payment Links & QR', icon: Link2 },
            { id: 'developers', label: 'API & Webhooks', icon: Webhook },
            { id: 'docs', label: 'API Docs', icon: BookOpen },
          ].map((item) => {
            const Icon = item.icon;
            const active = bizTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setBizTab(item.id as BizTab)}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? 'bg-orange-50 text-orange-700'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-orange-600' : 'text-slate-400'}`} />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4">
          <p className="truncate text-xs text-slate-500">{user.email}</p>
          <button
            onClick={handleLogout}
            className="mt-2 flex w-full items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-8">
        {bizTab === 'overview' && (
          <div className="space-y-6">
            <div className="animate-enter rounded-xl border-2 border-neutral-900 bg-neutral-950 p-6 text-white">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-orange-300">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                    Live Workspace
                  </span>
                  <h2 className="mt-2 text-2xl font-bold tracking-tight">
                    Welcome back, {user.businessName}
                  </h2>
                  <p className="mt-1 text-xs text-slate-300">
                    Real-time UPI collections, instant auto-verification &amp; webhooks.
                  </p>
                </div>
                <button
                  onClick={() => setBizTab('payment-links')}
                  className="inline-flex items-center gap-2 rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-white hover:text-neutral-900"
                >
                  <QrCode className="h-4 w-4" />
                  Create Payment Link
                </button>
              </div>
            </div>

            <div className="animate-enter-delay-1 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-sm font-medium">Captured Volume</span>
                  <div className="rounded-lg bg-orange-50 p-2 text-orange-600">
                    <Wallet className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-2 text-2xl font-bold">₹{totalVolume.toFixed(2)}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-sm font-medium">Paid Orders</span>
                  <div className="rounded-lg bg-emerald-50 p-2 text-emerald-600">
                    <CheckCircle2 className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-2 text-2xl font-bold">{paidOrders.length}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-sm font-medium">Pending</span>
                  <div className="rounded-lg bg-orange-50 p-2 text-orange-600">
                    <Clock className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-2 text-2xl font-bold">{pendingCount}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-sm font-medium">Success Rate</span>
                  <div className="rounded-lg bg-orange-50 p-2 text-orange-700">
                    <Building2 className="h-4 w-4" />
                  </div>
                </div>
                <p className="mt-2 text-2xl font-bold">{successRate}%</p>
              </div>
            </div>

            {/* 7-Day Collections Chart */}
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-sm font-semibold text-slate-900">Collections — Last 7 Days</h3>
              <div className="mt-4 grid h-36 grid-cols-7 items-end gap-3">
                {Array.from({ length: 7 }).map((_, idx) => {
                  const d = new Date();
                  d.setDate(d.getDate() - (6 - idx));
                  const dayStr = d.toISOString().slice(0, 10);
                  const dayVol = paidOrders
                    .filter((o) => o.createdAt.slice(0, 10) === dayStr)
                    .reduce((s, o) => s + o.amount, 0);
                  const maxVol = Math.max(
                    1,
                    ...Array.from({ length: 7 }).map((__, i2) => {
                      const d2 = new Date();
                      d2.setDate(d2.getDate() - (6 - i2));
                      const s2 = d2.toISOString().slice(0, 10);
                      return paidOrders
                        .filter((o) => o.createdAt.slice(0, 10) === s2)
                        .reduce((sum, o) => sum + o.amount, 0);
                    })
                  );
                  const heightPct = Math.max(6, Math.round((dayVol / maxVol) * 100));
                  return (
                    <div key={dayStr} className="flex flex-col items-center gap-1.5">
                      <div className="flex h-24 w-full items-end justify-center">
                        <div
                          title={`₹${dayVol.toFixed(0)}`}
                          style={{ height: `${heightPct}%` }}
                          className="w-full max-w-[36px] rounded-t-md bg-orange-500/85 transition-all hover:bg-orange-600"
                        />
                      </div>
                      <span className="text-[11px] text-slate-500">
                        {d.toLocaleDateString('en-IN', { weekday: 'short' })}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {(bizTab === 'overview' || bizTab === 'transactions') && (
          <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="text-lg font-semibold text-slate-900">Transactions</h3>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search Order ID / UTR..."
                    className="rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-800 focus:border-orange-600 focus:outline-none"
                  />
                </div>
                {(['ALL', 'PAID', 'PENDING', 'EXPIRED'] as const).map((st) => (
                  <button
                    key={st}
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                      statusFilter === st
                        ? 'bg-orange-600 text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {st}
                  </button>
                ))}
                <button
                  onClick={exportOrdersCsv}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                    <th className="pb-3">Order ID</th>
                    <th className="pb-3">Amount</th>
                    <th className="pb-3">Status</th>
                    <th className="pb-3">UTR</th>
                    <th className="pb-3">Checkout</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredOrders.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500">
                        No matching transactions.
                      </td>
                    </tr>
                  ) : (
                    filteredOrders.map((ord) => (
                      <tr key={ord.id}>
                        <td className="py-3 font-mono text-xs">{ord.orderId}</td>
                        <td className="py-3 font-semibold">₹{ord.amount.toFixed(2)}</td>
                        <td className="py-3">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              ord.status === 'PAID'
                                ? 'bg-emerald-100 text-emerald-700'
                                : ord.status === 'PENDING'
                                ? 'bg-orange-100 text-orange-700'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {ord.status}
                          </span>
                        </td>
                        <td className="py-3 font-mono text-xs text-slate-500">{ord.utr ?? '—'}</td>
                        <td className="py-3">
                          <a
                            href={`/pay/${ord.orderId}`}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs font-semibold text-orange-600 hover:underline"
                          >
                            Open →
                          </a>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {bizTab === 'payment-links' && (
          <div className="max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-slate-900">
              <QrCode className="h-5 w-5 text-orange-600" />
              Create Payment Link / QR
            </h2>
            <form onSubmit={handleGenerateQr} className="space-y-3">
              <input
                type="number"
                min="1"
                step="0.01"
                value={testAmount}
                onChange={(e) => setTestAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-orange-600 py-2.5 text-sm font-semibold text-white hover:bg-orange-700"
              >
                Generate Payment Link & QR
              </button>
            </form>
            {generatedQr && (
              <div className="mt-4 flex flex-col items-center rounded-lg border border-orange-200 bg-orange-50/50 p-4">
                <img
                  src={generatedQr.qrDataUrl}
                  alt="UPI QR"
                  className="h-44 w-44 rounded-lg border border-slate-200 bg-white p-1"
                />
                <p className="mt-2 font-mono text-xs font-semibold text-orange-700">
                  {generatedQr.orderId}
                </p>
                <a
                  href={`/pay/${generatedQr.orderId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 text-xs font-semibold text-orange-600 underline"
                >
                  Open Hosted Checkout →
                </a>
              </div>
            )}
          </div>
        )}

        {bizTab === 'developers' && myBiz && (
          <div className="max-w-2xl space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">API Keys & Webhooks</h2>
            <div className="space-y-3 text-sm">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-semibold uppercase text-slate-500">Public Key</p>
                <p className="mt-1 font-mono text-xs text-slate-900">{myBiz.publicKey}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-semibold uppercase text-slate-500">UPI ID</p>
                <p className="mt-1 font-mono text-xs text-slate-900">{myBiz.upiId}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-semibold uppercase text-slate-500">Webhook URL</p>
                <p className="mt-1 font-mono text-xs text-slate-900">
                  {myBiz.webhookUrl ?? 'Not configured'}
                </p>
              </div>
            </div>
          </div>
        )}

        {bizTab === 'docs' && (
          <div className="max-w-3xl space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-semibold text-slate-900">API Integration Docs</h2>
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500">
                1. Create Payment Order (Backend)
              </p>
              <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-900 p-4 font-mono text-xs text-slate-100">
{`POST /api/orders
Authorization: Bearer <your_secret_key>
Content-Type: application/json

{
  "amount": 499,
  "customerRef": "user_123"
}`}
              </pre>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase text-slate-500">
                2. Redirect Customer to Hosted Checkout
              </p>
              <p className="mt-1 text-sm text-slate-600">
                Redirect your user to <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">/pay/&lt;orderId&gt;</code>.
                BrozPe auto-verifies the payment and sends a signed <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">X-BrozPe-Signature</code> webhook.
              </p>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
