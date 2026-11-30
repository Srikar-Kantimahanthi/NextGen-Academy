(() => {
  'use strict';

  let csrfToken = '';

  const AuthUI = {
    emailPattern: /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i,

    setError(input, message) {
      const field = input.closest('.form-row');
      const error = field?.querySelector('.field-error');
      input.setAttribute('aria-invalid', message ? 'true' : 'false');
      if (error) {
        input.setAttribute('aria-describedby', error.id);
        error.textContent = message || '';
      }
    },

    clearErrors(form) {
      form.querySelectorAll('input[aria-invalid]').forEach(input => this.setError(input, ''));
      form.querySelectorAll('.field-error').forEach(error => { error.textContent = ''; });
    },

    validateEmail(input) {
      const value = input.value.trim();
      if (!value) return 'Email address is required.';
      if (!this.emailPattern.test(value) || value.length > 254) return 'Enter a valid email address.';
      return '';
    },

    validatePhone(input) {
      const value = input.value.trim();
      const digits = value.replace(/\D/g, '');
      if (!value) return 'Phone number is required.';
      if (!/^\+?[0-9](?:[0-9\s().-]{6,20})$/.test(value) || digits.length < 10 || digits.length > 15) {
        return 'Enter a valid phone number with 10 to 15 digits.';
      }
      return '';
    },

    showStatus(element, message, type = '') {
      element.className = `auth-status${type ? ` ${type}` : ''}`;
      element.textContent = message;
    },

    async request(path, options = {}) {
      const method = options.method || 'GET';
      if (method !== 'GET' && !csrfToken) {
        const csrfResponse = await fetch('/api/auth/csrf', { credentials: 'same-origin', cache: 'no-store' });
        const csrfData = await csrfResponse.json();
        if (!csrfResponse.ok || !csrfData.csrfToken) {
          throw new Error(csrfData.message || 'Could not verify this request. Refresh the page and try again.');
        }
        csrfToken = csrfData.csrfToken;
      }
      const headers = { Accept: 'application/json', ...(options.headers || {}) };
      if (method !== 'GET') {
        headers['Content-Type'] = 'application/json';
        headers['X-CSRF-Token'] = csrfToken;
      }
      const response = await fetch(path, {
        ...options,
        method,
        headers,
        credentials: 'same-origin',
        cache: 'no-store'
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(data.message || 'The request could not be completed.');
        error.fieldErrors = data.fieldErrors || {};
        error.status = response.status;
        throw error;
      }
      if (data.csrfToken) csrfToken = data.csrfToken;
      return data;
    },

    withLoading(button, callback) {
      if (button.disabled) return;
      const label = button.textContent;
      button.disabled = true;
      button.classList.add('is-loading');
      button.textContent = 'Please wait';
      Promise.resolve().then(callback).finally(() => {
        button.disabled = false;
        button.classList.remove('is-loading');
        button.textContent = label;
      });
    },

    applyFieldErrors(form, errors) {
      Object.entries(errors).forEach(([name, message]) => {
        const input = form.elements.namedItem(name)
          || form.querySelector(`[name="${CSS.escape(name)}"]`);
        if (input instanceof HTMLInputElement && input.type === 'checkbox') {
          const error = document.getElementById('signup-terms-error');
          if (error) error.textContent = message;
          input.setAttribute('aria-invalid', 'true');
        } else if (input) {
          this.setError(input, message);
        }
      });
    },

    setupPasswordToggle(root = document) {
      root.querySelectorAll('[data-password-toggle]').forEach(button => {
        const input = document.getElementById(button.dataset.passwordToggle);
        if (!input) return;
        button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="2.5"/></svg>';
        button.addEventListener('click', () => {
          const show = input.type === 'password';
          input.type = show ? 'text' : 'password';
          button.setAttribute('aria-pressed', String(show));
          button.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
          button.innerHTML = show
            ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.5 5.3A11 11 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3 3.7M6.2 6.2A17 17 0 0 0 2 12s3.5 7 10 7a10 10 0 0 0 4.2-1"/></svg>'
            : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="2.5"/></svg>';
        });
      });
    },

    passwordScore(password) {
      let score = 0;
      if (password.length >= 12) score++;
      if (/[A-Z]/.test(password) && /[a-z]/.test(password) && /\d/.test(password)) score++;
      if (/[^A-Za-z0-9]/.test(password) && password.length >= 14) score++;
      if (!password) return { score: 0, label: 'Enter a password' };
      if (score <= 1) return { score: 1, label: 'Weak password' };
      if (score === 2) return { score: 2, label: 'Medium password' };
      return { score: 3, label: 'Strong password' };
    },

    setupPasswordStrength(inputId, meterId, labelId) {
      const input = document.getElementById(inputId);
      const meter = document.getElementById(meterId);
      const label = document.getElementById(labelId);
      if (!input || !meter || !label) return;
      input.addEventListener('input', () => {
        const result = this.passwordScore(input.value);
        meter.dataset.score = String(result.score);
        meter.setAttribute('aria-label', result.label);
        label.textContent = result.label;
      });
    }
  };

  window.AuthUI = AuthUI;

  async function checkExistingSession() {
    const loginPage = /\/auth\/(student-login|student-signup|admin-login)\.html$/.test(location.pathname);
    if (!loginPage) return;
    try {
      const result = await AuthUI.request('/api/auth/me');
      if (result.authenticated) location.replace(result.user.type === 'admin' ? '/admin/' : '/lms/');
    } catch (error) {
      const status = document.querySelector('.auth-status');
      if (status) AuthUI.showStatus(status, error.message);
    }
  }

  function reportFormError(form, error) {
    AuthUI.applyFieldErrors(form, error.fieldErrors || {});
    const status = form.querySelector('.auth-status');
    AuthUI.showStatus(status, error.message);
    form.querySelector('[aria-invalid="true"]')?.focus();
  }

  function setupLogin(form, type) {
    form.addEventListener('submit', event => {
      event.preventDefault();
      AuthUI.clearErrors(form);
      const email = form.querySelector('[name="email"]');
      const password = form.querySelector('[name="password"]');
      const emailError = AuthUI.validateEmail(email);
      const passwordError = password.value ? '' : 'Password is required.';
      AuthUI.setError(email, emailError);
      AuthUI.setError(password, passwordError);
      if (emailError || passwordError) {
        AuthUI.showStatus(form.querySelector('.auth-status'), 'Please correct the highlighted fields.');
        form.querySelector('[aria-invalid="true"]')?.focus();
        return;
      }
      const button = form.querySelector('[type="submit"]');
      AuthUI.withLoading(button, async () => {
        try {
          const result = await AuthUI.request(`/api/auth/${type}/login`, {
            method: 'POST',
            body: JSON.stringify({
              email: email.value.trim(),
              password: password.value,
              rememberMe: Boolean(form.elements.remember?.checked)
            })
          });
          password.value = '';
          location.assign(type === 'admin' ? '/admin/' : '/lms/');
          return result;
        } catch (error) {
          password.value = '';
          reportFormError(form, error);
        }
      });
    });
  }

  function setupSignup(form) {
    AuthUI.setupPasswordStrength('signup-password', 'signup-password-meter', 'signup-password-strength');
    form.addEventListener('submit', event => {
      event.preventDefault();
      AuthUI.clearErrors(form);
      const name = form.elements.name;
      const email = form.elements.email;
      const phone = form.elements.phone;
      const password = form.elements.password;
      const confirm = form.elements.confirm;
      const terms = form.elements.termsAccepted;
      AuthUI.setError(name, name.value.trim().length >= 2 ? '' : 'Enter your full name.');
      AuthUI.setError(email, AuthUI.validateEmail(email));
      AuthUI.setError(phone, AuthUI.validatePhone(phone));
      AuthUI.setError(password, password.value.length >= 12 && new TextEncoder().encode(password.value).length <= 72
        ? '' : 'Password must be 12 to 72 UTF-8 bytes.');
      AuthUI.setError(confirm, confirm.value && confirm.value === password.value ? '' : 'Passwords do not match.');
      if (!terms.checked) {
        document.getElementById('signup-terms-error').textContent = 'You must accept the terms and conditions.';
        terms.setAttribute('aria-invalid', 'true');
      }
      if (form.querySelector('[aria-invalid="true"]')) {
        AuthUI.showStatus(form.querySelector('.auth-status'), 'Please correct the highlighted fields.');
        form.querySelector('[aria-invalid="true"]')?.focus();
        return;
      }
      AuthUI.withLoading(form.querySelector('[type="submit"]'), async () => {
        try {
          const result = await AuthUI.request('/api/auth/student/register', {
            method: 'POST',
            body: JSON.stringify({
              name: name.value.trim(),
              email: email.value.trim(),
              phone: phone.value.trim(),
              password: password.value,
              termsAccepted: terms.checked
            })
          });
          password.value = '';
          confirm.value = '';
          AuthUI.showStatus(form.querySelector('.auth-status'), result.message, 'success');
          form.reset();
        } catch (error) {
          password.value = '';
          confirm.value = '';
          reportFormError(form, error);
        }
      });
    });
  }

  function setupForgotPassword(form) {
    const accountType = form.elements.type;
    const initialType = new URLSearchParams(location.search).get('type');
    if (initialType === 'admin' || initialType === 'student') accountType.value = initialType;
    form.addEventListener('submit', event => {
      event.preventDefault();
      AuthUI.clearErrors(form);
      const email = form.elements.email;
      const error = AuthUI.validateEmail(email);
      AuthUI.setError(email, error);
      if (error) {
        AuthUI.showStatus(form.querySelector('.auth-status'), error);
        email.focus();
        return;
      }
      AuthUI.withLoading(form.querySelector('[type="submit"]'), async () => {
        try {
          const result = await AuthUI.request('/api/auth/forgot-password', {
            method: 'POST',
            body: JSON.stringify({ email: email.value.trim(), type: accountType.value })
          });
          AuthUI.showStatus(form.querySelector('.auth-status'), result.message, 'success');
        } catch (requestError) {
          AuthUI.showStatus(form.querySelector('.auth-status'), requestError.message);
        }
      });
    });
  }

  function setupResetPassword(form) {
    AuthUI.setupPasswordStrength('reset-password', 'reset-password-meter', 'reset-password-strength');
    const params = new URLSearchParams(location.search);
    const token = params.get('token') || '';
    const type = params.get('type') === 'admin' ? 'admin' : 'student';
    if (token) history.replaceState(null, '', location.pathname);
    if (!/^[a-f0-9]{64}$/i.test(token)) {
      form.hidden = true;
      AuthUI.showStatus(document.getElementById('reset-link-status'), 'This reset link is invalid or missing. Request a new link to continue.');
      return;
    }
    form.addEventListener('submit', event => {
      event.preventDefault();
      AuthUI.clearErrors(form);
      const password = form.elements.password;
      const confirm = form.elements.confirm;
      const passwordError = password.value.length >= 12 && new TextEncoder().encode(password.value).length <= 72
        ? '' : 'Password must be 12 to 72 UTF-8 bytes.';
      AuthUI.setError(password, passwordError);
      AuthUI.setError(confirm, confirm.value && confirm.value === password.value ? '' : 'Passwords do not match.');
      if (form.querySelector('[aria-invalid="true"]')) {
        AuthUI.showStatus(form.querySelector('.auth-status'), 'Please correct the highlighted fields.');
        form.querySelector('[aria-invalid="true"]')?.focus();
        return;
      }
      AuthUI.withLoading(form.querySelector('[type="submit"]'), async () => {
        try {
          const result = await AuthUI.request('/api/auth/reset-password', {
            method: 'POST',
            body: JSON.stringify({ token, type, password: password.value })
          });
          password.value = '';
          confirm.value = '';
          form.hidden = true;
          AuthUI.showStatus(document.getElementById('reset-link-status'), result.message, 'success');
        } catch (error) {
          password.value = '';
          confirm.value = '';
          AuthUI.showStatus(form.querySelector('.auth-status'), error.message);
        }
      });
    });
  }

  async function setupVerification() {
    const status = document.getElementById('verification-status');
    const token = new URLSearchParams(location.search).get('token') || '';
    if (token) history.replaceState(null, '', location.pathname);
    if (!/^[a-f0-9]{64}$/i.test(token)) {
      AuthUI.showStatus(status, 'This verification link is invalid or missing.');
      return;
    }
    try {
      const result = await AuthUI.request('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token })
      });
      AuthUI.showStatus(status, result.message, 'success');
    } catch (error) {
      AuthUI.showStatus(status, error.message);
    }
  }

  function initialize() {
    AuthUI.setupPasswordToggle();
    document.querySelectorAll('.auth-form').forEach(form => {
      form.addEventListener('input', event => {
        if (!(event.target instanceof HTMLInputElement)) return;
        if (event.target.name === 'termsAccepted') {
          event.target.setAttribute('aria-invalid', 'false');
          const error = document.getElementById('signup-terms-error');
          if (error) error.textContent = '';
        } else {
          AuthUI.setError(event.target, '');
        }
      });
    });
    const studentLogin = document.getElementById('student-login-form');
    const adminLogin = document.getElementById('admin-login-form');
    const signup = document.getElementById('student-signup-form');
    const forgot = document.getElementById('forgot-form');
    const reset = document.getElementById('reset-form');
    if (studentLogin) setupLogin(studentLogin, 'student');
    if (adminLogin) setupLogin(adminLogin, 'admin');
    if (signup) setupSignup(signup);
    if (forgot) setupForgotPassword(forgot);
    if (reset) setupResetPassword(reset);
    if (document.getElementById('verification-status')) setupVerification();
    checkExistingSession();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize);
  else initialize();
})();
