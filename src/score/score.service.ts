import { Injectable } from "@nestjs/common";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

export type LeaderboardEntry = {
  id: string;
  name: string;
  score: number;
  createdAt: string;
};

type SubmitScoreInput = { name: string; score: number };

@Injectable()
export class ScoreService {
  private readonly filePath = join(process.cwd(), "data", "leaderboard.json");
  private writeQueue: Promise<void> = Promise.resolve();

  async getLeaderboard(): Promise<{ entries: LeaderboardEntry[] }> {
    const entries = await this.load();
    return { entries: this.sortAndTrim(entries) };
  }

  async submitScore(input: SubmitScoreInput): Promise<{ entries: LeaderboardEntry[] }> {
    const name = this.sanitizeName(input.name);
    const score = Number.isFinite(input.score) ? Math.floor(input.score) : NaN;
    if (!name) return this.getLeaderboard();
    if (!Number.isFinite(score) || score < 0) return this.getLeaderboard();

    const entries = await this.load();
    entries.push({
      id: this.makeId(),
      name,
      score,
      createdAt: new Date().toISOString()
    });
    const next = this.sortAndTrim(entries);
    await this.save(next);
    return { entries: next };
  }

  private sortAndTrim(entries: LeaderboardEntry[]) {
    return [...entries]
      .sort((a, b) => b.score - a.score || b.createdAt.localeCompare(a.createdAt))
      .slice(0, 20);
  }

  private sanitizeName(raw: string) {
    const cleaned = raw.replace(/[^\p{L}\p{N}_\- ]/gu, "").trim().slice(0, 16);
    return cleaned.toUpperCase();
  }

  private async load(): Promise<LeaderboardEntry[]> {
    try {
      const text = await readFile(this.filePath, "utf8");
      const json = JSON.parse(text) as unknown;
      if (!Array.isArray(json)) return [];
      return json.filter(this.isEntry);
    } catch {
      return [];
    }
  }

  private async save(entries: LeaderboardEntry[]) {
    this.writeQueue = this.writeQueue.then(async () => {
      await mkdir(dirname(this.filePath), { recursive: true });
      await writeFile(this.filePath, JSON.stringify(entries, null, 2), "utf8");
    });
    await this.writeQueue;
  }

  private isEntry(value: unknown): value is LeaderboardEntry {
    if (!value || typeof value !== "object") return false;
    const v = value as Record<string, unknown>;
    return (
      typeof v.id === "string" &&
      typeof v.name === "string" &&
      typeof v.score === "number" &&
      typeof v.createdAt === "string"
    );
  }

  private makeId() {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  }
}
