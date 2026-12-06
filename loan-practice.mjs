import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';

const authStorageKey = 'sb-ffltgwghqldxereumjap-auth-token';
const clientKey = Symbol.for("grandcrest.supabase.");
const db = globalThis[clientKey] ??= createClient(
  'https://ffltgwghqldxereumjap.supabase.co',
  'sb_publishable_R9YFz2lfDO0fWaZF6dJklQ_f0Vb7jx5',
  { auth: { storageKey: authStorageKey } }
);

const form = document.querySelector('[data-loan-practice]');
const get = (id) => document.getElementById(id);
const applicant = get('loan-applicant');
const email = get('loan-email');
const phone = get('loan-phone');
const address = get('loan-address');
const amount = get('loan-amount');
const term = get('loan-term');
const purpose = get('loan-purpose');
const result = get('loan-result');
const status = get('loan-save-status');
const signIn = get('loan-sign-in');
const save = form.querySelector('button[type="submit"]');
const loanType = form.dataset.loanType;
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

for (const [field, autocomplete, limit] of [[applicant, 'name', 120], [email, 'email', 254]]) {
  field.removeAttribute('pattern');
  field.removeAttribute('placeholder');
  field.autocomplete = autocomplete;
  field.maxLength = limit;
}
const hint = get('loan-applicant-hint');
if (hint) hint.textContent = 'Enter your name and an email address you can access.';

try {
  const { data: { session }, error } = await db.auth.getSession();
  if (error) throw error;
  if (!session) {
    signIn.hidden = false;
  } else {
    const { data, error: loadError } = await db.from('gc_loan_worksheets')
      .select('purpose,amount_cents,term_months,applicant_name,applicant_email,phone,mailing_address')
      .eq('user_id', session.user.id).eq('loan_type', loanType).maybeSingle();
    if (loadError) throw loadError;
    if (data) {
      purpose.value = data.purpose;
      amount.value = data.amount_cents / 100;
      term.value = data.term_months;
      applicant.value = data.applicant_name ?? '';
      email.value = data.applicant_email ?? '';
      if (phone) phone.value = data.phone ?? '';
      if (address) address.value = data.mailing_address ?? '';
      status.textContent = 'Saved worksheet loaded.';
    }
    save.disabled = false;
  }
} catch {
  status.textContent = 'Could not load saved worksheets. Refresh the page to try again.';
}

form.addEventListener('input', () => {
  result.hidden = true;
  status.textContent = '';
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (save.disabled || !form.reportValidity()) return;

  const name = applicant.value.trim();
  if (!name) {
    status.textContent = 'Enter your name.';
    applicant.focus();
    return;
  }

  const worksheet = {
    loan_type: loanType,
    purpose: purpose.value,
    amount_cents: Math.round(amount.valueAsNumber * 100),
    term_months: Number(term.value),
    applicant_name: name,
    applicant_email: email.value.trim()
  };
  if (phone) worksheet.phone = phone.value.trim() || null;
  if (address) worksheet.mailing_address = address.value.trim() || null;

  save.disabled = true;
  status.textContent = 'Saving worksheet…';
  try {
    const { data: { session }, error: sessionError } = await db.auth.getSession();
    if (sessionError) throw sessionError;
    if (!session) {
      status.textContent = 'Sign in again to save your worksheet.';
      signIn.hidden = false;
      return;
    }
    const { error } = await db.from('gc_loan_worksheets')
      .upsert({ user_id: session.user.id, ...worksheet }, { onConflict: 'user_id,loan_type' });
    if (error) throw error;

    get('summary-applicant').textContent = worksheet.applicant_name;
    get('summary-email').textContent = worksheet.applicant_email;
    get('summary-purpose').textContent = worksheet.purpose;
    get('summary-amount').textContent = currency.format(worksheet.amount_cents / 100);
    get('summary-term').textContent = worksheet.term_months + ' months';
    status.textContent = 'Worksheet saved.';
    result.hidden = false;
    result.focus();
  } catch {
    status.textContent = 'Could not save your worksheet. Try again.';
  } finally {
    save.disabled = !signIn.hidden;
  }
});