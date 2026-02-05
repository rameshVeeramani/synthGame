export type LeaderboardEntry = {
  id: string;
  name: string;
  score: number;
  createdAt: string;
};

export class ApiClient {
  async getLeaderboard(): Promise<LeaderboardEntry[]> {
    const res = await fetch("/api/leaderboard", { headers: { accept: "application/json" } });
    if (!res.ok) return [];
    const data = (await res.json()) as { entries?: LeaderboardEntry[] };
    return Array.isArray(data.entries) ? data.entries : [];
  }

  async submitScore(name: string, score: number): Promise<LeaderboardEntry[]> {
    const res = await fetch("/api/score", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ name, score })
    });
    if (!res.ok) return this.getLeaderboard();
    const data = (await res.json()) as { entries?: LeaderboardEntry[] };
    return Array.isArray(data.entries) ? data.entries : [];
  }
}

