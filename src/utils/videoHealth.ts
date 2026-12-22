import { BiliVideo } from '../data/videos';

export interface VideoPatrolResult {
  aliveBvids: string[];
  deadBvids: string[];
  checkedCount: number;
  checkedAt: string;
  durationMs: number;
}

const BVID_REGEX = /BV[0-9A-Za-z]{10}/;

/**
 * Extract a valid Bilibili BVID from a raw BV string or full video URL.
 */
export function parseBvidFromInput(raw: string): string | null {
  const match = raw.trim().match(BVID_REGEX);
  return match ? match[0] : null;
}

/**
 * Check whether a Bilibili video's BVID & cover thumbnail are currently reachable.
 * Uses cross-origin Image loading with `no-referrer` (works reliably inside Mainland China
 * browsers without CORS issues against hdslb.com).
 */
export function probeBiliVideoLiveness(
  video: BiliVideo,
  timeoutMs = 5000
): Promise<{ bvid: string; alive: boolean; reason?: string }> {
  if (!BVID_REGEX.test(video.bvid)) {
    return Promise.resolve({ bvid: video.bvid, alive: false, reason: 'BV号格式无效' });
  }
  if (!video.thumbnail) {
    // Custom user-added BV without thumbnail: assume alive unless manually flagged dead
    return Promise.resolve({ bvid: video.bvid, alive: true });
  }

  const probeOnce = (url: string): Promise<{ alive: boolean; reason?: string }> =>
    new Promise((resolve) => {
      let settled = false;
      const img = new Image();
      img.referrerPolicy = 'no-referrer';

      const finish = (alive: boolean, reason?: string) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        img.onload = null;
        img.onerror = null;
        resolve({ alive, reason });
      };

      const timer = window.setTimeout(() => {
        // Timeout may be transient network slowness rather than deleted BV; treat cautiously
        finish(true, '响应较慢');
      }, timeoutMs);

      img.onload = () => {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          finish(true);
        } else {
          finish(false, '封面资源异常');
        }
      };

      img.onerror = () => {
        finish(false, '封面资源失效或稿件已下架');
      };

      img.src = url;
    });

  return probeOnce(video.thumbnail).then(async (first) => {
    if (first.alive) return { bvid: video.bvid, alive: true, reason: first.reason };
    // Retry once without resize suffix to avoid transient hdslb CDN blips
    await new Promise((r) => window.setTimeout(r, 350));
    const rawUrl = video.thumbnail.replace(/@[^@]+$/, '');
    const retry = await probeOnce(rawUrl);
    return { bvid: video.bvid, alive: retry.alive, reason: retry.reason };
  });
}

/**
 * Patrol an entire video catalog in polite concurrent batches.
 */
export async function patrolVideoCatalog(
  videos: BiliVideo[],
  onProgress?: (checked: number, total: number) => void,
  concurrency = 4
): Promise<VideoPatrolResult> {
  const started = Date.now();
  const aliveBvids: string[] = [];
  const deadBvids: string[] = [];
  let checked = 0;

  let cursor = 0;
  const worker = async () => {
    while (cursor < videos.length) {
      const idx = cursor++;
      const vid = videos[idx];
      const res = await probeBiliVideoLiveness(vid);
      if (res.alive) aliveBvids.push(vid.bvid);
      else deadBvids.push(vid.bvid);
      checked += 1;
      onProgress?.(checked, videos.length);
    }
  };

  const workers = Array.from({ length: Math.min(concurrency, Math.max(1, videos.length)) }, () =>
    worker()
  );
  await Promise.all(workers);

  const now = new Date();
  const checkedAt = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}`;

  return {
    aliveBvids,
    deadBvids,
    checkedCount: videos.length,
    checkedAt,
    durationMs: Date.now() - started,
  };
}

/**
 * Pick the best alive replacement video when a BV is offlined/black-screened.
 * Priority:
 *  1. Same creator + same collection + unwatched
 *  2. Same creator + unwatched
 *  3. Any alive unwatched
 *  4. Any alive video
 */
export function findReplacementVideo(
  deadVideo: BiliVideo,
  allVideos: BiliVideo[],
  deadSet: Set<string>,
  watchedProgress: Record<string, { completed: boolean }>
): BiliVideo | null {
  const candidates = allVideos.filter(
    (v) => v.bvid !== deadVideo.bvid && !deadSet.has(v.bvid)
  );
  if (candidates.length === 0) return null;

  const isUnwatched = (v: BiliVideo) => !watchedProgress[v.bvid]?.completed;

  return (
    candidates.find(
      (v) =>
        v.creator === deadVideo.creator &&
        v.collection === deadVideo.collection &&
        isUnwatched(v)
    ) ||
    candidates.find((v) => v.creator === deadVideo.creator && isUnwatched(v)) ||
    candidates.find((v) => isUnwatched(v)) ||
    candidates[0]
  );
}
