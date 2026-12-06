import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';

const link = new URLSearchParams(location.hash.slice(1));
let settingPassword = ['invite', 'recovery'].includes(link.get('type'));
const authStorageKey = 'sb-ffltgwghqldxereumjap-auth-token';
const clientKey = Symbol.for("grandcrest.supabase.");
const db = globalThis[clientKey] ??= createClient(
  'https://ffltgwghqldxereumjap.supabase.co',
  'sb_publishable_R9YFz2lfDO0fWaZF6dJklQ_f0Vb7jx5',
  { auth: { storageKey: authStorageKey } }
);
const get = (id) => document.getElementById(id);
const currentUrl = new URL(location.href);
if (currentUrl.searchParams.get('portal') === 'staff') {
  currentUrl.searchParams.delete('portal');
  currentUrl.searchParams.set('view', 'staff');
  history.replaceState(history.state, '', currentUrl);
}
const dashboardPanels = [...document.querySelectorAll('[data-bank-panel]')];
const dashboardLinks = [...document.querySelectorAll('[data-bank-view]')];
const routingReference = get('transfer-routing-reference').textContent;
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const dollars = (cents) => money.format(cents / 100);
const productName = (kind) => kind === 'savings' ? 'Savings' : 'Checking';
const profileName = (row) => row.profile_type === 'business' ? 'Business' : 'Personal';
const productNumber = (row, kind) => kind === 'savings' ? row?.savings_number : row?.account_number;
const products = (rows) => rows.flatMap((row) => [
  { owner: row.id, paused: row.outgoing_paused, number: row.account_number, previous: row.previous_account_number, balance: row.balance, label: `${profileName(row)} checking`, business: row.business_name },
  { number: row.savings_number, balance: row.savings_balance, label: `${profileName(row)} savings`, business: row.business_name }
]);
const legacyBanks = new Map([['north', 'Example bank A'], ['harbor', 'Example bank B'], ['desk', 'Grandcrest clearing example']]);
const usesBankDirectory = (method) => method === 'wire' || method === 'ach';
const withdrawalMethods = {
  wire: { label: 'Wire transfer' },
  ach: { label: 'ACH transfer' },
  paypal: { label: 'PayPal', destinationCode: 'paypal-sandbox', destinationLabel: 'Internal PayPal reference' },
  zelle: { label: 'Zelle', destinationCode: 'zelle-sandbox', destinationLabel: 'Internal Zelle reference' },
  crypto: { label: 'Bitcoin conversion', destinationCode: 'crypto-sandbox', destinationLabel: 'Internal Bitcoin reference' },
  card: { label: 'Debit card payout', destinationCode: 'card-sandbox', destinationLabel: 'Internal debit card reference' }
};
function withdrawalDestination(row) {
  const method = withdrawalMethods[row.method];
  const preset = method.destinationCode === row.destination
    ? `${method.destinationLabel} (${row.destination})` : '';
  const destination = row.destination_bank_name || legacyBanks.get(row.destination) || preset || 'Withdrawal destination';
  if (usesBankDirectory(row.method)) {
    if (row.recipient_routing_number && row.recipient_account_last_four) {
      const lastFour = row.recipient_account_last_four;
      return `${destination} · Routing ${row.recipient_routing_number} · Account ending in ${lastFour}`;
    }
    return `${destination} · Recipient routing and account numbers unavailable for this request.`;
  }
  return destination;
}

function withdrawalDetails(row) {
  return `${dollars(row.cents)} · ${withdrawalMethods[row.method].label} · ${withdrawalDestination(row)} · ${row.status}`;
}

function renderActivityEntry(item, row, formatter) {
  const summary = document.createElement('div');
  summary.className = 'activity-entry';
  const title = document.createElement('strong');
  title.textContent = row.title;
  const amount = document.createElement('strong');
  amount.className = 'activity-amount';
  amount.textContent = dollars(row.cents);
  const date = document.createElement('time');
  date.dateTime = row.date;
  date.textContent = formatter.format(new Date(row.date));
  summary.append(title, amount, date);
  if (row.status) {
    const badge = document.createElement('span');
    badge.className = 'activity-status';
    badge.dataset.status = row.status;
    badge.textContent = row.status;
    summary.append(badge);
  }
  item.append(summary);
  if (row.detail) {
    const details = document.createElement('details');
    const toggle = document.createElement('summary');
    toggle.textContent = row.status ? 'Destination details' : 'Adjustment details';
    const text = document.createElement('p');
    text.textContent = row.detail;
    details.append(toggle, text);
    item.append(details);
  }
}
const showMessage = (message) => { get('message').textContent = message; };
if (link.has('error_code')) {
  showMessage('This confirmation link could not be used. Sign in if you already confirmed, or contact your administrator.');
}
let activeUser;
let signingOut = false;
let generation = 0;
let supportStaff = false;
let supportPoll;
let supportVersion = 0;
let displayedMessages = '';
let staffData;
let profileUserId;
let savedProfilePreferences = {};
const photoKey = (id) => `grandcrest-profile-photo:${id}`;

function showProfilePhoto(source) {
  const photo = get('profile-photo');
  photo.hidden = !source;
  if (source) photo.src = source;
  else photo.removeAttribute('src');
  get('profile-photo-remove').hidden = !source;
}

