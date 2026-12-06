import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';

const authStorageKey = 'sb-ffltgwghqldxereumjap-auth-token';
const clientKey = Symbol.for("grandcrest.supabase.");
const db = globalThis[clientKey] ??= createClient(
  'https://ffltgwghqldxereumjap.supabase.co',
  'sb_publishable_R9YFz2lfDO0fWaZF6dJklQ_f0Vb7jx5',
  { auth: { storageKey: authStorageKey } }
);

const get = (id) => document.getElementById(id);
const form = document.querySelector('[data-loan-application]');
const loanType = form.dataset.loanType;
const save = form.querySelector('button[type="submit"]');
const status = get('loan-save-status');
const result = get('loan-result');
const signIn = get('loan-sign-in');
const receipts = 'id,status,submitted_at';
const date = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' });
let attempt;
let submitting = false;

function showReceipt(row, focus = false) {
  get('loan-reference').textContent = row.id;
  get('loan-received').textContent = date.format(new Date(row.submitted_at));
  get('loan-receipt-status').textContent =
    'Application received. Submission does not guarantee loan approval or funding.';
  result.hidden = false;
  if (focus) result.focus();
}

function showSignIn(message) {
  const login = new URL('./banking.html', location.href);
  signIn.href = login.href;
  signIn.hidden = false;
  save.disabled = true;
  status.textContent = message;
}

function readApplication(userId) {
  return {
    user_id: userId,
    loan_type: loanType,
    applicant_name: get('loan-applicant').value.trim(),
    applicant_email: get('loan-email').value.trim(),
    phone: get('loan-phone').value.trim() || null,
    mailing_address: get('loan-address').value.trim() || null,
    purpose: get('loan-purpose').value,
    amount_cents: Math.round(get('loan-amount').valueAsNumber * 100),
    term_months: Number(get('loan-term').value)
  };
}

function readReceipt(id, userId) {
  return db.from('gc_loan_applications').select(receipts)
    .eq('id', id).eq('user_id', userId).maybeSingle();
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (submitting || save.disabled || !form.reportValidity()) return;
  submitting = true;
  save.disabled = true;
  status.textContent = 'Submitting application…';

  try {
    const { data: { session }, error: authError } = await db.auth.getSession();
    if (authError) throw authError;
    if (!session) {
      showSignIn('Sign in to submit your application.');
      return;
    }
    const application = readApplication(session.user.id);
    if (!application.applicant_name) {
      status.textContent = 'Enter your name.';
      get('loan-applicant').focus();
      return;
    }

    const fingerprint = JSON.stringify(application);
    if (attempt?.userId !== session.user.id) attempt = undefined;
    if (attempt && attempt.fingerprint !== fingerprint) {
      const previous = await readReceipt(attempt.id, session.user.id);
      if (previous.error) throw previous.error;
      if (previous.data) {
        showReceipt(previous.data, true);
        attempt = undefined;
        status.textContent = 'Your previous application was received. Review its receipt before making another submission.';
        return;
      }
      status.textContent = 'The previous submission is still unconfirmed. Retry with the original details before starting another application.';
      return;
    }
    attempt ??= { id: crypto.randomUUID(), userId: session.user.id, fingerprint };

    const { data: row, error } = await db.from('gc_loan_applications')
      .insert({ id: attempt.id, ...application })
      .select(receipts).single();
    let confirmed = row;
    if (error || !confirmed) {
      const lookup = await readReceipt(attempt.id, session.user.id);
      if (lookup.error) throw lookup.error;
      confirmed = lookup.data;
      if (!confirmed && error?.code && /^[0-9A-Z]{5}$/.test(error.code) && error.code !== '23505') {
        attempt = undefined;
      }
    }
    if (!confirmed) throw error || new Error('Receipt unavailable.');

    showReceipt(confirmed, true);
    attempt = undefined;
    form.reset();
    status.textContent = 'Application submitted.';
  } catch {
    status.textContent = 'Submission could not be confirmed. Check the receipt or retry with the same details.';
  } finally {
    submitting = false;
    save.disabled = !signIn.hidden;
  }
});

try {
  const { data: { session }, error } = await db.auth.getSession();
  if (error) throw error;
  if (!session) {
    showSignIn('Sign in to submit your application.');
  } else {
    const latest = await db.from('gc_loan_applications').select(receipts)
      .eq('user_id', session.user.id).eq('loan_type', loanType)
      .order('submitted_at', { ascending: false }).limit(1).maybeSingle();
    if (latest.error) throw latest.error;
    if (latest.data) showReceipt(latest.data);
    save.disabled = false;
  }
} catch {
  status.textContent = 'Could not check your application history. Refresh the page to try again.';
}