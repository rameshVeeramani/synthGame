import { ApiClient } from "./api";
import { Game } from "./game";

function main() {
  const canvas = document.getElementById("game") as HTMLCanvasElement | null;
  if (!canvas) throw new Error("Missing #game canvas");
  const api = new ApiClient();
  const game = new Game(canvas, api);
  game.start();
}

main();

