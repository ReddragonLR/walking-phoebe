/** Persistent progress: best score + furthest day reached (PRD §3, localStorage). */
const KEY = 'wp-progress-v1';

interface Progress {
  highScore: number;
  bestDay: number; // 0-based furthest day cleared
}

function read(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { highScore: 0, bestDay: 0 };
    const p = JSON.parse(raw) as Partial<Progress>;
    return {
      highScore: typeof p.highScore === 'number' ? p.highScore : 0,
      bestDay: typeof p.bestDay === 'number' ? p.bestDay : 0,
    };
  } catch {
    return { highScore: 0, bestDay: 0 };
  }
}

function write(p: Progress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* private mode / quota — progress just won't persist this session */
  }
}

export function getHighScore(): number {
  return read().highScore;
}

export function getBestDay(): number {
  return read().bestDay;
}

/** Record a final score; returns the new high score and whether it beat the old one. */
export function submitScore(score: number): { best: number; newBest: boolean } {
  const p = read();
  const newBest = score > p.highScore;
  if (newBest) {
    p.highScore = score;
    write(p);
  }
  return { best: p.highScore, newBest };
}

export function recordDayCleared(day: number): void {
  const p = read();
  if (day > p.bestDay) {
    p.bestDay = day;
    write(p);
  }
}

export function clearProgress(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
