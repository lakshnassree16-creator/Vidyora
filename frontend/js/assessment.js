/**
 * Vidyora Module Assessment Logic (assessment.html)
 * Supports conceptual MCQs, output prediction, code identification, logical reasoning, and coding puzzles.
 */
document.addEventListener('DOMContentLoaded', async () => {
  const container = document.getElementById('assessment-container');
  const params = new URLSearchParams(window.location.search);
  const assessmentId = Number(params.get('assessmentId'));
  const courseIdParam = Number(params.get('courseId')) || null;

  if (!Number.isInteger(assessmentId) || assessmentId <= 0) {
    container.innerHTML = `
      <div class="state-box">
        <h3>No Assessment Selected</h3>
        <p>Open a module assessment directly from your course classroom.</p>
        <a href="courses.html" class="btn btn-primary">Explore Courses</a>
      </div>
    `;
    return;
  }

  try {
    const res = await VidyoraAPI.getAssessment(assessmentId);
    const assessment = res.data;
    const courseId = courseIdParam || assessment.course_id;
    document.title = `${assessment.title} | Vidyora`;

    const answers = {};
    const totalQ = assessment.questions.length;

    function updateProgressBar() {
      const answeredCount = Object.values(answers).filter((v) => v && String(v).trim() !== '').length;
      const pct = totalQ > 0 ? Math.round((answeredCount / totalQ) * 100) : 0;
      const bar = document.getElementById('quiz-progress-fill');
      const label = document.getElementById('quiz-progress-label');
      if (bar) bar.style.width = `${pct}%`;
      if (label) label.textContent = `${answeredCount} of ${totalQ} answered`;
    }

    const questionsHtml = assessment.questions
      .map((q, idx) => {
        const typeLabel = q.question_type.replace('_', ' ');
        const isPuzzle = q.question_type === 'coding_puzzle';
        return `
          <article class="card quiz-question-card" id="question-card-${q.id}">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:0.5rem; margin-bottom:0.75rem;">
              <span class="badge badge-indigo">Question ${idx + 1} of ${totalQ}</span>
              <span class="badge badge-neutral" style="text-transform:capitalize;">${VidyoraUI.escapeHtml(typeLabel)}</span>
            </div>
            <h3 style="font-size:1.08rem; margin-bottom:0.75rem;">${VidyoraUI.escapeHtml(q.question_text)}</h3>
            ${
              q.code_snippet
                ? `<pre class="code-block"><code>${VidyoraUI.escapeHtml(q.code_snippet)}</code></pre>`
                : ''
            }
            <div class="options-group">
              ${(q.options || [])
                .map(
                  (opt) => `
                  <label class="option-label" data-qid="${q.id}" data-opt="${VidyoraUI.escapeHtml(opt.option_label)}">
                    <input type="radio" name="q_${q.id}" value="${VidyoraUI.escapeHtml(opt.option_label)}" />
                    <span><strong>${VidyoraUI.escapeHtml(opt.option_label)}.</strong> ${VidyoraUI.escapeHtml(opt.option_text)}</span>
                  </label>
                `
                )
                .join('')}
            </div>
            ${
              isPuzzle
                ? `<div class="form-group" style="margin-top:0.85rem; margin-bottom:0;">
                    <label for="puzzle_input_${q.id}">Or type the exact code solution (validated safely on server):</label>
                    <input id="puzzle_input_${q.id}" type="text" class="form-control puzzle-input" data-qid="${q.id}" placeholder="Type code answer if preferred..." />
                  </div>`
                : ''
            }
          </article>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="breadcrumb">
        <a href="course-details.html?id=${courseId}">${VidyoraUI.escapeHtml(assessment.course_title)}</a> /
        <a href="learning.html?courseId=${courseId}">Classroom</a> /
        <span>Module ${assessment.module_order} Assessment</span>
      </div>

      <div class="card card-body" style="margin-bottom: 1.5rem;">
        <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:1rem;">
          <div>
            <h1 style="font-size:1.75rem; margin-bottom:0.35rem;">${VidyoraUI.escapeHtml(assessment.title)}</h1>
            <p style="color:var(--text-muted); margin:0;">${VidyoraUI.escapeHtml(assessment.description)}</p>
          </div>
          <div style="text-align:right;">
            <span class="badge badge-indigo">Passing Score: ${assessment.passing_score}%</span>
            <div style="font-size:0.85rem; color:var(--text-muted); margin-top:0.35rem;">
              Max Attempts: ${assessment.max_attempts === 0 ? 'Unlimited' : assessment.max_attempts}
            </div>
          </div>
        </div>
        <div style="margin-top: 1rem;">
          <div style="display:flex; justify-content:space-between; font-size:0.86rem; margin-bottom:0.35rem;">
            <span id="quiz-progress-label">0 of ${totalQ} answered</span>
            <span>${totalQ} Questions</span>
          </div>
          <div class="progress-track"><div class="progress-fill" id="quiz-progress-fill" style="width:0%"></div></div>
        </div>
      </div>

      <form id="module-assessment-form">
        ${questionsHtml}
        <div style="display:flex; justify-content:flex-end; gap:1rem; margin-top:1.5rem;">
          <a href="learning.html?courseId=${courseId}" class="btn btn-outline">Back to Classroom</a>
          <button type="submit" class="btn btn-primary btn-lg" id="submit-assessment-btn">Submit Assessment</button>
        </div>
      </form>
      <div id="assessment-result-section" style="margin-top: 2rem;"></div>
    `;

    container.querySelectorAll('input[type="radio"]').forEach((radio) => {
      radio.addEventListener('change', (e) => {
        const qId = e.target.name.replace('q_', '');
        answers[qId] = e.target.value;
        container.querySelectorAll(`.option-label[data-qid="${qId}"]`).forEach((lbl) => {
          lbl.classList.toggle('selected', lbl.dataset.opt === e.target.value);
        });
        const puzzleInput = document.getElementById(`puzzle_input_${qId}`);
        if (puzzleInput) puzzleInput.value = '';
        updateProgressBar();
      });
    });

    container.querySelectorAll('.puzzle-input').forEach((inp) => {
      inp.addEventListener('input', (e) => {
        const qId = e.target.dataset.qid;
        const val = e.target.value.trim();
        if (val) {
          answers[qId] = val;
          container.querySelectorAll(`input[name="q_${qId}"]`).forEach((r) => (r.checked = false));
          container.querySelectorAll(`.option-label[data-qid="${qId}"]`).forEach((l) => l.classList.remove('selected'));
        } else {
          delete answers[qId];
        }
        updateProgressBar();
      });
    });

    async function handleSubmission(learnerId) {
      const submitBtn = document.getElementById('submit-assessment-btn');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Grading...';

      try {
        const submitRes = await VidyoraAPI.submitAssessment(assessmentId, {
          learner_id: learnerId,
          answers
        });
        const result = submitRes.data;
        const resultBox = document.getElementById('assessment-result-section');

        const reviewHtml = (result.review || [])
          .map(
            (item, i) => `
            <div class="card card-body" style="margin-bottom:0.85rem; border-left:4px solid ${item.is_correct ? 'var(--teal)' : 'var(--danger)'};">
              <div style="display:flex; justify-content:space-between; gap:0.5rem; margin-bottom:0.4rem;">
                <strong>Q${i + 1}. ${VidyoraUI.escapeHtml(item.question_text)}</strong>
                <span class="badge ${item.is_correct ? 'badge-success' : 'badge-danger'}">${item.is_correct ? 'Correct' : 'Incorrect'}</span>
              </div>
              <p style="font-size:0.9rem; margin:0.25rem 0;">
                Your answer: <strong>${VidyoraUI.escapeHtml(item.submitted_answer || 'Unanswered')}</strong> |
                Correct answer: <strong>${VidyoraUI.escapeHtml(item.correct_answer)} (${VidyoraUI.escapeHtml(item.correct_option_text || '')})</strong>
              </p>
              <p style="font-size:0.88rem; color:var(--text-muted); margin:0;">${VidyoraUI.escapeHtml(item.explanation)}</p>
            </div>
          `
          )
          .join('');

        resultBox.innerHTML = `
          <div class="card card-body" style="border:2px solid ${result.passed ? 'var(--teal)' : 'var(--danger)'}; margin-bottom:1.5rem;">
            <div style="display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:1rem;">
              <div>
                <span class="badge ${result.passed ? 'badge-success' : 'badge-danger'}">${result.passed ? 'PASSED' : 'NEEDS REVIEW'}</span>
                <h2 style="margin-top:0.5rem;">Score: ${result.score}/${result.total_points} (${result.percentage}%)</h2>
                <p style="color:var(--text-muted); margin:0;">
                  Correct: ${result.correct_answers} • Incorrect: ${result.incorrect_answers} • Attempt #${result.attempt_number}
                </p>
              </div>
              <div style="display:flex; gap:0.65rem; flex-wrap:wrap;">
                <a href="learning.html?courseId=${courseId}" class="btn btn-primary">Return to Classroom</a>
                ${!result.passed ? '<button type="button" class="btn btn-outline" onclick="window.location.reload()">Retake Quiz</button>' : ''}
              </div>
            </div>
          </div>
          <h3>Answer Review & Explanations</h3>
          ${reviewHtml}
        `;

        resultBox.scrollIntoView({ behavior: 'smooth' });
        VidyoraUI.showToast(`Assessment submitted: ${result.percentage}%`);
      } catch (err) {
        VidyoraUI.showToast(err.message, 'error');
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit Assessment';
      }
    }

    document.getElementById('module-assessment-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const learner = VidyoraUI.getActiveLearner();
      if (!learner) {
        VidyoraUI.openLearnerModal(courseId, (newLearner) => handleSubmission(newLearner.id));
        return;
      }
      handleSubmission(learner.id);
    });
  } catch (err) {
    container.innerHTML = `<div class="state-box"><h3>Unable to Load Assessment</h3><p>${VidyoraUI.escapeHtml(err.message)}</p></div>`;
  }
});
