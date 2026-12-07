require('dotenv').config();
const app = require('./app');
const { pool } = require('./config/database');

const PORT = process.env.PORT || 5000;

const server = app.listen(PORT, () => {
  console.log(`Vidyora API server listening on port ${PORT} (${process.env.NODE_ENV || 'development'})`);
});

function shutdown(signal) {
  console.log(`\nReceived ${signal}. Closing HTTP server and PostgreSQL pool...`);
  server.close(async () => {
    await pool.end();
    console.log('Shutdown complete.');
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