get('profile-photo-input').addEventListener('change', async (event) => {
  const picker = event.currentTarget;
  const file = picker.files[0];
  const userId = activeUser?.id;
  picker.value = '';
  if (!file || !userId) return;
  const status = get('profile-photo-status');
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) {
    status.textContent = 'Choose a JPG, PNG, or WebP image up to 5 MB.';
    return;
  }

  picker.disabled = true;
  try {
    const image = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const edge = Math.min(image.width, image.height);
    canvas.getContext('2d').drawImage(image, (image.width - edge) / 2, (image.height - edge) / 2, edge, edge, 0, 0, 256, 256);
    image.close();
    if (activeUser?.id !== userId) return;
    const source = canvas.toDataURL('image/webp', 0.85);
    localStorage.setItem(photoKey(userId), source);
    showProfilePhoto(source);
    status.textContent = 'Profile picture saved.';
  } catch {
    if (activeUser?.id === userId) status.textContent = 'Could not save this picture in your browser.';
  } finally {
    picker.disabled = false;
  }
});

get('profile-photo-remove').addEventListener('click', () => {
  if (!activeUser) return;
  localStorage.removeItem(photoKey(activeUser.id));
  showProfilePhoto();
  get('profile-photo-status').textContent = 'Profile picture removed.';
});
let supportAccountNumbers = new Map();
let dashboardReady = false;
let dashboardRole = {};

async function unwrap(result) {
  const { data, error } = await result;
  if (error) throw error;
  return data;
}

async function readRows(query) {
  const rows = [];
  const size = 500;
  for (let offset = 0; ; offset += size) {
    const page = await unwrap(query.range(offset, offset + size - 1));
    rows.push(...page);
    if (page.length < size) return rows;
  }
}

function toCents(value) {
  const parts = /^(\d{1,11})(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!parts) throw new Error('Enter a positive amount with up to two decimal places.');
  const cents = Number(parts[1]) * 100 + Number((parts[2] || '').padEnd(2, '0'));
  if (cents < 1 || cents > 1000000000000) throw new Error('Amount is outside the allowed range.');
  return cents;
}

function fillList(id, rows, render, empty) {
  const list = get(id);
  list.replaceChildren();
  for (const row of rows) {
    const item = document.createElement('li');
    render(item, row);
    list.append(item);
  }
  if (!rows.length) {
    const item = document.createElement('li');
    item.textContent = empty;
    list.append(item);
  }
}

