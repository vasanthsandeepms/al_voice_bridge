import { env } from './config/env.js'; // MUST BE FIRST: loads and validates configuration
import app from './app.js';
import { initDB } from './config/db.js';

const startServer = async () => {
  await initDB();
  app.listen(env.port, () => {
    console.log(`Server is running on port ${env.port}`);
  });
};

startServer();
