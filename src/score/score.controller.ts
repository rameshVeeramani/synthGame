import { Body, Controller, Get, Post } from "@nestjs/common";
import { ScoreService } from "./score.service";

type SubmitScoreBody = {
  name?: unknown;
  score?: unknown;
};

@Controller("/api")
export class ScoreController {
  constructor(private readonly scoreService: ScoreService) {}

  @Get("/leaderboard")
  async leaderboard() {
    return this.scoreService.getLeaderboard();
  }

  @Post("/score")
  async submitScore(@Body() body: SubmitScoreBody) {
    const name = typeof body.name === "string" ? body.name : "";
    const score = typeof body.score === "number" ? body.score : Number(body.score);
    return this.scoreService.submitScore({ name, score });
  }
}

