import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.89.0/+esm';

const db = createClient(
  'https://ffltgwghqldxereumjap.supabase.co',
  'sb_publishable_R9YFz2lfDO0fWaZF6dJklQ_f0Vb7jx5',
  { auth: { storageKey: 'sb-ffltgwghqldxereumjap-auth-token' } }
);
const form = document.querySelector('[data-loan-practice]');
const result = document.getElementById('loan-result');
const amount = document.getElementById('loan-amount');
const term = document.getElementById('loan-term');
const purpose = document.getElementById('loan-purpose');
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const status = document.getElementById('loan-save-status');
const signIn = document.getElementById('loan-sign-in');
const save = form.querySelector('button');
const applicant = document.getElementById('loan-applicant');
const email = document.getElementById('loan-email');
const loanType = form.dataset.loanType;

try {
  const { data: { session }, error } = await db.auth.getSession();
  if (error) throw error;
  if (!session) {
    signIn.hidden = false;
  } else {
    const { data, error: loadError } = await db.from('gc_loan_worksheets')
      .select('purpose,amount_cents,term_months')
      .eq('user_id', session.user.id).eq('loan_type', loanType).maybeSingle();
    if (loadError) throw loadError;
    if (data) {
      purpose.value = data.purpose;
      amount.value = data.amount_cents / 100;
      term.value = data.term_months;
      applicant.value = applicant.placeholder;
      email.value = email.placeholder;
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
  save.disabled = true;
  status.textContent = 'Saving worksheet…';
  const worksheet = {
    loan_type: loanType, purpose: purpose.value,
    amount_cents: Math.round(amount.valueAsNumber * 100), term_months: Number(term.value)
  };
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
    document.getElementById('summary-applicant').textContent = applicant.placeholder;
    document.getElementById('summary-email').textContent = email.placeholder;
    document.getElementById('summary-purpose').textContent = worksheet.purpose;
    document.getElementById('summary-amount').textContent = currency.format(worksheet.amount_cents / 100);
    document.getElementById('summary-term').textContent = `${worksheet.term_months} months`;
    status.textContent = 'Worksheet saved.';
    result.hidden = false;
    result.focus();
  } catch {
    status.textContent = 'Could not save your worksheet. Try again.';
  } finally {
    save.disabled = !signIn.hidden;
  }
});
