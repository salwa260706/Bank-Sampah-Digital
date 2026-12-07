(function () {
  'use strict';

  const $ = (selector, root) => (root || document).querySelector(selector);
  const $$ = (selector, root) => Array.from((root || document).querySelectorAll(selector));
  const ACTION = window.BankSampahAPI.actions;
  const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const money = value => 'Rp ' + Number(value || 0).toLocaleString('id-ID');
  const number = value => Number(value || 0).toLocaleString('id-ID', { maximumFractionDigits: 2 });
  const today = () => new Date().toISOString().slice(0, 10);
  function makeIdempotencyKey() {
    return window.crypto && typeof window.crypto.randomUUID === 'function'
      ? window.crypto.randomUUID()
      : 'bs-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 14);
  }
  function initializeUsers() {
    const search = $('#user-search');
    const body = $('#user-body');
    if (!search || !body) return;
    search.addEventListener('input', () => {
      const query = search.value.toLowerCase();
      const found = (state.data.users || []).filter(user => [user.name, user.phone, user.role, user.status].join(' ').toLowerCase().includes(query));
      body.innerHTML = found.map(user => '<tr><td>' + personCell(user.name, user.phone) + '</td><td>' + esc(user.role === 'petugas' ? 'Petugas' : user.role === 'nasabah' ? 'Nasabah' : 'Administrator') + '</td><td>' + esc((members().find(m => memberId(m) === user.memberId) || {}).name || (user.memberId || '—')) + '</td><td>' + statusBadge(user.status) + '</td><td><button class="action-link" data-action="edit-user" data-id="' + esc(user.id) + '">Ubah / reset PIN</button></td></tr>').join('') || '<tr><td colspan="5">' + empty('⌕', 'Akun tidak ditemukan.') + '</td></tr>';
    });
  }
  const state = {
    demo: new URLSearchParams(location.search).get('demo') === '1',
    role: '', user: null, token: '', route: location.hash.slice(1) || 'dashboard',
    data: {}, page: 1, pageSize: 8, query: '', period: '7months', loadSequence: 0, scanUsed: false, scanConfirmed: false,
    scanData: null, coordinates: null, demoData: null, busy: false, cacheStale: false, cacheRefreshError: '',
    authMode: 'login', registrationMethod: 'email',
    depositKey: '', withdrawalKey: '', photoFile: null, reviewTarget: null
  };
  const routes = {
    dashboard: ['Dashboard', '⌂', ['admin', 'staff']],
    setoran: ['Setoran', '＋', ['admin', 'staff']],
    penarikan: ['Penarikan', '↗', ['admin', 'staff', 'member']],
    transaksi: ['Transaksi', '⇄', ['admin', 'staff']],
    nasabah: ['Manajemen Nasabah', '♙', ['admin', 'staff']],
    'dashboard-nasabah': ['Ringkasan Saya', '⌂', ['member']],
    kategori: ['Kategori & Harga', '▤', ['admin']],
    laporan: ['Laporan', '▥', ['admin', 'staff']],
    akun: ['Akun Pengguna', '♙', ['admin']],
    crm: ['CRM & Notifikasi', '✉', ['admin']],
    pengaturan: ['Pengaturan', '⚙', ['admin']]
  };
  const demoInitial = {
    members: [
      { id: 'm-101', name: 'Siti Rahmawati', memberNo: 'BS-0012', phone: '0812-5550-1201', address: 'Jl. Melati No. 8, Sukamaju', balance: 285000, status: 'Aktif' },
      { id: 'm-102', name: 'Budi Santoso', memberNo: 'BS-0013', phone: '0813-3330-0912', address: 'Gg. Anggrek 2, Sukamaju', balance: 174500, status: 'Aktif' },
      { id: 'm-103', name: 'Dewi Lestari', memberNo: 'BS-0014', phone: '0857-1200-4311', address: 'Perum Hijau Blok C-4', balance: 392000, status: 'Aktif' },
      { id: 'm-104', name: 'Agus Setiawan', memberNo: 'BS-0015', phone: '0812-7050-2120', address: 'Jl. Kenanga No. 17', balance: 96500, status: 'Aktif' },
      { id: 'm-105', name: 'Rina Puspita', memberNo: 'BS-0016', phone: '0821-4401-8830', address: 'Jl. Mawar, RT 04/RW 02', balance: 221000, status: 'Aktif' }
    ],
    categories: [
      { id: 'c1', name: 'Plastik PET', unit: 'kg', pricePerUnit: 3500, effectiveFrom: '2026-01-01', active: true },
      { id: 'c2', name: 'Kardus', unit: 'kg', pricePerUnit: 1800, effectiveFrom: '2026-01-01', active: true },
      { id: 'c3', name: 'Kertas HVS', unit: 'kg', pricePerUnit: 2200, effectiveFrom: '2026-01-01', active: true },
      { id: 'c4', name: 'Logam', unit: 'kg', pricePerUnit: 7500, effectiveFrom: '2026-01-01', active: true },
      { id: 'c5', name: 'Botol Kaca', unit: 'kg', pricePerUnit: 900, effectiveFrom: '2026-01-01', active: true }
    ],
    transactions: [
      { id: 'TRX-260615-08', type: 'Setoran', date: today(), memberId: 'm-101', memberName: 'Siti Rahmawati', category: 'Plastik PET', weight: 8.5, amount: 29750, officer: 'Rudi Hartono', status: 'Disetujui' },
      { id: 'TRX-260615-07', type: 'Setoran', date: today(), memberId: 'm-102', memberName: 'Budi Santoso', category: 'Kardus', weight: 12, amount: 21600, officer: 'Rudi Hartono', status: 'Menunggu' },
      { id: 'TRX-260614-06', type: 'Penarikan', date: '2026-06-14', memberId: 'm-103', memberName: 'Dewi Lestari', category: '—', weight: 0, amount: 100000, officer: 'Nur Aini', status: 'Disetujui' },
      { id: 'TRX-260614-05', type: 'Setoran', date: '2026-06-14', memberId: 'm-104', memberName: 'Agus Setiawan', category: 'Logam', weight: 2.4, amount: 18000, officer: 'Nur Aini', status: 'Disetujui' },
      { id: 'TRX-260613-04', type: 'Setoran', date: '2026-06-13', memberId: 'm-105', memberName: 'Rina Puspita', category: 'Kertas HVS', weight: 6, amount: 13200, officer: 'Rudi Hartono', status: 'Disetujui' },
      { id: 'TRX-260612-03', type: 'Penarikan', date: '2026-06-12', memberId: 'm-101', memberName: 'Siti Rahmawati', category: '—', weight: 0, amount: 50000, officer: 'Nur Aini', status: 'Disetujui' },
      { id: 'TRX-260611-02', type: 'Setoran', date: '2026-06-11', memberId: 'm-102', memberName: 'Budi Santoso', category: 'Plastik PET', weight: 4.2, amount: 14700, officer: 'Rudi Hartono', status: 'Disetujui' },
      { id: 'TRX-260610-01', type: 'Setoran', date: '2026-06-10', memberId: 'm-103', memberName: 'Dewi Lestari', category: 'Kardus', weight: 10, amount: 18000, officer: 'Nur Aini', status: 'Ditolak' }
    ],
    users: [
      { id: 'usr-demo-admin', name: 'Ayu Pratama', phone: '0812-1111-0001', role: 'admin', status: 'Aktif', memberId: '' },
      { id: 'usr-demo-staff', name: 'Rudi Hartono', phone: '0812-1111-0002', role: 'petugas', status: 'Aktif', memberId: '' },
      { id: 'usr-demo-member', name: 'Siti Rahmawati', phone: '0812-5550-1201', role: 'nasabah', status: 'Aktif', memberId: 'm-101' }
    ],
    contacts: [
      { id: 'crm-01', name: 'Siti Rahmawati', phone: '0812-5550-1201', email: 'siti@example.id', segment: 'Nasabah', consentWA: true, consentEmail: true, optOut: false, tags: 'aktif', notes: '' },
      { id: 'crm-02', name: 'Budi Santoso', phone: '0813-3330-0912', email: '', segment: 'Nasabah', consentWA: false, consentEmail: false, optOut: true, tags: '', notes: 'Opt-out' }
    ],
    interactions: [],
    campaigns: [],
    notifications: [],
    notificationSettings: { waEnabled: false, emailEnabled: false, waCredentialConfigured: false }
  };

  function getDemoData() {
    if (!state.demoData) state.demoData = JSON.parse(JSON.stringify(demoInitial));
    return state.demoData;
  }
  function toast(message, error) {
    const region = $('#toast-region');
    const item = document.createElement('div');
    item.className = 'toast' + (error ? ' error' : '');
    item.textContent = message;
    region.appendChild(item);
    setTimeout(() => item.remove(), 4200);
  }
  function setBusy(button, busy, label) {
    if (!button) return;
    if (busy) {
      button.dataset.originalText = button.textContent;
      button.disabled = true;
      button.textContent = label || 'Memproses…';
    } else {
      button.disabled = false;
      if (button.dataset.originalText) button.textContent = button.dataset.originalText;
    }
  }
  function currentRole() { return state.role || 'member'; }
  function memberName(member) { return member && (member.name || member.nama) || 'Nasabah'; }
  function memberId(member) { return member && (member.id || member.memberId || member.idNasabah) || ''; }
  function categories() { return state.data.categories || []; }
  function members() { return state.data.members || []; }
  function dateRange(monthCount) {
    const end = new Date();
    const start = new Date(end.getFullYear(), end.getMonth() - monthCount + 1, 1);
    return { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
  }
  function categoryForId(id) { return categories().find(item => String(item.id) === String(id)); }
  function transactionType(tx) {
    const raw = String(tx.type || tx.jenis || '').toLowerCase();
    return raw === 'penarikan' ? 'Penarikan' : 'Setoran';
  }
  function transactionAmount(tx) { return Number(tx.value != null ? tx.value : tx.amount != null ? tx.amount : tx.nilai || tx.jumlah || 0); }
  function transactionCategory(tx) {
    if (tx.category || tx.kategori) return tx.category || tx.kategori;
    return (tx.details || []).map(detail => {
      const category = categoryForId(detail.categoryId);
      return category ? category.name : detail.categoryId;
    }).filter(Boolean).join(', ') || '—';
  }
  function transactionWeight(tx) {
    if (tx.weight != null) return Number(tx.weight);
    return (tx.details || []).reduce((sum, detail) => sum + Number(detail.weight || 0), 0);
  }
  function normalizeCategories(categoryRows, priceRows) {
    const prices = asArray(priceRows).filter(item => item.status !== 'Nonaktif');
    return asArray(categoryRows).map(category => {
      const current = prices.filter(price => String(price.categoryId) === String(category.id) && String(price.effectiveFrom || '').slice(0, 10) <= today())
        .sort((a, b) => String(b.effectiveFrom).localeCompare(String(a.effectiveFrom)))[0];
      return Object.assign({}, category, {
        status: category.active === false ? 'Nonaktif' : 'Aktif',
        pricePerUnit: current ? Number(current.pricePerUnit) : 0,
        effectiveFrom: current ? current.effectiveFrom : ''
      });
    });
  }

  async function api(action, data) {
    if (state.demo) return demoRequest(action, data || {});
    const result = await window.BankSampahAPI.request(action, data || {}, state.token);
    if (result && result.meta && result.meta.stale) {
      state.cacheStale = true;
      if (result.meta.refreshError) state.cacheRefreshError = result.meta.refreshError;
    }
    return result;
  }
  function responseData(result) { return result && result.data !== undefined ? result.data : result; }
  function asArray(value) {
    if (Array.isArray(value)) return value;
    if (value && Array.isArray(value.items)) return value.items;
    if (value && Array.isArray(value.rows)) return value.rows;
    if (value && Array.isArray(value.data)) return value.data;
    return [];
  }
  function demoRequest(action, data) {
    const demo = getDemoData();
    const ok = payload => Promise.resolve({ success: true, data: payload, meta: { demo: true } });
    const member = id => demo.members.find(item => item.id === id);
    const page = items => ({ items: items.slice(Number(data.offset || 0), Number(data.offset || 0) + Number(data.limit || 100)), page: { limit: Number(data.limit || 100), offset: Number(data.offset || 0), total: items.length, nextOffset: null } });
    const wireTransactions = () => demo.transactions.map(tx => {
      const cat = demo.categories.find(item => item.name === tx.category);
      return {
        id: tx.id, type: String(tx.type).toLowerCase() === 'setoran' ? 'setoran' : 'penarikan',
        memberId: tx.memberId, memberName: tx.memberName, date: tx.date, status: tx.status,
        value: tx.amount, weight: tx.weight,
        details: cat ? [{ categoryId: cat.id, weight: tx.weight, unitPrice: cat.pricePerUnit, value: tx.amount }] : [],
        location: tx.location || undefined
      };
    });
    switch (action) {
      case 'auth.login': {
        const role = data.role || 'admin';
        return ok({ token: 'demo-session', user: { id: 'demo-' + role, name: role === 'member' ? 'Siti Rahmawati' : role === 'staff' ? 'Rudi Hartono' : 'Ayu Pratama', role: role === 'staff' ? 'petugas' : role === 'member' ? 'nasabah' : 'admin', memberId: role === 'member' ? 'm-101' : '' } });
      }
      case 'auth.me': return ok({ id: state.user.id, name: state.user.name, phone: '', role: state.role === 'staff' ? 'petugas' : state.role === 'member' ? 'nasabah' : 'admin', memberId: state.user.memberId || '' });
      case 'auth.logout': return ok({});
      case 'dashboard.summary': {
        const txs = wireTransactions().filter(tx => !data.from || tx.date >= data.from).filter(tx => !data.to || tx.date <= data.to);
        const approved = txs.filter(tx => tx.status === 'Disetujui');
        const deposits = approved.filter(tx => tx.type === 'setoran');
        const withdrawals = approved.filter(tx => tx.type === 'penarikan');
        return ok({
          balance: state.role === 'member' ? (member(state.user.memberId) || {}).balance : demo.members.reduce((sum, item) => sum + item.balance, 0),
          depositValue: deposits.reduce((s, tx) => s + tx.value, 0),
          depositWeight: deposits.reduce((s, tx) => s + tx.weight, 0),
          withdrawalValue: withdrawals.reduce((s, tx) => s + tx.value, 0),
          withdrawalCount: withdrawals.length,
          categoryWeight: demo.categories.map(cat => ({ categoryId: cat.id, weight: deposits.filter(tx => tx.details[0] && tx.details[0].categoryId === cat.id).reduce((s, tx) => s + tx.weight, 0) })),
          recent: txs.slice(0, 10)
        });
      }
      case 'reports.summary': {
        const txs = wireTransactions().filter(tx => !data.from || tx.date >= data.from).filter(tx => !data.to || tx.date <= data.to);
        const approvedDeposits = txs.filter(tx => tx.type === 'setoran' && tx.status === 'Disetujui');
        const approvedWithdrawals = txs.filter(tx => tx.type === 'penarikan' && tx.status === 'Disetujui');
        const byMonth = {};
        approvedDeposits.forEach(tx => {
          const month = String(tx.date).slice(0, 7);
          if (!byMonth[month]) byMonth[month] = { month: month, value: 0, weight: 0 };
          byMonth[month].value += tx.value;
          byMonth[month].weight += tx.weight;
        });
        return ok({
          depositValue: approvedDeposits.reduce((sum, tx) => sum + tx.value, 0),
          depositWeight: approvedDeposits.reduce((sum, tx) => sum + tx.weight, 0),
          withdrawalValue: approvedWithdrawals.reduce((sum, tx) => sum + tx.value, 0),
          categoryWeight: demo.categories.map(cat => ({ categoryId: cat.id, weight: approvedDeposits.filter(tx => tx.details[0] && tx.details[0].categoryId === cat.id).reduce((sum, tx) => sum + tx.weight, 0) })),
          monthlyTrend: Object.keys(byMonth).sort().map(month => byMonth[month])
        });
      }
      case 'categories.list': return ok(demo.categories.filter(item => data.includeInactive || item.active));
      case 'prices.list': return ok(page(demo.categories.map(item => ({ id: 'price-' + item.id, categoryId: item.id, pricePerUnit: item.pricePerUnit, effectiveFrom: item.effectiveFrom, status: item.active ? 'Aktif' : 'Nonaktif' }))));
      case 'members.list': return ok(page(demo.members.filter(item => state.role !== 'member' || item.id === state.user.memberId).map(item => {
        const publicItem = { id: item.id, name: item.name, phone: item.phone, memberNo: item.memberNo, status: item.status, joinedAt: item.joinedAt || today() };
        if (state.role === 'admin') publicItem.address = item.address;
        return publicItem;
      })));
      case 'members.get': {
        const selected = member(data.memberId || (state.role === 'member' ? state.user.memberId : ''));
        if (!selected) return Promise.reject(new Error('Nasabah tidak ditemukan.'));
        const result = { id: selected.id, name: selected.name, phone: selected.phone, memberNo: selected.memberNo, status: selected.status, balance: selected.balance };
        if (state.role === 'admin' || state.role === 'member' || data.includeAddress) result.address = selected.address;
        result.email = selected.email || '';
        return ok(result);
      }
      case 'transactions.list': case 'reports.transactions': {
        let txs = wireTransactions();
        if (state.role === 'member') txs = txs.filter(tx => tx.memberId === state.user.memberId);
        if (data.memberId) txs = txs.filter(tx => tx.memberId === data.memberId);
        if (data.status) txs = txs.filter(tx => tx.status.toLowerCase() === data.status.toLowerCase());
        return ok(page(txs));
      }
      case 'deposits.create': {
        const selected = member(data.memberId);
        const details = data.details || [];
        const amount = details.reduce((total, item) => total + Number(item.weight) * Number((demo.categories.find(c => c.id === item.categoryId) || {}).pricePerUnit || 0), 0);
        if (!selected) return Promise.reject(new Error('Nasabah tidak ditemukan.'));
        const id = 'DEP-DEMO-' + Date.now();
        demo.transactions.unshift({ id, type: 'Setoran', date: today(), memberId: selected.id, memberName: selected.name, category: details.map(x => (demo.categories.find(c => c.id === x.categoryId) || {}).name).join(', '), weight: details.reduce((s, x) => s + Number(x.weight), 0), amount, officer: state.user.name, status: 'Menunggu', location: data.location });
        return ok({ id, status: 'Menunggu', totalValue: amount, totalWeight: details.reduce((s, x) => s + Number(x.weight), 0), detailCount: details.length });
      }
      case 'deposits.review': case 'withdrawals.review': {
        const id = data.depositId || data.withdrawalId;
        const tx = demo.transactions.find(item => item.id === id);
        if (!tx || tx.status !== 'Menunggu') return Promise.reject(new Error('Transaksi tidak ditemukan atau sudah ditinjau.'));
        tx.status = data.decision === 'approve' ? 'Disetujui' : 'Ditolak';
        if (tx.status === 'Disetujui') {
          const selected = member(tx.memberId);
          if (selected) selected.balance += tx.type === 'Setoran' ? Number(tx.amount) : -Number(tx.amount);
        }
        return ok({ id, status: tx.status });
      }
      case 'withdrawals.create': {
        const selected = member(data.memberId || (state.user && state.user.memberId) || 'm-101');
        if (!selected || Number(data.amount) > selected.balance) return Promise.reject(new Error('Saldo tidak mencukupi.'));
        const id = 'WDR-DEMO-' + Date.now();
        demo.transactions.unshift({ id, type: 'Penarikan', date: today(), memberId: selected.id, memberName: selected.name, category: '—', weight: 0, amount: Number(data.amount), officer: state.user.name, status: 'Menunggu' });
        return ok({ id, status: 'Menunggu', amount: Number(data.amount), balanceAvailable: selected.balance });
      }
      case 'members.create': {
        const newMember = { ...data, id: 'm-' + Date.now(), balance: 0, status: 'Aktif' };
        demo.members.push(newMember); return ok(newMember);
      }
      case 'members.update': {
        const old = member(data.memberId);
        if (old) Object.assign(old, data);
        return ok(old || data);
      }
      case 'users.list': return ok(page(demo.users));
      case 'users.create': {
        const user = { id: 'u-' + Date.now(), name: data.name, phone: data.phone, role: data.role, status: 'Aktif', memberId: data.memberId || '' };
        demo.users.push(user); return ok(user);
      }
      case 'users.update': {
        const user = demo.users.find(item => item.id === data.userId);
        if (user) ['name', 'phone', 'role', 'status', 'memberId'].forEach(key => {
          if (data[key] !== undefined) user[key] = data[key];
        });
        return ok(user || { id: data.userId, name: data.name, phone: data.phone, role: data.role, status: data.status, memberId: data.memberId });
      }
      case 'categories.create': {
        const category = { id: 'c-' + Date.now(), name: data.name, unit: data.unit || 'kg', active: true };
        demo.categories.push(category); return ok(category);
      }
      case 'categories.update': {
        const category = demo.categories.find(item => item.id === data.categoryId);
        if (category) Object.assign(category, { name: data.name, unit: data.unit, active: data.active });
        return ok(category || data);
      }
      case 'prices.create': {
        const category = demo.categories.find(item => item.id === data.categoryId);
        if (category) { category.pricePerUnit = Number(data.pricePerUnit); category.effectiveFrom = data.effectiveFrom; }
        return ok({ id: 'p-' + Date.now(), ...data, status: 'Aktif' });
      }
      case 'scan.classify': return data.consentExternalProcessing ? ok({ scanId: 'SCN-DEMO-' + Date.now(), suggestedCategoryId: demo.categories[0].id, confidence: 0.86, requiresStaffConfirmation: true }) : Promise.reject(new Error('Persetujuan AI eksternal wajib.'));
      case 'scan.confirm': return ok({ scanId: data.scanId, confirmedCategoryId: data.categoryId, status: 'Dikonfirmasi' });
      case 'notifications.settings': {
        if (data.waEnabled !== undefined || data.emailEnabled !== undefined) Object.assign(demo.notificationSettings, data);
        return ok(demo.notificationSettings);
      }
      case 'notifications.telemetry': {
        const queue = { queued: 0, processing: 0, sent: 0, failed: 0, cancelled: 0 };
        demo.notifications.forEach(item => {
          const status = String(item.status || '').toLowerCase();
          if (status === 'antri') queue.queued++;
          else if (status === 'diproses') queue.processing++;
          else if (status === 'terkirim') queue.sent++;
          else if (status === 'gagal') queue.failed++;
          else if (status === 'batal') queue.cancelled++;
        });
        return ok({ queue: queue, enqueueFailures: 0, lastEnqueueFailureAt: '', lastEnqueueFailureEvent: '' });
      }
      case 'crm.contacts.list': return ok(page(demo.contacts));
      case 'crm.contacts.create': {
        const contact = { id: 'crm-' + Date.now(), ...data };
        demo.contacts.push(contact); return ok(contact);
      }
      case 'crm.contacts.update': {
        const contact = demo.contacts.find(item => item.id === data.contactId);
        if (contact) Object.assign(contact, data);
        return ok(contact || data);
      }
      case 'crm.interactions.list': return ok(page(demo.interactions.filter(item => !data.contactId || item.contactId === data.contactId)));
      case 'crm.interactions.create': {
        const interaction = { id: 'INT-' + Date.now(), contactId: data.contactId, channel: data.channel, direction: data.direction, summary: data.summary, refId: data.refId || '', actorUserId: state.user.id, createdAt: new Date().toISOString() };
        demo.interactions.unshift(interaction);
        return ok({ id: interaction.id, createdAt: interaction.createdAt });
      }
      case 'crm.campaigns.list': return ok(page(demo.campaigns));
      case 'crm.campaign.queue': {
        if (!data.confirmConsent) return Promise.reject(new Error('Konfirmasi persetujuan wajib.'));
        const eligible = demo.contacts.filter(item => (data.contactIds || []).includes(item.id) && !item.optOut && (data.channel === 'WA' ? item.consentWA && item.phone : item.consentEmail && item.email));
        if (!eligible.length) return Promise.reject(new Error('Tidak ada kontak yang memenuhi persetujuan kanal.'));
        const campaign = { id: 'BLW-' + Date.now(), name: data.name || 'Kampanye', channel: data.channel, queuedCount: eligible.length, status: 'Antri', createdAt: new Date().toISOString() };
        demo.campaigns.unshift(campaign);
        eligible.forEach(item => demo.notifications.unshift({ id: 'NTF-' + Date.now() + Math.random(), name: item.name, recipient: data.channel === 'WA' ? item.phone : item.email, channel: data.channel, event: 'CAMPAIGN', status: 'Antri', createdAt: new Date().toISOString() }));
        return ok({ campaignId: campaign.id, queued: eligible.length, skipped: (data.contactIds || []).length - eligible.length });
      }
      case 'notifications.list': return ok(page(demo.notifications));
      default: return Promise.reject(new Error('Endpoint "' + action + '" belum tersedia pada mode demo.'));
    }
  }

  function navItems() {
    return Object.entries(routes).filter(entry => entry[1][2].includes(currentRole()));
  }
  function appShell(content) {
    const roleLabel = { admin: 'Administrator', staff: 'Petugas', member: 'Nasabah' }[currentRole()];
    const nav = navItems().map(([path, item]) => '<a class="nav-link ' + (state.route === path ? 'active' : '') + '" href="#' + path + '"><span class="nav-icon">' + item[1] + '</span>' + item[0] + '</a>').join('');
    const user = state.user || { name: 'Pengguna', role: state.role };
    return '<div class="app-shell">' +
      '<aside id="sidebar" class="sidebar"><div class="brand"><span class="brand-logo">♻</span><span><b>Bank Sampah</b><small>Digital • Kelola Bersama</small></span></div>' +
      '<div class="nav-label">Menu utama</div><nav class="nav-list">' + nav + '</nav>' +
      '<div class="sidebar-bottom"><span class="role-pill">' + esc(roleLabel) + '</span><p>Lingkungan bersih,<br>tabungan tumbuh.</p></div></aside>' +
      '<button class="overlay" id="drawer-overlay" aria-label="Tutup menu"></button>' +
      '<div class="main-wrap"><header class="topbar"><div class="topbar-left"><button class="icon-button menu-toggle" id="menu-toggle" aria-label="Buka menu">☰</button><span class="topbar-title">' + esc(routes[state.route] ? routes[state.route][0] : 'Bank Sampah Digital') + '</span></div>' +
      '<div class="topbar-right"><label class="global-search"><span class="search-mark">⌕</span><input id="global-search" type="search" placeholder="Cari transaksi atau nasabah…" aria-label="Cari"></label>' +
      '<button class="icon-button" title="Koneksi server" aria-label="Status koneksi">⌁</button><span class="avatar">' + esc((user.name || 'P').slice(0, 1).toUpperCase()) + '</span><span class="profile-meta"><b>' + esc(user.name) + '</b><small>' + esc(roleLabel) + '</small></span>' +
      '<button id="logout" class="icon-button" title="Keluar" aria-label="Keluar">⇥</button></div></header>' +
      '<main class="content">' + (state.demo ? '<div class="demo-banner"><b>MODE DEMO</b> — Data fiktif dan perubahan hanya tersimpan sementara di browser. Ini bukan autentikasi produksi.</div>' : '') +
      (state.cacheStale ? '<div class="offline-banner">Menampilkan salinan data cache sementara.' + (state.cacheRefreshError ? ' Penyegaran gagal: ' + esc(state.cacheRefreshError) : ' Data baru sedang dimuat.') + '</div>' : '') +
      (!navigator.onLine ? '<div class="offline-banner" id="network-banner">Anda sedang offline. Aplikasi hanya menampilkan shell; perubahan tidak dapat disimpan.</div>' : '') + content + '<div id="modal-root"></div></main></div></div>';
  }
  function pageHeading(title, subtitle, actions) {
    return '<div class="page-heading"><div><h1>' + title + '</h1><p>' + subtitle + '</p></div><div class="heading-actions">' + (actions || '') + '</div></div>';
  }
  function empty(icon, text) { return '<div class="empty"><span class="empty-icon">' + icon + '</span>' + text + '</div>'; }
  function statusBadge(status) {
    const normalized = String(status || '').toLowerCase().replace(/\s/g, '');
    let cls = '';
    if (/disetujui|approved|aktif/.test(normalized)) cls = 'approved';
    else if (/menunggu|pending|diajukan/.test(normalized)) cls = 'pending';
    else if (/ditolak|dibatalkan|rejected/.test(normalized)) cls = 'rejected';
    else if (/proses/.test(normalized)) cls = 'processing';
    return '<span class="status ' + cls + '">' + esc(status || '—') + '</span>';
  }
  function personCell(name, detail) {
    const initials = String(name || 'N').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();
    return '<span class="person"><span class="person-icon">' + esc(initials) + '</span><span><b>' + esc(name || '—') + '</b>' + (detail ? '<small>' + esc(detail) + '</small>' : '') + '</span></span>';
  }
  function transactionRows(items) {
    return items.map(tx => {
      const type = transactionType(tx);
      const pending = String(tx.status || '').toLowerCase() === 'menunggu';
      const reviewAction = type === 'Setoran' ? 'review-deposit' : 'review-withdrawal';
      const actions = (pending && ['admin', 'staff'].includes(currentRole())
        ? '<button class="action-link" data-action="' + reviewAction + '" data-id="' + esc(tx.id || '') + '">Tinjau</button> '
        : '') + '<button class="action-link" data-action="transaction-detail" data-id="' + esc(tx.id || '') + '">Detail</button>';
      return '<tr><td>' + esc(String(tx.date || tx.tanggal || '—').replace('T', ' ').slice(0, 16)) + '</td><td>' + personCell(tx.memberName || tx.namaNasabah || tx.name, tx.memberNo || tx.nomorAnggota || '') + '</td><td>' + type + '</td><td>' + esc(transactionCategory(tx)) + '</td><td>' + (transactionWeight(tx) ? number(transactionWeight(tx)) + ' kg' : '—') + '</td><td><b>' + money(transactionAmount(tx)) + '</b></td><td>' + statusBadge(tx.status || tx.statusTransaksi) + '</td><td>' + actions + '</td></tr>';
    }).join('');
  }
  function transactionsTable(items, options) {
    const config = options || {};
    const safeItems = items || [];
    return '<section class="card table-card ' + (config.className || '') + '"><div class="table-toolbar"><div><h2>' + (config.title || 'Aktivitas Transaksi') + '</h2>' + (config.subtitle ? '<p class="muted" style="margin:5px 0 0;font-size:11px">' + config.subtitle + '</p>' : '') + '</div>' +
      '<div class="toolbar-controls">' + (config.filters ? '<input class="input compact" id="table-search" placeholder="Cari nasabah / ID…" type="search"><input class="input compact" id="table-from" type="date" aria-label="Dari tanggal"><input class="input compact" id="table-to" type="date" aria-label="Sampai tanggal"><select id="status-filter" class="select compact"><option value="">Semua status</option><option>Disetujui</option><option>Menunggu</option><option>Ditolak</option></select><select id="type-filter" class="select compact"><option value="">Semua jenis</option><option>Setoran</option><option>Penarikan</option></select><select id="category-filter" class="select compact"><option value="">Semua kategori</option>' + categories().map(c => '<option value="' + esc(c.name || c.nama) + '">' + esc(c.name || c.nama) + '</option>').join('') + '</select>' : '') +
      (config.export ? '<button class="btn secondary small" data-action="export-csv">↓ CSV</button><button class="btn secondary small" data-action="print">Cetak PDF</button>' : '') + '</div></div>' +
      '<div class="table-wrap"><table><thead><tr><th>Tanggal</th><th>Nasabah</th><th>Jenis</th><th>Kategori / Rincian</th><th>Berat</th><th>Nilai</th><th>Status</th><th></th></tr></thead><tbody id="transaction-body">' + (safeItems.length ? transactionRows(safeItems) : '<tr><td colspan="8">' + empty('↔', 'Belum ada transaksi yang dapat ditampilkan.') + '</td></tr>') + '</tbody></table></div>' +
      (config.pagination ? '<div class="table-footer"><span id="table-count">' + safeItems.length + ' transaksi</span><div id="pagination" class="pagination"></div></div>' : '') + '</section>';
  }
  function metric(label, value, note, icon, tint, accent) {
    return '<article class="card metric" style="--tint:' + tint + ';--accent:' + accent + '"><div class="metric-head">' + label + '<span class="metric-icon">' + icon + '</span></div><div class="metric-value">' + value + '</div><div class="metric-note">' + note + '</div></article>';
  }
  function dashboardPage(summary) {
    const data = summary || {};
    const latest = asArray(data.recent || data.transactions || data.recentTransactions);
    const cats = asArray(data.categoryWeight || data.categories || data.categoryBreakdown).map(item => {
      const category = categoryForId(item.categoryId);
      return Object.assign({}, item, { name: item.name || (category && category.name) || item.categoryId, unit: 'kg' });
    });
    const trend = asArray(data.monthlyTrend || data.trends);
    const values = trend.map(x => typeof x === 'number' ? x : Number(x.weight || x.value || x.total || 0));
    const max = Math.max.apply(null, values.concat([1]));
    const labels = trend.map((item, index) => typeof item === 'object'
      ? item.label || (item.month ? new Date(item.month + '-01').toLocaleDateString('id-ID', { month: 'short' }) : '—')
      : String(index + 1));
    const bars = values.length
      ? values.map((value, i) => '<div class="bar-item"><span class="bar-value">' + Math.round(value) + '</span><div class="bar" style="height:' + Math.max(8, value / max * 128) + 'px"></div><span class="bar-label">' + esc(labels[i] || '—') + '</span></div>').join('')
      : '<p class="muted chart-empty">Belum ada data setoran pada periode ini.</p>';
    const palette = ['#0f766e', '#91c7ac', '#d4a017', '#cbd5d1'];
    const topCategories = cats.filter(item => Number(item.weight || item.value || item.total || item.percentage || item.share || 0) > 0).slice(0, 4);
    const categoryValues = topCategories.map(item => Number(item.percentage != null ? item.percentage : item.share != null ? item.share : item.value || item.weight || item.total || 0));
    const categorySum = categoryValues.reduce((sum, value) => sum + value, 0);
    const categoryPercentages = categoryValues.map(value => categorySum ? value / categorySum * 100 : 0);
    let chartOffset = 0;
    const chartSlices = (topCategories.length ? categoryPercentages : [100]).map((value, i) => {
      const start = chartOffset; chartOffset += value;
      return (topCategories.length ? palette[i] : '#e5e7eb') + ' ' + start + '% ' + chartOffset + '%';
    }).join(',');
    const legend = topCategories.length ? topCategories.map((item, i) => {
      const value = item.percentage != null ? number(item.percentage) + '%' : item.share != null ? number(item.share) + '%' : number(categoryValues[i]) + ' ' + (item.unit || 'kg');
      return '<div class="legend-row"><span class="legend-dot" style="--dot:' + palette[i] + '"></span>' + esc(item.name || item.kategori || item.category || 'Kategori') + '<b style="margin-left:auto">' + esc(value) + '</b></div>';
    }).join('') : '<p class="muted chart-empty">Belum ada rincian kategori yang disetujui.</p>';
    const base = [
      metric('Saldo tabungan nasabah', money(data.balance || data.totalBalance), 'Total saldo dari transaksi disetujui', '◉', '#e1f1e8', '#1b4332'),
      metric('Nilai setoran periode', money(data.depositValue || data.depositAmount), 'Akumulasi setoran disetujui', '↙', '#e2f2ef', '#0f766e'),
      metric('Berat sampah terkumpul', number(data.depositWeight || data.weight || data.totalWeight) + ' kg', 'Total berat disetujui pada periode', '♻', '#fdf2d1', '#a77b08'),
      metric('Penarikan disetujui', number(data.withdrawalCount || data.withdrawals) + ' transaksi', 'Nilai ' + money(data.withdrawalValue || 0), '↗', '#e9eef8', '#4b65a3')
    ].join('');
    return pageHeading('Ringkasan Operasional', 'Pantau aktivitas dan dampak bank sampah Anda.', '<a href="#setoran" class="btn">＋ Catat Setoran</a><a href="#laporan" class="btn secondary">Lihat Laporan</a>') +
      '<div class="metrics">' + base + '</div><div class="grid-two"><section class="card card-pad"><div class="section-title"><div><h2>Tren Setoran</h2><p>Berat setoran per bulan (kg)</p></div><select class="select compact" id="period-select"><option ' + (state.period === '7months' ? 'selected' : '') + '>7 bulan terakhir</option><option ' + (state.period === '12months' ? 'selected' : '') + '>12 bulan terakhir</option></select></div><div class="bar-chart">' + bars + '</div></section>' +
      '<section class="card card-pad"><div class="section-title"><div><h2>Kategori Sampah</h2><p>Komposisi setoran berdasarkan berat</p></div></div><div class="donut-wrap"><div class="donut" style="background:conic-gradient(' + chartSlices + ')"><span class="donut-total">' + number(data.depositWeight || data.weight || data.totalWeight) + '<small>kg terkumpul</small></span></div><div class="legend">' + legend + '</div></div></section></div>' +
      transactionsTable(latest, { title: 'Transaksi Terbaru', subtitle: 'Aktivitas terkini bank sampah', export: true });
  }
  function loginPage(error) {
    const demoControl = state.demo ? '<div class="notice" style="margin:15px 0">Mode demo aktif. Pilih peran untuk masuk dengan data fiktif. Jangan gunakan data asli.</div><div class="field"><label for="demo-role">Masuk sebagai</label><select class="select" name="role" id="demo-role"><option value="admin">Administrator</option><option value="staff">Petugas</option><option value="member">Nasabah</option></select></div>' :
      '<div class="field"><label for="login-id">Nomor telepon / nomor anggota</label><input class="input" id="login-id" name="identifier" autocomplete="username" required placeholder="Masukkan telepon atau nomor anggota"></div><div class="field"><label for="login-pin">PIN</label><input class="input" id="login-pin" name="pin" type="password" inputmode="numeric" autocomplete="current-password" required placeholder="Masukkan PIN"></div>';
    const configAlert = !state.demo && !window.BankSampahAPI.isConfigured() ? '<div class="notice warning">Koneksi backend belum disetel. Aplikasi tidak menyediakan akun demo atau akses produksi tanpa server. Konfigurasikan GAS_URL sebelum login.</div>' : '';
    const registering = state.authMode === 'register' && !state.demo;
    const authSwitcher = !state.demo ? '<div class="auth-switch" role="group" aria-label="Pilih masuk atau daftar"><button type="button" data-auth-mode="login" aria-pressed="' + (!registering) + '" class="' + (!registering ? 'active' : '') + '">Masuk</button><button type="button" data-auth-mode="register" aria-pressed="' + registering + '" class="' + (registering ? 'active' : '') + '">Daftar</button></div>' : '';
    const registrationMethod = '<div class="field"><span class="field-label">Daftar menggunakan</span><div class="auth-method" role="group" aria-label="Pilih email atau nomor telepon"><button type="button" data-registration-method="email" aria-pressed="' + (state.registrationMethod === 'email') + '" class="' + (state.registrationMethod === 'email' ? 'active' : '') + '">Email</button><button type="button" data-registration-method="phone" aria-pressed="' + (state.registrationMethod === 'phone') + '" class="' + (state.registrationMethod === 'phone' ? 'active' : '') + '">Nomor telepon</button></div></div>';
    const registrationFields = '<div class="field"><label for="register-name">Nama lengkap</label><input class="input" id="register-name" name="name" autocomplete="name" maxlength="120" required placeholder="Masukkan nama lengkap"></div>' +
      registrationMethod +
      '<div class="field"><label for="register-identifier">' + (state.registrationMethod === 'email' ? 'Alamat email' : 'Nomor telepon') + '</label><input class="input" id="register-identifier" name="identifier" type="' + (state.registrationMethod === 'email' ? 'email' : 'tel') + '" autocomplete="' + (state.registrationMethod === 'email' ? 'email' : 'tel') + '" maxlength="' + (state.registrationMethod === 'email' ? '254' : '20') + '" required placeholder="' + (state.registrationMethod === 'email' ? 'nama@email.com' : 'Contoh: 081234567890') + '"></div>' +
      '<div class="field"><label for="register-pin">Buat PIN (6–12 angka)</label><input class="input" id="register-pin" name="pin" type="password" inputmode="numeric" pattern="[0-9]{6,12}" minlength="6" maxlength="12" autocomplete="new-password" required placeholder="Buat PIN Anda"></div>' +
      '<div class="field"><label for="register-pin-confirm">Ulangi PIN</label><input class="input" id="register-pin-confirm" name="pinConfirm" type="password" inputmode="numeric" pattern="[0-9]{6,12}" minlength="6" maxlength="12" autocomplete="new-password" required placeholder="Masukkan kembali PIN"></div>' +
      '<div class="notice">Akun langsung aktif setelah didaftarkan. Email atau nomor telepon belum diverifikasi.</div>';
    const loginFields = state.demo ? demoControl :
      '<div class="field"><label for="login-id">Email, nomor telepon, atau nomor anggota</label><input class="input" id="login-id" name="identifier" autocomplete="username" required placeholder="Masukkan email / telepon / nomor anggota"></div><div class="field"><label for="login-pin">PIN</label><input class="input" id="login-pin" name="pin" type="password" inputmode="numeric" autocomplete="current-password" required placeholder="Masukkan PIN"></div>';
    return '<div class="login-screen"><section class="login-visual"><div class="login-visual-inner"><div class="login-illustration">♻</div><h1>Lingkungan bersih,<br>tabungan tumbuh.</h1><p>Kelola setoran sampah, pantau saldo, dan jadikan langkah kecil berdampak besar bagi lingkungan.</p></div></section><section class="login-panel"><form id="login-form" class="login-form"><div class="brand"><span class="brand-logo">♻</span><span><b>Bank Sampah Digital</b><small>Platform pengelolaan komunitas</small></span></div><h2>' + (registering ? 'Buat akun nasabah' : 'Selamat datang') + '</h2><p>' + (registering ? 'Daftar untuk mulai menggunakan layanan bank sampah komunitas Anda.' : 'Masuk untuk mengakses layanan bank sampah komunitas Anda.') + '</p>' + authSwitcher + configAlert + (error ? '<div class="notice error">' + esc(error) + '</div>' : '') + (registering ? registrationFields : loginFields) + '<div id="login-error" aria-live="polite"></div><button class="btn" type="submit" ' + (!state.demo && !window.BankSampahAPI.isConfigured() ? 'disabled' : '') + '>' + (registering ? 'Daftar dan masuk' : 'Masuk ke aplikasi') + ' <span>→</span></button>' + (!registering && !state.demo ? '<p class="muted auth-help">Akses dan peran diverifikasi oleh server. Jika lupa akses, hubungi pengelola.</p>' : '') + '</form></section></div>';
  }
  function setoranPage() {
    const memberOptions = members().map(item => '<option value="' + esc(memberId(item)) + '">' + esc(memberName(item)) + ' — ' + esc(item.memberNo || item.nomorAnggota || '') + '</option>').join('');
    const categoryOptions = categories().filter(x => String(x.status || 'Aktif').toLowerCase() !== 'nonaktif').map(item => '<option value="' + esc(item.id || item.categoryId) + '" data-price="' + Number(item.pricePerUnit || item.price || item.harga || 0) + '">' + esc(item.name || item.nama) + ' (' + money(item.pricePerUnit || item.price || item.harga) + '/' + esc(item.unit || 'kg') + ')</option>').join('');
    const addressAccess = currentRole() === 'staff'
      ? '<div class="field full"><label for="address-access-reason">Alasan akses alamat domisili (petugas)</label><input class="input" id="address-access-reason" maxlength="300" placeholder="Contoh: verifikasi alamat lokasi setoran"><button class="btn secondary small mt-8" type="button" data-action="load-member-address">Tampilkan alamat dengan audit</button></div>'
      : '';
    return pageHeading('Catat Setoran', 'Catat beberapa jenis sampah dalam satu transaksi.', '') +
      '<form id="deposit-form" class="form-layout"><section class="card form-card">' +
      '<div class="form-section"><div class="section-title"><div><h2>Data Nasabah</h2><p>Pilih nasabah dan periksa informasi anggota.</p></div></div><div class="form-grid"><div class="field full"><label for="deposit-member">Nasabah *</label><select class="select" id="deposit-member" name="memberId" required><option value="">Pilih nasabah</option>' + memberOptions + '</select></div><div class="field full"><label for="member-address-view">Alamat domisili nasabah</label><textarea class="textarea" id="member-address-view" readonly placeholder="Alamat domisili tidak dimuat otomatis"></textarea><small>Alamat domisili dan lokasi setoran adalah data berbeda.</small></div>' + addressAccess + '</div></div>' +
      '<div class="form-section"><div class="section-title"><div><h2>Rincian Sampah</h2><p>Harga per kg mengikuti harga aktif saat transaksi.</p></div><button class="btn secondary small" type="button" data-action="add-item">＋ Tambah jenis</button></div>' +
      '<div class="items-head"><span>Kategori</span><span>Berat (kg)</span><span>Estimasi</span><span></span></div><div id="deposit-items"><div class="item-row"><select class="select item-category" required><option value="">Pilih</option>' + categoryOptions + '</select><input class="input item-weight" type="number" step="0.01" min="0.01" placeholder="0,00" required><span class="item-total">Rp 0</span><button class="remove-item" type="button" data-action="remove-item" aria-label="Hapus baris">×</button></div></div>' +
      '<div class="scan-box mt-16"><div class="section-title"><div><h3>Scan Sampah (opsional)</h3><p>AI hanya memberi saran kategori. Foto dikirim keluar perangkat hanya setelah persetujuan eksplisit dan tombol scan.</p></div></div><input class="file-input" id="scan-file" type="file" accept="image/jpeg,image/png,image/webp" capture="environment"><img class="scan-preview" id="scan-preview" alt="Pratinjau foto sampah"><div class="inline-actions"><button class="btn secondary small" type="button" data-action="choose-photo">▧ Ambil / pilih foto</button><button class="btn secondary small" type="button" data-action="classify-photo" id="classify-button" disabled>✦ Minta saran AI</button></div><label class="setting-row" style="justify-content:flex-start"><input type="checkbox" id="ai-consent"><span><b>Saya setuju foto dikirim ke layanan AI eksternal</b><small>Persetujuan ini opsional, terpisah dari pemilihan foto, dan dapat dibatalkan kapan saja.</small></span></label><div id="scan-result" class="scan-result">Tanpa persetujuan atau jika AI gagal, pilih kategori secara manual. AI tidak menetapkan berat, harga, atau saldo.</div><div class="inline-actions"><button class="btn small" type="button" data-action="confirm-scan" id="confirm-scan-button" disabled>Konfirmasi kategori terpilih</button><button class="btn ghost small" type="button" data-action="ignore-scan" id="ignore-scan-button" hidden>Abaikan saran & pilih manual</button></div></div></div>' +
      '<div class="form-section"><div class="section-title"><div><h2>Lokasi Setoran</h2><p>Disimpan terpisah dari alamat domisili nasabah.</p></div></div><div class="form-grid"><div class="field"><label for="location-type">Jenis lokasi *</label><select class="select" id="location-type" required><option value="bank_sampah">Bank sampah</option><option value="alamat_nasabah">Alamat nasabah</option><option value="lainnya">Lokasi lain</option></select></div><div class="field"><label for="location-name">Nama / patokan lokasi</label><input class="input" id="location-name" placeholder="Contoh: Titik kumpul RW 03"></div><div class="field full"><label for="deposit-address">Alamat lokasi setoran *</label><textarea class="textarea" id="deposit-address" required placeholder="Masukkan alamat aktual lokasi setoran"></textarea></div><div class="field full"><label class="setting-row" style="justify-content:flex-start"><input type="checkbox" id="gps-consent"><span><b>Izinkan penggunaan lokasi saat ini</b><small>Koordinat hanya diambil setelah persetujuan ini dan hanya untuk setoran ini.</small></span></label><button class="btn secondary small" type="button" data-action="get-location">◎ Gunakan Lokasi Saya</button><small id="gps-status">GPS opsional; alamat manual tetap dapat digunakan.</small></div><div class="field full"><label for="deposit-note">Catatan</label><textarea class="textarea" id="deposit-note" placeholder="Catatan tambahan (opsional)"></textarea></div></div></div>' +
      '<div class="inline-actions"><button class="btn" id="deposit-submit" type="submit">Simpan Setoran</button><a class="btn secondary" href="#transaksi">Batal</a></div></section>' +
      '<aside class="card form-card"><div class="section-title"><div><h2>Ringkasan Setoran</h2><p>Periksa sebelum transaksi disimpan.</p></div></div><div class="summary-box"><div class="summary-line"><span>Nasabah</span><b id="summary-member">Belum dipilih</b></div><div class="summary-line"><span>Total berat</span><b id="summary-weight">0 kg</b></div><div class="summary-line total"><span>Estimasi nilai</span><b id="summary-total">Rp 0</b></div></div><div id="deposit-message" class="notice mt-16">Nilai dihitung dari berat × harga aktif. Saldo mengikuti hasil persetujuan backend.</div><p class="help mt-16">Bukti foto bersifat opsional. Jika endpoint AI atau kamera tidak tersedia, pilih kategori secara manual.</p></aside></form>';
  }
  function withdrawalPage() {
    const isMember = currentRole() === 'member';
    const memberOptions = members().map(m => '<option value="' + esc(memberId(m)) + '">' + esc(memberName(m)) + ' — ' + esc(m.memberNo || m.nomorAnggota || '') + '</option>').join('');
    return pageHeading('Penarikan Tabungan', 'Ajukan penarikan dengan saldo yang tersedia.', '') +
      '<div class="form-layout"><form id="withdrawal-form" class="card form-card"><div class="section-title"><div><h2>Formulir Penarikan</h2><p>Permintaan akan divalidasi kembali oleh server.</p></div></div><div class="form-grid">' +
      (isMember ? '' : '<div class="field full"><label for="withdraw-member">Nasabah *</label><select class="select" id="withdraw-member" required><option value="">Pilih nasabah</option>' + memberOptions + '</select></div>') +
      '<div class="field"><label>Saldo tersedia</label><input class="input" id="withdraw-balance" readonly value="' + (isMember ? money(state.data.profile && state.data.profile.balance) : 'Pilih nasabah') + '"></div><div class="field"><label for="withdraw-amount">Jumlah penarikan (Rp) *</label><input class="input" id="withdraw-amount" type="number" min="1" step="1" required placeholder="Contoh: 50000"></div><div class="field full"><label for="withdraw-note">Catatan / alasan</label><textarea class="textarea" id="withdraw-note" placeholder="Jelaskan keperluan penarikan (opsional)"></textarea></div></div><div class="notice warning mt-16">Penarikan tidak boleh melebihi saldo disetujui. Persetujuan dan pencatatan final dilakukan di server.</div><div class="inline-actions"><button class="btn" id="withdraw-submit">Ajukan Penarikan</button></div></form>' +
      '<aside class="card card-pad"><div class="section-title"><div><h2>Informasi saldo</h2><p>Saldo berdasarkan transaksi disetujui.</p></div></div><div class="notice">Saldo tidak dapat diedit langsung. Penarikan berstatus menunggu tidak mengurangi saldo sampai disetujui sesuai kebijakan backend.</div></aside></div>';
  }
  function membersPage(items) {
    const canManage = currentRole() === 'admin';
    const rows = items.map(m => canManage
      ? '<tr><td>' + personCell(memberName(m), m.memberNo || m.nomorAnggota) + '</td><td>' + esc(m.phone || m.telepon || '—') + '</td><td>' + esc(m.email || '—') + '</td><td>' + esc(m.address || m.alamat || '—') + '</td><td>' + statusBadge(m.status || 'Aktif') + '</td><td><button class="action-link" data-action="edit-member" data-id="' + esc(memberId(m)) + '">Ubah</button> <button class="action-link" data-action="delete-member" data-id="' + esc(memberId(m)) + '">Nonaktifkan</button></td></tr>'
      : '<tr><td>' + personCell(memberName(m), m.memberNo || m.nomorAnggota) + '</td><td>' + statusBadge(m.status || 'Aktif') + '</td><td>—</td></tr>').join('');
    return pageHeading(canManage ? 'Manajemen Nasabah' : 'Pencarian Nasabah', canManage ? 'Kelola anggota, kontak, dan informasi saldo.' : 'Cari anggota untuk kebutuhan operasional transaksi.', canManage ? '<button class="btn" data-action="new-member">＋ Tambah Nasabah</button>' : '') +
      '<section class="card table-card"><div class="table-toolbar"><div><h2>' + (canManage ? 'Daftar Nasabah' : 'Pencarian Nasabah') + '</h2><p class="muted" style="margin:5px 0 0;font-size:11px">' + items.length + ' nasabah terdaftar</p></div><div class="toolbar-controls"><input class="input compact" id="member-search" type="search" placeholder="Cari nama / nomor anggota"></div></div><div class="table-wrap"><table><thead><tr>' + (canManage ? '<th>Nasabah</th><th>Telepon</th><th>Email</th><th>Alamat domisili</th><th>Status</th><th>Aksi</th>' : '<th>Nasabah</th><th>Status</th><th>Aksi</th>') + '</tr></thead><tbody id="member-body">' + (rows || '<tr><td colspan="' + (canManage ? '6' : '3') + '">' + empty('♙', 'Belum ada data nasabah.') + '</td></tr>') + '</tbody></table></div><div class="table-footer"><span>' + items.length + ' anggota</span><span>' + (canManage ? 'Saldo tidak disediakan oleh members.list.' : 'Alamat dan saldo hanya dimuat saat diperlukan untuk transaksi.') + '</span></div></section>';
  }
  function categoryPage(items) {
    const rows = items.map(c => '<tr><td><b>' + esc(c.name || c.nama) + '</b></td><td>' + esc(c.unit || c.satuan || 'kg') + '</td><td><b>' + money(c.pricePerUnit || c.price || c.harga) + '</b> / ' + esc(c.unit || 'kg') + '</td><td>' + esc(c.effectiveFrom || c.tanggalMulai || '—') + '</td><td>' + statusBadge(c.status || 'Aktif') + '</td><td><button class="action-link" data-action="edit-category" data-id="' + esc(c.id || c.categoryId) + '">Ubah</button> <button class="action-link" data-action="delete-category" data-id="' + esc(c.id || c.categoryId) + '">Nonaktifkan</button></td></tr>').join('');
    return pageHeading('Kategori & Harga', 'Atur jenis sampah dan harga berlaku tanpa mengubah transaksi lama.', '<button class="btn" data-action="new-category">＋ Tambah Kategori</button>') +
      '<div class="notice mb-16">Harga disimpan pada rincian setiap transaksi saat setoran dibuat. Perubahan berikutnya tidak mengubah nilai transaksi sebelumnya.</div><section class="card table-card"><div class="table-toolbar"><h2>Daftar Harga Aktif</h2><div class="toolbar-controls"><input class="input compact" id="category-search" type="search" placeholder="Cari kategori…"></div></div><div class="table-wrap"><table><thead><tr><th>Kategori</th><th>Satuan</th><th>Harga berlaku</th><th>Mulai berlaku</th><th>Status</th><th>Aksi</th></tr></thead><tbody id="category-body">' + (rows || '<tr><td colspan="6">' + empty('▤', 'Belum ada kategori sampah.') + '</td></tr>') + '</tbody></table></div></section>';
  }
  function reportsPage(items, summary) {
    return pageHeading('Laporan', 'Tinjau dan unduh ringkasan transaksi sesuai filter.', '<button class="btn secondary" data-action="export-csv">↓ Ekspor CSV</button><button class="btn" data-action="print">Cetak / Simpan PDF</button>') +
      '<section class="card card-pad mb-16"><div class="section-title"><div><h2>Filter Laporan</h2><p>Filter berlaku untuk tabel serta file CSV.</p></div></div><div class="form-grid"><div class="field"><label for="report-from">Dari tanggal</label><input class="input" type="date" id="report-from"></div><div class="field"><label for="report-to">Sampai tanggal</label><input class="input" type="date" id="report-to"></div><div class="field"><label for="report-status">Status</label><select class="select" id="report-status"><option value="">Semua status</option><option>Disetujui</option><option>Menunggu</option><option>Ditolak</option></select></div><div class="field"><label for="report-type">Jenis transaksi</label><select class="select" id="report-type"><option value="">Semua jenis</option><option>Setoran</option><option>Penarikan</option></select></div></div></section>' +
      '<div class="metrics">' + metric('Jumlah transaksi', number(items.length), 'Maksimal 100 terbaru dalam tampilan', '⇄', '#e1f1e8', '#1b4332') + metric('Nilai transaksi', money(items.reduce((s, x) => s + transactionAmount(x), 0)), 'Nilai bruto transaksi terfilter', '◉', '#e2f2ef', '#0f766e') + metric('Berat setoran', number(items.filter(x => transactionType(x) === 'Setoran').reduce((s, x) => s + transactionWeight(x), 0)) + ' kg', 'Hanya transaksi setoran', '♻', '#fdf2d1', '#a77b08') + metric('Setoran disetujui', money(summary && summary.depositValue), 'Ringkasan dari backend', '▤', '#e9eef8', '#4b65a3') + '</div>' +
      transactionsTable(items, { title: 'Data laporan', subtitle: 'CSV dan cetak menghormati filter yang sedang dipilih.', filters: true, pagination: true, export: true });
  }
  function memberDashboardPage(profile) {
    const person = profile || {};
    const txns = asArray(person.transactions || person.history);
    return pageHeading('Ringkasan Saya', 'Informasi tabungan dan aktivitas milik Anda.', '<a href="#penarikan" class="btn">Ajukan Penarikan</a>') +
      '<section class="member-hero mb-16"><span class="eyebrow">Saldo tabungan tersedia</span><div class="balance">' + money(person.balance || person.saldo) + '</div><small>Saldo berdasarkan setoran dan penarikan yang disetujui.</small><div class="inline-actions"><span class="role-pill">' + esc(person.memberNo || person.nomorAnggota || 'Anggota Bank Sampah') + '</span></div></section>' +
      '<div class="grid-two"><section class="card card-pad"><div class="section-title"><div><h2>Profil Nasabah</h2><p>Data profil dan alamat domisili Anda.</p></div></div><div class="setting-row"><span><b>' + esc(person.name || person.nama || state.user.name) + '</b><small>Nama lengkap</small></span></div><div class="setting-row"><span><b>' + esc(person.phone || person.telepon || '—') + '</b><small>Nomor telepon</small></span></div><div class="setting-row"><span><b>' + esc(person.address || person.alamat || '—') + '</b><small>Alamat domisili</small></span></div></section><section class="card card-pad"><div class="section-title"><div><h2>Privasi Lokasi</h2><p>Riwayat hanya menampilkan transaksi milik Anda.</p></div></div><div class="notice">Alamat dan lokasi setoran tersedia pada detail transaksi jika diizinkan oleh kebijakan pengelola. Kami tidak melacak lokasi secara terus-menerus.</div></section></div>' +
      transactionsTable(txns, { title: 'Riwayat Transaksi Saya', subtitle: 'Riwayat ini hanya memuat transaksi akun Anda.', export: true });
  }
  function settingsPage(settings) {
    const s = settings || {};
    return pageHeading('Pengaturan', 'Preferensi aplikasi, notifikasi, dan integrasi.', '') +
      '<div class="grid-two"><section class="card card-pad"><div class="section-title"><div><h2>Notifikasi</h2><p>Kontrol antrean kirim yang dijalankan backend.</p></div></div><form id="settings-form"><div class="setting-row"><span><b>Notifikasi email</b><small>Email hanya diproses oleh backend.</small></span><input class="toggle" type="checkbox" name="emailEnabled" ' + (s.emailEnabled ? 'checked' : '') + '></div><div class="setting-row"><span><b>Notifikasi WhatsApp</b><small>Browser tidak mengirim pesan WhatsApp.</small></span><input class="toggle" type="checkbox" name="waEnabled" ' + (s.waEnabled ? 'checked' : '') + '></div><div class="notice mt-16">' + (s.waCredentialConfigured ? 'Kredensial WhatsApp tersedia di backend.' : 'WhatsApp belum dikonfigurasi di backend; aktivasi dapat ditolak.') + ' Rahasia tidak pernah diminta atau disimpan di browser.</div><div class="inline-actions"><button class="btn" type="submit">Simpan Preferensi</button></div></form></section>' +
      '<section class="card card-pad"><div class="section-title"><div><h2>Akses & Keamanan</h2><p>Pengaturan akses mengikuti kebijakan server.</p></div></div><div class="setting-row"><span><b>Validasi role & kepemilikan</b><small>Wajib diperiksa pada setiap endpoint backend.</small></span><span class="status approved">Server-side</span></div><div class="setting-row"><span><b>Lokasi GPS</b><small>Opt-in per transaksi setoran, tidak ada pelacakan berkelanjutan.</small></span><span class="status">Opsional</span></div><div class="setting-row"><span><b>Foto scan</b><small>Foto hanya dikirim ke endpoint klasifikasi ketika diminta.</small></span><span class="status">Opsional</span></div><div class="notice mt-16">Jangan masukkan kredensial, token penyedia, atau kunci rahasia ke konfigurasi frontend.</div></section></div>';
  }

  function accountsPage(users, memberRows) {
    const rows = users.map(user => '<tr><td>' + personCell(user.name, user.phone) + '</td><td>' + esc(user.role === 'petugas' ? 'Petugas' : user.role === 'nasabah' ? 'Nasabah' : 'Administrator') + '</td><td>' + esc((memberRows.find(m => memberId(m) === user.memberId) || {}).name || (user.memberId ? user.memberId : '—')) + '</td><td>' + statusBadge(user.status) + '</td><td><button class="action-link" data-action="edit-user" data-id="' + esc(user.id) + '">Ubah / reset PIN</button></td></tr>').join('');
    return pageHeading('Akun Pengguna', 'Buat dan kelola akun admin, petugas, serta nasabah.', '<button class="btn" data-action="new-user">＋ Buat Akun</button>') +
      '<div class="notice mb-16">Peran dan status selalu divalidasi server. PIN hanya dikirim saat dibuat atau direset, tidak pernah ditampilkan kembali maupun disimpan di browser.</div>' +
      '<section class="card table-card"><div class="table-toolbar"><div><h2>Daftar Akun</h2><p class="muted" style="margin:5px 0 0;font-size:11px">Maksimal 100 akun per tampilan.</p></div><input class="input compact" id="user-search" type="search" placeholder="Cari nama / telepon"></div><div class="table-wrap"><table><thead><tr><th>Pengguna</th><th>Peran</th><th>Tautan Nasabah</th><th>Status</th><th>Aksi</th></tr></thead><tbody id="user-body">' + (rows || '<tr><td colspan="5">' + empty('♙', 'Belum ada akun.') + '</td></tr>') + '</tbody></table></div></section>';
  }

  function crmPage(contacts, campaigns, notifications, settings, telemetry) {
    const rows = contacts.map(contact => '<tr><td>' + personCell(contact.name, contact.segment || '') + '</td><td>' + esc(contact.phone || contact.email || '—') + '</td><td>' + (contact.consentWA ? '<span class="status approved">WA setuju</span>' : '<span class="status">WA —</span>') + ' ' + (contact.consentEmail ? '<span class="status approved">Email setuju</span>' : '<span class="status">Email —</span>') + '</td><td>' + (contact.optOut ? '<span class="status rejected">Opt-Out</span>' : '<span class="status approved">Aktif</span>') + '</td><td><button class="action-link" data-action="contact-interactions" data-id="' + esc(contact.id) + '">Riwayat</button> <button class="action-link" data-action="edit-contact" data-id="' + esc(contact.id) + '">Ubah</button></td></tr>').join('');
    const campaignRows = campaigns.map(item => '<tr><td>' + esc(item.name || item.id) + '</td><td>' + esc(item.channel || '—') + '</td><td>' + number(item.queuedCount) + '</td><td>' + statusBadge(item.status) + '</td><td>' + esc(item.createdAt || '—') + '</td></tr>').join('');
    const notificationRows = notifications.slice(0, 20).map(item => '<tr><td>' + esc(item.name || item.recipient) + '</td><td>' + esc(item.channel || '—') + '</td><td>' + esc(item.event || '—') + '</td><td>' + statusBadge(item.status) + '</td><td>' + esc(item.createdAt || '—') + '</td></tr>').join('');
    const contactOptions = contacts.map(item => '<option value="' + esc(item.id) + '">' + esc(item.name) + ' — ' + (item.optOut ? 'Opt-Out' : item.consentWA || item.consentEmail ? 'berizin' : 'tanpa persetujuan') + '</option>').join('');
    const queue = telemetry && telemetry.queue || {};
    const telemetryCards = '<div class="metrics"><article class="card metric"><div class="metric-head">Antrean menunggu</div><div class="metric-value">' + number(queue.queued) + '</div><div class="metric-note">Pesan menunggu worker backend</div></article><article class="card metric"><div class="metric-head">Pesan gagal</div><div class="metric-value">' + number(queue.failed) + '</div><div class="metric-note">Status gagal di antrean</div></article><article class="card metric"><div class="metric-head">Gagal antre</div><div class="metric-value">' + number(telemetry && telemetry.enqueueFailures) + '</div><div class="metric-note">' + esc(telemetry && telemetry.lastEnqueueFailureEvent || 'Kegagalan enqueue') + '</div></article></div>';
    return pageHeading('CRM & Notifikasi', 'Kelola kontak, consent/opt-out, dan antrean kampanye server.', '<button class="btn secondary" data-action="new-contact">＋ Tambah Kontak</button>') +
      '<div class="notice mb-16">Pesan tidak pernah dikirim dari browser. Kampanye hanya dimasukkan ke antrean backend; server tetap memeriksa consent dan opt-out.</div>' +
      telemetryCards + '<div class="grid-two"><section class="card card-pad"><div class="section-title"><div><h2>Pengaturan Kanal</h2><p>Status konfigurasi berasal dari backend.</p></div></div><form id="crm-settings-form"><div class="setting-row"><span><b>Email aktif</b><small>Pengiriman diproses oleh backend.</small></span><input class="toggle" type="checkbox" name="emailEnabled" ' + (settings.emailEnabled ? 'checked' : '') + '></div><div class="setting-row"><span><b>WhatsApp aktif</b><small>Rahasia provider hanya di Script Properties.</small></span><input class="toggle" type="checkbox" name="waEnabled" ' + (settings.waEnabled ? 'checked' : '') + '></div><div class="notice mt-16">' + (settings.waCredentialConfigured ? 'Kredensial WA tersedia.' : 'Kredensial WA belum tersedia.') + '</div><div class="inline-actions"><button class="btn" type="submit">Simpan Kanal</button></div></form></section>' +
      '<section class="card card-pad"><div class="section-title"><div><h2>Antrekan Kampanye</h2><p>Kontak tanpa consent atau yang opt-out akan ditolak/dilewati backend.</p></div></div><form id="campaign-form"><div class="form-grid"><div class="field"><label>Nama kampanye *</label><input class="input" name="name" required maxlength="120"></div><div class="field"><label>Kanal *</label><select class="select" name="channel"><option value="WA">WhatsApp</option><option value="EMAIL">Email</option></select></div><div class="field"><label>Subjek (email)</label><input class="input" name="subject" maxlength="150"></div><div class="field full"><label>Pesan *</label><textarea class="textarea" name="message" maxlength="2000" required></textarea></div><div class="field full"><label>Kontak terpilih *</label><select class="select" name="contactIds" multiple size="5" required>' + contactOptions + '</select><small>Pilih satu atau beberapa kontak. Indikator consent ditampilkan pada nama kontak.</small></div><div class="field full"><label class="setting-row"><input type="checkbox" name="confirmConsent" required><span><b>Saya memastikan kontak terpilih memberikan persetujuan untuk kanal ini</b><small>Persetujuan dan opt-out akan tetap diverifikasi server.</small></span></label></div></div><div class="inline-actions"><button class="btn" type="submit">Masukkan ke Antrean Backend</button></div></form></section></div>' +
      '<section class="card table-card mt-16"><div class="table-toolbar"><h2>Kontak & Persetujuan</h2><input class="input compact" id="contact-search" type="search" placeholder="Cari kontak"></div><div class="table-wrap"><table><thead><tr><th>Kontak</th><th>Tujuan</th><th>Persetujuan kanal</th><th>Status</th><th>Aksi</th></tr></thead><tbody id="contact-body">' + (rows || '<tr><td colspan="5">' + empty('✉', 'Belum ada kontak CRM.') + '</td></tr>') + '</tbody></table></div></section>' +
      '<div class="grid-two mt-16"><section class="card table-card"><div class="table-toolbar"><h2>Kampanye</h2></div><div class="table-wrap"><table><thead><tr><th>Nama</th><th>Kanal</th><th>Antrean</th><th>Status</th><th>Dibuat</th></tr></thead><tbody>' + (campaignRows || '<tr><td colspan="5">Belum ada kampanye.</td></tr>') + '</tbody></table></div></section><section class="card table-card"><div class="table-toolbar"><h2>Notifikasi terbaru</h2></div><div class="table-wrap"><table><thead><tr><th>Penerima</th><th>Kanal</th><th>Jenis</th><th>Status</th><th>Dibuat</th></tr></thead><tbody>' + (notificationRows || '<tr><td colspan="5">Belum ada notifikasi.</td></tr>') + '</tbody></table></div></section></div>';
  }

  async function loadPage(route) {
    const sequence = ++state.loadSequence;
    state.data = {};
    state.cacheStale = false;
    state.cacheRefreshError = '';
    const app = $('#app');
    if (!state.token && !state.demo) { app.innerHTML = loginPage(); return; }
    if (!state.user && state.demo) {
      state.user = { name: 'Ayu Pratama', role: state.role || 'admin' };
      state.role = state.role || 'admin';
    }
    if (state.role === 'member' && route === 'dashboard') route = 'dashboard-nasabah';
    if (state.role !== 'member' && route === 'dashboard-nasabah') route = 'dashboard';
    if (!routes[route] || !routes[route][2].includes(currentRole())) route = currentRole() === 'member' ? 'dashboard-nasabah' : 'dashboard';
    state.route = route;
    if (location.hash.slice(1) !== route) history.replaceState(null, '', '#' + route);
    app.innerHTML = appShell('<div class="card loading"><span class="spinner" style="display:inline-block;vertical-align:middle;margin-right:8px"></span>Memuat data halaman…</div>');
    bindPage();
    try {
      let html = '';
      if (route === 'dashboard') {
        const range = dateRange(state.period === '12months' ? 12 : 7);
        const [result, report, categoryResult] = await Promise.all([
          api(ACTION.dashboardSummary, range),
          api(ACTION.reportsSummary, range),
          api(ACTION.categoriesList, {})
        ]);
        if (sequence !== state.loadSequence) return;
        state.data.categories = asArray(responseData(categoryResult));
        state.data.summary = Object.assign({}, responseData(report) || {}, responseData(result) || {});
        state.data.transactions = asArray(state.data.summary.recent);
        html = dashboardPage(state.data.summary);
      } else if (route === 'setoran') {
        const [categoryResult, priceResult, memberResult] = await Promise.all([
          api(ACTION.categoriesList, {}), api(ACTION.pricesList, { limit: 100, offset: 0 }),
          api(ACTION.membersList, { limit: 100, offset: 0 })
        ]);
        if (sequence !== state.loadSequence) return;
        state.data.categories = normalizeCategories(responseData(categoryResult), responseData(priceResult));
        state.data.members = asArray(responseData(memberResult));
        html = setoranPage();
      } else if (route === 'penarikan') {
        if (currentRole() === 'member') {
          const result = await api(ACTION.membersGet, { memberId: state.user.memberId });
          if (sequence !== state.loadSequence) return;
          state.data.profile = responseData(result);
        } else {
          const result = await api(ACTION.membersList, { limit: 100, offset: 0 });
          if (sequence !== state.loadSequence) return;
          state.data.members = asArray(responseData(result));
        }
        html = withdrawalPage();
      } else if (route === 'transaksi') {
        const [result, refs] = await Promise.all([
          api(ACTION.transactionsList, { limit: 100, offset: 0 }),
          api(ACTION.categoriesList, {})
        ]);
        if (sequence !== state.loadSequence) return;
        const transactionData = responseData(result) || {};
        state.data.transactions = asArray(transactionData);
        state.data.categories = asArray(responseData(refs));
        const total = Number(transactionData.page && transactionData.page.total || state.data.transactions.length);
        const subtitle = total > state.data.transactions.length
          ? 'Menampilkan ' + state.data.transactions.length + ' dari ' + total + ' transaksi; filter dan ekspor berlaku pada data yang dimuat.'
          : 'Gunakan pencarian dan filter untuk meninjau aktivitas.';
        html = transactionsTable(state.data.transactions, { title: 'Daftar Transaksi', subtitle: subtitle, filters: true, pagination: true, export: true });
        html = pageHeading('Transaksi', 'Riwayat setoran dan penarikan bank sampah.', '') + html;
      } else if (route === 'nasabah') {
        const result = await api(ACTION.membersList, { limit: 100, offset: 0 });
        if (sequence !== state.loadSequence) return;
        state.data.members = asArray(responseData(result));
        html = membersPage(state.data.members);
      } else if (route === 'dashboard-nasabah') {
        const [profile, transactions, categoryResult] = await Promise.all([
          api(ACTION.membersGet, { memberId: state.user.memberId }),
          api(ACTION.transactionsList, { memberId: state.user.memberId, limit: 100, offset: 0 }),
          api(ACTION.categoriesList, {})
        ]);
        if (sequence !== state.loadSequence) return;
        state.data.categories = asArray(responseData(categoryResult));
        state.data.profile = Object.assign({}, responseData(profile) || {}, { transactions: asArray(responseData(transactions)) });
        state.data.transactions = state.data.profile.transactions;
        html = memberDashboardPage(state.data.profile);
      } else if (route === 'kategori') {
        const [result, priceResult] = await Promise.all([
          api(ACTION.categoriesList, { includeInactive: true }),
          api(ACTION.pricesList, { limit: 100, offset: 0 })
        ]);
        if (sequence !== state.loadSequence) return;
        state.data.categories = normalizeCategories(responseData(result), responseData(priceResult));
        html = categoryPage(state.data.categories);
      } else if (route === 'laporan') {
        const range = dateRange(state.period === '12months' ? 12 : 7);
        const [tx, sum, refs] = await Promise.all([
          api(ACTION.transactionsList, Object.assign({ limit: 100, offset: 0 }, range)),
          api(ACTION.reportsSummary, range),
          api(ACTION.categoriesList, {})
        ]);
        if (sequence !== state.loadSequence) return;
        state.data.transactions = asArray(responseData(tx));
        state.data.summary = responseData(sum);
        state.data.categories = asArray(responseData(refs));
        html = reportsPage(state.data.transactions, state.data.summary);
      } else if (route === 'pengaturan') {
        const result = await api(ACTION.notificationsSettings, {});
        if (sequence !== state.loadSequence) return;
        html = settingsPage(responseData(result));
      } else if (route === 'akun') {
        const [userResult, memberResult] = await Promise.all([
          api(ACTION.usersList, { limit: 100, offset: 0 }),
          api(ACTION.membersList, { limit: 100, offset: 0 })
        ]);
        if (sequence !== state.loadSequence) return;
        state.data.users = asArray(responseData(userResult));
        state.data.members = asArray(responseData(memberResult));
        html = accountsPage(state.data.users, state.data.members);
      } else if (route === 'crm') {
        const [contacts, campaigns, notifications, settings, telemetry] = await Promise.all([
          api(ACTION.crmContactsList, { limit: 100, offset: 0 }),
          api(ACTION.crmCampaignsList, { limit: 100, offset: 0 }),
          api(ACTION.notificationsList, { limit: 100, offset: 0 }),
          api(ACTION.notificationsSettings, {}),
          api(ACTION.notificationsTelemetry, {})
        ]);
        if (sequence !== state.loadSequence) return;
        state.data.contacts = asArray(responseData(contacts));
        state.data.campaigns = asArray(responseData(campaigns));
        state.data.notifications = asArray(responseData(notifications));
        state.data.notificationSettings = responseData(settings) || {};
        state.data.notificationTelemetry = responseData(telemetry) || {};
        html = crmPage(state.data.contacts, state.data.campaigns, state.data.notifications, state.data.notificationSettings, state.data.notificationTelemetry);
      }
      if (sequence !== state.loadSequence) return;
      app.innerHTML = appShell(html);
      bindPage();
      if (route === 'transaksi' || route === 'laporan' || route === 'dashboard-nasabah') initializeTransactions();
      if (route === 'nasabah') initializeMembers();
      if (route === 'kategori') initializeCategories();
      if (route === 'akun') initializeUsers();
      if (route === 'crm') bindCrm();
      if (route === 'pengaturan') bindSettings();
      window.scrollTo(0, 0);
    } catch (error) {
      if (sequence !== state.loadSequence) return;
      if (/token|sesi|unauthorized|401/i.test(error.message)) {
        sessionStorage.removeItem('bank-sampah-session');
        state.token = ''; state.user = null; state.role = '';
        app.innerHTML = loginPage('Sesi berakhir. Silakan masuk kembali.');
        bindLogin();
      } else {
        app.innerHTML = appShell(pageHeading(routes[route][0], 'Data belum dapat dimuat.', '') + '<div class="card card-pad"><div class="notice error"><b>Gagal memuat data.</b><br>' + esc(error.message) + '</div><button class="btn mt-16" data-action="reload">Coba lagi</button></div>');
        bindPage();
      }
    }
  }

  function initializeTransactions() {
    let page = 1;
    const original = state.route === 'dashboard-nasabah' ? asArray(state.data.profile && state.data.profile.transactions) : asArray(state.data.transactions);
    const search = $('#table-search');
    const status = $('#status-filter');
    const from = $('#table-from');
    const to = $('#table-to');
    const type = $('#type-filter');
    const category = $('#category-filter');
    const reportFrom = $('#report-from');
    const reportTo = $('#report-to');
    const reportStatus = $('#report-status');
    const reportType = $('#report-type');
    const global = $('#global-search');
    const count = $('#table-count');
    const body = $('#transaction-body');
    const pagination = $('#pagination');
    function render() {
      const query = ((search && search.value) || (global && global.value) || '').toLowerCase();
      const filtered = original.filter(tx => {
        const categoryText = transactionCategory(tx);
        const typeText = transactionType(tx);
        const text = [tx.id, tx.memberName, tx.namaNasabah, categoryText, typeText, tx.status].join(' ').toLowerCase();
        const date = String(tx.date || tx.tanggal || '').slice(0, 10);
        const txStatus = tx.status || tx.statusTransaksi || '';
        const txType = typeText;
        const txCategory = categoryText;
        return (!query || text.includes(query)) &&
          (!(status && status.value) || String(txStatus).toLowerCase() === status.value.toLowerCase()) &&
          (!(reportStatus && reportStatus.value) || String(txStatus).toLowerCase() === reportStatus.value.toLowerCase()) &&
          (!(from && from.value) || date >= from.value) && (!(reportFrom && reportFrom.value) || date >= reportFrom.value) &&
          (!(to && to.value) || date <= to.value) && (!(reportTo && reportTo.value) || date <= reportTo.value) &&
          (!(type && type.value) || String(txType).toLowerCase() === type.value.toLowerCase()) &&
          (!(reportType && reportType.value) || String(txType).toLowerCase() === reportType.value.toLowerCase()) &&
          (!category || !category.value || String(txCategory).split(',').some(name => name.trim().toLowerCase() === category.value.toLowerCase()));
      });
      const pages = Math.max(1, Math.ceil(filtered.length / state.pageSize));
      page = Math.min(page, pages);
      const visible = filtered.slice((page - 1) * state.pageSize, page * state.pageSize);
      if (body) body.innerHTML = visible.length ? transactionRows(visible) : '<tr><td colspan="8">' + empty('⌕', 'Tidak ada transaksi yang cocok dengan filter.') + '</td></tr>';
      if (count) count.textContent = filtered.length + ' transaksi';
      if (pagination) pagination.innerHTML = Array.from({ length: pages }, (_, i) => '<button class="' + (page === i + 1 ? 'current' : '') + '" data-page="' + (i + 1) + '">' + (i + 1) + '</button>').join('');
    }
    if (search) search.addEventListener('input', () => { page = 1; render(); });
    if (status) status.addEventListener('change', () => { page = 1; render(); });
    [from, to, type, category, reportFrom, reportTo, reportStatus, reportType].filter(Boolean).forEach(input => input.addEventListener('change', () => { page = 1; render(); }));
    if (global) global.addEventListener('input', render);
    if (pagination) pagination.addEventListener('click', event => { const button = event.target.closest('[data-page]'); if (button) { page = Number(button.dataset.page); render(); } });
    render();
  }
  function initializeMembers() {
    const input = $('#member-search');
    const body = $('#member-body');
    const original = members();
    if (input) input.addEventListener('input', () => {
      const query = input.value.toLowerCase();
      const found = original.filter(m => [m.name, m.nama, m.memberNo, m.nomorAnggota, m.phone].join(' ').toLowerCase().includes(query));
      body.innerHTML = found.map(m => currentRole() === 'admin'
        ? '<tr><td>' + personCell(memberName(m), m.memberNo || m.nomorAnggota) + '</td><td>' + esc(m.phone || m.telepon || '—') + '</td><td>' + esc(m.email || '—') + '</td><td>' + esc(m.address || m.alamat || '—') + '</td><td>' + statusBadge(m.status || 'Aktif') + '</td><td><button class="action-link" data-action="edit-member" data-id="' + esc(memberId(m)) + '">Ubah</button> <button class="action-link" data-action="delete-member" data-id="' + esc(memberId(m)) + '">Nonaktifkan</button></td></tr>'
        : '<tr><td>' + personCell(memberName(m), m.memberNo || m.nomorAnggota) + '</td><td>' + statusBadge(m.status || 'Aktif') + '</td><td>—</td></tr>').join('') || '<tr><td colspan="' + (currentRole() === 'admin' ? '6' : '3') + '">' + empty('⌕', 'Nasabah tidak ditemukan.') + '</td></tr>';
    });
  }
  function initializeCategories() {
    const input = $('#category-search');
    const body = $('#category-body');
    if (input) input.addEventListener('input', () => {
      const query = input.value.toLowerCase();
      const found = categories().filter(c => String(c.name || c.nama).toLowerCase().includes(query));
      body.innerHTML = found.map(c => '<tr><td><b>' + esc(c.name || c.nama) + '</b></td><td>' + esc(c.unit || 'kg') + '</td><td><b>' + money(c.pricePerUnit || c.price || c.harga) + '</b> / ' + esc(c.unit || 'kg') + '</td><td>' + esc(c.effectiveFrom || '—') + '</td><td>' + statusBadge(c.status || 'Aktif') + '</td><td><button class="action-link" data-action="edit-category" data-id="' + esc(c.id || c.categoryId) + '">Ubah</button> <button class="action-link" data-action="delete-category" data-id="' + esc(c.id || c.categoryId) + '">Nonaktifkan</button></td></tr>').join('') || '<tr><td colspan="6">' + empty('⌕', 'Kategori tidak ditemukan.') + '</td></tr>';
    });
  }
  function bindLogin() {
    const form = $('#login-form');
    if (!form) return;
    $$('[data-auth-mode]', form).forEach(button => button.addEventListener('click', () => {
      state.authMode = button.dataset.authMode;
      renderLogin();
    }));
    $$('[data-registration-method]', form).forEach(button => button.addEventListener('click', () => {
      state.registrationMethod = button.dataset.registrationMethod;
      renderLogin();
    }));
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const button = $('button[type="submit"]', form);
      const registering = state.authMode === 'register' && !state.demo;
      setBusy(button, true, registering ? 'Membuat akun…' : 'Memeriksa akses…');
      const data = state.demo ? { role: $('#demo-role').value } : registering ? {
        name: form.elements.name.value.trim(),
        method: state.registrationMethod,
        identifier: form.elements.identifier.value.trim(),
        pin: form.elements.pin.value
      } : { identifier: form.elements.identifier.value.trim(), pin: form.elements.pin.value };
      try {
        if (!state.demo && !window.BankSampahAPI.isConfigured()) throw new Error('Backend belum dikonfigurasi.');
        if (registering && form.elements.pin.value !== form.elements.pinConfirm.value) {
          throw new Error('PIN dan konfirmasi PIN tidak sama.');
        }
        const result = await api(registering ? ACTION.register : ACTION.login, data);
        const payload = responseData(result);
        if (!payload || !payload.token || !payload.user) throw new Error('Respons login tidak memuat token dan profil pengguna yang valid.');
        const account = payload.user;
        state.token = payload.token;
        state.user = {
          id: account.id || account.userId || account.idPengguna || '',
          name: account.name || account.nama || 'Pengguna',
          role: account.role || account.peran || '',
          memberId: account.memberId || account.idNasabah || ''
        };
        state.role = String(state.user.role).toLowerCase();
        if (state.role === 'petugas') state.role = 'staff';
        if (state.role === 'nasabah') state.role = 'member';
        if (!['admin', 'staff', 'member'].includes(state.role)) throw new Error('Peran akun tidak dikenali. Hubungi administrator.');
        if (!state.demo) {
          window.BankSampahAPI.clearCache();
          sessionStorage.setItem('bank-sampah-session', JSON.stringify({ token: state.token, user: state.user, role: state.role }));
        }
        await loadPage(state.role === 'member' ? 'dashboard-nasabah' : 'dashboard');
      } catch (error) {
        const errorBox = $('#login-error');
        if (errorBox) errorBox.innerHTML = '<div class="notice error">' + esc(error.message) + '</div>';
        setBusy(button, false);
      }
    });
  }
  function updateDepositSummary() {
    const rows = $$('.item-row');
    let total = 0, weight = 0;
    rows.forEach(row => {
      const select = $('.item-category', row);
      const option = select && select.selectedOptions[0];
      const qty = Number($('.item-weight', row).value || 0);
      const price = option ? Number(option.dataset.price || 0) : 0;
      const value = qty * price;
      total += value; weight += qty;
      $('.item-total', row).textContent = money(value);
    });
    $('#summary-total').textContent = money(total);
    $('#summary-weight').textContent = number(weight) + ' kg';
    const member = members().find(m => memberId(m) === $('#deposit-member').value);
    $('#summary-member').textContent = member ? memberName(member) : 'Belum dipilih';
  }
  function bindDeposit() {
    const form = $('#deposit-form');
    if (!form) return;
    if (!state.depositKey) state.depositKey = makeIdempotencyKey();
    form.addEventListener('input', updateDepositSummary);
    form.addEventListener('change', async event => {
      if (event.target.id === 'deposit-member') {
        const selectedId = event.target.value;
        const selected = members().find(m => memberId(m) === selectedId);
        state.data.selectedMemberDetail = null;
        $('#member-address-view').value = selected && selected.address ? selected.address : '';
        updateDepositSummary();
        state.data.selectedMemberDetail = selected || null;
        if ($('#location-type').value === 'alamat_nasabah') {
          $('#deposit-address').value = selected && currentRole() === 'admin' ? selected.address || '' : '';
        }
      }
      if (event.target.id === 'location-type' && event.target.value === 'alamat_nasabah') {
        const details = state.data.selectedMemberDetail;
        if (details && details.address) $('#deposit-address').value = details.address;
      }
      if (event.target.id === 'gps-consent' && !event.target.checked) {
        state.coordinates = null;
        $('#gps-status').textContent = 'Izin lokasi dilepas; koordinat tidak akan disertakan. Alamat manual tetap digunakan.';
      }
      if (event.target.id === 'ai-consent') {
        $('#classify-button').disabled = !event.target.checked || !state.photoFile;
        if (!event.target.checked && state.scanUsed) {
          state.scanUsed = false; state.scanConfirmed = false; state.scanData = null;
          $('#scan-result').textContent = 'Persetujuan dilepas. Hasil AI diabaikan; pilih kategori secara manual.';
          $('#confirm-scan-button').disabled = true;
          $('#ignore-scan-button').hidden = true;
        }
      }
      if (event.target.classList.contains('item-category') && state.scanUsed && state.scanConfirmed &&
          event.target.value !== state.scanConfirmedCategoryId) {
        state.scanConfirmed = false;
        $('#scan-result').textContent = 'Kategori berubah. Konfirmasikan kembali pilihan kategori sebelum menyimpan.';
        $('#confirm-scan-button').disabled = !event.target.value;
      }
      if (event.target.id === 'scan-file') handlePhoto(event.target.files && event.target.files[0]);
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const button = $('#deposit-submit');
      const rows = $$('.item-row');
      const details = rows.map(row => {
        const categoryId = $('.item-category', row).value;
        const detail = { categoryId: categoryId, weight: Number($('.item-weight', row).value) };
        if (state.scanUsed && state.scanConfirmed && state.scanData && state.scanData.scanId &&
            categoryId === state.scanConfirmedCategoryId && !rows.slice(0, rows.indexOf(row)).some(previous => $('.item-category', previous).value === categoryId)) {
          detail.scanId = state.scanData.scanId;
        }
        return detail;
      });
      if (!$('#deposit-member').value) return toast('Pilih nasabah terlebih dahulu.', true);
      if (!details.length || details.some(item => !item.categoryId || !Number.isFinite(item.weight) || item.weight <= 0)) return toast('Pilih kategori dan berat positif pada semua baris.', true);
      if (state.scanUsed && (!state.scanConfirmed || !state.scanData || !state.scanData.scanId)) return toast('Konfirmasikan kategori saran AI atau abaikan saran sebelum menyimpan.', true);
      const gpsConsent = $('#gps-consent').checked;
      if (state.coordinates && !gpsConsent) return toast('Persetujuan GPS tidak ditemukan. Hapus koordinat atau izinkan lokasi.', true);
      const location = {
        type: $('#location-type').value,
        name: $('#location-name').value.trim(),
        address: $('#deposit-address').value.trim(),
        consentLocation: gpsConsent
      };
      if (gpsConsent && state.coordinates) {
        location.latitude = state.coordinates.latitude;
        location.longitude = state.coordinates.longitude;
        location.accuracy = state.coordinates.accuracy;
        location.locationAt = state.coordinates.capturedAt;
      }
      const payload = {
        memberId: $('#deposit-member').value,
        idempotencyKey: state.depositKey,
        details: details,
        location: location,
        note: $('#deposit-note').value.trim()
      };
      if (!payload.location.address) return toast('Alamat lokasi setoran wajib diisi.', true);
      if (!navigator.onLine) return toast('Tidak dapat menyimpan saat offline. Tidak ada perubahan yang disimpan.', true);
      setBusy(button, true, 'Menyimpan setoran…');
      $('#deposit-message').className = 'notice mt-16';
      $('#deposit-message').textContent = 'Permintaan sedang diproses oleh server. Jangan tutup halaman.';
      try {
        const response = responseData(await api(ACTION.depositsCreate, payload));
        toast('Setoran tercatat dengan status ' + (response.status || 'Menunggu') + '.');
        state.scanUsed = false; state.scanConfirmed = false; state.scanData = null; state.coordinates = null; state.depositKey = '';
        await loadPage('transaksi');
      } catch (error) {
        $('#deposit-message').className = 'notice error mt-16';
        $('#deposit-message').textContent = 'Setoran belum tersimpan: ' + error.message;
        setBusy(button, false);
      }
    });
    updateDepositSummary();
  }
  function handlePhoto(file) {
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return toast('Pilih foto JPEG, PNG, atau WebP.', true);
    if (file.size > 12 * 1024 * 1024) return toast('Ukuran foto maksimal 12 MB.', true);
    const preview = $('#scan-preview');
    preview.src = URL.createObjectURL(file);
    preview.style.display = 'block';
    state.scanUsed = false; state.scanConfirmed = false; state.scanData = null;
    state.scanConfirmedCategoryId = '';
    $('#classify-button').disabled = !$('#ai-consent').checked;
    $('#confirm-scan-button').disabled = true;
    $('#ignore-scan-button').hidden = true;
    $('#scan-result').textContent = 'Foto dipilih. Centang persetujuan AI eksternal lalu pilih “Minta saran AI”; foto belum dikirim.';
    state.photoFile = file;
  }
  async function classifyPhoto(button) {
    if (!state.photoFile) return toast('Pilih atau ambil foto terlebih dahulu.', true);
    if (!$('#ai-consent').checked) return toast('Persetujuan pemrosesan AI eksternal wajib sebelum foto dikirim.', true);
    if (!navigator.onLine) return toast('Klasifikasi AI membutuhkan koneksi internet.', true);
    setBusy(button, true, 'Menganalisis foto…');
    $('#scan-result').textContent = 'Mengirim foto ke layanan klasifikasi. AI hanya memberi saran kategori.';
    try {
      const imageData = await compressImage(state.photoFile);
      const result = await api(ACTION.scanClassify, { imageBase64: imageData.data, mimeType: imageData.mimeType, consentExternalProcessing: true });
      state.scanData = responseData(result);
      const suggestedId = state.scanData.suggestedCategoryId;
      if (suggestedId && $('.item-category')) {
        $('.item-category').value = suggestedId;
        updateDepositSummary();
      }
      if (!state.scanData.scanId) throw new Error('Backend tidak mengembalikan scanId; lanjutkan dengan kategori manual.');
      state.scanUsed = true; state.scanConfirmed = false;
      state.scanConfirmedCategoryId = '';
      $('#confirm-scan-button').disabled = !suggestedId;
      $('#ignore-scan-button').hidden = false;
      const suggested = categoryForId(suggestedId);
      $('#scan-result').textContent = 'Saran: ' + (suggested ? suggested.name : suggestedId || 'Kategori belum dikenal') +
        ' • keyakinan ' + Math.round(Number(state.scanData.confidence || 0) * (Number(state.scanData.confidence || 0) <= 1 ? 100 : 1)) +
        '%. Periksa foto dan pilihan kategori. Pilih konfirmasi agar scan dapat ditautkan ke setoran.';
      toast('Saran AI diterima. Konfirmasikan kategori secara manual.');
    } catch (error) {
      state.scanUsed = false; state.scanConfirmed = false;
      state.scanData = null;
      $('#confirm-scan-button').disabled = true;
      $('#ignore-scan-button').hidden = true;
      $('#scan-result').textContent = 'Layanan scan gagal: ' + error.message + ' Pilih kategori secara manual.';
      toast('Saran AI tidak tersedia. Anda tetap dapat memilih kategori manual.', true);
    } finally { setBusy(button, false); }
  }
  function compressImage(file) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      const url = URL.createObjectURL(file);
      image.onload = () => {
        const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(image.width * scale); canvas.height = Math.round(image.height * scale);
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        const encoded = canvas.toDataURL('image/jpeg', 0.78);
        resolve({ data: encoded.split(',')[1], mimeType: 'image/jpeg' });
      };
      image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Foto gagal dibaca oleh browser.')); };
      image.src = url;
    });
  }
  function bindWithdrawal() {
    const form = $('#withdrawal-form');
    if (!form) return;
    if (!state.withdrawalKey) state.withdrawalKey = makeIdempotencyKey();
    const select = $('#withdraw-member');
    if (select) select.addEventListener('change', async () => {
      const selectedId = select.value;
      state.data.withdrawalBalance = null;
      if (!selectedId) { $('#withdraw-balance').value = 'Pilih nasabah'; return; }
      $('#withdraw-balance').value = 'Memeriksa saldo…';
      try {
        const result = await api(ACTION.membersGet, { memberId: selectedId });
        const payload = responseData(result);
        const balance = Number(typeof payload === 'number' ? payload : payload.balance != null ? payload.balance : payload.saldo);
        if (select.value !== selectedId || !Number.isFinite(balance)) return;
        state.data.withdrawalBalance = { memberId: selectedId, balance: balance };
        $('#withdraw-balance').value = money(balance);
      } catch (error) {
        if (select.value === selectedId) $('#withdraw-balance').value = 'Saldo tidak tersedia';
        toast('Tidak dapat memeriksa saldo: ' + error.message, true);
      }
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const amount = Number($('#withdraw-amount').value);
      const memberSelect = $('#withdraw-member');
      const member = currentRole() === 'member' ? state.data.profile : members().find(m => memberId(m) === (memberSelect && memberSelect.value));
      if (currentRole() !== 'member' && (!memberSelect || !memberSelect.value)) return toast('Pilih nasabah terlebih dahulu.', true);
      const checkedBalance = state.data.withdrawalBalance;
      const hasBalance = currentRole() === 'member'
        ? member && (member.balance != null || member.saldo != null)
        : checkedBalance && checkedBalance.memberId === memberSelect.value;
      if (!hasBalance) return toast('Saldo belum berhasil diperiksa. Pilih kembali nasabah untuk mencoba lagi.', true);
      const balance = currentRole() === 'member'
        ? Number(member.balance != null ? member.balance : member.saldo)
        : checkedBalance.balance;
      if (!Number.isFinite(amount) || amount <= 0) return toast('Jumlah penarikan harus lebih dari nol.', true);
      if (amount > balance) return toast('Jumlah melebihi saldo tersedia ' + money(balance) + '.', true);
      if (!navigator.onLine) return toast('Tidak dapat mengajukan penarikan saat offline.', true);
      if (!window.confirm('Ajukan penarikan sebesar ' + money(amount) + '? Server akan memvalidasi saldo kembali.')) return;
      const button = $('#withdraw-submit'); setBusy(button, true, 'Mengirim pengajuan…');
      try {
        const payload = {
          memberId: currentRole() === 'member' ? (state.user.memberId || memberId(state.data.profile)) : memberSelect.value,
          amount: amount, note: $('#withdraw-note').value.trim(), idempotencyKey: state.withdrawalKey
        };
        const result = responseData(await api(ACTION.withdrawalCreate, payload));
        toast('Pengajuan penarikan tercatat dengan status ' + (result.status || 'Menunggu') + '.');
        state.withdrawalKey = '';
        await loadPage(currentRole() === 'member' ? 'dashboard-nasabah' : 'transaksi');
      } catch (error) { toast('Penarikan gagal: ' + error.message, true); setBusy(button, false); }
    });
  }
  function exportCsv() {
    const route = state.route;
    let rows = route === 'dashboard-nasabah' ? asArray(state.data.profile && state.data.profile.transactions) : asArray(state.data.transactions);
    const text = ($('#table-search') && $('#table-search').value || '').toLowerCase();
    const from = [$('#table-from') && $('#table-from').value, $('#report-from') && $('#report-from').value].filter(Boolean);
    const to = [$('#table-to') && $('#table-to').value, $('#report-to') && $('#report-to').value].filter(Boolean);
    const statuses = [$('#status-filter') && $('#status-filter').value, $('#report-status') && $('#report-status').value].filter(Boolean);
    const types = [$('#type-filter') && $('#type-filter').value, $('#report-type') && $('#report-type').value].filter(Boolean);
    const category = $('#category-filter') && $('#category-filter').value;
    rows = rows.filter(tx => {
      const date = String(tx.date || tx.tanggal || '').slice(0, 10);
      const status = tx.status || tx.statusTransaksi || '';
      const type = transactionType(tx);
      const txCategory = transactionCategory(tx);
      const searchable = [tx.id, tx.memberName, tx.namaNasabah, txCategory, type, tx.status].join(' ').toLowerCase();
      return (!text || searchable.includes(text)) && from.every(value => date >= value) && to.every(value => date <= value) &&
        statuses.every(value => String(status).toLowerCase() === value.toLowerCase()) &&
        types.every(value => String(type).toLowerCase() === value.toLowerCase()) &&
        (!category || txCategory.split(',').some(name => name.trim().toLowerCase() === category.toLowerCase()));
    });
    const headers = ['ID', 'Tanggal', 'Nasabah', 'Jenis', 'Kategori', 'Berat (kg)', 'Nilai (Rp)', 'Petugas', 'Status'];
    const csvRows = [headers].concat(rows.map(tx => [tx.id || tx.transactionId, tx.date || tx.tanggal, tx.memberName || tx.namaNasabah, transactionType(tx), transactionCategory(tx), transactionWeight(tx), transactionAmount(tx), tx.officer || tx.petugas, tx.status]));
    const csv = '\uFEFF' + csvRows.map(row => row.map(value => '"' + String(value == null ? '' : value).replace(/"/g, '""') + '"').join(',')).join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    link.download = 'laporan-bank-sampah-' + today() + '.csv'; link.click(); URL.revokeObjectURL(link.href);
  }
  function openMemberModal(member) {
    const editing = !!member;
    $('#modal-root').innerHTML = '<div class="overlay show" id="modal-overlay" style="z-index:60"><section class="card form-card" role="dialog" aria-modal="true" aria-labelledby="modal-title" style="position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(560px,calc(100vw - 28px));max-height:90vh;overflow:auto"><div class="section-title"><h2 id="modal-title">' + (editing ? 'Ubah Nasabah' : 'Tambah Nasabah') + '</h2><button class="icon-button" type="button" data-action="close-modal">×</button></div><form id="member-form"><input type="hidden" name="memberId" value="' + esc(member && member.id || '') + '"><div class="form-grid"><div class="field full"><label>Nama lengkap *</label><input class="input" name="name" required value="' + esc(member && (member.name || member.nama) || '') + '"></div><div class="field"><label>Nomor anggota *</label><input class="input" name="memberNo" required maxlength="50" value="' + esc(member && member.memberNo || '') + '"></div><div class="field"><label>Nomor telepon *</label><input class="input" name="phone" required value="' + esc(member && (member.phone || member.telepon) || '') + '"></div><div class="field"><label>Email</label><input class="input" name="email" type="email" value="' + esc(member && member.email || '') + '"></div><div class="field full"><label>Alamat domisili *</label><textarea class="textarea" name="address" required>' + esc(member && (member.address || member.alamat) || '') + '</textarea></div>' + (editing ? '<div class="field"><label>Status</label><select class="select" name="status"><option ' + (member.status === 'Aktif' ? 'selected' : '') + '>Aktif</option><option ' + (member.status === 'Nonaktif' ? 'selected' : '') + '>Nonaktif</option></select></div><div class="field full"><label>Alasan perubahan *</label><input class="input" name="reason" required minlength="3"></div>' : '<div class="field full"><label class="setting-row"><input type="checkbox" name="consentWA"><span><b>Persetujuan WhatsApp</b><small>Centang hanya jika persetujuan telah diperoleh.</small></span></label><label class="setting-row"><input type="checkbox" name="consentEmail"><span><b>Persetujuan email</b><small>Centang hanya jika persetujuan telah diperoleh.</small></span></label><label class="setting-row"><input type="checkbox" name="consentConfirmed"><span><b>Konfirmasi pencatatan consent</b></span></label></div>') + '</div><div class="inline-actions"><button class="btn" type="submit">' + (editing ? 'Simpan Perubahan' : 'Buat Nasabah') + '</button><button class="btn secondary" type="button" data-action="close-modal">Batal</button></div></form></section></div>';
    $('#member-form').addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const payload = Object.fromEntries(new FormData(form).entries());
      const updating = !!payload.memberId;
      if (!updating) ['consentWA', 'consentEmail', 'consentConfirmed'].forEach(key => { payload[key] = form.elements[key].checked; });
      if (!updating && (payload.consentWA || payload.consentEmail) && !payload.consentConfirmed) return toast('Konfirmasikan pencatatan consent sebelum menyimpan.', true);
      if (!updating) delete payload.memberId;
      const action = updating ? ACTION.membersUpdate : ACTION.membersCreate;
      const button = $('button[type="submit"]', form); setBusy(button, true);
      try { await api(action, payload); toast('Data nasabah berhasil disimpan.'); await loadPage('nasabah'); }
      catch (error) { toast('Gagal menyimpan nasabah: ' + error.message, true); setBusy(button, false); }
    });
  }
  function openCategoryModal(category) {
    const editing = !!category;
    $('#modal-root').innerHTML = '<div class="overlay show" id="modal-overlay" style="z-index:60"><section class="card form-card" role="dialog" aria-modal="true" style="position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(460px,calc(100vw - 28px));max-height:90vh;overflow:auto"><div class="section-title"><h2>' + (editing ? 'Ubah Kategori & Harga' : 'Tambah Kategori') + '</h2><button class="icon-button" type="button" data-action="close-modal">×</button></div><form id="category-form"><input type="hidden" name="categoryId" value="' + esc(category && (category.id || category.categoryId) || '') + '"><div class="form-grid"><div class="field full"><label>Nama kategori *</label><input class="input" name="name" required value="' + esc(category && (category.name || category.nama) || '') + '"></div><div class="field"><label>Satuan *</label><select class="select" name="unit"><option>kg</option><option ' + (category && category.unit === 'buah' ? 'selected' : '') + '>buah</option></select></div><div class="field"><label>Harga per satuan (Rp) *</label><input class="input" name="pricePerUnit" type="number" min="0.01" required value="' + esc(category && (category.pricePerUnit || category.price || category.harga) || '') + '"></div><div class="field"><label>Mulai berlaku *</label><input class="input" name="effectiveFrom" type="date" required value="' + esc(category && (category.effectiveFrom || category.tanggalMulai) || today()) + '"></div><div class="field"><label>Status kategori</label><select class="select" name="active"><option value="true" ' + (!category || category.status !== 'Nonaktif' ? 'selected' : '') + '>Aktif</option><option value="false" ' + (category && category.status === 'Nonaktif' ? 'selected' : '') + '>Nonaktif</option></select></div>' + (editing ? '<div class="field full"><label>Alasan perubahan *</label><input class="input" name="reason" required minlength="3" placeholder="Contoh: penyesuaian daftar harga"></div>' : '') + '</div><div class="notice mt-16">Harga baru ditambahkan sebagai baris harga efektif; histori harga tidak ditimpa.</div><div class="inline-actions"><button class="btn" type="submit">Simpan Kategori & Harga</button><button class="btn secondary" type="button" data-action="close-modal">Batal</button></div></form></section></div>';
    $('#category-form').addEventListener('submit', async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const payload = Object.fromEntries(new FormData(form).entries());
      const updating = !!payload.categoryId;
      const price = { categoryId: payload.categoryId, pricePerUnit: Number(payload.pricePerUnit), effectiveFrom: payload.effectiveFrom };
      const active = payload.active === 'true';
      const button = $('button[type="submit"]', form); setBusy(button, true);
      try {
        let categoryId = payload.categoryId;
        if (updating) {
          await api(ACTION.categoriesUpdate, { categoryId: categoryId, name: payload.name, unit: payload.unit, active: active, reason: payload.reason });
        } else {
          const created = responseData(await api(ACTION.categoriesCreate, { name: payload.name, unit: payload.unit }));
          categoryId = created.id;
          if (!categoryId) throw new Error('Kategori dibuat tetapi ID tidak diterima; periksa data melalui backend sebelum mencoba lagi.');
          price.categoryId = categoryId;
        }
        if (active && price.pricePerUnit > 0) await api(ACTION.pricesCreate, price);
        toast(updating ? 'Kategori diperbarui; harga baru ditambahkan ke histori.' : 'Kategori dan harga berhasil dibuat.');
        await loadPage('kategori');
      } catch (error) { toast('Perubahan kategori/harga belum lengkap: ' + error.message, true); setBusy(button, false); }
    });
  }
  function openUserModal(user) {
    const editing = !!user;
    const linkedIds = state.data.users.map(item => item.memberId).filter(Boolean);
    const options = members().filter(member => !linkedIds.includes(memberId(member)) || memberId(member) === (user && user.memberId))
      .map(member => '<option value="' + esc(memberId(member)) + '" ' + (user && memberId(member) === user.memberId ? 'selected' : '') + '>' + esc(memberName(member) + ' — ' + (member.memberNo || '')) + '</option>').join('');
    $('#modal-root').innerHTML = '<div class="overlay show" style="z-index:60"><section class="card form-card" role="dialog" aria-modal="true" style="position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(520px,calc(100vw - 28px));max-height:90vh;overflow:auto"><div class="section-title"><h2>' + (editing ? 'Ubah / Reset Akun' : 'Buat Akun Pengguna') + '</h2><button class="icon-button" data-action="close-modal">×</button></div><form id="user-form"><input type="hidden" name="userId" value="' + esc(user && user.id || '') + '"><div class="form-grid"><div class="field full"><label>Nama lengkap *</label><input class="input" name="name" required value="' + esc(user && user.name || '') + '"></div><div class="field"><label>Nomor telepon *</label><input class="input" name="phone" required value="' + esc(user && user.phone || '') + '"></div><div class="field"><label>Peran *</label><select class="select" name="role"><option value="admin" ' + (user && user.role === 'admin' ? 'selected' : '') + '>Administrator</option><option value="petugas" ' + (user && user.role === 'petugas' ? 'selected' : '') + '>Petugas</option><option value="nasabah" ' + (user && user.role === 'nasabah' ? 'selected' : '') + '>Nasabah</option></select></div><div class="field full" id="user-member-field"><label for="user-member">Tautkan profil nasabah <span id="member-required-mark"></span></label><select class="select" id="user-member" name="memberId"><option value="">Pilih profil nasabah</option>' + options + '</select></div><div class="field"><label>PIN ' + (editing ? '(kosongkan jika tidak direset)' : '*') + '</label><input class="input" name="pin" type="password" inputmode="numeric" autocomplete="new-password" pattern="[0-9]{6,12}" ' + (editing ? '' : 'required') + ' value="" placeholder="6–12 digit"></div>' + (editing ? '<div class="field"><label>Status akun</label><select class="select" name="status"><option value="Aktif" ' + (user.status === 'Aktif' ? 'selected' : '') + '>Aktif</option><option value="Nonaktif" ' + (user.status === 'Nonaktif' ? 'selected' : '') + '>Nonaktif</option></select></div><div class="field full"><label>Alasan perubahan / reset *</label><input class="input" name="reason" minlength="3" required placeholder="Contoh: permintaan reset PIN"></div>' : '') + '</div><div class="notice mt-16">PIN tidak pernah dibaca kembali, dirender setelah simpan, atau disimpan di browser.</div><div class="inline-actions"><button class="btn" type="submit">' + (editing ? 'Simpan Perubahan' : 'Buat Akun') + '</button><button class="btn secondary" type="button" data-action="close-modal">Batal</button></div></form></section></div>';
    const form = $('#user-form');
    const role = form.elements.role;
    const memberSelect = $('#user-member');
    const updateMemberRequirement = () => {
      const required = role.value === 'nasabah';
      memberSelect.required = required;
      $('#member-required-mark').textContent = required ? '*' : '(khusus akun nasabah)';
      $('#user-member-field').hidden = !required;
      if (!required) memberSelect.value = '';
    };
    role.addEventListener('change', updateMemberRequirement);
    updateMemberRequirement();
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const updating = !!form.elements.userId.value;
      const payload = Object.fromEntries(new FormData(form).entries());
      const pin = payload.pin;
      if (pin && !/^\d{6,12}$/.test(pin)) return toast('PIN harus terdiri dari 6–12 angka.', true);
      if (payload.role === 'nasabah' && !payload.memberId) return toast('Akun nasabah wajib ditautkan ke profil nasabah yang ada.', true);
      if (payload.role !== 'nasabah') payload.memberId = '';
      if (updating && !pin) delete payload.pin;
      const button = $('button[type="submit"]', form); setBusy(button, true, 'Menyimpan akun…');
      try {
        await api(updating ? ACTION.usersUpdate : ACTION.usersCreate, payload);
        form.reset();
        payload.pin = '';
        toast(updating ? 'Akun diperbarui. PIN tidak ditampilkan kembali.' : 'Akun dibuat. PIN tidak disimpan di browser.');
        $('#modal-root').innerHTML = '';
        await loadPage('akun');
      } catch (error) {
        payload.pin = '';
        toast('Akun belum tersimpan: ' + error.message, true);
        setBusy(button, false);
      }
    });
  }
  function openContactModal(contact) {
    const editing = !!contact;
    $('#modal-root').innerHTML = '<div class="overlay show" style="z-index:60"><section class="card form-card" role="dialog" aria-modal="true" style="position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(540px,calc(100vw - 28px));max-height:90vh;overflow:auto"><div class="section-title"><h2>' + (editing ? 'Ubah Kontak CRM' : 'Tambah Kontak CRM') + '</h2><button class="icon-button" data-action="close-modal">×</button></div><form id="contact-form"><input type="hidden" name="contactId" value="' + esc(contact && contact.id || '') + '"><div class="form-grid"><div class="field full"><label>Nama *</label><input class="input" name="name" required value="' + esc(contact && contact.name || '') + '"></div><div class="field"><label>Telepon</label><input class="input" name="phone" value="' + esc(contact && contact.phone || '') + '"></div><div class="field"><label>Email</label><input class="input" type="email" name="email" value="' + esc(contact && contact.email || '') + '"></div><div class="field"><label>Segmen</label><input class="input" name="segment" value="' + esc(contact && contact.segment || 'Umum') + '"></div><div class="field"><label>Tag</label><input class="input" name="tags" value="' + esc(contact && contact.tags || '') + '"></div><div class="field full"><label>Catatan</label><textarea class="textarea" name="notes">' + esc(contact && contact.notes || '') + '</textarea></div><div class="field full"><label class="setting-row"><input type="checkbox" name="consentWA" ' + (contact && contact.consentWA ? 'checked' : '') + '><span><b>Persetujuan WhatsApp</b></span></label><label class="setting-row"><input type="checkbox" name="consentEmail" ' + (contact && contact.consentEmail ? 'checked' : '') + '><span><b>Persetujuan email</b></span></label><label class="setting-row"><input type="checkbox" name="optOut" ' + (contact && contact.optOut ? 'checked' : '') + '><span><b>Opt-Out semua kanal</b></span></label><label class="setting-row"><input type="checkbox" name="consentConfirmed"><span><b>Konfirmasi pencatatan consent</b></span></label></div>' + (editing ? '<div class="field full"><label>Alasan perubahan *</label><input class="input" name="reason" required minlength="3"></div>' : '') + '</div><div class="inline-actions"><button class="btn" type="submit">' + (editing ? 'Simpan Perubahan' : 'Tambah Kontak') + '</button><button class="btn secondary" type="button" data-action="close-modal">Batal</button></div></form></section></div>';
    const form = $('#contact-form');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const payload = Object.fromEntries(new FormData(form).entries());
      const updating = !!payload.contactId;
      ['consentWA', 'consentEmail', 'optOut', 'consentConfirmed'].forEach(key => { payload[key] = form.elements[key].checked; });
      if (payload.optOut) { payload.consentWA = false; payload.consentEmail = false; }
      if (updating && !payload.consentConfirmed) {
        const existing = (state.data.contacts || []).find(item => item.id === payload.contactId) || {};
        ['consentWA', 'consentEmail'].forEach(key => {
          if (payload[key] && existing[key]) delete payload[key];
          else if (payload[key]) toast('Persetujuan baru harus dikonfirmasi secara eksplisit.', true);
        });
        if (payload.consentWA || payload.consentEmail) return;
      }
      if (!updating && (payload.consentWA || payload.consentEmail) && !payload.consentConfirmed) return toast('Konfirmasikan pencatatan consent sebelum menyimpan.', true);
      if (!payload.phone && !payload.email) return toast('Kontak harus memiliki nomor telepon atau email.', true);
      if (!updating) delete payload.contactId;
      const button = $('button[type="submit"]', form); setBusy(button, true);
      try {
        await api(updating ? ACTION.crmContactsUpdate : ACTION.crmContactsCreate, payload);
        toast('Kontak CRM berhasil disimpan.');
        $('#modal-root').innerHTML = '';
        await loadPage('crm');
      } catch (error) { toast('Kontak belum tersimpan: ' + error.message, true); setBusy(button, false); }
    });
  }
  async function openContactInteractions(contact) {
    if (!contact) return toast('Kontak tidak ditemukan.', true);
    const root = $('#modal-root');
    const requestId = 'int-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
    root.dataset.requestId = requestId;
    root.innerHTML = '<div class="overlay show" style="z-index:60"><section class="card form-card" role="dialog" aria-modal="true" style="position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(620px,calc(100vw - 28px));max-height:90vh;overflow:auto"><div class="section-title"><h2>Riwayat interaksi · ' + esc(contact.name) + '</h2><button class="icon-button" data-action="close-modal">×</button></div><p class="muted">Memuat riwayat komunikasi…</p></section></div>';
    try {
      const result = await api(ACTION.crmInteractionsList, { contactId: contact.id, limit: 100, offset: 0 });
      if (root.dataset.requestId !== requestId) return;
      const interactions = asArray(responseData(result));
      const rows = interactions.map(item => '<tr><td>' + esc(item.createdAt ? new Date(item.createdAt).toLocaleString('id-ID') : '—') + '</td><td>' + esc(item.channel || '—') + '</td><td>' + esc(item.direction || '—') + '</td><td>' + esc(item.summary || '—') + '</td></tr>').join('');
      root.innerHTML = '<div class="overlay show" style="z-index:60"><section class="card form-card" role="dialog" aria-modal="true" style="position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(620px,calc(100vw - 28px));max-height:90vh;overflow:auto"><div class="section-title"><h2>Riwayat interaksi · ' + esc(contact.name) + '</h2><button class="icon-button" data-action="close-modal">×</button></div><form id="interaction-form"><div class="form-grid"><div class="field"><label>Kanal *</label><select class="select" name="channel"><option value="TELEPON">Telepon</option><option value="WA">WhatsApp</option><option value="EMAIL">Email</option><option value="KUNJUNGAN">Kunjungan</option><option value="LAINNYA">Lainnya</option></select></div><div class="field"><label>Arah *</label><select class="select" name="direction"><option value="CATATAN">Catatan</option><option value="MASUK">Masuk</option><option value="KELUAR">Keluar</option></select></div><div class="field full"><label>Ringkasan *</label><textarea class="textarea" name="summary" maxlength="500" required></textarea></div><div class="field full"><label>Referensi (opsional)</label><input class="input" name="refId" maxlength="100"></div></div><div class="inline-actions"><button class="btn" type="submit">Simpan Interaksi</button><button class="btn secondary" type="button" data-action="close-modal">Tutup</button></div></form><section class="table-card mt-16"><div class="table-toolbar"><h3>Riwayat tersimpan</h3></div><div class="table-wrap"><table><thead><tr><th>Waktu</th><th>Kanal</th><th>Arah</th><th>Ringkasan</th></tr></thead><tbody>' + (rows || '<tr><td colspan="4">Belum ada interaksi untuk kontak ini.</td></tr>') + '</tbody></table></div></section></section></div>';
      $('#interaction-form').addEventListener('submit', async event => {
        event.preventDefault();
        const form = event.currentTarget;
        const payload = {
          contactId: contact.id,
          channel: form.elements.channel.value,
          direction: form.elements.direction.value,
          summary: form.elements.summary.value.trim(),
          refId: form.elements.refId.value.trim()
        };
        if (!payload.summary) return toast('Ringkasan interaksi wajib diisi.', true);
        const button = $('button[type="submit"]', form);
        setBusy(button, true, 'Menyimpan…');
        try {
          await api(ACTION.crmInteractionsCreate, payload);
          toast('Interaksi dicatat.');
          await openContactInteractions(contact);
        } catch (error) {
          toast('Interaksi belum tersimpan: ' + error.message, true);
          setBusy(button, false);
        }
      });
    } catch (error) {
      if (root.dataset.requestId !== requestId) return;
      root.innerHTML = '';
      toast('Riwayat interaksi gagal dimuat: ' + error.message, true);
    }
  }
  function bindPage() {
    const nav = $('#sidebar');
    const drawer = $('#menu-toggle');
    if (drawer) drawer.addEventListener('click', () => { nav.classList.add('open'); $('#drawer-overlay').classList.add('show'); });
    const overlay = $('#drawer-overlay');
    if (overlay) overlay.addEventListener('click', () => { nav.classList.remove('open'); overlay.classList.remove('show'); });
    const logout = $('#logout');
    if (logout) logout.addEventListener('click', async () => {
      window.BankSampahAPI.clearCache();
      let logoutError = '';
      try { await api(ACTION.logout, {}); } catch (error) { logoutError = error.message; }
      sessionStorage.removeItem('bank-sampah-session');
      state.user = null; state.role = ''; state.token = '';
      state.demoData = null;
      state.cacheStale = false; state.cacheRefreshError = '';
      renderLogin();
      if (logoutError) toast('Sesi lokal dihapus, tetapi server tidak mengonfirmasi logout: ' + logoutError, true);
    });
    const globalSearch = $('#global-search');
    if (globalSearch) globalSearch.addEventListener('keydown', event => {
      if (event.key === 'Enter' && ['admin', 'staff'].includes(currentRole())) {
        event.preventDefault();
        if (state.route !== 'transaksi') location.hash = 'transaksi';
        else { const search = $('#table-search'); if (search) { search.value = globalSearch.value; search.dispatchEvent(new Event('input')); } }
      }
    });
    const period = $('#period-select');
    if (period) period.addEventListener('change', () => {
      state.period = period.selectedIndex === 1 ? '12months' : '7months';
      loadPage('dashboard');
    });
    bindDeposit(); bindWithdrawal();
    if (nav) nav.addEventListener('click', event => {
      if (event.target.closest('a.nav-link')) {
        nav.classList.remove('open');
        if (overlay) overlay.classList.remove('show');
      }
    });
  }
  async function delegatedClick(event) {
    const actionElement = event.target.closest('[data-action]');
    if (!actionElement) return;
    const action = actionElement.dataset.action;
    if (action === 'add-item') {
      const options = categories().filter(c => c.status !== 'Nonaktif').map(c => '<option value="' + esc(c.id || c.categoryId) + '" data-price="' + Number(c.pricePerUnit || c.price || c.harga || 0) + '">' + esc(c.name || c.nama) + ' (' + money(c.pricePerUnit || c.price || c.harga) + '/' + esc(c.unit || 'kg') + ')</option>').join('');
      $('#deposit-items').insertAdjacentHTML('beforeend', '<div class="item-row"><select class="select item-category" required><option value="">Pilih</option>' + options + '</select><input class="input item-weight" type="number" min="0.01" step="0.01" placeholder="0,00" required><span class="item-total">Rp 0</span><button class="remove-item" type="button" data-action="remove-item" aria-label="Hapus baris">×</button></div>');
      updateDepositSummary();
    } else if (action === 'remove-item') {
      const rows = $$('.item-row');
      if (rows.length === 1) return toast('Setoran minimal memiliki satu jenis sampah.');
      actionElement.closest('.item-row').remove(); updateDepositSummary();
    } else if (action === 'choose-photo') $('#scan-file').click();
    else if (action === 'classify-photo') classifyPhoto(actionElement);
    else if (action === 'confirm-scan') {
      if (!state.scanData || !state.scanData.scanId) return toast('Hasil scan tidak tersedia; pilih kategori manual.', true);
      const selectedCategory = $('.item-category');
      if (!selectedCategory || !selectedCategory.value) return toast('Pilih kategori yang akan dikonfirmasi.', true);
      setBusy(actionElement, true, 'Mengonfirmasi…');
      try {
        const response = responseData(await api(ACTION.scanConfirm, { scanId: state.scanData.scanId, categoryId: selectedCategory.value }));
        state.scanConfirmed = response.status === 'Dikonfirmasi';
        state.scanConfirmedCategoryId = response.confirmedCategoryId || selectedCategory.value;
        if (!state.scanConfirmed) throw new Error('Backend tidak mengonfirmasi kategori hasil scan.');
        $('#scan-result').textContent = 'Kategori ' + ((categoryForId(state.scanConfirmedCategoryId) || {}).name || state.scanConfirmedCategoryId) + ' telah dikonfirmasi dan akan ditautkan ke rincian setoran.';
        $('#confirm-scan-button').disabled = true;
        toast('Kategori hasil scan dikonfirmasi.');
      } catch (error) { toast('Kategori scan belum dikonfirmasi: ' + error.message, true); }
      finally { setBusy(actionElement, false); }
    } else if (action === 'ignore-scan') {
      state.scanUsed = false; state.scanConfirmed = false; state.scanData = null; state.scanConfirmedCategoryId = '';
      $('#scan-result').textContent = 'Saran AI diabaikan. Kategori dipilih manual dan foto tidak ditautkan ke setoran.';
      $('#confirm-scan-button').disabled = true;
      $('#ignore-scan-button').hidden = true;
      toast('Lanjutkan dengan pemilihan kategori manual.');
    } else if (action === 'load-member-address') {
      const selectedId = $('#deposit-member').value;
      const reason = $('#address-access-reason').value.trim();
      if (!selectedId) return toast('Pilih nasabah terlebih dahulu.', true);
      if (reason.length < 3) return toast('Alasan akses alamat wajib diisi (minimal 3 karakter).', true);
      setBusy(actionElement, true, 'Memuat dengan audit…');
      try {
        const details = responseData(await api(ACTION.membersGet, { memberId: selectedId, includeAddress: true, reason: reason }));
        state.data.selectedMemberDetail = details;
        $('#member-address-view').value = details.address || 'Alamat domisili belum tersedia.';
        if ($('#location-type').value === 'alamat_nasabah' && details.address) $('#deposit-address').value = details.address;
      } catch (error) { toast('Alamat tidak dapat dimuat: ' + error.message, true); }
      finally { setBusy(actionElement, false); }
    }
    else if (action === 'get-location') {
      if (!$('#gps-consent').checked) return toast('Centang persetujuan lokasi terlebih dahulu.', true);
      if (!navigator.geolocation) { $('#gps-status').textContent = 'Browser tidak mendukung GPS. Isi alamat secara manual.'; return; }
      setBusy(actionElement, true, 'Mengambil lokasi…');
      navigator.geolocation.getCurrentPosition(position => {
        state.coordinates = { latitude: position.coords.latitude, longitude: position.coords.longitude, accuracy: position.coords.accuracy, capturedAt: new Date(position.timestamp).toISOString() };
        $('#gps-status').textContent = 'Lokasi disetujui • akurasi sekitar ' + Math.round(position.coords.accuracy) + ' m. Alamat tetap dapat diperbaiki.';
        toast('Koordinat ditambahkan ke ringkasan setoran.');
        setBusy(actionElement, false);
      }, error => {
        state.coordinates = null;
        $('#gps-status').textContent = error.code === 1 ? 'Izin lokasi ditolak. Masukkan alamat setoran secara manual.' : 'Lokasi tidak tersedia. Masukkan alamat secara manual.';
        toast('GPS tidak tersedia; alamat manual tetap dapat digunakan.', true);
        setBusy(actionElement, false);
      }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
    } else if (action === 'export-csv') exportCsv();
    else if (action === 'print') window.print();
    else if (action === 'reload') loadPage(state.route);
    else if (action === 'new-member') openMemberModal(null);
    else if (action === 'edit-member') openMemberModal(members().find(m => memberId(m) === actionElement.dataset.id));
    else if (action === 'delete-member') {
      const member = members().find(m => memberId(m) === actionElement.dataset.id);
      if (member && window.confirm('Nonaktifkan nasabah ' + memberName(member) + '? Akun tidak akan dihapus permanen.')) {
        try { await api(ACTION.membersUpdate, { memberId: actionElement.dataset.id, status: 'Nonaktif', reason: 'Dinonaktifkan oleh administrator' }); toast('Nasabah dinonaktifkan.'); await loadPage('nasabah'); }
        catch (error) { toast('Tidak dapat menonaktifkan nasabah: ' + error.message, true); }
      }
    } else if (action === 'new-category') openCategoryModal(null);
    else if (action === 'edit-category') openCategoryModal(categories().find(c => (c.id || c.categoryId) === actionElement.dataset.id));
    else if (action === 'delete-category') {
      const category = categories().find(c => (c.id || c.categoryId) === actionElement.dataset.id);
      if (category && window.confirm('Nonaktifkan kategori ' + (category.name || category.nama) + '?')) {
        try { await api(ACTION.categoriesUpdate, { categoryId: actionElement.dataset.id, active: false, reason: 'Kategori dinonaktifkan oleh administrator' }); toast('Kategori dinonaktifkan.'); await loadPage('kategori'); }
        catch (error) { toast('Tidak dapat mengubah kategori: ' + error.message, true); }
      }
    } else if (action === 'new-user') openUserModal(null);
    else if (action === 'edit-user') openUserModal((state.data.users || []).find(item => item.id === actionElement.dataset.id));
    else if (action === 'new-contact') openContactModal(null);
    else if (action === 'edit-contact') openContactModal((state.data.contacts || []).find(item => item.id === actionElement.dataset.id));
    else if (action === 'contact-interactions') openContactInteractions((state.data.contacts || []).find(item => item.id === actionElement.dataset.id));
    else if (action === 'close-modal') { state.reviewTarget = null; $('#modal-root').dataset.requestId = ''; $('#modal-root').innerHTML = ''; }
    else if (action === 'review-deposit' || action === 'review-withdrawal') {
      state.reviewTarget = { type: action === 'review-deposit' ? 'deposit' : 'withdrawal', id: actionElement.dataset.id };
      $('#modal-root').innerHTML = '<div class="overlay show" style="z-index:60"><section class="card form-card" role="dialog" aria-modal="true" style="position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(460px,calc(100vw - 28px))"><div class="section-title"><h2>Tinjau ' + (state.reviewTarget.type === 'deposit' ? 'Setoran' : 'Penarikan') + '</h2><button class="icon-button" data-action="close-modal">×</button></div><p>ID transaksi: <b>' + esc(state.reviewTarget.id) + '</b></p><div class="field"><label for="review-reason">Alasan penolakan (wajib jika menolak)</label><textarea class="textarea" id="review-reason" maxlength="300"></textarea></div><div class="inline-actions"><button class="btn" data-action="submit-review" data-decision="approve">Setujui</button><button class="btn danger" data-action="submit-review" data-decision="reject">Tolak</button><button class="btn secondary" data-action="close-modal">Batal</button></div></section></div>';
    } else if (action === 'submit-review') {
      if (!state.reviewTarget || !['admin', 'staff'].includes(currentRole())) return toast('Aksi tinjau tidak diizinkan.', true);
      const decision = actionElement.dataset.decision;
      const reason = decision === 'reject' ? ($('#review-reason').value || '').trim() : 'Disetujui oleh petugas.';
      if (decision === 'reject' && reason.length < 3) return toast('Alasan penolakan wajib minimal 3 karakter.', true);
      if (!window.confirm('Konfirmasi ' + (decision === 'approve' ? 'persetujuan' : 'penolakan') + ' transaksi ' + state.reviewTarget.id + '?')) return;
      const target = state.reviewTarget;
      const reviewData = target.type === 'deposit'
        ? { depositId: target.id, decision: decision, reason: reason }
        : { withdrawalId: target.id, decision: decision, reason: reason };
      setBusy(actionElement, true, 'Meninjau…');
      try {
        const result = responseData(await api(target.type === 'deposit' ? ACTION.depositsReview : ACTION.withdrawalsReview, reviewData));
        state.reviewTarget = null;
        toast('Transaksi diperbarui: ' + (result.status || (decision === 'approve' ? 'Disetujui' : 'Ditolak')) + '.');
        $('#modal-root').innerHTML = '';
        await loadPage(state.route);
      } catch (error) { toast('Transaksi belum ditinjau: ' + error.message, true); setBusy(actionElement, false); }
    } else if (action === 'transaction-detail') {
      const tx = asArray(state.data.transactions).find(item => (item.id || item.transactionId) === actionElement.dataset.id) ||
        asArray(state.data.profile && state.data.profile.transactions).find(item => (item.id || item.transactionId) === actionElement.dataset.id);
      if (!tx) return toast('Detail transaksi tidak tersedia pada data yang dimuat.', true);
      const detail = '<div class="notice"><b>' + transactionType(tx) + ' • ' + esc(tx.id || tx.transactionId) + '</b><br>Nasabah: ' + esc(tx.memberName || tx.namaNasabah) + '<br>Tanggal: ' + esc(tx.date || tx.tanggal) + '<br>Kategori: ' + esc(transactionCategory(tx)) + '<br>Berat: ' + esc(transactionWeight(tx)) + ' kg<br>Nilai: ' + money(transactionAmount(tx)) + '<br>Status: ' + esc(tx.status || '—') + (tx.location && tx.location.address ? '<br>Lokasi setoran: ' + esc(tx.location.address) : '') + '</div>';
      $('#modal-root') && ($('#modal-root').innerHTML = '<div class="overlay show" style="z-index:60"><section class="card form-card" style="position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(500px,calc(100vw - 28px))"><div class="section-title"><h2>Detail Transaksi</h2><button class="icon-button" data-action="close-modal">×</button></div>' + detail + '<div class="inline-actions"><button class="btn secondary" data-action="print">Cetak</button><button class="btn" data-action="close-modal">Tutup</button></div></section></div>');
    }
  }
  function bindSettings() {
    const form = $('#settings-form');
    if (!form) return;
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const payload = {
        emailEnabled: form.elements.emailEnabled.checked,
        waEnabled: form.elements.waEnabled.checked
      };
      const button = $('button[type="submit"]', form); setBusy(button, true, 'Menyimpan…');
      try { await api(ACTION.notificationsSettings, payload); toast('Preferensi notifikasi tersimpan di server.'); await loadPage('pengaturan'); }
      catch (error) { toast('Tidak dapat menyimpan preferensi: ' + error.message, true); setBusy(button, false); }
    });
  }
  function bindCrm() {
    const settingsForm = $('#crm-settings-form');
    if (settingsForm) settingsForm.addEventListener('submit', async event => {
      event.preventDefault();
      const payload = { emailEnabled: settingsForm.elements.emailEnabled.checked, waEnabled: settingsForm.elements.waEnabled.checked };
      const button = $('button[type="submit"]', settingsForm); setBusy(button, true, 'Menyimpan…');
      try { await api(ACTION.notificationsSettings, payload); toast('Pengaturan kanal tersimpan.'); await loadPage('crm'); }
      catch (error) { toast('Pengaturan kanal gagal disimpan: ' + error.message, true); setBusy(button, false); }
    });
    const campaign = $('#campaign-form');
    if (campaign) campaign.addEventListener('submit', async event => {
      event.preventDefault();
      const selected = Array.from(campaign.elements.contactIds.selectedOptions).map(option => option.value);
      if (!selected.length) return toast('Pilih setidaknya satu kontak.', true);
      if (!campaign.elements.confirmConsent.checked) return toast('Konfirmasi consent penerima wajib dicentang.', true);
      const payload = {
        name: campaign.elements.name.value.trim(),
        channel: campaign.elements.channel.value,
        subject: campaign.elements.subject.value.trim(),
        message: campaign.elements.message.value.trim(),
        contactIds: selected,
        confirmConsent: true
      };
      if (!payload.name || !payload.message) return toast('Nama dan pesan kampanye wajib diisi.', true);
      if (!navigator.onLine) return toast('Kampanye tidak dapat dimasukkan ke antrean saat offline.', true);
      const button = $('button[type="submit"]', campaign); setBusy(button, true, 'Mengirim antrean…');
      try {
        const result = responseData(await api(ACTION.crmCampaignQueue, payload));
        toast('Antrean backend dibuat: ' + number(result.queued) + ' penerima, ' + number(result.skipped) + ' dilewati.');
        await loadPage('crm');
      } catch (error) { toast('Kampanye tidak masuk antrean: ' + error.message, true); setBusy(button, false); }
    });
    const search = $('#contact-search');
    if (search) search.addEventListener('input', () => {
      const query = search.value.toLowerCase();
      const found = (state.data.contacts || []).filter(item => [item.name, item.phone, item.email, item.segment, item.tags].join(' ').toLowerCase().includes(query));
      const tbody = $('#contact-body');
      tbody.innerHTML = found.map(contact => '<tr><td>' + personCell(contact.name, contact.segment || '') + '</td><td>' + esc(contact.phone || contact.email || '—') + '</td><td>' + (contact.consentWA ? '<span class="status approved">WA setuju</span>' : '<span class="status">WA —</span>') + ' ' + (contact.consentEmail ? '<span class="status approved">Email setuju</span>' : '<span class="status">Email —</span>') + '</td><td>' + (contact.optOut ? '<span class="status rejected">Opt-Out</span>' : '<span class="status approved">Aktif</span>') + '</td><td><button class="action-link" data-action="edit-contact" data-id="' + esc(contact.id) + '">Ubah</button></td></tr>').join('') || '<tr><td colspan="5">' + empty('⌕', 'Kontak tidak ditemukan.') + '</td></tr>';
    });
  }
  function renderLogin(error) {
    $('#app').innerHTML = loginPage(error);
    bindLogin();
  }
  async function restoreSession() {
    if (state.demo) { renderLogin(); return; }
    try {
      const stored = JSON.parse(sessionStorage.getItem('bank-sampah-session') || 'null');
      if (stored && stored.token) {
        state.token = stored.token;
        const result = await api(ACTION.authMe, {});
        const account = responseData(result);
        if (!account || !account.role) throw new Error('Profil sesi tidak valid.');
        state.user = {
          id: account.id || account.userId || '',
          name: account.name || 'Pengguna',
          role: account.role,
          memberId: account.memberId || ''
        };
        state.role = String(account.role).toLowerCase();
        if (state.role === 'petugas') state.role = 'staff';
        if (state.role === 'nasabah') state.role = 'member';
        if (!['admin', 'staff', 'member'].includes(state.role)) throw new Error('Peran akun tidak dikenali.');
        sessionStorage.setItem('bank-sampah-session', JSON.stringify({ token: state.token, user: state.user, role: state.role }));
        await loadPage(state.route);
        return;
      }
    } catch (error) {
      state.token = ''; state.user = null; state.role = '';
      window.BankSampahAPI.clearCache();
      sessionStorage.removeItem('bank-sampah-session');
      renderLogin('Sesi tidak valid atau kedaluwarsa. Silakan masuk kembali.');
      return;
    }
    renderLogin();
  }
  document.addEventListener('click', delegatedClick);
  window.addEventListener('bank-sampah-cache-refresh-error', event => {
    const detail = event.detail || {};
    state.cacheStale = true;
    state.cacheRefreshError = detail.message || 'Penyegaran gagal.';
    toast('Pembaruan data gagal' + (detail.action ? ' (' + detail.action + ')' : '') + ': ' + state.cacheRefreshError, true);
  });
  window.addEventListener('hashchange', () => {
    const route = location.hash.slice(1) || 'dashboard';
    if (state.token || state.demo) loadPage(route);
  });
  window.addEventListener('online', () => { const banner = $('#network-banner'); if (banner) banner.remove(); });
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(error => {
      console.error('PWA service worker registration failed:', error);
      toast('PWA offline belum tersedia. Aplikasi tetap dapat dipakai saat online.', true);
    }));
  }
  restoreSession();
}());
