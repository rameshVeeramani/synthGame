import { Module } from "@nestjs/common";
import { ServeStaticModule } from "@nestjs/serve-static";
import { join } from "node:path";
import { HealthController } from "./health.controller";
import { ScoreModule } from "./score/score.module";

@Module({
  imports: [
    ServeStaticModule.forRoot({
      rootPath: join(process.cwd(), "public"),
      exclude: ["/api*"]
    }),
    ScoreModule
  ],
  controllers: [HealthController]
})
export class AppModule {}