async function refresh() {
  const version = ++generation;
  const user = activeUser;
  get('login').hidden = Boolean(user);
  get('logout').hidden = !user;
  get('setup').hidden = !user || !settingPassword;
  if (!user || settingPassword) {
    dashboardReady = false;
    applyDashboardView();
    get('staff-link').hidden = true;
    get('assigned-link').hidden = true;
    get('edit-profile').reset();
    get('profile-status').textContent = '';
    profileUserId = undefined;
    savedProfilePreferences = {};
    showProfilePhoto();
    get('profile-photo-status').textContent = '';
    staffData = undefined;
    supportStaff = false;
    supportAccountNumbers.clear();
    return;
  }
  await unwrap(db.rpc('gc_enroll'));
  await unwrap(db.rpc('gc_seed_profile'));
  const [account, admin, staff, transfers, adjustments, withdrawals, profile] = await Promise.all([
    unwrap(db.from('gc_accounts').select('*').eq('id', user.id).single()),
    unwrap(db.from('gc_admins').select('id').eq('id', user.id).maybeSingle()),
    unwrap(db.from('gc_staff').select('id').eq('id', user.id).maybeSingle()),
    readRows(db.from('gc_transfers').select('*').order('created_at', { ascending: false }).order('id')),
    readRows(db.from('gc_adjustments').select('*').order('created_at', { ascending: false }).order('id')),
    readRows(db.from('gc_withdrawals').select('*').order('created_at', { ascending: false }).order('id')),
    unwrap(db.from('gc_profiles').select('*').eq('id', user.id).single())
  ]);
  const [accounts, roster, assigned] = await Promise.all([
    admin ? readRows(db.from('gc_accounts').select(
      'id,account_number,previous_account_number,balance,savings_number,savings_balance,profile_type,business_name'
      + (typeof account.outgoing_paused === 'boolean' ? ',outgoing_paused' : '')
      + (account.membership_id != null ? ',membership_id' : '')
    ).order('account_number')) : [],
    admin ? unwrap(db.rpc('gc_staff_roster')) : [],
    staff ? readRows(db.rpc('gc_assigned_account_products')) : []
  ]);
  if (version !== generation) return;
  supportStaff = Boolean(admin || staff);
  supportAccountNumbers = new Map([...accounts, ...assigned].map(({ id, account_number }) => [id, account_number]));
  dashboardRole = { staff: Boolean(admin), assigned: Boolean(staff) };
  get('staff-link').hidden = !admin;
  get('assigned-link').hidden = !staff;
  if (staff) {
    fillList('assigned-accounts', products(assigned), (item, row) => {
      item.textContent = `${row.business ? row.business + ' · ' : ''}${row.label} · ${row.number} · ${dollars(row.balance)}`;
    }, 'You have no assigned customers yet.');
  }
  get('balance').textContent = dollars(account.balance);
  get('combined-balance').textContent = dollars(Number(account.balance) + Number(account.savings_balance));
  get('checking-title').textContent = `${profileName(account)} checking`;
  get('savings-title').textContent = `${profileName(account)} savings`;
  get('profile-greeting').hidden = !profile.display_name;
  get('profile-greeting').textContent = profile.display_name ? `Welcome, ${profile.display_name}` : '';
  get('profile-summary-name').textContent = profile.display_name || 'Grandcrest member';
  get('membership-details').hidden = account.membership_id == null;
  get('membership-id').textContent = account.membership_id ?? '';
  get('profile-email').textContent = user.email || '';
  get('profile-account-type').textContent = account.business_name || `${profileName(account)} profile`;
  savedProfilePreferences = profile;
  if (profileUserId !== user.id) {
    try {
      showProfilePhoto(localStorage.getItem(photoKey(user.id)));
    } catch {
      showProfilePhoto();
    }
    const fields = get('edit-profile').elements;
    const registration = user.user_metadata?.profile_name_parts;
    const savedNames = profile.first_name
      ? profile
      : registration?.display_name === profile.display_name ? registration : {};
    for (const key of ['first_name', 'middle_name', 'last_name', 'suffix']) {
      fields.namedItem(key).value = savedNames[key] || '';
    }
    for (const key of ['age_range', 'time_zone', 'checking_nickname', 'savings_nickname']) {
      const field = fields.namedItem(key);
      if (field) field.value = profile[key] || '';
    }
    for (const key of contactFields) {
      const field = fields.namedItem(key);
      if (field) field.value = user.user_metadata?.contact_details?.[key] ?? '';
      if (key === 'country' && field?.tagName === 'SELECT' && !field.value) {
        const savedCountry = user.user_metadata?.contact_details?.country?.trim().toLowerCase();
        const match = Array.from(field.options).find((option) =>
          option.value && option.textContent.trim().toLowerCase() === savedCountry
        );
        if (match) field.value = match.value;
      }
    }
    profileUserId = user.id;
  }
  get('account-owner').hidden = !account.business_name;
  get('account-owner').textContent = account.business_name || '';
  get('savings-balance').textContent = dollars(account.savings_balance);
  get('savings-number').textContent = account.savings_number;
  get('account-number').textContent = account.account_number || 'Pending setup';
  get('copy-number').hidden = !account.account_number;
  get('copy-savings').hidden = !account.savings_number;
  get('send').querySelector('button').disabled = !account.account_number;
  get('adjust').querySelector('button').disabled = !account.account_number;
  if (!account.account_number) showMessage('Account numbers are pending setup. Transfers and balance adjustments will be available once setup is complete.');
  const activityDate = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium', timeZone: profile.time_zone === 'device' ? undefined : profile.time_zone
  });
  const ownWithdrawals = withdrawals.filter((row) => row.account_id === user.id);
  get('pending-requests').textContent =
    transfers.filter((row) => row.sender === user.id && row.status === 'pending').length +
    ownWithdrawals.filter((row) => row.status === 'pending').length;
  const history = [
    ...transfers.filter((t) => t.sender === user.id || (t.recipient === user.id && t.status === 'approved'))
      .map((t) => ({
        date: t.created_at,
        cents: t.cents,
        status: t.status,
        detail: t.status,
        title: t.sender === user.id && t.recipient === user.id
          ? `${productName(t.source_product)} to ${productName(t.destination_product)}`
          : t.sender === user.id ? 'Sent from ' + productName(t.source_product) : 'Received in ' + productName(t.destination_product)
      })),
    ...adjustments.filter((a) => a.account_id === user.id)
      .map((a) => ({ date: a.created_at, title: `${productName(a.product)} adjustment`, cents: a.cents, detail: a.reason }))
  ].sort((a, b) => b.date.localeCompare(a.date));
  fillList('history', history, (item, row) => {
    renderActivityEntry(item, { ...row, detail: row.status ? '' : row.detail }, activityDate);
  }, 'No activity yet.');
  fillList('withdrawal-history', ownWithdrawals, (item, row) => {
    renderActivityEntry(item, {
      title: `${withdrawalMethods[row.method].label} · ${productName(row.product)}`,
      date: row.created_at, cents: row.cents, status: row.status, detail: withdrawalDestination(row)
    }, activityDate);
  }, 'No withdrawal requests yet.');
  const recentActivity = [
    ...history,
    ...ownWithdrawals.map((row) => ({
      date: row.created_at,
      title: `${productName(row.product)} withdrawal`,
      cents: row.cents,
      detail: `${withdrawalMethods[row.method].label} · ${row.status}`
    }))
  ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5);
  fillList('recent-activity', recentActivity, (item, row) => {
    const date = document.createElement('time');
    date.dateTime = row.date;
    date.textContent = activityDate.format(new Date(row.date));
    const description = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = row.title;
    const detail = document.createElement('small');
    detail.textContent = row.detail;
    description.append(title, detail);
    const amount = document.createElement('strong');
    amount.className = 'recent-amount';
    amount.textContent = dollars(row.cents);
    item.append(description, date, amount);
  }, 'No activity yet.');
  dashboardReady = true;
  applyDashboardView();
  if (!admin) {
    staffData = undefined;
    return;
  }
  const accountNumbers = new Map(accounts.map(({ id, account_number }) => [id, account_number]));
  staffData = { accounts, transfers, adjustments, withdrawals, accountNumbers, roster, byOwner: new Map(accounts.map((row) => [row.id, row])) };
  get('staff-account-count').textContent = accounts.length * 2;
  const pending = transfers.filter(({ status }) => status === 'pending').length;
  get('staff-pending-count').textContent = pending;
  get('staff-reviewed-count').textContent = transfers.length - pending;
  renderStaffLists();
  renderStaffManagement();
}

