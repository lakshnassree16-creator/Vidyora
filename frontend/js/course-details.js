/**
 * Vidyora Course Details Logic (course-details.html)
 * Publicly browsable; enforces authentication when enrolling, starting lessons, or opening exams.
 */
document.addEventListener('DOMContentLoaded', async () => {
  const container = document.getElementById('course-details-container');
  const params = new URLSearchParams(window.location.search);
  const courseId = Number(params.get('id'));

  if (!Number.isInteger(courseId) || courseId <= 0) {
    container.innerHTML = `
      <div class="state-box">
        <h3>Invalid Course Selection</h3>
        <p>Please select a valid course from the Vidyora catalog.</p>
        <a href="courses.html" class="btn btn-primary">Explore Courses</a>
      </div>
    `;
    return;
  }

  await VidyoraAuth.ready();

  async function loadCourseDetails() {
    try {
      const res = await VidyoraAPI.getCourseById(courseId);
      const course = res.data;
      document.title = `${course.title} | Vidyora`;

      const user = VidyoraAuth.getCurrentUser();
      let isEnrolled = false;
      if (user && user.id) {
        try {
          const dashRes = await VidyoraAPI.getDashboard(user.id);
          isEnrolled = (dashRes.data.enrolled_courses || []).some((e) => e.course_id === course.id);
        } catch {
          isEnrolled = false;
        }
      }

      const objectivesHtml = (course.learning_objectives || [])
        .map((obj) => `<li>${VidyoraUI.escapeHtml(obj)}</li>`)
        .join('');

      const syllabusHtml = (course.modules || [])
        .map(
          (mod) => `
          <details class="card" style="margin-bottom: 0.85rem; padding: 1rem 1.25rem;" ${mod.module_order === 1 ? 'open' : ''}>
            <summary style="cursor:pointer; font-weight:700; display:flex; justify-content:space-between; align-items:center; gap:1rem;">
              <span>Module ${mod.module_order}: ${VidyoraUI.escapeHtml(mod.title)}</span>
              <span class="badge badge-neutral">${(mod.lessons || []).length} Lessons${mod.assessment_id ? ' + Quiz' : ''}</span>
            </summary>
            <p style="color:var(--text-muted); margin: 0.75rem 0; font-size:0.94rem;">${VidyoraUI.escapeHtml(mod.description)}</p>
            <ul style="margin:0; padding-left:1.25rem; font-size:0.92rem;">
              ${(mod.lessons || [])
                .map(
                  (l) =>
                    `<li style="margin-bottom:0.35rem;"><a href="learning.html?courseId=${course.id}&lessonId=${l.id}" class="protected-course-link">${VidyoraUI.escapeHtml(l.title)}</a> <small style="color:var(--text-muted);">(${l.estimated_minutes} min • ${VidyoraUI.escapeHtml(l.content_type)})</small></li>`
                )
                .join('')}
              ${mod.assessment_id ? `<li style="margin-top:0.4rem;"><strong>Assessment:</strong> <a href="assessment.html?assessmentId=${mod.assessment_id}&courseId=${course.id}" class="protected-course-link">${VidyoraUI.escapeHtml(mod.assessment_title || 'Module Quiz')}</a></li>` : ''}
            </ul>
          </details>
        `
        )
        .join('');

      const exam = course.final_exam;
      const feedbackHtml = (course.feedback || [])
        .map(
          (fb) => `
          <div class="card card-body">
            <div style="display:flex; justify-content:space-between; margin-bottom:0.4rem;">
              <strong>${VidyoraUI.escapeHtml(fb.reviewer_name)}</strong>
              <span style="color:#f59e0b;">${'★'.repeat(fb.rating)}${'☆'.repeat(5 - fb.rating)}</span>
            </div>
            <p style="margin:0; font-size:0.92rem; color:var(--text-muted);">${VidyoraUI.escapeHtml(fb.comment)}</p>
          </div>
        `
        )
        .join('');

      container.innerHTML = `
        <div class="breadcrumb">
          <a href="index.html">Home</a> / <a href="courses.html">Courses</a> / <span>${VidyoraUI.escapeHtml(course.title)}</span>
        </div>

        <div class="grid-2" style="gap: 2rem; align-items: start; margin-bottom: 2.5rem;">
          <div>
            <div style="display:flex; flex-wrap:wrap; gap:0.5rem; margin-bottom:0.85rem;">
              <span class="badge badge-indigo">${VidyoraUI.escapeHtml(course.category_name)}</span>
              <span class="badge badge-free">100% Free Course</span>
              <span class="badge badge-neutral">${VidyoraUI.escapeHtml(course.difficulty_level)}</span>
              ${isEnrolled ? '<span class="badge badge-success">✓ Enrolled</span>' : ''}
            </div>
            <h1 style="font-size: clamp(1.8rem, 3vw, 2.5rem);">${VidyoraUI.escapeHtml(course.title)}</h1>
            <p style="font-size: 1.05rem; color: var(--text-muted);">${VidyoraUI.escapeHtml(course.description)}</p>
            <div style="display:flex; flex-wrap:wrap; gap:1.25rem; margin: 1.25rem 0; font-size:0.94rem;">
              <span><strong>Duration:</strong> ${VidyoraUI.escapeHtml(course.estimated_duration)}</span>
              <span><strong>Modules:</strong> ${course.module_count}</span>
              <span><strong>Lessons:</strong> ${course.lesson_count}</span>
            </div>
            <div style="display:flex; flex-wrap:wrap; gap:0.75rem;">
              <button type="button" class="btn btn-primary btn-lg" id="start-learning-btn">
                ${isEnrolled ? 'Continue Learning →' : 'Enrol Now — Start Free'}
              </button>
              <a href="final-exam.html?courseId=${course.id}" class="btn btn-outline btn-lg protected-course-link">Final Exam (${exam ? exam.total_marks : 100} Marks)</a>
            </div>
          </div>
          <div class="card" style="overflow:hidden;">
            <img src="${VidyoraUI.escapeHtml(course.thumbnail_url)}" alt="${VidyoraUI.escapeHtml(course.title)}" class="course-thumb" />
            <div class="card-body">
              <h3 style="font-size:1.05rem;">Certificate Eligibility</h3>
              <p style="font-size:0.9rem; color:var(--text-muted); margin-bottom:0.65rem;">${VidyoraUI.escapeHtml(course.certificate_eligibility)}</p>
              <div style="font-size:0.86rem; background:var(--surface-alt); padding:0.75rem; border-radius:8px;">
                <strong>Final Exam Rule:</strong> ${exam ? `${exam.question_count} questions • ${exam.total_marks} total marks • ${exam.passing_marks}/${exam.total_marks} passing score` : '60/100 passing score'}
              </div>
            </div>
          </div>
        </div>

        <div class="grid-2" style="gap: 1.5rem; margin-bottom: 2.5rem;">
          <div class="card card-body">
            <h3>What You Will Learn</h3>
            <ul style="padding-left:1.25rem; margin:0;">${objectivesHtml || '<li>Structured practical skills across modules</li>'}</ul>
          </div>
          <div class="card card-body">
            <h3>Prerequisites</h3>
            <p style="margin:0; color:var(--text-muted);">${VidyoraUI.escapeHtml(course.prerequisites)}</p>
          </div>
        </div>

        <section style="margin-bottom: 2.5rem;">
          <h2>Course Syllabus (${course.module_count} Structured Modules)</h2>
          ${syllabusHtml || '<div class="state-box"><p>No modules published yet.</p></div>'}
        </section>

        <section>
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:1rem; margin-bottom:1rem;">
            <h2 style="margin:0;">Learner Feedback</h2>
          </div>
          <div class="grid-2" style="margin-bottom:1.5rem;">
            ${feedbackHtml || '<div class="state-box"><p>No reviews yet. Be the first learner to share feedback!</p></div>'}
          </div>

          <form id="course-feedback-form" class="card card-body" style="max-width:640px;">
            <h3>Leave Course Feedback</h3>
            <div class="grid-2" style="gap:1rem;">
              <div class="form-group">
                <label for="fb-name">Your Name</label>
                <input id="fb-name" class="form-control" type="text" required minlength="2" placeholder="Your name" />
              </div>
              <div class="form-group">
                <label for="fb-rating">Rating (1-5)</label>
                <select id="fb-rating" class="form-control">
                  <option value="5">5 - Excellent</option>
                  <option value="4">4 - Very Good</option>
                  <option value="3">3 - Good</option>
                  <option value="2">2 - Fair</option>
                  <option value="1">1 - Needs Improvement</option>
                </select>
              </div>
            </div>
            <div class="form-group">
              <label for="fb-comment">Comment</label>
              <textarea id="fb-comment" class="form-control" rows="3" required minlength="5" placeholder="Share your experience with this course..."></textarea>
            </div>
            <button type="submit" class="btn btn-primary btn-sm">Submit Feedback</button>
          </form>
        </section>
      `;

      // Guard protected links (syllabus lessons, quizzes, final exam) for guests
      container.querySelectorAll('.protected-course-link').forEach((link) => {
        link.addEventListener('click', async (e) => {
          if (!VidyoraAuth.isAuthenticated()) {
            e.preventDefault();
            const targetUrl = new URL(link.getAttribute('href'), window.location.href).href;
            window.location.href = VidyoraGuard.buildLoginRedirectUrl(targetUrl);
          }
        });
      });

      const startBtn = document.getElementById('start-learning-btn');
      startBtn.addEventListener('click', async () => {
        const learningUrl = new URL(`learning.html?courseId=${course.id}`, window.location.href).href;
        if (!VidyoraAuth.isAuthenticated()) {
          // Redirect guest to login and return directly to the intended course classroom after login
          window.location.href = VidyoraGuard.buildLoginRedirectUrl(learningUrl);
          return;
        }

        startBtn.disabled = true;
        startBtn.textContent = isEnrolled ? 'Opening Classroom...' : 'Enrolling...';
        try {
          const enrollRes = await VidyoraAPI.enrollInCourse(course.id);
          if (enrollRes && enrollRes.data && !enrollRes.data.already_enrolled) {
            VidyoraUI.showToast(`Successfully enrolled in ${course.title}!`);
          }
          window.location.href = learningUrl;
        } catch (err) {
          VidyoraUI.showToast(err.message, 'error');
          startBtn.disabled = false;
          startBtn.textContent = isEnrolled ? 'Continue Learning →' : 'Enrol Now — Start Free';
        }
      });

      if (user) {
        document.getElementById('fb-name').value = user.full_name;
      }

      document.getElementById('course-feedback-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await VidyoraAPI.submitFeedback({
            course_id: course.id,
            reviewer_name: document.getElementById('fb-name').value.trim(),
            rating: Number(document.getElementById('fb-rating').value),
            comment: document.getElementById('fb-comment').value.trim()
          });
          VidyoraUI.showToast('Thank you for your feedback!');
          loadCourseDetails();
        } catch (err) {
          VidyoraUI.showToast(err.message, 'error');
        }
      });
    } catch (err) {
      container.innerHTML = `
        <div class="state-box">
          <h3>Course Unavailable</h3>
          <p>${VidyoraUI.escapeHtml(err.message)}</p>
          <a href="courses.html" class="btn btn-primary">Back to Courses</a>
        </div>
      `;
    }
  }

  loadCourseDetails();
});
