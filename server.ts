import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import {spawn, type ChildProcess} from 'child_process';
import {fileURLToPath} from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const PYTHON_API_HOST = process.env.PYTHON_API_HOST || '127.0.0.1';
const PYTHON_API_PORT = Number(process.env.PYTHON_API_PORT || 8001);
const IS_PROD = process.env.NODE_ENV === 'production';

let pythonProc: ChildProcess | null = null;

function startPythonBackend(): Promise<void> {
  return new Promise((resolve) => {
    const scriptPath = path.resolve(__dirname, 'backend', 'server.py');
    pythonProc = spawn('python3', [scriptPath], {
      cwd: __dirname,
      env: {
        ...process.env,
        PYTHON_API_HOST,
        PYTHON_API_PORT: String(PYTHON_API_PORT),
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    pythonProc.stdout?.on('data', (chunk) => {
      process.stdout.write(`[python-api] ${chunk}`);
    });
    pythonProc.stderr?.on('data', (chunk) => {
      process.stderr.write(`[python-api] ${chunk}`);
    });
    pythonProc.on('exit', (code) => {
      console.error(`[python-api] exited with code ${code}`);
    });

    // Wait briefly until Python health endpoint responds
    const deadline = Date.now() + 10000;
    const poll = () => {
      const req = http.get(
        {host: PYTHON_API_HOST, port: PYTHON_API_PORT, path: '/api/v1/health', timeout: 800},
        (res) => {
          res.resume();
          if (res.statusCode === 200) {
            resolve();
          } else if (Date.now() < deadline) {
            setTimeout(poll, 150);
          } else {
            resolve();
          }
        },
      );
      req.on('error', () => {
        if (Date.now() < deadline) {
          setTimeout(poll, 150);
        } else {
          console.error('[gateway] Python backend did not become healthy in time.');
          resolve();
        }
      });
    };
    setTimeout(poll, 150);
  });
}

function proxyToPython(req: express.Request, res: express.Response): void {
  const options: http.RequestOptions = {
    hostname: PYTHON_API_HOST,
    port: PYTHON_API_PORT,
    path: req.originalUrl,
    method: req.method,
    headers: {
      ...req.headers,
      host: req.headers.host || `${PYTHON_API_HOST}:${PYTHON_API_PORT}`,
      'x-forwarded-host': (req.headers['x-forwarded-host'] as string) || (req.headers.host as string) || '',
      'x-forwarded-proto': (req.headers['x-forwarded-proto'] as string) || req.protocol,
      'x-forwarded-for': req.ip || '',
    },
    timeout: 15000,
  };

  const proxyReq = http.request(options, (proxyRes) => {
    res.status(proxyRes.statusCode || 502);
    for (const [key, value] of Object.entries(proxyRes.headers)) {
      if (value !== undefined && key.toLowerCase() !== 'transfer-encoding') {
        res.setHeader(key, value);
      }
    }
    proxyRes.pipe(res, {end: true});
  });

  proxyReq.on('timeout', () => {
    proxyReq.destroy();
    if (!res.headersSent) {
      res.status(504).json({error: {code: 'GATEWAY_TIMEOUT', message: 'Backend request timed out.'}});
    }
  });

  proxyReq.on('error', () => {
    if (!res.headersSent) {
      res.status(502).json({error: {code: 'BACKEND_UNAVAILABLE', message: 'Python backend is temporarily unavailable.'}});
    }
  });

  req.pipe(proxyReq, {end: true});
}

async function createApp() {
  await startPythonBackend();

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', true);

  // Reverse-proxy all /api/* requests to Python backend
  app.all('/api/*', (req, res) => proxyToPython(req, res));

  // Security headers for HTML & static assets (allow Google Fonts + inline SVG/data images + WebGL)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (req.path.endsWith('/sw.js')) {
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Service-Worker-Allowed', '/');
    }
    next();
  });

  if (!IS_PROD) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'mpa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir, {extensions: ['html']}));
    app.get('*', (req, res) => {
      const candidate = path.resolve(distDir, req.path.replace(/^\/+/, ''), 'index.html');
      if (candidate.startsWith(distDir + path.sep) && fs.existsSync(candidate)) {
        res.sendFile(candidate);
        return;
      }
      res.status(404).sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[gateway] listening on http://0.0.0.0:${PORT} (Python API -> ${PYTHON_API_HOST}:${PYTHON_API_PORT})`);
  });

  const cleanup = () => {
    if (pythonProc) {
      pythonProc.kill('SIGTERM');
    }
    server.close(() => process.exit(0));
  };
  process.on('SIGTERM', cleanup);
  process.on('SIGINT', cleanup);
}

createApp().catch((err) => {
  console.error('[gateway] failed to start:', err);
  if (pythonProc) pythonProc.kill('SIGTERM');
  process.exit(1);
});
