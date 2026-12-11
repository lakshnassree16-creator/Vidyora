/**
 * Vidyora Classroom / Learning Workspace Logic (learning.html)
 * Protected route: requires authenticated student session.
 * Automatically enrolls student on entry, restores saved PostgreSQL progress,
 * and resumes from the last incomplete lesson.
 */
document.addEventListener('DOMContentLoaded', async () => {
  const allowed = await VidyoraGuard.enforcePageProtection();
  if (!allowed) return;

  const sidebarEl = document.getElementById('classroom-sidebar');
  const mainEl = document.getElementById('classroom-main');
  const sidebarToggle = document.getElementById('mobile-sidebar-toggle');

  if (sidebarToggle && sidebarEl) {
    sidebarToggle.addEventListener('click', () => {
      sidebarEl.classList.toggle('open');
    });
  }

  const params = new URLSearchParams(window.location.search);
  const courseId = Number(params.get('courseId'));
  const requestedLessonId = Number(params.get('lessonId')) || null;

  if (!Number.isInteger(courseId) || courseId <= 0) {
    mainEl.innerHTML = `
      <div class="state-box">
        <h3>Select a Course to Start Learning</h3>
        <p>Choose any free course from the Vidyora catalog to open the classroom.</p>
        <a href="courses.html" class="btn btn-primary">Explore Courses</a>
      </div>
    `;
    return;
  }

  const activeUser = VidyoraAuth.getCurrentUser();
  const state = {
    course: null,
    flatLessons: [],
    completedIds: new Set(),
    currentLessonId: requestedLessonId
  };

  async function syncLearnerProgress() {
    if (!activeUser || !activeUser.id) {
      state.completedIds = new Set();
      return;
    }
    try {
      await VidyoraAPI.enrollInCourse(courseId);
      const res = await VidyoraAPI.getProgress(activeUser.id, courseId);
      state.completedIds = new Set((res.data && res.data.completed_lesson_ids) || []);
    } catch {
      state.completedIds = new Set();
    }
  }

  function renderSidebar() {
    const course = state.course;
    const total = state.flatLessons.length;
    const done = state.flatLessons.filter((l) => state.completedIds.has(l.id)).length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;

    const modulesHtml = (course.modules || [])
      .map(
        (mod) => `
        <div class="module-block">
          <div class="module-block-header">
            <span>M${mod.module_order}: ${VidyoraUI.escapeHtml(mod.title)}</span>
          </div>
          <ul class="lesson-nav-list">
            ${(mod.lessons || [])
              .map((l) => {
                const isDone = state.completedIds.has(l.id);
                const isActive = state.currentLessonId === l.id;
                return `
                  <li>
                    <button type="button" class="lesson-nav-btn ${isActive ? 'active' : ''} ${isDone ? 'completed' : ''}" data-lesson-id="${l.id}">
                      <span class="lesson-dot">${isDone ? '✓' : ''}</span>
                      <span>${VidyoraUI.escapeHtml(l.title)}</span>
                    </button>
                  </li>
                `;
              })
              .join('')}
            ${
              mod.assessment_id
                ? `<li style="padding: 0.35rem 0.65rem;">
                    <a href="assessment.html?assessmentId=${mod.assessment_id}&courseId=${course.id}" class="btn btn-outline btn-sm" style="width:100%; font-size:0.8rem;">
                      📝 Take Module ${mod.module_order} Quiz
                    </a>
                  </li>`
                : ''
            }
          </ul>
        </div>
      `
      )
      .join('');

    sidebarEl.innerHTML = `
      <div style="margin-bottom: 1rem;">
        <a href="course-details.html?id=${course.id}" style="font-size:0.85rem;">← Back to Course Details</a>
        <h2 style="font-size:1.1rem; margin:0.45rem 0 0.65rem;">${VidyoraUI.escapeHtml(course.title)}</h2>
        <div style="display:flex; justify-content:space-between; font-size:0.82rem; color:var(--text-muted); margin-bottom:0.35rem;">
          <span>Progress: ${done}/${total} lessons</span>
          <strong>${pct}%</strong>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
      </div>

      ${modulesHtml}

      <div style="margin-top: 1.25rem; display:grid; gap:0.6rem;">
        <a href="final-exam.html?courseId=${course.id}" class="btn btn-secondary btn-sm">🎓 Take Final Exam (100 Marks)</a>
        <a href="certificate.html?courseId=${course.id}" class="btn btn-teal btn-sm">🏆 Claim Certificate</a>
      </div>
    `;

    sidebarEl.querySelectorAll('.lesson-nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        loadLesson(Number(btn.dataset.lessonId));
        sidebarEl.classList.remove('open');
      });
    });
  }

  async function loadLesson(lessonId) {
    state.currentLessonId = lessonId;
    renderSidebar();

    const qs = new URLSearchParams(window.location.search);
    qs.set('courseId', String(courseId));
    qs.set('lessonId', String(lessonId));
    window.history.replaceState({}, '', `${window.location.pathname}?${qs.toString()}`);

    mainEl.innerHTML = `<div class="skeleton" style="height: 320px; margin-bottom: 1.5rem;"></div><div class="skeleton" style="height: 180px;"></div>`;

    try {
      const res = await VidyoraAPI.getLessonById(lessonId);
      const lesson = res.data;
      document.title = `${lesson.title} | Vidyora Classroom`;

      const idx = state.flatLessons.findIndex((l) => l.id === lessonId);
      const prevLesson = idx > 0 ? state.flatLessons[idx - 1] : null;
      const nextLesson = idx >= 0 && idx < state.flatLessons.length - 1 ? state.flatLessons[idx + 1] : null;
      const isCompleted = state.completedIds.has(lessonId);
      const currentModule = (state.course.modules || []).find((m) => m.id === lesson.module_id);

      let videoHtml = '';
      if (lesson.youtube_video_id) {
        const embedUrl = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(lesson.youtube_video_id)}?rel=0`;
        videoHtml = `
          <div class="video-wrapper">
            <iframe
              src="${embedUrl}"
              title="${VidyoraUI.escapeHtml(lesson.title)}"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowfullscreen>
            </iframe>
          </div>
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:0.5rem; margin-top:-0.85rem; margin-bottom:1.5rem; font-size:0.84rem; color:var(--text-muted);">
            <span>Video not loading in embedded player?</span>
            <a href="${VidyoraUI.escapeHtml(lesson.video_url)}" target="_blank" rel="noopener noreferrer">Open video directly on YouTube ↗</a>
          </div>
        `;
      } else if (lesson.video_url) {
        videoHtml = `
          <div class="notice-banner" style="margin-bottom: 1.5rem;">
            <strong>Video Resource:</strong> <a href="${VidyoraUI.escapeHtml(lesson.video_url)}" target="_blank" rel="noopener noreferrer">Watch External Lesson Video ↗</a>
          </div>
        `;
      }

      const objectivesList = (lesson.learning_objectives || [])
        .map((obj) => `<li>${VidyoraUI.escapeHtml(obj)}</li>`)
        .join('');

      mainEl.innerHTML = `
        <div class="breadcrumb">
          <span>Module ${lesson.module_order}: ${VidyoraUI.escapeHtml(lesson.module_title)}</span> / <span>Lesson ${lesson.lesson_order}</span>
        </div>
        <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:flex-start; gap:1rem; margin-bottom:1.25rem;">
          <div>
            <h1 style="font-size: clamp(1.45rem, 2.5vw, 2rem); margin-bottom:0.35rem;">${VidyoraUI.escapeHtml(lesson.title)}</h1>
            <p style="color:var(--text-muted); margin:0;">${VidyoraUI.escapeHtml(lesson.description)} • ${lesson.estimated_minutes} mins</p>
          </div>
          <button type="button" id="toggle-complete-btn" class="btn ${isCompleted ? 'btn-teal' : 'btn-primary'}">
            ${isCompleted ? '✓ Completed' : 'Mark as Completed'}
          </button>
        </div>

        ${videoHtml}

        ${
          objectivesList
            ? `<div class="card card-body" style="margin-bottom:1.5rem;">
                <h3 style="font-size:1.05rem;">Learning Objectives</h3>
                <ul style="margin:0; padding-left:1.25rem;">${objectivesList}</ul>
              </div>`
            : ''
        }

        <div class="card card-body lesson-article-content" style="margin-bottom:1.5rem;">
          ${lesson.content_html || ''}
          ${
            lesson.code_example
              ? `<div style="margin-top:1.25rem;">
                  <div style="display:flex; justify-content:space-between; align-items:center;">
                    <h3 style="font-size:1rem; margin:0;">Code & Syntax Example</h3>
                    <button type="button" class="btn btn-outline btn-sm" id="copy-code-btn">Copy Code</button>
                  </div>
                  <pre class="code-block"><code>${VidyoraUI.escapeHtml(lesson.code_example)}</code></pre>
                </div>`
              : ''
          }
          ${
            lesson.practical_exercise
              ? `<div class="notice-banner" style="margin-top:1.25rem;">
                  <strong>Hands-on Exercise:</strong> ${VidyoraUI.escapeHtml(lesson.practical_exercise)}
                </div>`
              : ''
          }
          ${
            lesson.resource_url
              ? `<div style="margin-top:1.25rem; padding-top:1rem; border-top:1px solid var(--border); font-size:0.92rem;">
                  <strong>Study Resource:</strong> <a href="${VidyoraUI.escapeHtml(lesson.resource_url)}" target="_blank" rel="noopener noreferrer">${VidyoraUI.escapeHtml(lesson.resource_label || 'Download Supplementary Material')}</a>
                </div>`
              : ''
          }
        </div>

        <div style="display:flex; flex-wrap:wrap; justify-content:space-between; gap:0.75rem; padding-top:1rem; border-top:1px solid var(--border);">
          <div>
            ${prevLesson ? `<button type="button" class="btn btn-outline" id="prev-lesson-btn">← ${VidyoraUI.escapeHtml(prevLesson.title)}</button>` : ''}
          </div>
          <div style="display:flex; flex-wrap:wrap; gap:0.65rem;">
            ${
              currentModule && currentModule.assessment_id
                ? `<a href="assessment.html?assessmentId=${currentModule.assessment_id}&courseId=${courseId}" class="btn btn-outline">Module Quiz</a>`
                : ''
            }
            ${
              nextLesson
                ? `<button type="button" class="btn btn-primary" id="next-lesson-btn">Next: ${VidyoraUI.escapeHtml(nextLesson.title)} →</button>`
                : `<a href="final-exam.html?courseId=${courseId}" class="btn btn-teal">Proceed to Final Exam →</a>`
            }
          </div>
        </div>
      `;

      const copyBtn = document.getElementById('copy-code-btn');
      if (copyBtn) {
        copyBtn.addEventListener('click', () => {
          navigator.clipboard.writeText(lesson.code_example || '');
          VidyoraUI.showToast('Code snippet copied!');
        });
      }

      document.getElementById('toggle-complete-btn').addEventListener('click', async () => {
        await markCompletion(lessonId, !isCompleted);
      });

      const prevBtn = document.getElementById('prev-lesson-btn');
      if (prevBtn && prevLesson) {
        prevBtn.addEventListener('click', () => loadLesson(prevLesson.id));
      }
      const nextBtn = document.getElementById('next-lesson-btn');
      if (nextBtn && nextLesson) {
        nextBtn.addEventListener('click', () => loadLesson(nextLesson.id));
      }
    } catch (err) {
      mainEl.innerHTML = `<div class="state-box"><h3>Unable to Load Lesson</h3><p>${VidyoraUI.escapeHtml(err.message)}</p></div>`;
    }
  }

  async function markCompletion(lessonId, targetState) {
    try {
      await VidyoraAPI.saveProgress({
        lesson_id: lessonId,
        is_completed: targetState
      });
      if (targetState) {
        state.completedIds.add(lessonId);
        VidyoraUI.showToast('Lesson marked as completed!');
      } else {
        state.completedIds.delete(lessonId);
        VidyoraUI.showToast('Lesson marked as incomplete.');
      }
      await loadLesson(lessonId);
    } catch (err) {
      VidyoraUI.showToast(err.message, 'error');
    }
  }

  try {
    const res = await VidyoraAPI.getCourseById(courseId);
    state.course = res.data;
    state.flatLessons = [];
    (state.course.modules || []).forEach((m) => {
      (m.lessons || []).forEach((l) => state.flatLessons.push(l));
    });

    await syncLearnerProgress();

    if (state.flatLessons.length === 0) {
      renderSidebar();
      mainEl.innerHTML = '<div class="state-box"><h3>No Lessons Available Yet</h3><p>Check back soon for new lessons in this course.</p></div>';
      return;
    }

    // Resume from requested lessonId, or first incomplete lesson, or first lesson
    let initialLessonId = state.flatLessons[0].id;
    if (state.currentLessonId && state.flatLessons.some((l) => l.id === state.currentLessonId)) {
      initialLessonId = state.currentLessonId;
    } else {
      const nextUnfinished = state.flatLessons.find((l) => !state.completedIds.has(l.id));
      if (nextUnfinished) {
        initialLessonId = nextUnfinished.id;
      }
    }

    await loadLesson(initialLessonId);
  } catch (err) {
    mainEl.innerHTML = `<div class="state-box"><h3>Classroom Error</h3><p>${VidyoraUI.escapeHtml(err.message)}</p></div>`;
  }
});
