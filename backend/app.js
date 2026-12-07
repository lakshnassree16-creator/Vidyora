const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');

const db = require('./config/database');
const { sendSuccess } = require('./utils/apiResponse');
const { apiLimiter, sensitiveEndpointLimiter } = require('./middleware/rateLimiter');
const { validateIntParam, validateBody } = require('./middleware/validateRequest');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const courseRoutes = require('./routes/courseRoutes');
const moduleRoutes = require('./routes/moduleRoutes');
const lessonRoutes = require('./routes/lessonRoutes');
const assessmentRoutes = require('./routes/assessmentRoutes');
const examRoutes = require('./routes/examRoutes');
const certificateRoutes = require('./routes/certificateRoutes');

const learnerController = require('./controllers/learnerController');
const examController = require('./controllers/examController');

const app = express();

// Trust proxy when deployed behind Render / Vercel reverse proxies
app.set('trust proxy', 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' }
  })
);

// Dynamic CORS configuration supporting local development & deployed Vercel frontends
const configuredOrigins = (process.env.CLIENT_URL || 'http://localhost:5500')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      const cleanOrigin = origin.replace(/\/+$/, '');
      if (
        configuredOrigins.includes('*') ||
        configuredOrigins.includes(cleanOrigin) ||
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(cleanOrigin)
      ) {
        return callback(null, true);
      }
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  })
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

app.use('/api', apiLimiter);

// Root welcome metadata
app.get('/', (req, res) => {
  return sendSuccess(res, 200, 'Vidyora REST API is running', {
    brand: 'Vidyora',
    tagline: 'Learn without limits. Grow with knowledge.',
    health_endpoint: '/api/health',
    docs: 'See docs/API.md'
  });
});

// Health Check Endpoint (verifies live PostgreSQL connectivity)
app.get('/api/health', async (req, res, next) => {
  try {
    await db.query('SELECT 1');
    return sendSuccess(res, 200, 'Vidyora API and PostgreSQL database are healthy', {
      status: 'UP',
      database: 'CONNECTED',
      environment: process.env.NODE_ENV || 'development',
      uptime_seconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    return next(err);
  }
});

// Core CRUD & Domain Routes
app.use('/api/courses', courseRoutes);
app.use('/api/modules', moduleRoutes);
app.use('/api/lessons', lessonRoutes);
app.use('/api/assessments', assessmentRoutes);
app.use('/api/exams', examRoutes);
app.use('/api/certificates', certificateRoutes);

// Learner Onboarding (Task 3 pre-authentication scope), Progress & Results
app.post('/api/learners/identify', validateBody(() => []), learnerController.identifyLearner);
app.get('/api/learners/:learnerId/dashboard', validateIntParam('learnerId'), learnerController.getLearnerDashboard);

app.post('/api/progress', validateBody(() => []), learnerController.saveLessonProgress);
app.get('/api/progress/:learnerId', validateIntParam('learnerId'), learnerController.getLearnerProgress);

app.get('/api/results/:learnerId', validateIntParam('learnerId'), examController.getLearnerResults);

// Categories, Feedback, Contact & Demo Admin Overview
app.get('/api/categories', learnerController.listCategories);
app.post('/api/categories', validateBody(() => []), learnerController.createCategory);
app.get('/api/feedback', learnerController.listFeedback);
app.post('/api/feedback', validateBody(() => []), learnerController.createFeedback);
app.post('/api/contact', sensitiveEndpointLimiter, validateBody(() => []), learnerController.submitContactMessage);
app.get('/api/admin/overview', learnerController.getAdminOverview);

// 404 & Centralized Error Handling
app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
