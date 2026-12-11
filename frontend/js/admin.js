/**
 * Vidyora Admin Course Management Portal (admin.html)
 * Protected by Supabase Auth + Server-Verified Admin Role Middleware.
 */
document.addEventListener('DOMContentLoaded', async () => {
  const allowed = await VidyoraGuard.enforcePageProtection();
  if (!allowed) return;

  const courseSelects = () => document.querySelectorAll('.admin-course-select');
  const categorySelect = document.getElementById('admin-course-category');
  const coursesTableBody = document.getElementById('admin-courses-tbody');

  // Tab switching
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      const target = document.getElementById(btn.dataset.tab);
      if (target) target.classList.add('active');
    });
  });

  async function refreshCoursesAndCategories() {
    try {
      const [catRes, courseRes] = await Promise.all([
        VidyoraAPI.getCategories(),
        VidyoraAPI.getCourses({ limit: 50, includeUnpublished: 'true' })
      ]);

      const categories = catRes.data || [];
      const courses = courseRes.data || [];

      categorySelect.innerHTML = categories
        .map((c) => `<option value="${c.id}">${VidyoraUI.escapeHtml(c.name)}</option>`)
        .join('');

      courseSelects().forEach((sel) => {
        const prev = sel.value;
        sel.innerHTML = courses
          .map((c) => `<option value="${c.id}">${VidyoraUI.escapeHtml(c.title)}</option>`)
          .join('');
        if (prev) sel.value = prev;
      });

      coursesTableBody.innerHTML = courses
        .map(
          (c) => `
          <tr>
            <td>${c.id}</td>
            <td><strong>${VidyoraUI.escapeHtml(c.title)}</strong></td>
            <td>${VidyoraUI.escapeHtml(c.category_name)}</td>
            <td>${VidyoraUI.escapeHtml(c.difficulty_level)}</td>
            <td><span class="badge ${c.is_published ? 'badge-success' : 'badge-warning'}">${c.is_published ? 'Published' : 'Draft'}</span></td>
            <td style="display:flex; gap:0.4rem; flex-wrap:wrap;">
              <button type="button" class="btn btn-outline btn-sm toggle-publish-btn" data-id="${c.id}" data-pub="${c.is_published}">
                ${c.is_published ? 'Unpublish' : 'Publish'}
              </button>
              <button type="button" class="btn btn-danger btn-sm delete-course-btn" data-id="${c.id}">Delete</button>
            </td>
          </tr>
        `
        )
        .join('');

      document.querySelectorAll('.toggle-publish-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await VidyoraAPI.updateCourse(btn.dataset.id, {
              is_published: btn.dataset.pub !== 'true'
            });
            VidyoraUI.showToast('Course status updated!');
            refreshCoursesAndCategories();
          } catch (err) {
            VidyoraUI.showToast(err.message, 'error');
          }
        });
      });

      document.querySelectorAll('.delete-course-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          if (!window.confirm('Delete this course and all its modules/lessons?')) return;
          try {
            await VidyoraAPI.deleteCourse(btn.dataset.id);
            VidyoraUI.showToast('Course deleted.');
            refreshCoursesAndCategories();
          } catch (err) {
            VidyoraUI.showToast(err.message, 'error');
          }
        });
      });

      await refreshModulesForLessonForm();
    } catch (err) {
      VidyoraUI.showToast(err.message, 'error');
    }
  }

  async function refreshModulesForLessonForm() {
    const courseSel = document.getElementById('admin-lesson-course');
    const modSel = document.getElementById('admin-lesson-module');
    if (!courseSel || !modSel || !courseSel.value) return;
    try {
      const res = await VidyoraAPI.getCourseModules(courseSel.value);
      const mods = res.data || [];
      modSel.innerHTML = mods.length
        ? mods.map((m) => `<option value="${m.id}">M${m.module_order}: ${VidyoraUI.escapeHtml(m.title)}</option>`).join('')
        : '<option value="">No modules yet</option>';
    } catch {
      modSel.innerHTML = '';
    }
  }

  document.getElementById('admin-lesson-course').addEventListener('change', refreshModulesForLessonForm);

  // Create Category
  document.getElementById('admin-category-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await VidyoraAPI.createCategory({
        name: document.getElementById('admin-cat-name').value.trim(),
        description: document.getElementById('admin-cat-desc').value.trim()
      });
      e.target.reset();
      VidyoraUI.showToast('Category added!');
      refreshCoursesAndCategories();
    } catch (err) {
      VidyoraUI.showToast(err.message, 'error');
    }
  });

  // Create Course
  document.getElementById('admin-course-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await VidyoraAPI.createCourse({
        category_id: Number(categorySelect.value),
        title: document.getElementById('admin-course-title').value.trim(),
        short_description: document.getElementById('admin-course-short').value.trim(),
        description: document.getElementById('admin-course-desc').value.trim(),
        difficulty_level: document.getElementById('admin-course-diff').value,
        estimated_duration: document.getElementById('admin-course-duration').value.trim(),
        thumbnail_url: document.getElementById('admin-course-thumb').value.trim() || 'assets/images/courses/web-dev.svg',
        learning_objectives: ['Master core concepts', 'Complete practical exercises and final exam'],
        is_published: true
      });
      e.target.reset();
      VidyoraUI.showToast('Course created successfully!');
      refreshCoursesAndCategories();
    } catch (err) {
      VidyoraUI.showToast(err.message, 'error');
    }
  });

  // Create Module
  document.getElementById('admin-module-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await VidyoraAPI.createModule({
        course_id: Number(document.getElementById('admin-module-course').value),
        title: document.getElementById('admin-module-title').value.trim(),
        description: document.getElementById('admin-module-desc').value.trim()
      });
      e.target.reset();
      VidyoraUI.showToast('Module added!');
      refreshCoursesAndCategories();
    } catch (err) {
      VidyoraUI.showToast(err.message, 'error');
    }
  });

  // Create Lesson
  document.getElementById('admin-lesson-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await VidyoraAPI.createLesson({
        module_id: Number(document.getElementById('admin-lesson-module').value),
        title: document.getElementById('admin-lesson-title').value.trim(),
        description: document.getElementById('admin-lesson-desc').value.trim(),
        content_type: document.getElementById('admin-lesson-type').value,
        video_url: document.getElementById('admin-lesson-video').value.trim() || null,
        content_html: document.getElementById('admin-lesson-html').value.trim(),
        code_example: document.getElementById('admin-lesson-code').value.trim() || null,
        estimated_minutes: 15
      });
      e.target.reset();
      VidyoraUI.showToast('Lesson added!');
    } catch (err) {
      VidyoraUI.showToast(err.message, 'error');
    }
  });

  // Update Exam Config
  document.getElementById('admin-exam-config-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const courseId = Number(document.getElementById('admin-exam-course').value);
    try {
      await VidyoraAPI.updateExamConfig(courseId, {
        question_count: Number(document.getElementById('admin-exam-qcount').value),
        passing_marks: Number(document.getElementById('admin-exam-pass').value),
        duration_minutes: Number(document.getElementById('admin-exam-dur').value),
        max_attempts: Number(document.getElementById('admin-exam-attempts').value)
      });
      VidyoraUI.showToast('Final exam rules updated!');
    } catch (err) {
      VidyoraUI.showToast(err.message, 'error');
    }
  });

  // Add Exam Question
  document.getElementById('admin-exam-q-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const courseId = Number(document.getElementById('admin-exam-q-course').value);
    try {
      await VidyoraAPI.addExamQuestion(courseId, {
        question_text: document.getElementById('admin-eq-text').value.trim(),
        options: [
          { key: 'A', text: document.getElementById('admin-eq-a').value.trim() },
          { key: 'B', text: document.getElementById('admin-eq-b').value.trim() },
          { key: 'C', text: document.getElementById('admin-eq-c').value.trim() },
          { key: 'D', text: document.getElementById('admin-eq-d').value.trim() }
        ],
        correct_option: document.getElementById('admin-eq-correct').value,
        explanation: document.getElementById('admin-eq-exp').value.trim()
      });
      e.target.reset();
      VidyoraUI.showToast('Final exam question added!');
    } catch (err) {
      VidyoraUI.showToast(err.message, 'error');
    }
  });

  async function refreshOverviewRecords() {
    try {
      const [overviewRes, certRes] = await Promise.all([
        VidyoraAPI.getAdminOverview(),
        VidyoraAPI.getCertificatesAdmin()
      ]);

      const enrollBody = document.getElementById('admin-enrollments-tbody');
      enrollBody.innerHTML = (overviewRes.data.enrollments || [])
        .map(
          (e) =>
            `<tr><td>${VidyoraUI.escapeHtml(e.learner_name)}</td><td>${VidyoraUI.escapeHtml(e.learner_email)}</td><td>${VidyoraUI.escapeHtml(e.course_title)}</td><td><span class="badge badge-indigo">${VidyoraUI.escapeHtml(e.status)}</span></td></tr>`
        )
        .join('') || '<tr><td colspan="4">No enrollments yet.</td></tr>';

      const scoresBody = document.getElementById('admin-scores-tbody');
      scoresBody.innerHTML = (overviewRes.data.exam_scores || [])
        .map(
          (s) =>
            `<tr><td>${VidyoraUI.escapeHtml(s.learner_name)}</td><td>${VidyoraUI.escapeHtml(s.course_title)}</td><td>${s.marks_obtained}/${s.total_marks}</td><td><span class="badge ${s.passed ? 'badge-success' : 'badge-danger'}">${s.passed ? 'PASS' : 'FAIL'}</span></td></tr>`
        )
        .join('') || '<tr><td colspan="4">No exam attempts yet.</td></tr>';

      const certsBody = document.getElementById('admin-certs-tbody');
      certsBody.innerHTML = (certRes.data || [])
        .map(
          (c) =>
            `<tr><td><strong>${VidyoraUI.escapeHtml(c.certificate_id)}</strong></td><td>${VidyoraUI.escapeHtml(c.learner_name)}</td><td>${VidyoraUI.escapeHtml(c.course_title)}</td><td>${c.final_score}/100</td></tr>`
        )
        .join('') || '<tr><td colspan="4">No certificates issued yet.</td></tr>';
    } catch {
      // Non-fatal
    }
  }

  await refreshCoursesAndCategories();
  await refreshOverviewRecords();
});
