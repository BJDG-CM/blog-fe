import express, { type Express } from 'express';
import path from 'node:path';
import fs from 'node:fs/promises';
import multer from 'multer';
// 블로그 API 와 같은 슬러그 규칙을 쓴다. (한글 슬러그 '새-글' 이 계속 동작해야 한다)
import { assertSlug } from '../../lib/post-payload';

export const ALLOWED_ORIGIN = 'http://localhost:5174';
export const HOST = '127.0.0.1';
export const PORT = 5175;

const WRITE_METHODS = new Set(['POST', 'PUT', 'DELETE']);

export function createApp(options: { repoRoot?: string } = {}): Express {
  const repoRoot = options.repoRoot ?? path.resolve(process.cwd(), '..');
  const postsDir = path.join(repoRoot, 'site', 'src', 'content', 'posts');
  const uploadsDir = path.join(repoRoot, 'site', 'public', 'uploads');

  const upload = multer({ dest: path.join(repoRoot, '.tmp') });
  const app = express();

  // DNS rebinding 으로 다른 사이트가 응답을 읽지 못하도록 Host 를 확인한다.
  app.use((req, res, next) => {
    // 실제로 연결된 포트(운영에서는 PORT)와 함께 localhost / 127.0.0.1 만 허용한다.
    const port = req.socket.localPort;
    const allowed = [`localhost:${port}`, `${HOST}:${port}`];
    if (!allowed.includes(req.headers.host ?? '')) {
      res.status(403).json({ error: 'forbidden host' });
      return;
    }
    next();
  });

  app.use(express.json({ limit: '10mb' }));
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', ALLOWED_ORIGIN);
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    // CORS 만으로는 단순 요청(multipart POST 등)이 서버에 닿으므로 출처를 직접 확인한다.
    // Origin 이 없으면 로컬 CLI 요청으로 보고 허용한다.
    const origin = req.headers.origin;
    if (
      WRITE_METHODS.has(req.method) &&
      origin !== undefined &&
      origin !== ALLOWED_ORIGIN
    ) {
      res.status(403).json({ error: 'forbidden origin' });
      return;
    }
    next();
  });

  // multer 보다 먼저 돌아 임시 파일이 생기지 않는다.
  app.param('slug', (_req, res, next, slug) => {
    try {
      assertSlug(slug);
      next();
    } catch {
      res.status(400).json({ error: 'invalid slug' });
    }
  });

  app.get('/api/posts', async (_req, res) => {
    const files = await safeReadDir(postsDir);
    const items = await Promise.all(
      files
        .filter((file) => file.endsWith('.json'))
        .map(async (file) => {
          const contents = await fs.readFile(path.join(postsDir, file), 'utf-8');
          const json = JSON.parse(contents);
          return { slug: json.slug, meta: json.meta };
        }),
    );
    res.json(items);
  });

  app.get('/api/posts/:slug', async (req, res) => {
    const filePath = path.join(postsDir, `${req.params.slug}.json`);
    try {
      const contents = await fs.readFile(filePath, 'utf-8');
      res.json(JSON.parse(contents));
    } catch {
      res.status(404).json({ error: 'not found' });
    }
  });

  app.post('/api/posts', async (req, res) => {
    const { slug, meta, doc } = req.body as {
      slug: string;
      meta: Record<string, unknown>;
      doc: unknown;
    };
    try {
      assertSlug(slug);
    } catch {
      res.status(400).json({ error: 'invalid slug' });
      return;
    }
    if (!meta || !doc) {
      res.status(400).json({ error: 'invalid payload' });
      return;
    }
    await fs.mkdir(postsDir, { recursive: true });
    const filePath = path.join(postsDir, `${slug}.json`);
    await fs.writeFile(filePath, JSON.stringify({ slug, meta, doc }, null, 2));
    res.json({ ok: true });
  });

  app.delete('/api/posts/:slug', async (req, res) => {
    const filePath = path.join(postsDir, `${req.params.slug}.json`);
    try {
      const contents = await fs.readFile(filePath, 'utf-8');
      const json = JSON.parse(contents);
      json.meta = { ...json.meta, draft: true, deleted: true };
      await fs.writeFile(filePath, JSON.stringify(json, null, 2));
      res.json({ ok: true });
    } catch {
      res.status(404).json({ error: 'not found' });
    }
  });

  app.post('/api/uploads/:slug', upload.single('file'), async (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'file missing' });
      return;
    }
    const destDir = path.join(uploadsDir, req.params.slug);
    await fs.mkdir(destDir, { recursive: true });
    const ext = path.extname(req.file.originalname) || '.png';
    const fileName = `${Date.now()}${ext}`;
    const destPath = path.join(destDir, fileName);
    await fs.rename(req.file.path, destPath);
    res.json({ url: `/uploads/${req.params.slug}/${fileName}` });
  });

  return app;
}

async function safeReadDir(dir: string) {
  try {
    return await fs.readdir(dir);
  } catch {
    return [];
  }
}