function renderStaffLists() {
  if (!staffData) return;
  const { accounts, transfers, adjustments, withdrawals, byOwner } = staffData;
  const accountSearch = get('staff-account-search').value.trim();
  const transferStatus = get('staff-transfer-status').value;
  const auditType = get('staff-audit-type').value;
  const matches = products(accounts.filter((row) => !accountSearch ||
    [row.account_number, row.previous_account_number, row.savings_number, row.membership_id]
      .some((value) => String(value ?? '').includes(accountSearch))));
  fillList('accounts', matches, (item, row) => {
    item.textContent = `${row.business ? row.business + ' · ' : ''}${row.label} · ${row.number} · ${dollars(row.balance)}`;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'secondary';
    button.textContent = 'Adjust balance';
    button.setAttribute('aria-label', `Adjust balance for account ${row.number}`);
    button.onclick = () => {
      const field = get('adjust').elements.account;
      field.value = row.number;
      field.focus();
    };
    item.append(document.createElement('br'), button);
    if (typeof row.paused === 'boolean') {
      const pause = document.createElement('button');
      pause.type = 'button';
      pause.className = 'secondary';
      pause.textContent = row.paused ? 'Resume outgoing requests' : 'Pause outgoing requests';
      pause.onclick = () => run([pause], async () => {
        await unwrap(db.rpc('gc_set_outgoing_pause', { customer_account: row.owner, paused: !row.paused }));
        await refresh();
        showMessage(row.paused ? 'Outgoing requests resumed.' : 'New outgoing requests paused for checking and savings.');
      });
      item.append(' ', pause);
    }
  }, 'No matching accounts.');
  fillList('queue', transfers.filter((row) => transferStatus === 'all' || row.status === transferStatus), (item, row) => {
    item.textContent = `${dollars(row.cents)} from ${productNumber(byOwner.get(row.sender), row.source_product) || 'Unknown account'} to ${productNumber(byOwner.get(row.recipient), row.destination_product) || 'Unknown account'} · ${row.status}`;
    if (row.status !== 'pending') return;
    appendReviewActions(item, 'gc_review', { transfer_id: row.id }, 'Transfer');
  }, 'No transfers match this status.');
  const withdrawalStatus = get('withdrawal-status').value;
  fillList('withdrawal-queue', withdrawals.filter((row) => withdrawalStatus === 'all' || row.status === withdrawalStatus), (item, row) => {
    item.textContent = `${productNumber(byOwner.get(row.account_id), row.product) || 'Unknown account'} · ${withdrawalDetails(row)}`;
    if (row.status === 'pending') appendReviewActions(item, 'gc_review_withdrawal', { withdrawal_id: row.id }, 'Withdrawal request');
  }, 'No withdrawals match this status.');
  const audit = [
    ...transfers.filter((row) => row.reviewed_at).map((row) => ({
      type: 'transfer', date: row.reviewed_at, text: `${row.status} · ${dollars(row.cents)} · Transfer ${row.id} · By ${row.reviewed_by}`
    })),
    ...withdrawals.filter((row) => row.reviewed_at).map((row) => ({
      type: 'withdrawal', date: row.reviewed_at, text: `Withdrawal · ${withdrawalDetails(row)} · By ${row.reviewed_by}`
    })),
    ...adjustments.map((row) => ({
      type: 'adjustment', date: row.created_at, text: `${dollars(row.cents)} · ${productNumber(byOwner.get(row.account_id), row.product) || 'Unknown account'} · ${row.reason} · By ${row.administrator}`
    }))
  ].sort((a, b) => b.date.localeCompare(a.date));
  fillList('audit', audit.filter((row) => auditType === 'all' || row.type === auditType), (item, row) => {
    item.textContent = `${new Date(row.date).toLocaleString()} · ${row.text}`;
  }, 'No administrative actions yet.');
}

function appendReviewActions(item, procedure, params, title) {
  for (const [label, approve] of [['Approve', true], ['Reject', false]]) {
    const button = document.createElement('button');
    button.textContent = label;
    button.onclick = () => run([...item.querySelectorAll('button')], async () => {
      await unwrap(db.rpc(procedure, { ...params, approve }));
      await refresh();
      showMessage(`${title} ${approve ? 'approved' : 'rejected'}.`);
    });
    item.append(button);
  }
}

get('staff-account-search').oninput = renderStaffLists;
get('staff-transfer-status').onchange = renderStaffLists;
get('staff-audit-type').onchange = renderStaffLists;
get('withdrawal-status').onchange = renderStaffLists;
get('staff-support').onclick = () => navigateDashboard('messages');
get('assigned-support').onclick = () => navigateDashboard('messages');

