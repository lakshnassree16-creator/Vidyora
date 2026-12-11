/**
 * Vidyora Shared UI Utilities:
 * - Light/Dark Theme Toggle
 * - Mobile Navigation Drawer
 * - Toast Notifications
 * - Shared Form, Password Strength & Micro-Animation Helpers
 * - Homepage Featured Courses, Categories & Sample Testimonials Loader
 */
const VidyoraUI = (() => {
  const THEME_KEY = 'vidyora_theme';
  const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function isValidEmail(email) {
    return typeof email === 'string' && EMAIL_REGEX.test(email.trim());
  }

  function evaluatePasswordStrength(password) {
    const val = typeof password === 'string' ? password : '';
    const rules = {
      length: val.length >= 8,
      upper: /[A-Z]/.test(val),
      lower: /[a-z]/.test(val),
      number: /[0-9]/.test(val),
      special: /[^A-Za-z0-9]/.test(val)
    };
    const metCount = Object.values(rules).filter(Boolean).length;
    const isStrong = rules.length && rules.upper && rules.lower && rules.number && rules.special;

    let level = 0;
    let label = 'Enter password';
    let colorClass = '';

    if (val.length > 0) {
      if (metCount <= 2) {
        level = 1;
        label = 'Weak';
        colorClass = 'active-weak';
      } else if (metCount === 3) {
        level = 2;
        label = 'Fair';
        colorClass = 'active-fair';
      } else if (metCount === 4) {
        level = 3;
        label = 'Good';
        colorClass = 'active-good';
      } else {
        level = 4;
        label = 'Strong';
        colorClass = 'active-strong';
      }
    }

    return { rules, metCount, isStrong, level, label, colorClass };
  }

  function bindPasswordToggles(root = document) {
    root.querySelectorAll('.password-toggle-btn[data-toggle-target]').forEach((btn) => {
      if (btn.dataset.bound === 'true') return;
      btn.dataset.bound = 'true';
      btn.addEventListener('click', () => {
        const input = document.getElementById(btn.dataset.toggleTarget);
        if (!input) return;
        const showing = input.type === 'text';
        input.type = showing ? 'password' : 'text';
        btn.textContent = showing ? 'Show' : 'Hide';
        btn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
      });
    });
  }

  function bindPasswordStrengthMeter(inputEl, { bars = [], labelId, rulesListId }) {
    if (!inputEl) return;

    const update = () => {
      const result = evaluatePasswordStrength(inputEl.value);
      bars.forEach((barId, idx) => {
        const bar = document.getElementById(barId);
        if (!bar) return;
        bar.className = 'strength-bar';
        if (idx < result.level && result.colorClass) {
          bar.classList.add(result.colorClass);
        }
      });

      const labelEl = document.getElementById(labelId);
      if (labelEl) {
        labelEl.textContent = result.label;
      }

      const rulesList = document.getElementById(rulesListId);
      if (rulesList) {
        Object.entries(result.rules).forEach(([ruleKey, met]) => {
          const item = rulesList.querySelector(`[data-rule="${ruleKey}"]`);
          if (item) item.classList.toggle('met', met);
        });
      }
    };

    if (inputEl.dataset.strengthBound !== 'true') {
      inputEl.dataset.strengthBound = 'true';
      inputEl.addEventListener('input', update);
    }
    update();
  }

  function animateCounters(root = document) {
    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    root.querySelectorAll('[data-countup]').forEach((el) => {
      const target = Number(el.dataset.countup);
      if (!Number.isFinite(target) || target <= 0) return;
      const duration = 500;
      const start = performance.now();
      function frame(now) {
        const progress = Math.min(1, (now - start) / duration);
        el.textContent = String(Math.round(target * progress));
        if (progress < 1) requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
  }

  function showToast(message, type = 'success') {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `toast ${type === 'error' ? 'toast-error' : ''}`;
    toast.setAttribute('role', 'status');
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.remove();
    }, 3800);
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
    const btn = document.getElementById('theme-toggle-btn');
    if (btn) {
      btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
      btn.textContent = theme === 'dark' ? '☀️' : '🌙';
    }
  }

  function initTheme() {
    const saved = localStorage.getItem(THEME_KEY);
    const prefersDark =
      window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(saved || (prefersDark ? 'dark' : 'light'));

    const btn = document.getElementById('theme-toggle-btn');
    if (btn) {
      btn.addEventListener('click', () => {
        const current = document.documentElement.getAttribute('data-theme');
        applyTheme(current === 'dark' ? 'light' : 'dark');
      });
    }
  }

  function initNavbar() {
    const toggleBtn = document.getElementById('mobile-menu-btn');
    const navLinks = document.getElementById('nav-links');
    if (toggleBtn && navLinks) {
      toggleBtn.addEventListener('click', () => {
        const isOpen = navLinks.classList.toggle('open');
        toggleBtn.setAttribute('aria-expanded', String(isOpen));
      });
    }
  }

  function getActiveLearner() {
    return window.VidyoraAuth ? window.VidyoraAuth.getCurrentUser() : null;
  }

  function renderCourseCard(course) {
    return `
      <article class="card course-card">
        <img class="course-thumb" src="${escapeHtml(course.thumbnail_url)}" alt="${escapeHtml(course.title)} thumbnail" loading="lazy" />
        <div class="course-card-body">
          <div class="course-meta-row">
            <span class="badge badge-indigo">${escapeHtml(course.category_name || 'Technology')}</span>
            <span class="badge badge-free">Free</span>
          </div>
          <h3 class="course-card-title">${escapeHtml(course.title)}</h3>
          <p class="course-card-desc">${escapeHtml(course.short_description)}</p>
          <div class="course-meta-row" style="font-size: 0.84rem; color: var(--text-muted);">
            <span>Level: <strong>${escapeHtml(course.difficulty_level)}</strong></span>
            <span>Duration: <strong>${escapeHtml(course.estimated_duration)}</strong></span>
          </div>
          <div class="course-card-footer">
            <span>${Number(course.module_count || 0)} Modules • ${Number(course.lesson_count || 0)} Lessons</span>
            <a href="course-details.html?id=${course.id}" class="btn btn-primary btn-sm">View Course</a>
          </div>
        </div>
      </article>
    `;
  }

  async function initHomePage() {
    const heroSearchForm = document.getElementById('hero-search-form');
    if (heroSearchForm) {
      heroSearchForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const q = document.getElementById('hero-search-input').value.trim();
        window.location.href = `courses.html${q ? `?search=${encodeURIComponent(q)}` : ''}`;
      });
    }

    async function loadHomeCategories() {
      const categoriesContainer = document.getElementById('home-categories-grid');
      if (!categoriesContainer) return;
      categoriesContainer.innerHTML = Array.from({ length: 3 })
        .map(() => '<div class="card card-body"><div class="skeleton" style="height:110px;"></div></div>')
        .join('');
      try {
        const res = await VidyoraAPI.getCategories();
        const cats = res.data || [];
        if (cats.length === 0) {
          categoriesContainer.innerHTML = '<div class="state-box" style="grid-column:1 / -1;"><h3>No Categories Yet</h3><p>Categories will appear here once added to the database.</p></div>';
        } else {
          categoriesContainer.innerHTML = cats
            .map(
              (cat) => `
              <a href="courses.html?category=${encodeURIComponent(cat.slug)}" class="card card-body" style="display:block; color:inherit;">
                <span class="badge badge-indigo" style="margin-bottom: 0.65rem;">${Number(cat.course_count || 0)} Courses</span>
                <h3 style="font-size: 1.1rem;">${escapeHtml(cat.name)}</h3>
                <p style="color: var(--text-muted); font-size: 0.9rem; margin: 0;">${escapeHtml(cat.description || '')}</p>
              </a>
            `
            )
            .join('');
        }
      } catch (err) {
        categoriesContainer.innerHTML = `
          <div class="state-box" style="grid-column:1 / -1;">
            <h3>Unable to Load Categories</h3>
            <p>${escapeHtml(err.message)}</p>
            <button type="button" class="btn btn-primary btn-sm" id="retry-home-categories">Retry</button>
          </div>
        `;
        const retryBtn = document.getElementById('retry-home-categories');
        if (retryBtn) retryBtn.addEventListener('click', loadHomeCategories);
      }
    }

    async function loadHomeCourses() {
      const featuredContainer = document.getElementById('home-featured-courses');
      if (!featuredContainer) return;
      featuredContainer.innerHTML = Array.from({ length: 3 })
        .map(() => '<div class="card"><div class="skeleton" style="height:310px;"></div></div>')
        .join('');
      try {
        const res = await VidyoraAPI.getCourses({ limit: 6 });
        const courses = res.data || [];
        if (courses.length === 0) {
          featuredContainer.innerHTML = '<div class="state-box" style="grid-column:1 / -1;"><h3>No Published Courses Yet</h3><p>Check back soon for new free technical courses.</p></div>';
        } else {
          featuredContainer.innerHTML = courses.map(renderCourseCard).join('');
        }
      } catch (err) {
        featuredContainer.innerHTML = `
          <div class="state-box" style="grid-column:1 / -1;">
            <h3>Could Not Load Featured Courses</h3>
            <p>${escapeHtml(err.message)}</p>
            <button type="button" class="btn btn-primary btn-sm" id="retry-home-courses">Retry</button>
          </div>
        `;
        const retryBtn = document.getElementById('retry-home-courses');
        if (retryBtn) retryBtn.addEventListener('click', loadHomeCourses);
      }
    }

    async function loadHomeFeedback() {
      const testimonialsContainer = document.getElementById('home-testimonials');
      if (!testimonialsContainer) return;
      testimonialsContainer.innerHTML = Array.from({ length: 3 })
        .map(() => '<div class="card card-body"><div class="skeleton" style="height:150px;"></div></div>')
        .join('');
      try {
        const res = await VidyoraAPI.getFeedback();
        const items = (res.data || []).slice(0, 3);
        if (items.length === 0) {
          testimonialsContainer.innerHTML = '<div class="state-box" style="grid-column:1 / -1;"><h3>No Learner Feedback Yet</h3><p>Be the first learner to share feedback on a course!</p></div>';
        } else {
          testimonialsContainer.innerHTML = items
            .map(
              (fb) => `
              <article class="card card-body">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.6rem;">
                  <span class="badge ${fb.is_sample ? 'badge-warning' : 'badge-indigo'}">
                    ${fb.is_sample ? 'Sample Feedback' : 'Learner Review'}
                  </span>
                  <span aria-label="${fb.rating} out of 5 stars" style="color:#f59e0b;">${'★'.repeat(fb.rating)}${'☆'.repeat(5 - fb.rating)}</span>
                </div>
                <p style="font-size:0.95rem;">"${escapeHtml(fb.comment)}"</p>
                <div style="font-size:0.86rem; color:var(--text-muted); margin-top:auto;">
                  <strong style="color:var(--text-strong);">${escapeHtml(fb.reviewer_name)}</strong><br />
                  <span>${escapeHtml(fb.reviewer_role || 'Learner')} • ${escapeHtml(fb.course_title || '')}</span>
                </div>
              </article>
            `
            )
            .join('');
        }
      } catch (err) {
        testimonialsContainer.innerHTML = `
          <div class="state-box" style="grid-column:1 / -1;">
            <h3>Unable to Load Learner Feedback</h3>
            <p>${escapeHtml(err.message)}</p>
            <button type="button" class="btn btn-primary btn-sm" id="retry-home-feedback">Retry</button>
          </div>
        `;
        const retryBtn = document.getElementById('retry-home-feedback');
        if (retryBtn) retryBtn.addEventListener('click', loadHomeFeedback);
      }
    }

    loadHomeCategories();
    loadHomeCourses();
    loadHomeFeedback();
  }

  document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    initNavbar();

    if (document.body.dataset.page === 'home') {
      initHomePage();
    }
  });

  return {
    escapeHtml,
    isValidEmail,
    evaluatePasswordStrength,
    bindPasswordToggles,
    bindPasswordStrengthMeter,
    animateCounters,
    showToast,
    getActiveLearner,
    renderCourseCard
  };
})();
