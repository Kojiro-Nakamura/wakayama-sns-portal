import crypto from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';
import type { Official, PostItem } from '@/types/portal';

const DATA_DIR = path.join(process.cwd(), 'data');
const OFFICIALS_PATH = path.join(DATA_DIR, 'officials.json');
const POSTS_PATH = path.join(DATA_DIR, 'posts.json');
const MAX_STORED_POSTS = 2000;

// In-process write serialization to avoid race conditions on JSON files
let writeQueue: Promise<unknown> = Promise.resolve();

function enqueueWrite<T>(task: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(task, task);
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

async function readJsonFile<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.readFile(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJsonFile<T>(filePath: string, data: T): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const suffix = crypto.randomBytes(6).toString('hex');
  const tmpPath = `${filePath}.${suffix}.tmp`;
  try {
    await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), {
      encoding: 'utf-8',
      mode: 0o600,
    });
    await fs.rename(tmpPath, filePath);
  } catch (err) {
    await fs.unlink(tmpPath).catch(() => undefined);
    throw err;
  }
}

export async function getOfficials(): Promise<Official[]> {
  return readJsonFile<Official[]>(OFFICIALS_PATH, []);
}

export async function saveOfficials(officials: Official[]): Promise<void> {
  return enqueueWrite(() => writeJsonFile(OFFICIALS_PATH, officials));
}

export async function updateOfficial(
  id: string,
  updater: (current: Official) => Official
): Promise<Official | null> {
  return enqueueWrite(async () => {
    const officials = await getOfficials();
    const idx = officials.findIndex((o) => o.id === id);
    if (idx === -1) return null;
    const updated = updater(officials[idx]);
    officials[idx] = updated;
    await writeJsonFile(OFFICIALS_PATH, officials);
    return updated;
  });
}

export async function getPosts(): Promise<PostItem[]> {
  const posts = await readJsonFile<PostItem[]>(POSTS_PATH, []);
  return posts.sort(
    (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
  );
}

export async function savePosts(posts: PostItem[]): Promise<void> {
  return enqueueWrite(async () => {
    const sorted = [...posts]
      .sort(
        (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
      )
      .slice(0, MAX_STORED_POSTS);
    await writeJsonFile(POSTS_PATH, sorted);
  });
}

export async function addPost(post: PostItem): Promise<PostItem> {
  return enqueueWrite(async () => {
    const posts = await getPosts();
    posts.unshift(post);
    const trimmed = posts
      .sort(
        (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
      )
      .slice(0, MAX_STORED_POSTS);
    await writeJsonFile(POSTS_PATH, trimmed);
    return post;
  });
}

export async function deletePost(id: string): Promise<boolean> {
  return enqueueWrite(async () => {
    const posts = await getPosts();
    const next = posts.filter((p) => p.id !== id);
    if (next.length === posts.length) return false;
    await writeJsonFile(POSTS_PATH, next);
    return true;
  });
}

export async function mergePosts(incoming: PostItem[]): Promise<number> {
  return enqueueWrite(async () => {
    const existing = await getPosts();
    const seenUrls = new Set(existing.map((p) => p.url));
    const seenIds = new Set(existing.map((p) => p.id));

    let added = 0;
    for (const item of incoming) {
      if (seenIds.has(item.id) || (item.url && seenUrls.has(item.url))) {
        continue;
      }
      existing.push(item);
      seenIds.add(item.id);
      if (item.url) seenUrls.add(item.url);
      added += 1;
    }

    if (added > 0) {
      const trimmed = existing
        .sort(
          (a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()
        )
        .slice(0, MAX_STORED_POSTS);
      await writeJsonFile(POSTS_PATH, trimmed);
    }
    return added;
  });
}
