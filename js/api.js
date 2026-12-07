(function () {
  const ACTIONS = Object.freeze({
    login: 'auth.login',
    register: 'auth.register',
    authMe: 'auth.me',
    logout: 'auth.logout',
    dashboardSummary: 'dashboard.summary',
    membersGet: 'members.get',
    membersCreate: 'members.create',
    membersUpdate: 'members.update',
    transactionsList: 'transactions.list',
    reportsSummary: 'reports.summary',
    reportsTransactions: 'reports.transactions',
    depositsCreate: 'deposits.create',
    depositsList: 'deposits.list',
    depositsReview: 'deposits.review',
    scanClassify: 'scan.classify',
    scanConfirm: 'scan.confirm',
    withdrawalCreate: 'withdrawals.create',
    withdrawalsList: 'withdrawals.list',
    withdrawalsReview: 'withdrawals.review',
    membersList: 'members.list',
    usersList: 'users.list',
    usersCreate: 'users.create',
    usersUpdate: 'users.update',
    categoriesList: 'categories.list',
    categoriesCreate: 'categories.create',
    categoriesUpdate: 'categories.update',
    pricesList: 'prices.list',
    pricesCreate: 'prices.create',
    notificationsList: 'notifications.list',
    notificationsTelemetry: 'notifications.telemetry',
    notificationsSettings: 'notifications.settings',
    crmContactsList: 'crm.contacts.list',
    crmContactsCreate: 'crm.contacts.create',
    crmContactsUpdate: 'crm.contacts.update',
    crmInteractionsList: 'crm.interactions.list',
    crmInteractionsCreate: 'crm.interactions.create',
    crmCampaignsList: 'crm.campaigns.list',
    crmCampaignQueue: 'crm.campaign.queue'
  });
  const cache = new Map();
  const inflight = new Map();
  const CACHE_TTL = 20000;
  let cacheGeneration = 0;
  const MUTATIONS = new Set([
    ACTIONS.depositsCreate, ACTIONS.depositsReview, ACTIONS.scanConfirm, ACTIONS.withdrawalCreate, ACTIONS.withdrawalsReview,
    ACTIONS.membersCreate, ACTIONS.membersUpdate, ACTIONS.usersCreate, ACTIONS.usersUpdate, ACTIONS.register,
    ACTIONS.categoriesCreate, ACTIONS.categoriesUpdate, ACTIONS.pricesCreate, ACTIONS.notificationsSettings,
    ACTIONS.crmContactsCreate, ACTIONS.crmContactsUpdate, ACTIONS.crmInteractionsCreate, ACTIONS.crmCampaignQueue
  ]);
  const SAFE_CACHE = new Set([
    ACTIONS.dashboardSummary, ACTIONS.membersList, ACTIONS.transactionsList, ACTIONS.depositsList,
    ACTIONS.withdrawalsList, ACTIONS.reportsSummary, ACTIONS.reportsTransactions, ACTIONS.categoriesList,
    ACTIONS.pricesList, ACTIONS.usersList,
    ACTIONS.notificationsList, ACTIONS.notificationsTelemetry, ACTIONS.crmContactsList, ACTIONS.crmInteractionsList,
    ACTIONS.crmCampaignsList, ACTIONS.notificationsSettings
  ]);
  function isSafeRead(action, data) {
    return SAFE_CACHE.has(action) && (action !== ACTIONS.notificationsSettings || !data || Object.keys(data).length === 0);
  }
  function isMutation(action, data) {
    return MUTATIONS.has(action) && (action !== ACTIONS.notificationsSettings || !!(data && Object.keys(data).length));
  }
  function cacheKey(action, data, token) {
    return JSON.stringify([token || '', action, data === undefined ? null : data]);
  }
  function withCacheMeta(result, meta) {
    const copy = Object.assign({}, result);
    copy.meta = Object.assign({}, result && result.meta || {}, meta || {});
    return copy;
  }
  function invalidateReadCache() {
    cache.clear();
    cacheGeneration += 1;
    inflight.clear();
  }

  function endpoint() {
    const url = window.APP_CONFIG && String(window.APP_CONFIG.GAS_URL || '').trim();
    if (!url) throw new Error('Backend belum dikonfigurasi. Isi GAS_URL pada frontend/js/config.js sebelum digunakan.');
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' || parsed.hostname !== 'script.google.com' || !/^\/macros\/s\/[^/]+\/exec\/?$/.test(parsed.pathname)) {
        throw new Error('GAS_URL harus berupa URL HTTPS Web App Google Apps Script yang valid.');
      }
    } catch (error) {
      if (error.message.indexOf('GAS_URL') >= 0) throw error;
      throw new Error('Format GAS_URL tidak valid.');
    }
    return url;
  }

  async function send(action, data, token) {
    const url = endpoint();
    const body = { action: action };
    if (token) body.token = token;
    if (data !== undefined) {
      body.data = data;
      if (action === ACTIONS.depositsCreate && data.location && data.location.locationAt) {
        body.data = Object.assign({}, data, {
          location: Object.assign({}, data.location, { timestamp: data.location.locationAt })
        });
        delete body.data.location.locationAt;
      }
    }
    let response;
    try {
      response = await fetch(url, {
        method: 'POST',
        mode: 'cors',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(body)
      });
    } catch (error) {
      throw new Error('Tidak dapat terhubung ke server. Periksa koneksi internet dan izin CORS GAS.');
    }
    let result;
    try {
      result = await response.json();
    } catch (error) {
      throw new Error('Respons backend bukan JSON yang valid. Pastikan doPost GAS mengembalikan JSON.');
    }
    if (!response.ok) throw new Error((result && result.message) || 'Server gagal memproses permintaan (' + response.status + ').');
    if (!result || result.success !== true) throw new Error((result && result.message) || 'Permintaan tidak berhasil.');
    return result;
  }

  async function request(action, data, token) {
    const key = cacheKey(action, data, token);
    const safeRead = isSafeRead(action, data);
    if (safeRead) {
      const cached = cache.get(key);
      if (cached && Date.now() - cached.time < CACHE_TTL) return cached.result;
      if (cached) {
        if (!inflight.has(key)) {
          const generation = cacheGeneration;
          let refresh;
          refresh = send(action, data, token).then(result => {
            if (generation === cacheGeneration) cache.set(key, { time: Date.now(), result: result });
            return result;
          }).catch(error => {
            if (generation === cacheGeneration) {
              cache.set(key, Object.assign({}, cached, { refreshError: error.message }));
              window.dispatchEvent(new CustomEvent('bank-sampah-cache-refresh-error', { detail: { action: action, message: error.message } }));
            }
          }).finally(() => { if (inflight.get(key) === refresh) inflight.delete(key); });
          inflight.set(key, refresh);
        }
        return withCacheMeta(cached.result, {
          stale: true,
          refreshing: true,
          refreshError: cached.refreshError || ''
        });
      }
    }
    if (safeRead && inflight.has(key)) return inflight.get(key);
    const generation = cacheGeneration;
    let promise;
    promise = send(action, data, token).then(result => {
      if (safeRead && generation === cacheGeneration) cache.set(key, { time: Date.now(), result: result });
      if (isMutation(action, data)) invalidateReadCache();
      return result;
    }).finally(() => { if (inflight.get(key) === promise) inflight.delete(key); });
    if (safeRead) inflight.set(key, promise);
    return promise;
  }

  window.BankSampahAPI = Object.freeze({
    actions: ACTIONS,
    request: request,
    clearCache: invalidateReadCache,
    isConfigured: function () { return !!(window.APP_CONFIG && String(window.APP_CONFIG.GAS_URL || '').trim()); }
  });
}());
