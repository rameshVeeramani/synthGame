import { ApiClient } from "./api";
import { createTone, oneShot, toggleTone } from "./audio";
import { add, clamp, mul, rand, sub, type Vec2 } from "./math";
import { Renderer } from "./render";

type Obstacle = { p: Vec2; r: number; v: Vec2; kind: "drone" | "pylon" };
type Orb = { p: Vec2; r: number; v: Vec2; life: number };
type Particle = { p: Vec2; v: Vec2; life: number; hue: "pink" | "cyan" | "sun" };

type UiRefs = {
  hud: HTMLElement;
  score: HTMLElement;
  multi: HTMLElement;
  menu: HTMLElement;
  start: HTMLButtonElement;
  toggleLeaderboard: HTMLButtonElement;
  menuLeaderboard: HTMLElement;
  gameover: HTMLElement;
  finalScore: HTMLElement;
  restart: HTMLButtonElement;
  backToMenu: HTMLButtonElement;
  name: HTMLInputElement;
  submit: HTMLButtonElement;
  gameoverLeaderboard: HTMLElement;
  toast: HTMLElement;
  mute: HTMLButtonElement;
};

function $(id: string) {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el;
}

export class Game {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly renderer: Renderer;
  private readonly api: ApiClient;
  private readonly ui: UiRefs;

  private dpr = 1;
  private w = 0;
  private h = 0;
  private t = 0;
  private last = 0;

  private running = false;
  private dead = false;

  private ship: Vec2 = { x: 0.5, y: 0.82 };
  private shipVel = 0;
  private inputX = 0;
  private inputActive = false;

  private speed = 240;
  private boost = 0;
  private boostCooldown = 0;
  private shake = 0;

  private score = 0;
  private multi = 1;
  private combo = 0;
  private comboTimer = 0;

  private obstacles: Obstacle[] = [];
  private orbs: Orb[] = [];
  private parts: Particle[] = [];
  private spawnTimer = 0;
  private orbTimer = 0;

  private tone = createTone();

  constructor(canvas: HTMLCanvasElement, api: ApiClient) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("2D canvas not supported");
    this.ctx = ctx;
    this.renderer = new Renderer(ctx);
    this.api = api;

    this.ui = {
      hud: $("hud"),
      score: $("score"),
      multi: $("multi"),
      menu: $("menu"),
      start: $("start") as HTMLButtonElement,
      toggleLeaderboard: $("toggleLeaderboard") as HTMLButtonElement,
      menuLeaderboard: $("menuLeaderboard"),
      gameover: $("gameover"),
      finalScore: $("finalScore"),
      restart: $("restart") as HTMLButtonElement,
      backToMenu: $("backToMenu") as HTMLButtonElement,
      name: $("name") as HTMLInputElement,
      submit: $("submit") as HTMLButtonElement,
      gameoverLeaderboard: $("gameoverLeaderboard"),
      toast: $("toast"),
      mute: $("mute") as HTMLButtonElement
    };

    this.bindUi();
    this.bindInput();
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  start() {
    if (this.running) return;
    this.running = true;
    requestAnimationFrame((ts) => this.loop(ts));
    void this.refreshMenuLeaderboard();
  }

  private bindUi() {
    this.ui.start.addEventListener("click", () => this.beginRun());
    this.ui.restart.addEventListener("click", () => this.beginRun());
    this.ui.backToMenu.addEventListener("click", () => this.showMenu());
    this.ui.submit.addEventListener("click", () => void this.submitScore());
    this.ui.toggleLeaderboard.addEventListener("click", () => void this.toggleMenuLeaderboard());
    this.ui.mute.addEventListener("click", () => void this.toggleSound());
  }

  private bindInput() {
    window.addEventListener("keydown", (e) => {
      if (e.code === "Space") {
        if (!this.dead) this.tryBoost();
        e.preventDefault();
      }
      if (e.code === "ArrowLeft" || e.key.toLowerCase() === "a") this.inputX = -1;
      if (e.code === "ArrowRight" || e.key.toLowerCase() === "d") this.inputX = 1;
      if (this.dead && e.code === "Enter") this.beginRun();
    });

    window.addEventListener("keyup", (e) => {
      if (e.code === "ArrowLeft" || e.key.toLowerCase() === "a") {
        if (this.inputX < 0) this.inputX = 0;
      }
      if (e.code === "ArrowRight" || e.key.toLowerCase() === "d") {
        if (this.inputX > 0) this.inputX = 0;
      }
    });

    const onPointer = (clientX: number) => {
      const rect = this.canvas.getBoundingClientRect();
      const x = (clientX - rect.left) / rect.width;
      this.ship.x = clamp(x, 0.08, 0.92);
    };

    this.canvas.addEventListener("pointerdown", (e) => {
      this.inputActive = true;
      onPointer(e.clientX);
      this.canvas.setPointerCapture(e.pointerId);
      if (this.dead) this.beginRun();
    });
    this.canvas.addEventListener("pointermove", (e) => {
      if (!this.inputActive) return;
      onPointer(e.clientX);
    });
    this.canvas.addEventListener("pointerup", () => {
      this.inputActive = false;
    });
  }

