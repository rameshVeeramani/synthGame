import { clamp, lerp, rand } from "./math";

export type RenderState = {
  w: number;
  h: number;
  t: number;
  speed: number;
  shipX: number;
  shipY: number;
  shake: number;
  boost: number;
  dead: boolean;
};

type Star = { x: number; y: number; z: number; r: number };

export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private stars: Star[] = [];
  private scan = 0;

  constructor(ctx: CanvasRenderingContext2D) {
    this.ctx = ctx;
  }

  resize(w: number, h: number) {
    const count = Math.floor(clamp((w * h) / 14000, 120, 420));
    this.stars = Array.from({ length: count }, () => ({
      x: rand(-1, 1),
      y: rand(-0.2, 1.2),
      z: rand(0.2, 1),
      r: rand(0.4, 1.6)
    }));
  }

  frame(s: RenderState) {
    const ctx = this.ctx;
    const { w, h } = s;
    ctx.save();

    const shake = s.shake * 6;
    ctx.translate(rand(-shake, shake), rand(-shake, shake));

    this.drawSky(w, h, s.t);
    this.drawSun(w, h, s.t, s.boost);
    this.drawStars(w, h, s.t, s.speed);
    this.drawGrid(w, h, s.t, s.speed, s.boost);
    this.drawScanlines(w, h);

    ctx.restore();
  }

  private drawSky(w: number, h: number, t: number) {
    const ctx = this.ctx;
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#12062a");
    g.addColorStop(0.5, "#070615");
    g.addColorStop(1, "#04030c");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const haze = ctx.createRadialGradient(w * 0.5, h * 0.18, 20, w * 0.5, h * 0.18, w * 0.8);
    haze.addColorStop(0, "rgba(255,43,214,0.16)");
    haze.addColorStop(0.5, "rgba(65,246,255,0.06)");
    haze.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, w, h);

    const vign = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.1, w * 0.5, h * 0.5, w * 0.8);
    vign.addColorStop(0, "rgba(0,0,0,0)");
    vign.addColorStop(1, "rgba(0,0,0,0.55)");
    ctx.fillStyle = vign;
    ctx.fillRect(0, 0, w, h);

    const pulse = 0.02 + 0.02 * Math.sin(t * 0.8);
    ctx.fillStyle = `rgba(65,246,255,${pulse})`;
    ctx.fillRect(0, 0, w, h);
  }

  private drawSun(w: number, h: number, t: number, boost: number) {
    const ctx = this.ctx;
    const cx = w * 0.5;
    const cy = h * 0.35;
    const r = Math.min(w, h) * 0.16 * (1 + boost * 0.05);

    const glow = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.6);
    glow.addColorStop(0, "rgba(255,184,107,0.38)");
    glow.addColorStop(0.35, "rgba(255,43,214,0.16)");
    glow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    const g = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r);
    g.addColorStop(0, "rgba(255,184,107,0.95)");
    g.addColorStop(0.6, "rgba(255,43,214,0.7)");
    g.addColorStop(1, "rgba(65,246,255,0.4)");

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = g;
    ctx.fill();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    const stripes = 8;
    for (let i = 0; i < stripes; i++) {
      const y = cy - r + (2 * r * i) / stripes + (Math.sin(t * 0.7) * 2);
      ctx.fillStyle = i % 2 === 0 ? "rgba(0,0,0,0.18)" : "rgba(0,0,0,0.06)";
      ctx.fillRect(cx - r, y, 2 * r, (2 * r) / stripes - 2);
    }
    ctx.restore();
  }

  private drawStars(w: number, h: number, t: number, speed: number) {
    const ctx = this.ctx;
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    for (const st of this.stars) {
      const drift = (t * 0.005 + speed * 0.00004) * (1.2 - st.z);
      const x = (st.x + drift * 0.25) * w * 0.5 + w * 0.5;
      const y = (st.y + drift * 0.6) * h * 0.4 + h * 0.02;
      const a = clamp(0.15 + (1 - st.z) * 0.55, 0, 0.85);
      ctx.globalAlpha = a;
      ctx.fillRect(x, y, st.r, st.r);
    }
    ctx.restore();
  }

  private drawGrid(w: number, h: number, t: number, speed: number, boost: number) {
    const ctx = this.ctx;
    const horizon = h * 0.55;
    const gridH = h - horizon;

    const c = "rgba(65,246,255,0.32)";
    const c2 = "rgba(255,43,214,0.18)";

    ctx.save();
    ctx.translate(w * 0.5, horizon);
    ctx.strokeStyle = c;
    ctx.lineWidth = 1;
    ctx.globalCompositeOperation = "lighter";

    const lanes = 16;
    const spread = w * 0.95;
    for (let i = -lanes; i <= lanes; i++) {
      const x = (i / lanes) * spread;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x * 0.05, gridH);
      ctx.stroke();
    }

    const base = (t * (0.8 + speed * 0.0002) * (1 + boost * 0.35)) % 1;
    const lines = 18;
    for (let i = 0; i < lines; i++) {
      const z = (i / lines + base) % 1;
      const y = lerp(0, gridH, z * z);
      ctx.strokeStyle = i % 2 === 0 ? c : c2;
      ctx.beginPath();
      ctx.moveTo(-spread, y);
      ctx.lineTo(spread, y);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawScanlines(w: number, h: number) {
    const ctx = this.ctx;
    this.scan = (this.scan + 0.65) % 6;
    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = "rgba(0,0,0,0.65)";
    for (let y = this.scan; y < h; y += 6) ctx.fillRect(0, y, w, 1);
    ctx.restore();
  }
}

