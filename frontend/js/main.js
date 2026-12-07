/**
 * Vidyora Shared UI Utilities:
 * - Light/Dark Theme Toggle
 * - Mobile Navigation Drawer
 * - Toast Notifications
 * - Pre-authentication Learner Profile Helper (Task 3 temporary onboarding)
 * - Homepage Featured Courses, Categories & Sample Testimonials Loader
 */
const VidyoraUI = (() => {
  const THEME_KEY = 'vidyora_theme';
  const LEARNER_KEY = 'vidyora_learner';

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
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
    updateLearnerPill();
  }

  function getActiveLearner() {
    try {
      const raw = localStorage.getItem(LEARNER_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.id ? parsed : null;
    } catch {
      return null;
    }
  }

  function setActiveLearner(learner) {
    if (!learner) {
      localStorage.removeItem(LEARNER_KEY);
    } else {
      localStorage.setItem(LEARNER_KEY, JSON.stringify(learner));
    }
    updateLearnerPill();
  }

  function updateLearnerPill() {
    const pill = document.getElementById('learner-pill-btn');
    if (!pill) return;
    const learner = getActiveLearner();
    if (learner) {
      pill.innerHTML = `<span>👤</span><span class="learner-label">${escapeHtml(learner.full_name)}</span>`;
      pill.title = `Active learner: ${learner.email}`;
    } else {
      pill.innerHTML = `<span>👤</span><span class="learner-label">Set Learner Profile</span>`;
      pill.title = 'Enter your name and email to save progress & earn certificates';
    }
  }

  /**
   * Opens a clean modal for pre-authentication learner identification (Task 3 scope).
   */
  function openLearnerModal(courseId = null, onSuccess = null) {
    let backdrop = document.getElementById('learner-modal-backdrop');
    if (!backdrop) {
      backdrop = document.createElement('div');
      backdrop.id = 'learner-modal-backdrop';
      backdrop.className = 'modal-backdrop';
      backdrop.innerHTML = `
        <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="learner-modal-title">
          <div class="modal-header">
            <h3 id="learner-modal-title">Learner Profile</h3>
            <button type="button" class="icon-btn" id="close-learner-modal" aria-label="Close modal">✕</button>
          </div>
          <p class="section-subtitle" style="font-size: 0.9rem; margin-bottom: 1rem;">
            Enter your name and email to save your learning progress, exam scores, and personalized certificates.
            <br><small>(Temporary pre-authentication profile for Task 3; full login will be added in Task 4.)</small>
          </p>
          <form id="learner-identify-form">
            <div class="form-group">
              <label for="learner-name-input">Full Name (appears on certificates)</label>
              <input id="learner-name-input" class="form-control" type="text" required minlength="2" placeholder="e.g., Lakshna Sree" />
            </div>
            <div class="form-group">
              <label for="learner-email-input">Email Address</label>
              <input id="learner-email-input" class="form-control" type="email" required placeholder="e.g., learner@example.com" />
            </div>
            <div id="learner-modal-error" style="color: var(--danger); font-size: 0.88rem; margin-bottom: 0.75rem; display: none;"></div>
            <div style="display: flex; gap: 0.65rem; justify-content: flex-end;">
              <button type="button" class="btn btn-outline" id="cancel-learner-modal">Cancel</button>
              <button type="submit" class="btn btn-primary" id="save-learner-btn">Continue Learning</button>
            </div>
          </form>
        </div>
      `;
      document.body.appendChild(backdrop);

      const close = () => backdrop.classList.remove('open');
      backdrop.querySelector('#close-learner-modal').addEventListener('click', close);
      backdrop.querySelector('#cancel-learner-modal').addEventListener('click', close);
    }

    const current = getActiveLearner();
    const nameInput = backdrop.querySelector('#learner-name-input');
    const emailInput = backdrop.querySelector('#learner-email-input');
    const errBox = backdrop.querySelector('#learner-modal-error');
    errBox.style.display = 'none';

    if (current) {
      nameInput.value = current.full_name || '';
      emailInput.value = current.email || '';
    }

    const form = backdrop.querySelector('#learner-identify-form');
    const newForm = form.cloneNode(true);
    form.parentNode.replaceChild(newForm, form);

    newForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submitBtn = newForm.querySelector('#save-learner-btn');
      const fullName = newForm.querySelector('#learner-name-input').value.trim();
      const email = newForm.querySelector('#learner-email-input').value.trim();
      const localErr = newForm.querySelector('#learner-modal-error');
      localErr.style.display = 'none';

      submitBtn.disabled = true;
      submitBtn.textContent = 'Saving...';
      try {
        const res = await VidyoraAPI.identifyLearner({
          full_name: fullName,
          email,
          course_id: courseId || undefined
        });
        setActiveLearner(res.data.learner);
        backdrop.classList.remove('open');
        showToast(`Welcome, ${res.data.learner.full_name}!`);
        if (typeof onSuccess === 'function') {
          onSuccess(res.data.learner);
        }
      } catch (err) {
        localErr.textContent = err.message;
        localErr.style.display = 'block';
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Continue Learning';
      }
    });

    backdrop.classList.add('open');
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

    const pillBtn = document.getElementById('learner-pill-btn');
    if (pillBtn) {
      pillBtn.addEventListener('click', () => openLearnerModal());
    }

    if (document.body.dataset.page === 'home') {
      initHomePage();
    }
  });

  return {
    escapeHtml,
    showToast,
    getActiveLearner,
    setActiveLearner,
    openLearnerModal,
    renderCourseCard
  };
})();