function renderStaffManagement() {
  if (!staffData) return;
  const { accounts, roster, accountNumbers } = staffData;
  const staffSelect = get('staff-member-select');
  const customerSelect = get('staff-customer-select');
  const selectedStaff = staffSelect.value;
  staffSelect.replaceChildren(new Option('Choose a staff member', ''), ...roster.map((staff) => new Option(staff.email, staff.id)));
  if (roster.some(({ id }) => id === selectedStaff)) staffSelect.value = selectedStaff;
  const staff = roster.find(({ id }) => id === staffSelect.value);
  const assignedIds = new Set(staff?.customer_ids || []);
  const candidates = staff ? accounts.filter(({ id }) => id !== staff.id && !assignedIds.has(id)) : [];
  customerSelect.replaceChildren(new Option('Choose a customer account', ''), ...candidates.map((row) => new Option(row.account_number, row.id)));
  customerSelect.disabled = !candidates.length;
  get('assign-customer').querySelector('button[type="submit"]').disabled = !candidates.length;
  get('revoke-staff').hidden = !staff;
  fillList('staff-customer-list', staff?.customer_ids || [], (item, account) => {
    item.textContent = accountNumbers.get(account) || 'Customer account';
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'secondary';
    remove.textContent = 'Remove assignment';
    remove.onclick = () => run([remove], async () => {
      await unwrap(db.rpc('gc_set_staff_customer', { staff_account: staff.id, customer_account: account, assigned: false }));
      await refresh();
      showMessage('Customer assignment removed.');
    });
    item.append(' ', remove);
  }, staff ? 'No customers assigned.' : 'Choose a staff member to see their assignments.');
  get('staff-assignment-count').textContent = staff ? `Assigned customers: ${assignedIds.size}` : '';
}

get('staff-member-select').onchange = renderStaffManagement;

async function run(buttons, action) {
  buttons.forEach((button) => { button.disabled = true; });
  try {
    showMessage('');
    await action();
  } catch (error) {
    showMessage(error.message || 'Something went wrong. Please try again.');
  } finally {
    buttons.forEach((button) => { button.disabled = false; });
  }
}

function setPasswordVisibility(button, visible) {
  get(button.getAttribute('aria-controls')).type = visible ? 'text' : 'password';
  button.textContent = `${visible ? 'Hide' : 'Show'} ${button.dataset.passwordLabel || 'password'}`;
}

for (const button of document.querySelectorAll('.password-toggle')) {
  button.onclick = () => {
    const input = get(button.getAttribute('aria-controls'));
    setPasswordVisibility(button, input.type === 'password');
  };
}

function submit(id, action, reset = true) {
  const form = get(id);
  form.onsubmit = (event) => {
    event.preventDefault();
    run([form.querySelector('button:not([type="button"])')], async () => {
      for (const toggle of form.querySelectorAll('.password-toggle')) {
        setPasswordVisibility(toggle, false);
      }
      await action(new FormData(form));
      if (reset) form.reset();
    });
  };
}

submit('sign-in', async (form) => {
  settingPassword = false;
  await unwrap(db.auth.signInWithPassword({ email: form.get('email'), password: form.get('password') }));
});

function showAuthForm(id, focus = true) {
  for (const button of document.querySelectorAll('.password-toggle')) {
    setPasswordVisibility(button, false);
  }
  get('sign-in').hidden = id !== 'sign-in';
  get('sign-up').hidden = id !== 'sign-up';
  get('show-sign-in').setAttribute('aria-pressed', String(id === 'sign-in'));
  get('show-sign-up').setAttribute('aria-pressed', String(id === 'sign-up'));
  get('registration-steps').hidden = id !== 'sign-up';
  get('registration-error').textContent = '';
  get('confirm-password').removeAttribute('aria-invalid');
  const pageUrl = new URL(location.href);
  if (id === 'sign-up') pageUrl.searchParams.set('view', 'signup');
  else pageUrl.searchParams.delete('view');
  if (pageUrl.href !== location.href) history.replaceState(history.state, '', pageUrl);
  if (focus) get(id).querySelector('input').focus();
}

get('show-sign-up').onclick = () => showAuthForm('sign-up');
get('show-sign-in').onclick = () => showAuthForm('sign-in');
for (const selectId of ['registration-age', 'profile-age']) {
  get(selectId)?.append(...['18-24', '25-34', '35-44', '45-54', '55-64', '65+']
    .map((age) => new Option(age.replace('-', '–'), age)));
}
function updateBusinessField() {
  const business = get('registration-profile').value === 'business';
  get('business-name-field').hidden = !business;
  get('registration-business').disabled = !business;
  get('registration-business').required = business;
}
get('registration-profile').onchange = updateBusinessField;
if (currentUrl.searchParams.get('profile') === 'business') {
  get('registration-profile').value = 'business';
  updateBusinessField();
}
if (currentUrl.searchParams.get('view') === 'signup') showAuthForm('sign-up', false);


const contactFields = ['birth_date', 'age', 'phone', 'address_line_1', 'address_line_2', 'city', 'region', 'postal_code', 'country'];

function localDateString(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((part) => String(part).padStart(2, '0')).join('-');
}

for (const field of document.querySelectorAll('input[name="birth_date"]')) {
  field.max = localDateString();
}

function readContactDetails(form) {
  if (!form.has('birth_date') && !form.has('age')) return null;
  const details = Object.fromEntries(contactFields.map((key) => [key, String(form.get(key) || '').trim()]));
  if (form.has('birth_date')) {
    const date = new Date(details.birth_date + 'T00:00:00Z');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(details.birth_date) ||
        !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== details.birth_date ||
        details.birth_date > localDateString()) {
      throw new Error('Enter a valid date of birth that is not in the future.');
    }
    delete details.age;
  } else {
    const age = Number(details.age);
    if (!Number.isInteger(age) || age < 1 || age > 130) throw new Error('Enter your age in whole years.');
    details.age = age;
    delete details.birth_date;
  }
  const phoneDigits = details.phone.replace(/[^0-9]/g, '');
  if (phoneDigits.length < 7 || phoneDigits.length > 15) throw new Error('Enter a valid phone number.');
  if (!details.address_line_1 || !details.city || !details.country) {
    throw new Error('Enter a street address, city or town, and country.');
  }
  return details;
}

