import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { app } from './app.js';
import { cancelAllSimulations } from './services/deploymentSimulator.js';

async function startServer() {
  await connectDB(env.mongodbUri);
  console.log('[DeployPulse] Connected to MongoDB');

  const server = app.listen(env.port, () => {
    console.log(`[DeployPulse] API listening on http://localhost:${env.port} (${env.nodeEnv})`);
  });

  const shutdown = async (signal) => {
    console.log(`\n[DeployPulse] ${signal} received. Shutting down gracefully...`);
    cancelAllSimulations();
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('[DeployPulse] Failed to start server:', err.message);
  process.exit(1);
});
