import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';

const link = new URLSearchParams(location.hash.slice(1));
let settingPassword = ['invite', 'recovery'].includes(link.get('type'));
const db = createClient(
  'https://ffltgwghqldxereumjap.supabase.co',
  'sb_publishable_R9YFz2lfDO0fWaZF6dJklQ_f0Vb7jx5'
);
const get = (id) => document.getElementById(id);
const currentUrl = new URL(location.href);
if (currentUrl.searchParams.get('portal') === 'staff') {
  currentUrl.searchParams.delete('portal');
  history.replaceState(history.state, '', currentUrl);
}
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const dollars = (cents) => money.format(cents / 100);
const showMessage = (message) => { get('message').textContent = message; };
if (link.has('error_code')) {
  showMessage('This confirmation link could not be used. Sign in if you already confirmed, or contact the demo administrator.');
}
let activeUser;
let generation = 0;

async function unwrap(result) {
  const { data, error } = await result;
  if (error) throw error;
  return data;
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
    get('dashboard').hidden = true;
    get('admin').hidden = true;
    return;
  }
  await unwrap(db.rpc('gc_enroll'));
  const [account, admin, transfers, adjustments] = await Promise.all([
    unwrap(db.from('gc_accounts').select('*').eq('id', user.id).single()),
    unwrap(db.from('gc_admins').select('id').eq('id', user.id).maybeSingle()),
    unwrap(db.from('gc_transfers').select('*').order('created_at', { ascending: false })),
    unwrap(db.from('gc_adjustments').select('*').order('created_at', { ascending: false }))
  ]);
  const accounts = admin
    ? await unwrap(db.from('gc_accounts').select('*').order('code'))
    : [];
  if (version !== generation) return;
  get('dashboard').hidden = false;
  get('admin').hidden = !admin;
  const accountNumbers = new Map(accounts.map(({ id, account_number }) => [id, account_number]));
  get('balance').textContent = dollars(account.balance);
  get('account-number').textContent = account.account_number || 'Pending setup';
  get('copy-number').hidden = !account.account_number;
  get('send').querySelector('button').disabled = !account.account_number;
  get('adjust').querySelector('button').disabled = !account.account_number;
  if (!account.account_number) showMessage('Account numbers are pending setup. Transfers and balance adjustments will be available once setup is complete.');
  const history = [
    ...transfers.filter((t) => t.sender === user.id || (t.recipient === user.id && t.status === 'approved'))
      .map((t) => ({ date: t.created_at, text: `${t.sender === user.id ? 'Sent' : 'Received'} ${dollars(t.cents)} · ${t.status}` })),
    ...adjustments.filter((a) => a.account_id === user.id)
      .map((a) => ({ date: a.created_at, text: `Adjustment ${dollars(a.cents)} · ${a.reason}` }))
  ].sort((a, b) => b.date.localeCompare(a.date));
  fillList('history', history, (item, row) => {
    item.textContent = `${new Date(row.date).toLocaleDateString()} · ${row.text}`;
  }, 'No activity yet.');
  if (!admin) return;

  fillList('accounts', accounts, (item, row) => {
    item.textContent = `${row.account_number || 'Pending setup'} · ${dollars(row.balance)}`;
  }, 'No accounts yet.');
  fillList('queue', transfers.filter((row) => row.status === 'pending'), (item, row) => {
    item.textContent = `${dollars(row.cents)} from ${accountNumbers.get(row.sender) || 'Pending setup'} to ${accountNumbers.get(row.recipient) || 'Pending setup'}`;
    for (const [label, approve] of [['Approve', true], ['Reject', false]]) {
      const button = document.createElement('button');
      button.textContent = label;
      button.onclick = () => run([...item.querySelectorAll('button')], async () => {
        await unwrap(db.rpc('gc_review', { transfer_id: row.id, approve }));
        await refresh();
        showMessage(approve ? 'Demo transfer approved.' : 'Demo transfer rejected.');
      });
      item.append(button);
    }
  }, 'No pending transfers.');
  const audit = [
    ...transfers.filter((row) => row.reviewed_at).map((row) => ({
      date: row.reviewed_at, text: `${row.status} · ${dollars(row.cents)} · Transfer ${row.id} · By ${row.reviewed_by}`
    })),
    ...adjustments.map((row) => ({
      date: row.created_at, text: `${dollars(row.cents)} · ${accountNumbers.get(row.account_id) || 'Pending setup'} · ${row.reason} · By ${row.administrator}`
    }))
  ].sort((a, b) => b.date.localeCompare(a.date));
  fillList('audit', audit, (item, row) => {
    item.textContent = `${new Date(row.date).toLocaleString()} · ${row.text}`;
  }, 'No administrative actions yet.');
}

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
  button.textContent = visible ? 'Hide password' : 'Show password';
}

for (const button of document.querySelectorAll('.password-toggle')) {
  button.onclick = () => {
    const input = get(button.getAttribute('aria-controls'));
    setPasswordVisibility(button, input.type === 'password');
  };
}

function submit(id, action) {
  const form = get(id);
  form.onsubmit = (event) => {
    event.preventDefault();
    run([form.querySelector('button:not([type="button"])')], async () => {
      const toggle = form.querySelector('.password-toggle');
      if (toggle) setPasswordVisibility(toggle, false);
      await action(new FormData(form));
      form.reset();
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
  if (focus) get(id).querySelector('input').focus();
}

get('show-sign-up').onclick = () => showAuthForm('sign-up');
get('show-sign-in').onclick = () => showAuthForm('sign-in');

submit('sign-up', async (form) => {
  const result = await unwrap(db.auth.signUp({
    email: form.get('email').trim(),
    password: form.get('password')
  }));
  showAuthForm('sign-in', !result.session);
  if (!result.session) showMessage('Check your email for a confirmation link, then sign in.');
});
submit('setup', async (form) => {
  await unwrap(db.auth.updateUser({ password: form.get('password') }));
  settingPassword = false;
  await refresh();
  showMessage('Password saved.');
});
submit('send', async (form) => {
  await unwrap(db.rpc('gc_request_by_number', {
    destination_number: form.get('recipient').trim(), amount: toCents(form.get('amount')), request_id: crypto.randomUUID()
  }));
  await refresh();
  showMessage('Demo transfer submitted for review.');
});
submit('adjust', async (form) => {
  await unwrap(db.rpc('gc_adjust_by_number', {
    target_number: form.get('account').trim(), amount: Number(form.get('direction')) * toCents(form.get('amount')),
    note: form.get('reason'), adjustment_id: crypto.randomUUID()
  }));
  await refresh();
  showMessage('Demo balance updated.');
});
get('copy-number').onclick = () => run([get('copy-number')], async () => {
  await navigator.clipboard.writeText(get('account-number').textContent);
  showMessage('Account number copied.');
});
get('logout').onclick = () => run([get('logout')], async () => {
  await unwrap(db.auth.signOut());
  settingPassword = false;
});

db.auth.onAuthStateChange((event, session) => {
  if (event === 'PASSWORD_RECOVERY') settingPassword = true;
  const nextUser = session?.user;
  if (event !== 'INITIAL_SESSION' && event !== 'PASSWORD_RECOVERY' && nextUser?.id === activeUser?.id) return;
  activeUser = nextUser;
  setTimeout(() => refresh().catch((error) => showMessage(error.message)), 0);
});