  private resize() {
    this.dpr = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1));
    const rect = this.canvas.getBoundingClientRect();
    this.w = Math.max(1, Math.floor(rect.width * this.dpr));
    this.h = Math.max(1, Math.floor(rect.height * this.dpr));
    this.canvas.width = this.w;
    this.canvas.height = this.h;
    this.renderer.resize(this.w, this.h);
  }

  private loop(ts: number) {
    if (!this.running) return;
    const dt = this.last ? Math.min(0.033, (ts - this.last) / 1000) : 0;
    this.last = ts;
    this.t += dt;

    if (!this.dead) this.update(dt);
    this.draw();

    requestAnimationFrame((t2) => this.loop(t2));
  }

  private beginRun() {
    this.dead = false;
    this.score = 0;
    this.multi = 1;
    this.combo = 0;
    this.comboTimer = 0;
    this.speed = 260;
    this.boost = 0;
    this.boostCooldown = 0;
    this.ship = { x: 0.5, y: 0.82 };
    this.shipVel = 0;
    this.obstacles = [];
    this.orbs = [];
    this.parts = [];
    this.spawnTimer = 0.5;
    this.orbTimer = 0.9;
    this.shake = 0;

    this.ui.menu.classList.add("hidden");
    this.ui.gameover.classList.add("hidden");
    this.ui.hud.classList.remove("hidden");

    this.toast("RUN START");
  }

  private showMenu() {
    this.ui.hud.classList.add("hidden");
    this.ui.gameover.classList.add("hidden");
    this.ui.menu.classList.remove("hidden");
    void this.refreshMenuLeaderboard();
  }

  private async toggleMenuLeaderboard() {
    const isHidden = this.ui.menuLeaderboard.classList.contains("hidden");
    if (isHidden) {
      await this.refreshMenuLeaderboard();
      this.ui.menuLeaderboard.classList.remove("hidden");
    } else {
      this.ui.menuLeaderboard.classList.add("hidden");
    }
  }

  private async refreshMenuLeaderboard() {
    const entries = await this.api.getLeaderboard();
    this.ui.menuLeaderboard.innerHTML = leaderboardHtml(entries);
  }

  private async submitScore() {
    const raw = this.ui.name.value.trim();
    const name = raw.length ? raw : "NEON";
    const entries = await this.api.submitScore(name, Math.floor(this.score));
    this.ui.gameoverLeaderboard.innerHTML = leaderboardHtml(entries);
    this.toast("SCORE SUBMITTED");
  }

  private async toggleSound() {
    const next = !this.tone.enabled;
    await toggleTone(this.tone, next);
    this.ui.mute.textContent = next ? "SOUND: ON" : "SOUND: OFF";
    this.toast(next ? "SOUND ON" : "SOUND OFF");
  }

  private update(dt: number) {
    const accel = 3.8;
    this.shipVel += (this.inputX - this.shipVel) * accel * dt;
    this.ship.x = clamp(this.ship.x + this.shipVel * dt * 0.52, 0.08, 0.92);

    if (this.boostCooldown > 0) this.boostCooldown -= dt;
    if (this.boost > 0) this.boost = Math.max(0, this.boost - dt * 1.7);

    this.speed += dt * 10 * (1 + this.score / 8000);
    const runSpeed = this.speed * (1 + this.boost * 0.65);

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnObstacle();
      const base = clamp(0.7 - this.score / 18000, 0.26, 0.7);
      this.spawnTimer = base * rand(0.75, 1.25);
    }

    this.orbTimer -= dt;
    if (this.orbTimer <= 0) {
      this.spawnOrb();
      this.orbTimer = clamp(0.92 - this.score / 24000, 0.35, 0.92) * rand(0.8, 1.2);
    }

    const shipWorld = this.toWorld(this.ship);
    const shipR = this.px(16);

    for (const o of this.obstacles) {
      o.p = add(o.p, mul(o.v, dt));
      o.p.y += runSpeed * dt;
      if (hit(shipWorld, shipR, o.p, o.r)) {
        this.crash();
        break;
      }
    }
    this.obstacles = this.obstacles.filter((o) => o.p.y < this.h + this.px(120));

    for (const orb of this.orbs) {
      orb.p = add(orb.p, mul(orb.v, dt));
      orb.p.y += runSpeed * dt;
      orb.life -= dt;
      if (hit(shipWorld, shipR, orb.p, orb.r)) {
        this.collect(orb.p);
        orb.life = -1;
      }
    }
    this.orbs = this.orbs.filter((o) => o.life > 0 && o.p.y < this.h + this.px(120));

    for (const p of this.parts) {
      p.p = add(p.p, mul(p.v, dt));
      p.v = mul(p.v, 0.985);
      p.life -= dt;
    }
    this.parts = this.parts.filter((p) => p.life > 0);

    this.comboTimer -= dt;
    if (this.comboTimer <= 0) {
      this.combo = 0;
      this.multi = 1;
    }

    this.shake = Math.max(0, this.shake - dt * 2.8);

    this.score += dt * 120 * (1 + this.boost * 0.25) * this.multi;
    this.ui.score.textContent = Math.floor(this.score).toString();
    this.ui.multi.textContent = `x${this.multi}`;
  }

  private crash() {
    this.dead = true;
    this.shake = 1;
    oneShot(this.tone, "hit");
    const shipWorld = this.toWorld(this.ship);
    for (let i = 0; i < 42; i++) {
      this.parts.push({
        p: { ...shipWorld },
        v: { x: rand(-220, 220), y: rand(-260, 160) },
        life: rand(0.25, 0.85),
        hue: i % 2 === 0 ? "pink" : "cyan"
      });
    }

    this.ui.finalScore.textContent = Math.floor(this.score).toString();
    this.ui.hud.classList.add("hidden");
    this.ui.gameover.classList.remove("hidden");
    void this.refreshGameoverLeaderboard();
    this.toast("SIGNAL LOST");
  }

  private async refreshGameoverLeaderboard() {
    const entries = await this.api.getLeaderboard();
    this.ui.gameoverLeaderboard.innerHTML = leaderboardHtml(entries);
  }

  private collect(p: Vec2) {
    oneShot(this.tone, "orb");
    this.combo++;
    this.comboTimer = 2.2;
    this.multi = clamp(1 + Math.floor(this.combo / 3), 1, 6);
    this.score += 220 * this.multi;
    this.shake = Math.min(0.5, this.shake + 0.08);
    for (let i = 0; i < 18; i++) {
      this.parts.push({
        p: { ...p },
        v: { x: rand(-160, 160), y: rand(-240, 40) },
        life: rand(0.18, 0.6),
        hue: i % 3 === 0 ? "sun" : "cyan"
      });
    }
  }

  private tryBoost() {
    if (this.boostCooldown > 0) return;
    this.boost = 1;
    this.boostCooldown = 2.8;
    this.shake = Math.min(0.7, this.shake + 0.12);
    oneShot(this.tone, "boost");
    this.toast("BOOST");
  }

  private spawnObstacle() {
    const x = rand(0.12, 0.88) * this.w;
    const y = -this.px(rand(80, 160));
    const kind: Obstacle["kind"] = Math.random() < 0.55 ? "drone" : "pylon";
    const r = kind === "drone" ? this.px(rand(14, 22)) : this.px(rand(18, 28));
    const drift = rand(-40, 40);
    this.obstacles.push({ p: { x, y }, r, v: { x: drift, y: 0 }, kind });
  }

  private spawnOrb() {
    const x = rand(0.16, 0.84) * this.w;
    const y = -this.px(rand(120, 220));
    const r = this.px(rand(9, 12));
    this.orbs.push({ p: { x, y }, r, v: { x: rand(-20, 20), y: 0 }, life: 8 });
  }

  private draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.w, this.h);

    this.renderer.frame({
      w: this.w,
      h: this.h,
      t: this.t,
      speed: this.speed,
      shipX: this.ship.x,
      shipY: this.ship.y,
      shake: this.shake,
      boost: this.boost,
      dead: this.dead
    });

    this.drawEntities();
  }

  private drawEntities() {
    const ctx = this.ctx;
    const shipWorld = this.toWorld(this.ship);

    for (const orb of this.orbs) drawOrb(ctx, orb.p, orb.r, this.t);
    for (const o of this.obstacles) drawObstacle(ctx, o.p, o.r, o.kind, this.t);

    for (const p of this.parts) drawParticle(ctx, p, this.t);

    if (!this.dead) drawShip(ctx, shipWorld, this.px(16), this.t, this.boost);
  }

  private toWorld(n: Vec2): Vec2 {
    return { x: n.x * this.w, y: n.y * this.h };
  }

  private px(v: number) {
    return v * this.dpr;
  }

  private toast(text: string) {
    const el = this.ui.toast;
    el.textContent = text;
    el.classList.remove("hidden");
    window.clearTimeout((el as any).__t);
    (el as any).__t = window.setTimeout(() => el.classList.add("hidden"), 900);
  }
}

