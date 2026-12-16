import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import routes from './routes/index.js';
import adminRoutes from './routes/admin.routes.js';

const app = express();

app.disable('x-powered-by');
app.use(helmet());

// The desktop client calls this API from Node, so CORS is off unless origins
// are explicitly configured (CORS_ORIGINS).
if (env.corsOrigins.length > 0) {
  app.use(cors({ origin: env.corsOrigins }));
}

// Subtitle batches are small; anything larger is not a legitimate request.
app.use(express.json({ limit: '256kb' }));

app.use('/api', routes);

// Simple admin page (Basic Auth, see middlewares/admin.middleware.js) for
// creating user accounts — there is no public self-service registration.
app.use('/admin', adminRoutes);

app.use((req, res) => res.status(404).json({ error: 'Not found' }));

// Error handler: log the detail server-side, never return it to the client.
app.use((err, req, res, next) => {
  console.error(err.stack);
  const status = err.status && err.status < 500 ? err.status : 500;
  const message = status === 500 ? 'Internal Server Error' : err.type === 'entity.parse.failed' ? 'Invalid JSON body' : 'Bad request';
  res.status(status).json({ error: message });
});

export default app;
