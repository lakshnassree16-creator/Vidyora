/**
 * Vidyora Final Examination Interface (final-exam.html)
 * 100 Marks NPTEL-inspired examination workflow with timer, question palette,
 * mark-for-review, submission confirmation, and server-side grading.
 */
document.addEventListener('DOMContentLoaded', async () => {
  const container = document.getElementById('final-exam-container');
  const params = new URLSearchParams(window.location.search);
  const courseId = Number(params.get('courseId'));

  if (!Number.isInteger(courseId) || courseId <= 0) {
    container.innerHTML = `
      <div class="state-box">
        <h3>Select a Course</h3>
        <p>Open the Final Examination from a course details page or your classroom.</p>
        <a href="courses.html" class="btn btn-primary">Browse Courses</a>
      </div>
    `;
    return;
  }

  let examData = null;
  let timerInterval = null;

  async function initExamOverview() {
    try {
      const learner = VidyoraUI.getActiveLearner();
      const res = await VidyoraAPI.getFinalExam(courseId, learner ? learner.id : null);
      examData = res.data;
      const exam = examData.exam;
      document.title = `${exam.title} | Vidyora`;

      const attemptsExhausted =
        exam.max_attempts > 0 && exam.attempts_used >= exam.max_attempts;

      container.innerHTML = `
        <div class="breadcrumb">
          <a href="course-details.html?id=${courseId}">${VidyoraUI.escapeHtml(exam.course_title)}</a> /
          <span>Final Examination</span>
        </div>

        <div class="card card-body" style="max-width: 780px; margin: 0 auto;">
          <span class="badge badge-indigo" style="width: fit-content; margin-bottom: 0.75rem;">Certification Examination</span>
          <h1>${VidyoraUI.escapeHtml(exam.title)}</h1>
          <p style="color:var(--text-muted);">${VidyoraUI.escapeHtml(exam.description)}</p>

          <div class="grid-2" style="gap: 1rem; margin: 1.5rem 0;">
            <div class="card card-body" style="background:var(--surface-alt);">
              <strong>Total Marks:</strong> ${exam.total_marks}<br />
              <strong>Passing Score:</strong> ${exam.passing_marks}/${exam.total_marks} (60%)<br />
              <strong>Questions:</strong> ${exam.question_count} (${exam.marks_per_question} marks each)
            </div>
            <div class="card card-body" style="background:var(--surface-alt);">
              <strong>Duration:</strong> ${exam.duration_minutes} Minutes<br />
              <strong>Attempts Used:</strong> ${exam.attempts_used} / ${exam.max_attempts === 0 ? 'Unlimited' : exam.max_attempts}<br />
              <strong>Order:</strong> Randomized questions & options
            </div>
          </div>

          <div class="notice-banner" style="margin-bottom: 1.5rem;">
            <strong>Important Examination Rules:</strong>
            <ul style="margin: 0.45rem 0 0; padding-left: 1.25rem;">
              <li>You must score at least <strong>${exam.passing_marks}/${exam.total_marks}</strong> to pass and become eligible for a Vidyora certificate.</li>
              <li>All scoring is verified strictly on the server against stored answer keys.</li>
              <li>Timer begins once you click <em>Begin Examination</em> and submits automatically when time expires.</li>
            </ul>
          </div>

          <div style="display:flex; flex-wrap:wrap; gap:0.75rem; justify-content:space-between; align-items:center;">
            <a href="learning.html?courseId=${courseId}" class="btn btn-outline">Back to Classroom</a>
            <button type="button" class="btn btn-primary btn-lg" id="begin-exam-btn" ${attemptsExhausted ? 'disabled' : ''}>
              ${attemptsExhausted ? 'Maximum Attempts Reached' : 'Begin Examination'}
            </button>
          </div>
        </div>
      `;

      const beginBtn = document.getElementById('begin-exam-btn');
      if (beginBtn && !attemptsExhausted) {
        beginBtn.addEventListener('click', () => {
          const active = VidyoraUI.getActiveLearner();
          if (!active) {
            VidyoraUI.openLearnerModal(courseId, () => startExamSession());
          } else {
            startExamSession();
          }
        });
      }
    } catch (err) {
      container.innerHTML = `<div class="state-box"><h3>Unable to Load Exam</h3><p>${VidyoraUI.escapeHtml(err.message)}</p></div>`;
    }
  }

  function startExamSession() {
    const exam = examData.exam;
    const questions = examData.questions || [];
    const startedAt = new Date().toISOString();
    let currentIndex = 0;
    let remainingSeconds = exam.duration_minutes * 60;
    const answers = {};
    const markedForReview = new Set();

    function formatClock(sec) {
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }

    function renderExamShell() {
      const q = questions[currentIndex];
      const selectedKey = answers[q.id] || '';
      const isMarked = markedForReview.has(q.id);

      const paletteHtml = questions
        .map((item, idx) => {
          const isAnswered = Boolean(answers[item.id]);
          const isReview = markedForReview.has(item.id);
          const classes = [
            'palette-btn',
            isReview ? 'review' : isAnswered ? 'answered' : '',
            idx === currentIndex ? 'current' : ''
          ]
            .filter(Boolean)
            .join(' ');
          return `<button type="button" class="${classes}" data-q-idx="${idx}">${idx + 1}</button>`;
        })
        .join('');

      const answeredCount = Object.keys(answers).length;

      container.innerHTML = `
        <div class="card card-body" style="margin-bottom:1.25rem; display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:1rem;">
          <div>
            <h1 style="font-size:1.35rem; margin:0;">${VidyoraUI.escapeHtml(exam.course_title)} — Final Exam</h1>
            <small style="color:var(--text-muted);">Question ${currentIndex + 1} of ${questions.length} • ${answeredCount} Answered</small>
          </div>
          <div style="display:flex; align-items:center; gap:1rem;">
            <div style="text-align:right;">
              <div style="font-size:0.75rem; text-transform:uppercase; color:var(--text-muted); font-weight:700;">Time Remaining</div>
              <div class="exam-timer" id="exam-timer-display">${formatClock(remainingSeconds)}</div>
            </div>
            <button type="button" class="btn btn-teal" id="open-submit-confirm-btn">Submit Exam</button>
          </div>
        </div>

        <div class="exam-layout">
          <div class="card card-body">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.85rem;">
              <span class="badge badge-indigo">Question ${currentIndex + 1} • ${q.marks} Marks</span>
              <button type="button" class="btn btn-outline btn-sm" id="toggle-review-btn">
                ${isMarked ? '★ Marked for Review' : '☆ Mark for Review'}
              </button>
            </div>

            <h2 style="font-size:1.18rem; margin-bottom:0.85rem;">${VidyoraUI.escapeHtml(q.question_text)}</h2>
            ${
              q.code_snippet
                ? `<pre class="code-block"><code>${VidyoraUI.escapeHtml(q.code_snippet)}</code></pre>`
                : ''
            }

            <div style="margin: 1rem 0 1.5rem;">
              ${(q.options || [])
                .map(
                  (opt, optIdx) => `
                  <label class="option-label ${selectedKey === opt.key ? 'selected' : ''}">
                    <input type="radio" name="exam_q" value="${VidyoraUI.escapeHtml(opt.key)}" ${selectedKey === opt.key ? 'checked' : ''} />
                    <span><strong>${String.fromCharCode(65 + optIdx)}.</strong> ${VidyoraUI.escapeHtml(opt.text)}</span>
                  </label>
                `
                )
                .join('')}
            </div>

            <div style="display:flex; flex-wrap:wrap; justify-content:space-between; gap:0.75rem; border-top:1px solid var(--border); padding-top:1rem;">
              <div style="display:flex; gap:0.5rem;">
                <button type="button" class="btn btn-outline" id="prev-q-btn" ${currentIndex === 0 ? 'disabled' : ''}>← Previous</button>
                <button type="button" class="btn btn-outline" id="clear-q-btn" ${!selectedKey ? 'disabled' : ''}>Clear Response</button>
              </div>
              <button type="button" class="btn btn-primary" id="next-q-btn" ${currentIndex === questions.length - 1 ? 'disabled' : ''}>Save & Next →</button>
            </div>
          </div>

          <aside class="card exam-palette">
            <h3 style="font-size:1rem; margin-bottom:0.4rem;">Question Navigator</h3>
            <p style="font-size:0.8rem; color:var(--text-muted); margin:0;">
              <span class="badge badge-success">Answered: ${answeredCount}</span>
              <span class="badge badge-warning">Review: ${markedForReview.size}</span>
            </p>
            <div class="palette-grid">${paletteHtml}</div>
            <button type="button" class="btn btn-teal" style="width:100%;" id="palette-submit-btn">Finish & Submit</button>
          </aside>
        </div>
      `;

      container.querySelectorAll('input[name="exam_q"]').forEach((radio) => {
        radio.addEventListener('change', (e) => {
          answers[q.id] = e.target.value;
          renderExamShell();
        });
      });

      container.querySelectorAll('.palette-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          currentIndex = Number(btn.dataset.qIdx);
          renderExamShell();
        });
      });

      document.getElementById('toggle-review-btn').addEventListener('click', () => {
        if (markedForReview.has(q.id)) markedForReview.delete(q.id);
        else markedForReview.add(q.id);
        renderExamShell();
      });

      document.getElementById('clear-q-btn').addEventListener('click', () => {
        delete answers[q.id];
        renderExamShell();
      });

      document.getElementById('prev-q-btn').addEventListener('click', () => {
        if (currentIndex > 0) {
          currentIndex -= 1;
          renderExamShell();
        }
      });

      document.getElementById('next-q-btn').addEventListener('click', () => {
        if (currentIndex < questions.length - 1) {
          currentIndex += 1;
          renderExamShell();
        }
      });

      document.getElementById('open-submit-confirm-btn').addEventListener('click', confirmSubmitModal);
      document.getElementById('palette-submit-btn').addEventListener('click', confirmSubmitModal);
    }

    function confirmSubmitModal() {
      const answeredCount = Object.keys(answers).length;
      const unanswered = questions.length - answeredCount;
      const proceed = window.confirm(
        `Submit Final Examination?\n\nAnswered: ${answeredCount}/${questions.length}\nUnanswered: ${unanswered}\nMarked for Review: ${markedForReview.size}\n\nClick OK to submit for official evaluation.`
      );
      if (proceed) {
        submitExamToServer();
      }
    }

    async function submitExamToServer(autoTriggered = false) {
      if (timerInterval) {
        clearInterval(timerInterval);
        timerInterval = null;
      }

      const learner = VidyoraUI.getActiveLearner();
      container.innerHTML = `<div class="card card-body" style="text-align:center; padding:3rem;"><h2>${autoTriggered ? 'Time Expired — Submitting Examination...' : 'Evaluating Your Examination...'}</h2><p style="color:var(--text-muted);">Verifying responses against secure server answer keys.</p></div>`;

      try {
        const res = await VidyoraAPI.submitFinalExam(courseId, {
          learner_id: learner.id,
          answers,
          question_ids: questions.map((q) => q.id),
          started_at: startedAt
        });
        const r = res.data;
        const examDate = new Date(r.examination_date).toLocaleString();

        container.innerHTML = `
          <div class="card card-body" style="max-width:820px; margin:0 auto; border-top:6px solid ${r.passed ? 'var(--teal)' : 'var(--danger)'};">
            <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:1rem; margin-bottom:1.25rem;">
              <div>
                <span class="badge ${r.passed ? 'badge-success' : 'badge-danger'}" style="font-size:0.9rem;">
                  ${r.passed ? '✓ PASSED' : '✕ FAILED — BELOW 60/100'}
                </span>
                <h1 style="margin-top:0.5rem; margin-bottom:0.25rem;">Final Examination Result</h1>
                <p style="color:var(--text-muted); margin:0;">${VidyoraUI.escapeHtml(r.course_name)}</p>
              </div>
              <div style="text-align:right;">
                <div style="font-family:var(--font-heading); font-size:2.4rem; font-weight:700; color:${r.passed ? 'var(--teal-dark)' : 'var(--danger)'};">
                  ${r.marks_obtained}/${r.total_marks}
                </div>
                <div style="font-size:0.9rem; color:var(--text-muted);">${r.percentage}% • Attempt #${r.attempt_number}</div>
              </div>
            </div>

            <div class="grid-3" style="gap:0.85rem; margin-bottom:1.5rem;">
              <div class="card card-body" style="background:var(--surface-alt);">
                <small style="color:var(--text-muted);">Student Name</small>
                <div><strong>${VidyoraUI.escapeHtml(r.student_name)}</strong></div>
              </div>
              <div class="card card-body" style="background:var(--surface-alt);">
                <small style="color:var(--text-muted);">Accuracy Breakdown</small>
                <div><strong>${r.correct_answers} Correct</strong> / ${r.incorrect_answers} Incorrect / ${r.unanswered} Skipped</div>
              </div>
              <div class="card card-body" style="background:var(--surface-alt);">
                <small style="color:var(--text-muted);">Examination Date</small>
                <div><strong>${VidyoraUI.escapeHtml(examDate)}</strong></div>
              </div>
            </div>

            ${
              r.passed
                ? r.certificate_eligible
                  ? `<div class="notice-banner" style="background:var(--success-bg); border-color:var(--teal); margin-bottom:1.5rem;">
                      <strong>Congratulations!</strong> You passed the final exam and completed all mandatory modules & quizzes. Your verified certificate is ready!
                    </div>`
                  : `<div class="notice-banner" style="background:var(--warning-bg); border-color:var(--warning); margin-bottom:1.5rem;">
                      <strong>Exam Passed (${r.marks_obtained}/100)!</strong> To unlock your certificate, please finish the remaining requirements:
                      <ul style="margin:0.5rem 0 0; padding-left:1.25rem;">
                        ${(r.certificate_eligibility_reasons || []).map((reason) => `<li>${VidyoraUI.escapeHtml(reason)}</li>`).join('')}
                      </ul>
                    </div>`
                : `<div class="notice-banner" style="background:var(--danger-bg); border-color:var(--danger); margin-bottom:1.5rem;">
                    <strong>Certificate Not Issued:</strong> A minimum score of <strong>${r.passing_marks}/100</strong> is required to earn a Vidyora certificate. Review the course modules and retake the exam if attempts remain.
                  </div>`
            }

            <div style="display:flex; flex-wrap:wrap; gap:0.75rem; justify-content:space-between;">
              <div style="display:flex; gap:0.65rem; flex-wrap:wrap;">
                <a href="dashboard.html" class="btn btn-outline">Go to Dashboard</a>
                <a href="learning.html?courseId=${courseId}" class="btn btn-outline">Review Lessons</a>
                ${!r.passed ? `<button type="button" class="btn btn-primary" onclick="window.location.reload()">Retake Final Exam</button>` : ''}
              </div>
              ${
                r.passed
                  ? `<a href="certificate.html?courseId=${courseId}" class="btn btn-teal">View / Generate Certificate →</a>`
                  : ''
              }
            </div>
          </div>
        `;
      } catch (err) {
        container.innerHTML = `<div class="state-box"><h3>Submission Error</h3><p>${VidyoraUI.escapeHtml(err.message)}</p><a href="final-exam.html?courseId=${courseId}" class="btn btn-primary">Try Again</a></div>`;
      }
    }

    renderExamShell();

    timerInterval = setInterval(() => {
      remainingSeconds -= 1;
      const timerEl = document.getElementById('exam-timer-display');
      if (timerEl) {
        timerEl.textContent = formatClock(Math.max(0, remainingSeconds));
        if (remainingSeconds <= 300) {
          timerEl.style.color = 'var(--danger)';
        }
      }
      if (remainingSeconds <= 0) {
        submitExamToServer(true);
      }
    }, 1000);
  }

  initExamOverview();
});
