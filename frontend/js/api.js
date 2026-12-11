/**
 * Vidyora REST API Client Wrapper
 * Automatically attaches the verified Supabase Bearer token to all API requests.
 */
const VidyoraAPI = (() => {
  function getBaseUrl() {
    return (window.VIDYORA_CONFIG && window.VIDYORA_CONFIG.API_BASE_URL) || '/api';
  }

  async function buildAuthHeaders(extraHeaders = {}) {
    const headers = {
      'Content-Type': 'application/json',
      ...extraHeaders
    };

    if (window.VidyoraAuth && typeof window.VidyoraAuth.getAccessToken === 'function') {
      try {
        const token = await window.VidyoraAuth.getAccessToken();
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
      } catch {
        // Proceed without token on public endpoints
      }
    }

    return headers;
  }

  async function request(endpoint, options = {}) {
    const url = `${getBaseUrl()}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
    const headers = await buildAuthHeaders(options.headers || {});
    const config = {
      ...options,
      headers
    };

    const response = await fetch(url, config);
    const contentType = response.headers.get('content-type') || '';

    let payload = null;
    if (contentType.includes('application/json')) {
      payload = await response.json();
    } else {
      const text = await response.text();
      payload = { success: response.ok, message: text };
    }

    if (!response.ok || (payload && payload.success === false)) {
      const error = new Error(
        (payload && payload.message) || `Request failed with status ${response.status}`
      );
      error.status = response.status;
      error.code = payload && payload.error ? payload.error : 'API_ERROR';
      error.details = payload && payload.details ? payload.details : null;
      throw error;
    }

    return payload;
  }

  async function downloadCertificatePdf(certId) {
    const headers = await buildAuthHeaders();
    delete headers['Content-Type'];
    const url = `${getBaseUrl()}/certificates/${encodeURIComponent(certId)}/download`;
    const response = await fetch(url, { headers });
    if (!response.ok) {
      let msg = 'Unable to download certificate PDF.';
      try {
        const errPayload = await response.json();
        if (errPayload && errPayload.message) msg = errPayload.message;
      } catch {
        // Ignore parse error
      }
      if (window.VidyoraUI) window.VidyoraUI.showToast(msg, 'error');
      throw new Error(msg);
    }

    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `Vidyora-Certificate-${certId}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
  }

  return {
    getBaseUrl,
    getHealth: () => request('/health'),

    // Authentication & Student Profile
    getAuthMe: () => request('/auth/me'),
    getAuthProfile: () => request('/auth/profile'),
    updateAuthProfile: (data) => request('/auth/profile', { method: 'PUT', body: JSON.stringify(data) }),
    verifySession: (accessToken) =>
      request('/auth/verify-session', {
        method: 'POST',
        body: JSON.stringify(accessToken ? { access_token: accessToken } : {})
      }),
    enrollInCourse: (courseId) =>
      request('/auth/enroll', { method: 'POST', body: JSON.stringify({ course_id: courseId }) }),

    // Categories & Feedback & Contact
    getCategories: () => request('/categories'),
    createCategory: (data) => request('/categories', { method: 'POST', body: JSON.stringify(data) }),
    getFeedback: (courseId) => request(`/feedback${courseId ? `?courseId=${courseId}` : ''}`),
    submitFeedback: (data) => request('/feedback', { method: 'POST', body: JSON.stringify(data) }),
    submitContact: (data) => request('/contact', { method: 'POST', body: JSON.stringify(data) }),

    // Courses
    getCourses: (params = {}) => {
      const qs = new URLSearchParams();
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
      });
      const queryStr = qs.toString();
      return request(`/courses${queryStr ? `?${queryStr}` : ''}`);
    },
    getCourseById: (id) => request(`/courses/${id}`),
    createCourse: (data) => request('/courses', { method: 'POST', body: JSON.stringify(data) }),
    updateCourse: (id, data) => request(`/courses/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    deleteCourse: (id) => request(`/courses/${id}`, { method: 'DELETE' }),

    // Modules & Lessons
    getCourseModules: (courseId) => request(`/courses/${courseId}/modules`),
    getModuleById: (id) => request(`/modules/${id}`),
    createModule: (data) => request('/modules', { method: 'POST', body: JSON.stringify(data) }),
    updateModule: (id, data) => request(`/modules/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    deleteModule: (id) => request(`/modules/${id}`, { method: 'DELETE' }),

    getModuleLessons: (moduleId) => request(`/modules/${moduleId}/lessons`),
    getLessonById: (id) => request(`/lessons/${id}`),
    createLesson: (data) => request('/lessons', { method: 'POST', body: JSON.stringify(data) }),
    updateLesson: (id, data) => request(`/lessons/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    deleteLesson: (id) => request(`/lessons/${id}`, { method: 'DELETE' }),

    // Assessments
    getAssessment: (id) => request(`/assessments/${id}`),
    getModuleAssessment: (moduleId) => request(`/modules/${moduleId}/assessment`),
    createAssessment: (data) => request('/assessments', { method: 'POST', body: JSON.stringify(data) }),
    submitAssessment: (id, data) =>
      request(`/assessments/${id}/submit`, { method: 'POST', body: JSON.stringify(data) }),

    // Learners & Progress
    identifyLearner: (data) => request('/learners/identify', { method: 'POST', body: JSON.stringify(data) }),
    getDashboard: (learnerId) => request(`/learners/${learnerId}/dashboard`),
    saveProgress: (data) => request('/progress', { method: 'POST', body: JSON.stringify(data) }),
    getProgress: (learnerId, courseId) =>
      request(`/progress/${learnerId}${courseId ? `?courseId=${courseId}` : ''}`),
    getResults: (learnerId) => request(`/results/${learnerId}`),

    // Final Exams
    getFinalExam: (courseId) => request(`/exams/${courseId}`),
    submitFinalExam: (courseId, data) =>
      request(`/exams/${courseId}/submit`, { method: 'POST', body: JSON.stringify(data) }),
    updateExamConfig: (courseId, data) =>
      request(`/exams/${courseId}`, { method: 'PUT', body: JSON.stringify(data) }),
    getExamQuestionsAdmin: (courseId) => request(`/exams/${courseId}/questions`),
    addExamQuestion: (courseId, data) =>
      request(`/exams/${courseId}/questions`, { method: 'POST', body: JSON.stringify(data) }),
    deleteExamQuestion: (questionId) =>
      request(`/exams/questions/${questionId}`, { method: 'DELETE' }),

    // Certificates
    checkEligibility: (learnerId, courseId) =>
      request(`/certificates/eligibility?courseId=${courseId}${learnerId ? `&learnerId=${learnerId}` : ''}`),
    generateCertificate: (data) =>
      request('/certificates/generate', { method: 'POST', body: JSON.stringify(data) }),
    verifyCertificate: (certId) =>
      request(`/certificates/verify/${encodeURIComponent(certId)}`),
    getCertificateDownloadUrl: (certId) =>
      `${getBaseUrl()}/certificates/${encodeURIComponent(certId)}/download`,
    downloadCertificatePdf,
    getCertificatesAdmin: () => request('/certificates'),
    getAdminOverview: () => request('/admin/overview')
  };
})();
