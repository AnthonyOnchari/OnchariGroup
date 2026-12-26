import { supabase, supabaseConfigured } from './supabase-client.js';

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('booking-form');
  const bookingFields = document.getElementById('booking-fields');
  const bookingStatus = document.getElementById('booking-status');
  const confirmation = document.getElementById('booking-confirmation');
  const confirmationLabel = document.getElementById('booking-confirmation-label');
  const confirmationCopy = document.getElementById('booking-confirmation-copy');
  const emailLink = document.getElementById('booking-email-link');
  const dashboardLink = document.getElementById('booking-dashboard-link');
  const accountLink = document.querySelector('.booking-account-prompt a');
  const accountPrompt = document.querySelector('.booking-account-prompt');
  const sessionStatus = document.getElementById('booking-session-status');
  const progressHeader = document.querySelector('.booking-progress');
  const saveToCartButton = document.getElementById('save-to-cart');
  const submitButton = form.querySelector('button[type="submit"]');
  const preferredDate = document.getElementById('booking-date');
  const steps = Array.from(form.querySelectorAll('[data-booking-step]'));
  const progress = document.getElementById('booking-progress');
  const progressLabel = document.getElementById('booking-progress-label');
  const progressPercent = document.getElementById('booking-progress-percent');
  const progressFill = document.getElementById('booking-progress-fill');

  if (!form || !bookingFields) return;

  saveToCartButton.hidden = !supabaseConfigured;
  bookingStatus.hidden = true;

  const renderSessionState = (session) => {
    accountPrompt.hidden = Boolean(session);
    sessionStatus.hidden = !session;
    if (!session) return;
    const user = session.user;
    const name = user.user_metadata?.full_name || user.user_metadata?.name || '';
    const email = user.email || '';
    sessionStatus.textContent = `Signed in${name ? ` as ${name}` : email ? ` as ${email}` : ''}. Your project request will be saved to your account.`;
    const nameInput = document.getElementById('booking-name');
    const emailInput = document.getElementById('booking-email');
    const phoneInput = document.getElementById('booking-phone');
    if (!nameInput.value && name) nameInput.value = name;
    if (!emailInput.value && email) emailInput.value = email;
    if (!phoneInput.value && user.phone) phoneInput.value = user.phone;
  };

  if (supabaseConfigured) {
    let authStateObserved = false;
    supabase.auth.onAuthStateChange((_event, session) => {
      authStateObserved = true;
      renderSessionState(session);
    });
    supabase.auth.getSession().then(({ data, error }) => {
      if (!authStateObserved) renderSessionState(error ? null : data.session);
    }).catch(() => {
      if (!authStateObserved) accountPrompt.hidden = false;
    });
  } else {
    accountPrompt.hidden = false;
  }

  const showConfirmationOnly = () => {
    form.hidden = true;
    progressHeader.hidden = true;
    accountPrompt.hidden = true;
    setStatus('');
    confirmation.hidden = false;
    confirmation.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  let activeStepIndex = 0;
  const updateProgress = () => {
    const stepNumber = activeStepIndex + 1;
    const percentage = Math.round((stepNumber / steps.length) * 100);
    progressLabel.textContent = `Step ${stepNumber} of ${steps.length}`;
    progressPercent.textContent = `${stepNumber} / ${steps.length}`;
    progress.setAttribute('aria-valuenow', String(percentage));
    progressFill.style.width = `${percentage}%`;
  };

  const showStep = (nextIndex) => {
    const currentStep = steps[activeStepIndex];
    currentStep.hidden = true;
    currentStep.classList.remove('is-active', 'is-entering');
    activeStepIndex = nextIndex;
    const nextStep = steps[activeStepIndex];
    nextStep.hidden = false;
    nextStep.classList.add('is-active', 'is-entering');
    updateProgress();
    setStatus('');
    nextStep.querySelector('h2').focus({ preventScroll: true });
  };

  const validateStep = (step) => {
    const invalidControl = Array.from(step.querySelectorAll('input, select, textarea'))
      .find((control) => !control.validity.valid);
    if (!invalidControl) return true;
    invalidControl.reportValidity();
    return false;
  };

  form.querySelectorAll('[data-booking-next]').forEach((button) => {
    button.addEventListener('click', () => {
      if (validateStep(steps[activeStepIndex])) showStep(activeStepIndex + 1);
    });
  });
  form.querySelectorAll('[data-booking-back]').forEach((button) => {
    button.addEventListener('click', () => showStep(activeStepIndex - 1));
  });

  const localDate = (date) => {
    const offset = date.getTimezoneOffset() * 60000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 10);
  };
  preferredDate.min = localDate(new Date());

  const requestedService = new URLSearchParams(window.location.search).get('service');
  const serviceNames = {
    website: 'Website design',
    photography: 'Photography',
    videography: 'Videography',
    property: 'Property marketing',
    app: 'App development',
    design: 'Branding and graphic design'
  };
  const serviceOption = Array.from(document.getElementById('booking-service').options)
    .find((option) => option.textContent === serviceNames[requestedService]);
  if (serviceOption) serviceOption.selected = true;

  const draftId = new URLSearchParams(window.location.search).get('draft');
  if (draftId && supabaseConfigured) {
    supabase.from('saved_items').select('details').eq('id', draftId).maybeSingle().then(({ data }) => {
      Object.entries(data?.details || {}).forEach(([name, value]) => {
        const field = form.elements[name];
        if (field && typeof value === 'string' && name !== 'date') field.value = value;
      });
    });
  }

  saveToCartButton.addEventListener('click', async () => {
    if (!supabaseConfigured) {
      setStatus('Saving is not available right now.', true);
      return;
    }
    const values = Object.fromEntries(new FormData(form).entries());
    if (!values.service) {
      setStatus('Choose a service before saving.', true);
      return;
    }
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      setStatus('Sign in to save this to your cart.', true);
      accountLink.classList.add('booking-account-required');
      return;
    }
    const { error } = await supabase.from('saved_items').insert({
      owner_id: session.user.id,
      service: values.service,
      project_title: values.title || null,
      details: values
    });
    if (error) setStatus(`Could not save: ${error.message}`, true);
    else setStatus('Saved to your cart. Find it in your account.');
  });

  const formatDate = (value) => new Intl.DateTimeFormat('en-KE', { dateStyle: 'medium' })
    .format(new Date(`${value}T12:00:00`));

  const createEmailDraft = (values) => {
    const reference = `OG-REQUEST-${localDate(new Date()).replaceAll('-', '')}`;
    const subject = `Booking request ${reference} - ${values.service}`;
    const body = [
      `Booking request: ${reference}`,
      `Name: ${values.name}`,
      `Email: ${values.email}`,
      `Phone: ${values.phone}`,
      `Business: ${values.business || 'Not provided'}`,
      `Service: ${values.service}`,
      `Project: ${values.title || 'Not provided'}`,
      `Preferred date: ${formatDate(values.date)}`,
      `Preferred time: ${values.time}`,
      `Format: ${values.format}`,
      '',
      'Project details:',
      values.brief
    ].join('\n');
    emailLink.href = `mailto:oncharigroup@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    emailLink.hidden = false;
    dashboardLink.hidden = true;
    confirmationLabel.textContent = 'Email request';
    confirmationCopy.textContent = 'Online booking is unavailable right now. Use the email button below to send your request directly to our team.';
    showConfirmationOnly();
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!validateStep(steps[activeStepIndex])) return;
    if (activeStepIndex < steps.length - 1) {
      showStep(activeStepIndex + 1);
      return;
    }
    const values = Object.fromEntries(new FormData(form).entries());

    if (!supabaseConfigured) {
      createEmailDraft(values);
      return;
    }

    bookingStatus.classList.remove('is-error');
    setStatus('Checking your account…');
    const { data: { session }, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) {
      setStatus(sessionError.message, true);
      return;
    }
    if (!session) {
      setStatus('Sign in or create an account first. Your details are still here; return to this tab after signing in.');
      accountLink.classList.add('booking-account-required');
      return;
    }

    submitButton.disabled = true;
    submitButton.textContent = 'Saving booking…';
    const { data, error } = await supabase.from('bookings').insert({
      owner_id: session.user.id,
      service: values.service,
      project_title: values.title || null,
      business: values.business || null,
      preferred_date: values.date,
      preferred_time: values.time,
      project_format: values.format,
      brief: values.brief,
      contact_name: values.name,
      contact_email: values.email || null,
      contact_phone: values.phone
    }).select('id, reference').single();

    if (error) {
      setStatus(`Could not save the booking: ${error.message}`, true);
      submitButton.disabled = false;
      submitButton.textContent = 'Prepare booking request';
      return;
    }

    bookingFields.disabled = true;
    submitButton.textContent = 'Booking saved';
    confirmationLabel.textContent = 'Request saved';
    dashboardLink.hidden = false;
    emailLink.hidden = true;
    confirmationCopy.textContent = `Request ${data.reference} is saved to your account. The team will review the date and confirm the scope with you.`;
    showConfirmationOnly();
  });

  function setStatus(message, isError = false) {
    bookingStatus.textContent = message;
    bookingStatus.hidden = !message;
    bookingStatus.classList.toggle('is-error', isError);
  }
});
