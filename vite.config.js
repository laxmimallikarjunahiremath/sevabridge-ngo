import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

function localRazorpayApiPlugin() {
  return {
    name: 'local-razorpay-api',
    configureServer(server) {
      // Load all env vars (including server-only keys) into Node process.env for local API dev
      const env = loadEnv(server.config.mode, process.cwd(), '');
      for (const [key, val] of Object.entries(env)) {
        if (!(key in process.env)) {
          process.env[key] = val;
        }
      }

      const routeMap = {
        '/api/razorpay/create-order': () => import('./api/razorpay/create-order.js'),
        '/api/razorpay/create-qr': () => import('./api/razorpay/create-qr.js'),
        '/api/razorpay/verify-payment': () => import('./api/razorpay/verify-payment.js'),
        '/api/razorpay/record-failed': () => import('./api/razorpay/record-failed.js'),
        '/api/razorpay/webhook': () => import('./api/razorpay/webhook.js'),
      };

      server.middlewares.use(async (req, res, next) => {
        const pathname = (req.url || '').split('?')[0];
        const loader = routeMap[pathname];
        if (!loader) return next();

        try {
          const mod = await loader();
          await mod.default(req, res);
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ error: err?.message || 'Internal API middleware error' }));
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), localRazorpayApiPlugin()],
  server: {
    port: 5173,
    open: true,
  },
});
