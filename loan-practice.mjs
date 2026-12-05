const form = document.querySelector('[data-loan-practice]');
const result = document.getElementById('loan-result');
const amount = document.getElementById('loan-amount');
const term = document.getElementById('loan-term');
const purpose = document.getElementById('loan-purpose');
const currency = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

form.querySelector('button').disabled = false;
form.addEventListener('input', () => { result.hidden = true; });
form.addEventListener('submit', (event) => {
  event.preventDefault();
  if (!form.reportValidity()) return;
  document.getElementById('summary-applicant').textContent = document.getElementById('loan-applicant').value;
  document.getElementById('summary-email').textContent = document.getElementById('loan-email').value;
  document.getElementById('summary-purpose').textContent = purpose.value;
  document.getElementById('summary-amount').textContent = currency.format(amount.valueAsNumber);
  document.getElementById('summary-term').textContent = `${term.value} months`;
  result.hidden = false;
  result.focus();
});