function hit(a: Vec2, ar: number, b: Vec2, br: number) {
  const d = sub(a, b);
  return d.x * d.x + d.y * d.y <= (ar + br) * (ar + br);
}

function drawShip(ctx: CanvasRenderingContext2D, p: Vec2, r: number, t: number, boost: number) {
  ctx.save();
  ctx.translate(p.x, p.y);
  const tilt = boost > 0 ? Math.sin(t * 10) * 0.06 : 0;
  ctx.rotate(tilt);

  ctx.globalCompositeOperation = "lighter";
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(65,246,255,0.9)";
  ctx.shadowColor = "rgba(65,246,255,0.35)";
  ctx.shadowBlur = 18;

  ctx.beginPath();
  ctx.moveTo(0, -r * 1.2);
  ctx.lineTo(r * 0.9, r * 1.05);
  ctx.lineTo(0, r * 0.5);
  ctx.lineTo(-r * 0.9, r * 1.05);
  ctx.closePath();
  ctx.stroke();

  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(255,43,214,0.75)";
  ctx.shadowColor = "rgba(255,43,214,0.32)";
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.95);
  ctx.lineTo(r * 0.55, r * 0.8);
  ctx.lineTo(0, r * 0.35);
  ctx.lineTo(-r * 0.55, r * 0.8);
  ctx.closePath();
  ctx.stroke();

  if (boost > 0) {
    const flame = 1 + 0.4 * Math.sin(t * 20);
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = "rgba(255,184,107,0.9)";
    ctx.shadowColor = "rgba(255,184,107,0.4)";
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.moveTo(-r * 0.22, r * 1.04);
    ctx.lineTo(0, r * (1.04 + 1.15 * flame));
    ctx.lineTo(r * 0.22, r * 1.04);
    ctx.stroke();
  }

  ctx.restore();
}