submit('sign-up', async (form) => {
  const password = form.get('password');
  const nameParts = ['first_name', 'middle_name', 'last_name', 'suffix']
    .map((field) => String(form.get(field) || '').trim());
  const displayName = nameParts.filter(Boolean).join(' ');
  const isBusiness = form.get('profile') === 'business';
  const businessName = form.get('business')?.trim();
  const confirmation = get('confirm-password');
  get('registration-error').textContent = '';
  confirmation.removeAttribute('aria-invalid');
  if (password !== form.get('confirmation')) {
    get('registration-error').textContent = 'The passwords don’t match. Enter the same password in both fields.';
    confirmation.setAttribute('aria-invalid', 'true');
    confirmation.focus();
    return;
  }
  if (!nameParts[0] || !nameParts[2]) throw new Error('Enter a first and last name.');
  if ([...displayName].length > 60) throw new Error('Keep the full name to 60 characters or fewer.');
  if (isBusiness && !businessName) throw new Error('Enter your business name.');
  const details = {
    display_name: displayName,
    profile_name_parts: {
      display_name: displayName, first_name: nameParts[0], middle_name: nameParts[1],
      last_name: nameParts[2], suffix: nameParts[3]
    },
    age_range: form.get('age_range') || null,
    profile_type: isBusiness ? 'business' : 'personal'
  };
  if (isBusiness) details.business_name = businessName;
  const contact = readContactDetails(form);
  if (contact) details.contact_details = contact;
  const result = await unwrap(db.auth.signUp({
    email: form.get('email').trim(),
    password,
    options: { data: details }
  }));
  showAuthForm('sign-in', !result.session);
  get('sign-up').reset();
  updateBusinessField();
  if (!result.session) showMessage('Check your email for a confirmation link, then sign in.');
}, false);
submit('edit-profile', async (form) => {
  const status = get('profile-status');
  status.textContent = '';
  try {
    const contact = readContactDetails(form);
    if (!String(form.get('first_name') || '').trim() || !String(form.get('last_name') || '').trim()) {
      throw new Error('Enter a first and last name.');
    }
    await unwrap(db.rpc('gc_save_structured_profile', {
      given_name: form.get('first_name'),
      middle_names: form.get('middle_name'),
      family_name: form.get('last_name'),
      name_suffix: form.get('suffix'),
      profile_age: (form.has('age_range') ? form.get('age_range') : savedProfilePreferences.age_range) || null,
      profile_zone: form.get('time_zone'),
      checking_name: form.get('checking_nickname') ?? savedProfilePreferences.checking_nickname ?? null,
      savings_name: form.get('savings_nickname') ?? savedProfilePreferences.savings_nickname ?? null
    }));
    if (contact) {
      const { error } = await db.auth.updateUser({ data: { contact_details: contact } });
      if (error) throw new Error('Your name and preferences were saved. Contact details could not be saved. Try again.');
    }
  } catch (error) {
    status.textContent = error.message || 'Could not save your profile. Please try again.';
    return;
  }
  profileUserId = undefined;
  status.textContent = 'Profile saved.';
  await refresh();
}, false);
submit('setup', async (form) => {
  await unwrap(db.auth.updateUser({ password: form.get('password') }));
  settingPassword = false;
  await refresh();
  showMessage('Password saved.');
});
submit('send', async (form) => {
  if (form.get('routing')?.trim() !== routingReference) {
    throw new Error('Enter the nine-digit Grandcrest routing reference shown beside the form.');
  }
  await unwrap(db.rpc('gc_request_product', {
    destination_number: form.get('recipient').trim(), source_kind: form.get('source'), amount: toCents(form.get('amount')), request_id: crypto.randomUUID()
  }));
  await refresh();
  showMessage('Transfer submitted for review.');
});
function updateWithdrawalDestinations() {
  const method = get('withdraw-method').value;
  const bankMethod = usesBankDirectory(method);
  const bank = get('withdraw-bank');
  get('withdraw-bank-field').hidden = !bankMethod;
  const bankReferences = get('withdraw-bank-references');
  bankReferences.hidden = !bankMethod;
  bankReferences.disabled = !bankMethod;
  const destination = get('withdraw-destination-code');
  get('withdraw-preset-message').hidden = bankMethod;
  destination.disabled = bankMethod;
  if (!bankMethod) {
    const { destinationLabel, destinationCode } = withdrawalMethods[method];
    if (destination.pattern !== destinationCode) destination.value = '';
    get('withdraw-destination-label').textContent = destinationLabel;
    destination.pattern = destinationCode;
    destination.maxLength = destinationCode.length;
    destination.title = `Enter ${destinationCode}`;
    destination.placeholder = destinationCode;
  } else {
    destination.value = '';
  }
  bank.disabled = !bankMethod;
  bank.required = bankMethod;
}

