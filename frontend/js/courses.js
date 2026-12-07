/**
 * Vidyora Courses Catalog Logic (courses.html)
 * Handles search, category filter, difficulty filter, sorting, and pagination via REST API.
 */
document.addEventListener('DOMContentLoaded', () => {
  const grid = document.getElementById('courses-grid');
  const paginationEl = document.getElementById('courses-pagination');
  const searchInput = document.getElementById('filter-search');
  const categorySelect = document.getElementById('filter-category');
  const difficultySelect = document.getElementById('filter-difficulty');
  const sortSelect = document.getElementById('filter-sort');
  const countLabel = document.getElementById('courses-count-label');

  const urlParams = new URLSearchParams(window.location.search);
  const state = {
    page: Number(urlParams.get('page')) || 1,
    limit: 6,
    search: urlParams.get('search') || '',
    category: urlParams.get('category') || '',
    difficulty: urlParams.get('difficulty') || '',
    sort: urlParams.get('sort') || 'featured'
  };

  searchInput.value = state.search;
  difficultySelect.value = state.difficulty;
  sortSelect.value = state.sort;

  async function loadCategories() {
    try {
      const res = await VidyoraAPI.getCategories();
      const cats = res.data || [];
      categorySelect.innerHTML = '<option value="">All Categories</option>';
      cats.forEach((cat) => {
        const opt = document.createElement('option');
        opt.value = cat.slug;
        opt.textContent = `${cat.name} (${cat.course_count || 0})`;
        if (cat.slug === state.category) opt.selected = true;
        categorySelect.appendChild(opt);
      });
    } catch {
      // Non-blocking fallback
    }
  }

  function renderSkeletons() {
    grid.innerHTML = Array.from({ length: 6 })
      .map(
        () => `
        <div class="card course-card">
          <div class="skeleton" style="height:185px; border-radius:0;"></div>
          <div class="course-card-body">
            <div class="skeleton" style="height:20px; width:40%;"></div>
            <div class="skeleton" style="height:26px; width:85%;"></div>
            <div class="skeleton" style="height:48px; width:100%;"></div>
          </div>
        </div>
      `
      )
      .join('');
  }

  function syncUrl() {
    const qs = new URLSearchParams();
    if (state.search) qs.set('search', state.search);
    if (state.category) qs.set('category', state.category);
    if (state.difficulty) qs.set('difficulty', state.difficulty);
    if (state.sort && state.sort !== 'featured') qs.set('sort', state.sort);
    if (state.page > 1) qs.set('page', String(state.page));
    const newUrl = `${window.location.pathname}${qs.toString() ? `?${qs.toString()}` : ''}`;
    window.history.replaceState({}, '', newUrl);
  }

  function renderPagination(meta) {
    if (!meta || meta.totalPages <= 1) {
      paginationEl.innerHTML = '';
      return;
    }

    let html = `<button type="button" class="btn btn-outline btn-sm" ${meta.page <= 1 ? 'disabled' : ''} data-page="${meta.page - 1}">Previous</button>`;
    for (let p = 1; p <= meta.totalPages; p += 1) {
      html += `<button type="button" class="btn btn-sm ${p === meta.page ? 'btn-primary' : 'btn-outline'}" data-page="${p}">${p}</button>`;
    }
    html += `<button type="button" class="btn btn-outline btn-sm" ${meta.page >= meta.totalPages ? 'disabled' : ''} data-page="${meta.page + 1}">Next</button>`;
    paginationEl.innerHTML = html;

    paginationEl.querySelectorAll('button[data-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextPage = Number(btn.dataset.page);
        if (nextPage >= 1 && nextPage <= meta.totalPages && nextPage !== state.page) {
          state.page = nextPage;
          fetchAndRender();
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      });
    });
  }

  async function fetchAndRender() {
    syncUrl();
    renderSkeletons();
    try {
      const res = await VidyoraAPI.getCourses(state);
      const courses = res.data || [];
      const meta = res.meta || { totalItems: courses.length, page: 1, totalPages: 1 };

      countLabel.textContent = `Showing ${courses.length} of ${meta.totalItems} free courses`;

      if (courses.length === 0) {
        grid.innerHTML = `
          <div class="state-box" style="grid-column: 1 / -1;">
            <h3>No Matching Courses Found</h3>
            <p>Try clearing your search term or switching category and difficulty filters.</p>
            <button type="button" class="btn btn-primary" id="reset-filters-btn">Reset Filters</button>
          </div>
        `;
        document.getElementById('reset-filters-btn').addEventListener('click', () => {
          state.search = '';
          state.category = '';
          state.difficulty = '';
          state.sort = 'featured';
          state.page = 1;
          searchInput.value = '';
          categorySelect.value = '';
          difficultySelect.value = '';
          sortSelect.value = 'featured';
          fetchAndRender();
        });
        paginationEl.innerHTML = '';
        return;
      }

      grid.innerHTML = courses.map(VidyoraUI.renderCourseCard).join('');
      renderPagination(meta);
    } catch (err) {
      countLabel.textContent = 'Unable to load courses';
      grid.innerHTML = `
        <div class="state-box" style="grid-column: 1 / -1;">
          <h3>Could Not Load Courses</h3>
          <p>${VidyoraUI.escapeHtml(err.message)}</p>
          <button type="button" class="btn btn-primary" id="retry-courses-btn">Retry</button>
        </div>
      `;
      document.getElementById('retry-courses-btn').addEventListener('click', fetchAndRender);
    }
  }

  let debounceTimer = null;
  searchInput.addEventListener('input', () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      state.search = searchInput.value.trim();
      state.page = 1;
      fetchAndRender();
    }, 300);
  });

  categorySelect.addEventListener('change', () => {
    state.category = categorySelect.value;
    state.page = 1;
    fetchAndRender();
  });

  difficultySelect.addEventListener('change', () => {
    state.difficulty = difficultySelect.value;
    state.page = 1;
    fetchAndRender();
  });

  sortSelect.addEventListener('change', () => {
    state.sort = sortSelect.value;
    state.page = 1;
    fetchAndRender();
  });

  loadCategories().then(fetchAndRender);
});