function drawObstacle(
  ctx: CanvasRenderingContext2D,
  p: Vec2,
  r: number,
  kind: "drone" | "pylon",
  t: number
) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.globalCompositeOperation = "lighter";

  if (kind === "drone") {
    const spin = t * 1.6;
    ctx.rotate(spin);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255,43,214,0.82)";
    ctx.shadowColor = "rgba(255,43,214,0.3)";
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.85, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r * 0.85, 0);
    ctx.closePath();
    ctx.stroke();

    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(65,246,255,0.55)";
    ctx.shadowColor = "rgba(65,246,255,0.25)";
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(65,246,255,0.6)";
    ctx.shadowColor = "rgba(65,246,255,0.25)";
    ctx.shadowBlur = 14;
    const w = r * 0.9;
    const h = r * 1.4;
    ctx.beginPath();
    ctx.rect(-w * 0.5, -h * 0.5, w, h);
    ctx.stroke();

    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "rgba(255,184,107,0.75)";
    ctx.shadowColor = "rgba(255,184,107,0.25)";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(-w * 0.5, 0);
    ctx.lineTo(w * 0.5, 0);
    ctx.stroke();
  }

  ctx.restore();
}

function drawOrb(ctx: CanvasRenderingContext2D, p: Vec2, r: number, t: number) {
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.globalCompositeOperation = "lighter";
  const pulse = 0.65 + 0.35 * Math.sin(t * 6);
  ctx.shadowBlur = 22;
  ctx.shadowColor = "rgba(255,184,107,0.35)";
  ctx.fillStyle = `rgba(255,184,107,${0.6 * pulse})`;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowBlur = 14;
  ctx.shadowColor = "rgba(65,246,255,0.3)";
  ctx.strokeStyle = `rgba(65,246,255,${0.8 * pulse})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.35, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawParticle(ctx: CanvasRenderingContext2D, p: Particle, t: number) {
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const a = clamp(p.life * 1.2, 0, 1);
  ctx.globalAlpha = a;

  const c =
    p.hue === "pink"
      ? "rgba(255,43,214,0.85)"
      : p.hue === "cyan"
        ? "rgba(65,246,255,0.8)"
        : "rgba(255,184,107,0.85)";

  ctx.fillStyle = c;
  ctx.shadowColor = c;
  ctx.shadowBlur = 12;
  const s = 2 + 1.2 * Math.sin(t * 20);
  ctx.fillRect(p.p.x - s * 0.5, p.p.y - s * 0.5, s, s);
  ctx.restore();
}

function leaderboardHtml(entries: { name: string; score: number }[]) {
  const rows = entries
    .slice(0, 10)
    .map(
      (e, i) =>
        `<div class="entry"><div class="rank">${String(i + 1).padStart(2, "0")}</div><div class="name">${escapeHtml(
          e.name
        )}</div><div class="score">${Math.floor(e.score).toString()}</div></div>`
    )
    .join("");
  return `<div class="title">TOP RUNS</div>${rows || "<div class='entry'>NO SCORES YET</div>"}`;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