let bankDirectoryRequest;
async function updateBankSuggestions() {
  const field = get('withdraw-bank');
  const list = get('bank-suggestions');
  try {
    bankDirectoryRequest ||= fetch(new URL('./us-bank-directory.json', import.meta.url))
      .then((response) => {
        if (!response.ok) throw new Error('Bank directory unavailable');
        return response.json();
      });
    const { banks } = await bankDirectoryRequest;
    const words = field.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const suggestions = [];
    for (const [name, city, state] of banks) {
      if (!words.every((word) => `${name} ${city} ${state}`.toLowerCase().includes(word))) continue;
      const option = document.createElement('option');
      option.value = name;
      option.label = [city, state].filter(Boolean).join(', ');
      suggestions.push(option);
      if (suggestions.length === 40) break;
    }
    list.replaceChildren(...suggestions);
    get('withdraw-bank-hint').textContent = 'Select a suggestion or type an unlisted bank name. Enter the name only.';
  } catch {
    bankDirectoryRequest = undefined;
    get('withdraw-bank-hint').textContent = 'Suggestions are temporarily unavailable. You can still type the bank name.';
  }
}

get('withdraw-bank').onfocus = updateBankSuggestions;
get('withdraw-bank').oninput = updateBankSuggestions;
get('withdraw-method').onchange = updateWithdrawalDestinations;
updateWithdrawalDestinations();
submit('withdraw', async (form) => {
  const method = form.get('method');
  const request = { source_kind: form.get('source'), method_name: method, amount: toCents(form.get('amount')), request_id: crypto.randomUUID() };
  if (usesBankDirectory(method)) {
    const name = form.get('bank_name')?.trim() || '';
    if (name.length < 2 || name.length > 120 || !/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .,&'’()/+\-]*$/u.test(name)
      || !/\p{L}/u.test(name) || /[0-9]{5,}/.test(name)) throw new Error('Enter the bank name only.');
    const routing = form.get('routingNumber')?.trim() || '';
    const account = form.get('accountNumber')?.trim() || '';
    if (!/^[0-9]{9}$/.test(routing)) throw new Error('Enter a 9-digit routing number.');
    if (!/^[0-9]{10}$/.test(account)) throw new Error('Enter a 10-digit account number.');
    await unwrap(db.rpc('gc_request_bank_withdrawal', {
      ...request,
      bank_name: name,
      recipient_routing: routing,
      recipient_account: account
    }));
  } else {
    const destination = withdrawalMethods[method]?.destinationCode;
    if (!destination) throw new Error('Choose a withdrawal method.');
    await unwrap(db.rpc('gc_request_withdrawal', { ...request, destination_code: destination }));
  }
  get('withdraw').reset();
  updateWithdrawalDestinations();
  await refresh();
  showMessage('Withdrawal request submitted for review.');
}, false);
submit('adjust', async (form) => {
  await unwrap(db.rpc('gc_adjust_by_number', {
    target_number: form.get('account').trim(), amount: Number(form.get('direction')) * toCents(form.get('amount')),
    note: form.get('reason'), adjustment_id: crypto.randomUUID()
  }));
  await refresh();
  showMessage('Balance updated.');
});
submit('grant-staff', async (form) => {
  await unwrap(db.rpc('gc_grant_staff', { staff_email: form.get('email') }));
  await refresh();
  showMessage('Staff role granted.');
});
submit('assign-customer', async (form) => {
  await unwrap(db.rpc('gc_set_staff_customer', {
    staff_account: form.get('staff'), customer_account: form.get('customer'), assigned: true
  }));
  await refresh();
  showMessage('Customer assigned.');
}, false);
get('revoke-staff').onclick = () => {
  const staff = staffData?.roster.find(({ id }) => id === get('staff-member-select').value);
  if (!staff || !confirm(`Remove staff access and all customer assignments for ${staff.email}?`)) return;
  run([get('revoke-staff')], async () => {
    await unwrap(db.rpc('gc_revoke_staff', { staff_account: staff.id }));
    await refresh();
    showMessage('Staff access removed.');
  });
};
for (const [buttonId, numberId] of [['copy-number', 'account-number'], ['copy-savings', 'savings-number']]) {
  get(buttonId).onclick = () => run([get(buttonId)], async () => {
    await navigator.clipboard.writeText(get(numberId).textContent);
    showMessage('Account number copied.');
  });
}
get('logout').onclick = () => run([get('logout')], async () => {
  signingOut = true;
  activeUser = undefined;
  settingPassword = false;
  await refresh();
  try {
    await unwrap(db.auth.signOut({ scope: 'local' }));
  } catch {
    // A stale or unreachable session can prevent the SDK from clearing storage.
    await db.auth.stopAutoRefresh();
    for (const suffix of ['', '-user', '-code-verifier']) {
      localStorage.removeItem(authStorageKey + suffix);
    }
  }
  location.replace(new URL('./banking.html', location.href));
});

const supportPanel = get('support-chat');
const conversation = get('support-conversation');
const supportText = get('support-text');
const supportStatus = get('support-status');

