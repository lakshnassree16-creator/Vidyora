const DIFFICULTIES = ['Beginner', 'Intermediate', 'Advanced'];
const CONTENT_TYPES = ['video', 'article', 'mixed'];

function isValidUrl(value) {
  if (!value || typeof value !== 'string') return false;
  // Allow safe relative asset paths or valid http/https URLs
  if (value.startsWith('assets/') || value.startsWith('/assets/') || value.startsWith('docs/')) {
    return true;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isValidYouTubeUrl(value) {
  if (!value) return true; // optional when article-only
  if (typeof value !== 'string') return false;
  try {
    const parsed = new URL(value.trim());
    const host = parsed.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      return parsed.pathname.length > 1;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      return Boolean(parsed.searchParams.get('v')) || parsed.pathname.startsWith('/embed/');
    }
    return false;
  } catch {
    return false;
  }
}

function validateCoursePayload(body, req) {
  const errors = [];
  const isUpdate = req.method === 'PUT';

  if (!isUpdate || body.title !== undefined) {
    if (typeof body.title !== 'string' || body.title.trim().length < 3 || body.title.trim().length > 200) {
      errors.push('Course title is required and must be between 3 and 200 characters.');
    }
  }

  if (!isUpdate || body.category_id !== undefined) {
    const catId = Number(body.category_id);
    if (!Number.isInteger(catId) || catId <= 0) {
      errors.push('Valid positive integer category_id is required.');
    }
  }

  if (!isUpdate || body.short_description !== undefined) {
    if (typeof body.short_description !== 'string' || body.short_description.trim().length < 10 || body.short_description.trim().length > 320) {
      errors.push('short_description must be between 10 and 320 characters.');
    }
  }

  if (!isUpdate || body.description !== undefined) {
    if (typeof body.description !== 'string' || body.description.trim().length < 20) {
      errors.push('description is required and must be at least 20 characters.');
    }
  }

  if (!isUpdate || body.difficulty_level !== undefined) {
    if (!DIFFICULTIES.includes(body.difficulty_level)) {
      errors.push(`difficulty_level must be one of: ${DIFFICULTIES.join(', ')}.`);
    }
  }

  if (!isUpdate || body.estimated_duration !== undefined) {
    if (typeof body.estimated_duration !== 'string' || body.estimated_duration.trim().length < 2) {
      errors.push('estimated_duration is required (e.g., "12 Hours").');
    }
  }

  if (body.thumbnail_url !== undefined && body.thumbnail_url !== '' && !isValidUrl(body.thumbnail_url)) {
    errors.push('thumbnail_url must be a valid HTTP(S) URL or relative assets path.');
  }

  if (body.learning_objectives !== undefined && !Array.isArray(body.learning_objectives)) {
    errors.push('learning_objectives must be an array of strings.');
  }

  return errors;
}

function validateModulePayload(body, req) {
  const errors = [];
  const isUpdate = req.method === 'PUT';

  if (!isUpdate) {
    const courseId = Number(body.course_id);
    if (!Number.isInteger(courseId) || courseId <= 0) {
      errors.push('Valid positive integer course_id is required.');
    }
  }

  if (!isUpdate || body.title !== undefined) {
    if (typeof body.title !== 'string' || body.title.trim().length < 3 || body.title.trim().length > 200) {
      errors.push('Module title is required (3 to 200 characters).');
    }
  }

  if (!isUpdate || body.description !== undefined) {
    if (typeof body.description !== 'string' || body.description.trim().length < 5) {
      errors.push('Module description is required (minimum 5 characters).');
    }
  }

  if (body.module_order !== undefined) {
    const ord = Number(body.module_order);
    if (!Number.isInteger(ord) || ord <= 0 || ord > 100) {
      errors.push('module_order must be an integer between 1 and 100.');
    }
  }

  return errors;
}

function validateLessonPayload(body, req) {
  const errors = [];
  const isUpdate = req.method === 'PUT';

  if (!isUpdate) {
    const modId = Number(body.module_id);
    if (!Number.isInteger(modId) || modId <= 0) {
      errors.push('Valid positive integer module_id is required.');
    }
  }

  if (!isUpdate || body.title !== undefined) {
    if (typeof body.title !== 'string' || body.title.trim().length < 3 || body.title.trim().length > 220) {
      errors.push('Lesson title is required (3 to 220 characters).');
    }
  }

  if (!isUpdate || body.description !== undefined) {
    if (typeof body.description !== 'string' || body.description.trim().length < 5) {
      errors.push('Lesson description is required.');
    }
  }

  if (!isUpdate || body.content_type !== undefined) {
    if (!CONTENT_TYPES.includes(body.content_type)) {
      errors.push(`content_type must be one of: ${CONTENT_TYPES.join(', ')}.`);
    }
  }

  if (body.video_url !== undefined && body.video_url !== null && body.video_url !== '') {
    if (!isValidYouTubeUrl(body.video_url)) {
      errors.push('video_url must be a valid YouTube URL (youtube.com/watch?v=... or youtu.be/...).');
    }
  }

  if ((body.content_type === 'video' || body.content_type === 'mixed') && !isUpdate && !body.video_url) {
    errors.push('video_url is required when content_type is video or mixed.');
  }

  if (!isUpdate || body.content_html !== undefined) {
    if (typeof body.content_html !== 'string' || body.content_html.trim().length < 5) {
      errors.push('content_html is required.');
    }
  }

  if (body.estimated_minutes !== undefined) {
    const mins = Number(body.estimated_minutes);
    if (!Number.isInteger(mins) || mins < 1 || mins > 600) {
      errors.push('estimated_minutes must be between 1 and 600.');
    }
  }

  if (body.resource_url !== undefined && body.resource_url !== null && body.resource_url !== '' && !isValidUrl(body.resource_url)) {
    errors.push('resource_url must be a valid URL.');
  }

  return errors;
}

module.exports = {
  isValidUrl,
  isValidYouTubeUrl,
  validateCoursePayload,
  validateModulePayload,
  validateLessonPayload
};