async function refreshSupport() {
  const version = ++supportVersion;
  const user = activeUser;
  if (!user || supportPanel.hidden) return;
  try {
    if (supportStaff) {
      const threads = await unwrap(db.from('gc_support_threads')
        .select('account_id')
        .order('updated_at', { ascending: false }));
      if (version !== supportVersion) return;
      const selected = conversation.value;
      conversation.replaceChildren(new Option('My conversation', user.id), ...threads
        .filter((thread) => thread.account_id !== user.id)
        .map((thread) => new Option(`Account ${supportAccountNumbers.get(thread.account_id) || thread.account_id}`, thread.account_id)));
      if ([...conversation.options].some((option) => option.value === selected)) conversation.value = selected;
    }
    const account = supportStaff ? conversation.value : user.id;
    const messages = await unwrap(db.from('gc_support_messages').select('id,from_staff,body,created_at')
      .eq('account_id', account).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(50));
    if (version !== supportVersion) return;
    const signature = [account, ...messages.map(({ id }) => id)].join(',');
    if (signature !== displayedMessages) {
      displayedMessages = signature;
      fillList('support-log', messages.reverse(), (item, message) => {
        const sender = document.createElement('small');
        sender.textContent = message.from_staff ? 'Grandcrest support' : account === user.id ? 'You' : 'Customer';
        const date = document.createElement('time');
        date.dateTime = message.created_at;
        date.textContent = new Date(message.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' });
        sender.append(' · ', date);
        item.classList.toggle('chat-own', message.from_staff === (account !== user.id));
        item.append(sender, message.body);
      }, 'No messages yet.');
      const log = get('support-log');
      log.scrollTop = log.scrollHeight;
    }
    if (supportStatus.dataset.state === 'loading' || supportStatus.dataset.state === 'load-error') {
      supportStatus.textContent = '';
      supportStatus.dataset.state = '';
    }
  } catch {
    if (version !== supportVersion) return;
    supportStatus.dataset.state = 'load-error';
    supportStatus.textContent = 'Messages are temporarily unavailable. Please try again.';
  }
}

function enterMessages() {
  get('support-picker').hidden = !supportStaff;
  conversation.replaceChildren(new Option('My conversation', activeUser.id));
  supportStatus.dataset.state = 'loading';
  supportStatus.textContent = 'Loading messages…';
  refreshSupport();
  supportPoll = setInterval(() => { if (!document.hidden) refreshSupport(); }, 8000);
}
function leaveMessages() {
  ++supportVersion;
  clearInterval(supportPoll);
  get('support-log').replaceChildren();
  displayedMessages = '';
  supportText.value = '';
}

function applyDashboardView(focus = false) {
  const url = new URL(location.href);
  const requested = url.searchParams.get('support') === '1' ? 'messages' : url.searchParams.get('view');
  const available = dashboardPanels.some((panel) => panel.dataset.bankPanel === requested)
    && (!['staff', 'assigned'].includes(requested) || dashboardRole[requested]);
  const view = dashboardReady ? (available ? requested : 'accounts') : '';
  const messagesWereOpen = !supportPanel.hidden;
  get('dashboard-nav').hidden = !view;
  for (const panel of dashboardPanels) {
    panel.hidden = panel.dataset.bankPanel !== view;
    if (!panel.hidden && focus) {
      const heading = get(panel.getAttribute('aria-labelledby'));
      heading.tabIndex = -1;
      heading.focus();
    }
  }
  for (const link of dashboardLinks) {
    if (link.dataset.bankView === view && link.closest('#dashboard-nav')) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (messagesWereOpen && view !== 'messages') leaveMessages();
  if (!messagesWereOpen && view === 'messages') enterMessages();
}

function navigateDashboard(view) {
  const url = new URL(location.href);
  url.searchParams.delete('support');
  url.searchParams.set('view', view);
  url.hash = '';
  if (url.href !== location.href) history.pushState(history.state, '', url);
  showMessage('');
  applyDashboardView(true);
}

for (const link of dashboardLinks) {
  link.onclick = (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigateDashboard(link.dataset.bankView);
  };
}
window.addEventListener('popstate', () => applyDashboardView(true));
conversation.onchange = () => {
  supportText.value = '';
  get('support-log').replaceChildren();
  displayedMessages = '';
  refreshSupport();
};
get('support-compose').onsubmit = async (event) => {
  event.preventDefault();
  if (!activeUser) return;
  const body = supportText.value.trim();
  if (!body) {
    supportStatus.textContent = 'Enter a message.';
    return;
  }
  const controls = [event.currentTarget.querySelector('button'), supportText, conversation];
  controls.forEach((control) => { control.disabled = true; });
  try {
    await unwrap(db.rpc('gc_support_send', {
      target_account: supportStaff ? conversation.value : activeUser.id,
      message_body: body, message_id: crypto.randomUUID()
    }));
    supportText.value = '';
    supportStatus.dataset.state = '';
    supportStatus.textContent = 'Message sent.';
    await refreshSupport();
  } catch {
    supportStatus.dataset.state = '';
    supportStatus.textContent = 'Message could not be sent. Please try again.';
  } finally {
    controls.forEach((control) => { control.disabled = false; });
  }
};

db.auth.onAuthStateChange((event, session) => {
  if (signingOut) return;
  if (event === 'PASSWORD_RECOVERY') settingPassword = true;
  const nextUser = session?.user;
  if (event !== 'INITIAL_SESSION' && event !== 'PASSWORD_RECOVERY' && nextUser?.id === activeUser?.id) return;
  if (nextUser?.id !== activeUser?.id) {
    dashboardReady = false;
    applyDashboardView();
  }
  activeUser = nextUser;
  setTimeout(() => refresh().catch((error) => showMessage(error.message)), 0);
});
