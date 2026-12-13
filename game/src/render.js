// Canvas painters for Tidebound's reef life. Everything is drawn with paths —
// no images — so the game is a handful of text files and loads offline.

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function label(ctx, text, x, y, { size = 15, color = '#eafcff', align = 'left',
  weight = 700, font = '"Trebuchet MS", "Segoe UI", sans-serif' } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

// The turtle hero: patterned shell, paddling flippers, facing its swim direction.
export function drawTurtle(ctx, x, y, s, angle, t, { shield = false, blink = false } = {}) {
  ctx.save();
  ctx.translate(x, y);
  if (blink && Math.floor(t * 10) % 2 === 0) ctx.globalAlpha = 0.35;
  const paddle = Math.sin(t * 9) * 0.5;
  ctx.rotate(angle);
  // Flippers
  ctx.fillStyle = '#2e9e6b';
  for (const [fx, fy, ph] of [[0.18, -0.42, 0], [0.18, 0.42, Math.PI], [-0.34, -0.4, Math.PI], [-0.34, 0.4, 0]]) {
    ctx.save();
    ctx.translate(fx * s, fy * s);
    ctx.rotate(Math.sin(t * 9 + ph) * 0.55 + (fy < 0 ? -0.5 : 0.5));
    ctx.beginPath();
    ctx.ellipse(0, (fy < 0 ? -1 : 1) * s * 0.16, s * 0.13, s * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // Head
  ctx.fillStyle = '#43c47e';
  ctx.beginPath(); ctx.arc(s * 0.52, 0, s * 0.21, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#123524';
  ctx.beginPath(); ctx.arc(s * 0.6, -s * 0.08, s * 0.045, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(s * 0.6, s * 0.08, s * 0.045, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#1c6b44'; ctx.lineWidth = s * 0.035; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(s * 0.58, 0, s * 0.1, -0.7, 0.7); ctx.stroke();
  // Shell
  const shell = ctx.createRadialGradient(-s * 0.1, -s * 0.12, s * 0.1, 0, 0, s * 0.62);
  shell.addColorStop(0, '#7fe0a8');
  shell.addColorStop(0.65, '#2fae72');
  shell.addColorStop(1, '#177a4c');
  ctx.fillStyle = shell;
  ctx.beginPath(); ctx.ellipse(0, 0, s * 0.56, s * 0.47, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#0f5c39'; ctx.lineWidth = s * 0.05; ctx.stroke();
  // Shell plates
  ctx.strokeStyle = 'rgba(10,70,42,.55)'; ctx.lineWidth = s * 0.035;
  ctx.beginPath(); ctx.ellipse(0, 0, s * 0.34, s * 0.27, 0, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + paddle * 0.02;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * s * 0.34, Math.sin(a) * s * 0.27);
    ctx.lineTo(Math.cos(a) * s * 0.54, Math.sin(a) * s * 0.45);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,.35)';
  ctx.beginPath(); ctx.ellipse(-s * 0.18, -s * 0.2, s * 0.2, s * 0.1, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (shield) {
    ctx.save();
    ctx.translate(x, y);
    const r = s * (0.78 + Math.sin(t * 3) * 0.03);
    const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    g.addColorStop(0, 'rgba(190,245,255,.12)');
    g.addColorStop(0.85, 'rgba(120,220,255,.10)');
    g.addColorStop(1, 'rgba(160,235,255,.55)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(210,250,255,.9)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    ctx.beginPath(); ctx.ellipse(-r * 0.38, -r * 0.42, r * 0.16, r * 0.07, -0.7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

export function drawShark(ctx, x, y, s, angle, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  const wag = Math.sin(t * 7) * 0.18;
  ctx.fillStyle = '#5b7d99';
  // Tail
  ctx.save(); ctx.translate(-s * 0.42, 0); ctx.rotate(wag);
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(-s * 0.34, -s * 0.34); ctx.lineTo(-s * 0.22, 0); ctx.lineTo(-s * 0.34, s * 0.3);
  ctx.closePath(); ctx.fill(); ctx.restore();
  // Body
  const body = ctx.createLinearGradient(0, -s * 0.4, 0, s * 0.4);
  body.addColorStop(0, '#7fa6c4'); body.addColorStop(0.55, '#5b7d99'); body.addColorStop(1, '#e8f4fa');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(s * 0.62, 0);
  ctx.quadraticCurveTo(s * 0.25, -s * 0.42, -s * 0.45, -s * 0.12);
  ctx.quadraticCurveTo(-s * 0.2, 0, -s * 0.45, s * 0.12);
  ctx.quadraticCurveTo(s * 0.25, s * 0.42, s * 0.62, 0);
  ctx.fill();
  // Dorsal + pectoral fins
  ctx.fillStyle = '#4a6a86';
  ctx.beginPath();
  ctx.moveTo(-s * 0.05, -s * 0.3); ctx.lineTo(-s * 0.28, -s * 0.62); ctx.lineTo(s * 0.18, -s * 0.34);
  ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(s * 0.1, s * 0.3); ctx.lineTo(-s * 0.12, s * 0.6); ctx.lineTo(s * 0.32, s * 0.34);
  ctx.closePath(); ctx.fill();
  // Eye, gills, teeth
  ctx.fillStyle = '#0b2233';
  ctx.beginPath(); ctx.arc(s * 0.38, -s * 0.13, s * 0.055, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(20,50,70,.6)'; ctx.lineWidth = s * 0.03; ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(s * (0.22 - i * 0.09), 0, s * 0.2, -1.1, 1.1);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 4; i++) {
    const tx = s * (0.56 - i * 0.09);
    ctx.beginPath();
    ctx.moveTo(tx, s * 0.1); ctx.lineTo(tx - s * 0.04, s * 0.22); ctx.lineTo(tx - s * 0.08, s * 0.1);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

export function drawEel(ctx, x, y, s, angle, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.lineCap = 'round';
  // Sinuous body, tail to head.
  for (let pass = 0; pass < 2; pass++) {
    ctx.strokeStyle = pass === 0 ? '#0f7a5c' : '#22c48d';
    ctx.lineWidth = s * (pass === 0 ? 0.34 : 0.24);
    ctx.beginPath();
    for (let i = 0; i <= 10; i++) {
      const fx = -0.62 + (i / 10) * 1.24;
      const fy = Math.sin(t * 6 + i * 0.9) * 0.16 * (1 - i / 14);
      if (i === 0) ctx.moveTo(fx * s, fy * s); else ctx.lineTo(fx * s, fy * s);
    }
    ctx.stroke();
  }
  // Yellow spots + head
  ctx.fillStyle = '#ffe066';
  for (let i = 1; i < 6; i++) {
    const fx = -0.5 + i * 0.18;
    const fy = Math.sin(t * 6 + i * 1.6) * 0.13;
    ctx.beginPath(); ctx.arc(fx * s, fy * s, s * 0.045, 0, Math.PI * 2); ctx.fill();
  }
  const hy = Math.sin(t * 6 + 10 * 0.9) * 0.16 * (1 - 10 / 14);
  ctx.fillStyle = '#22c48d';
  ctx.beginPath(); ctx.ellipse(s * 0.62, hy * s, s * 0.2, s * 0.15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#083b2c';
  ctx.beginPath(); ctx.arc(s * 0.68, hy * s - s * 0.05, s * 0.04, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#083b2c'; ctx.lineWidth = s * 0.03;
  ctx.beginPath(); ctx.arc(s * 0.74, hy * s + s * 0.03, s * 0.07, 0.2, 1.6); ctx.stroke();
  ctx.restore();
}

export function drawJelly(ctx, x, y, s, t, phase = 0) {
  const pulse = 1 + Math.sin(t * 3.2 + phase) * 0.08;
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 1.7 + phase) * s * 0.06);
  // Tentacles
  ctx.strokeStyle = 'rgba(255,120,190,.75)';
  ctx.lineWidth = s * 0.055; ctx.lineCap = 'round';
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(i * s * 0.16, s * 0.08);
    ctx.quadraticCurveTo(
      i * s * 0.16 + Math.sin(t * 4 + phase + i) * s * 0.12, s * 0.34,
      i * s * 0.18 + Math.sin(t * 4 + phase + i * 1.4) * s * 0.16, s * 0.58);
    ctx.stroke();
  }
  // Dome
  const dome = ctx.createRadialGradient(-s * 0.12, -s * 0.3, s * 0.05, 0, 0, s * 0.55);
  dome.addColorStop(0, 'rgba(255,210,240,.95)');
  dome.addColorStop(0.6, 'rgba(255,130,200,.85)');
  dome.addColorStop(1, 'rgba(230,70,160,.85)');
  ctx.fillStyle = dome;
  ctx.beginPath();
  ctx.ellipse(0, 0, s * 0.44 * pulse, s * 0.4 / pulse, 0, Math.PI, 0);
  ctx.quadraticCurveTo(s * 0.3, s * 0.16, 0, s * 0.1);
  ctx.quadraticCurveTo(-s * 0.3, s * 0.16, -s * 0.44 * pulse, 0);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.75)';
  ctx.beginPath(); ctx.ellipse(-s * 0.16, -s * 0.22, s * 0.11, s * 0.05, -0.6, 0, Math.PI * 2); ctx.fill();
  // Sleepy eyes
  ctx.strokeStyle = '#7a1450'; ctx.lineWidth = s * 0.035;
  for (const ex of [-0.14, 0.14]) {
    ctx.beginPath(); ctx.arc(ex * s, -s * 0.08, s * 0.055, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  }
  ctx.restore();
}

export function drawPearl(ctx, x, y, s, t) {
  ctx.save();
  ctx.translate(x, y);
  // Glow + sparkle
  const glow = ctx.createRadialGradient(0, -s * 0.1, 0, 0, -s * 0.1, s * 0.62);
  glow.addColorStop(0, 'rgba(255,240,200,.75)');
  glow.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(0, -s * 0.1, s * 0.62, 0, Math.PI * 2); ctx.fill();
  // Open shell
  ctx.fillStyle = '#ff9e7d';
  ctx.beginPath(); ctx.ellipse(0, s * 0.22, s * 0.42, s * 0.2, 0, 0, Math.PI); ctx.fill();
  ctx.fillStyle = '#ffb59d';
  ctx.save(); ctx.rotate(-0.5 + Math.sin(t * 2) * 0.05);
  ctx.beginPath(); ctx.ellipse(-s * 0.18, -s * 0.16, s * 0.4, s * 0.17, -0.4, Math.PI, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(160,60,40,.5)'; ctx.lineWidth = s * 0.03;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(0, s * 0.34);
    ctx.lineTo(i * s * 0.18, s * 0.38);
    ctx.stroke();
  }
  // The pearl itself
  const bob = Math.sin(t * 2.4) * s * 0.03;
  const pearl = ctx.createRadialGradient(-s * 0.07, -s * 0.16 + bob, s * 0.02, 0, -s * 0.08 + bob, s * 0.24);
  pearl.addColorStop(0, '#ffffff');
  pearl.addColorStop(0.55, '#ffe9f4');
  pearl.addColorStop(1, '#f2a9c9');
  ctx.fillStyle = pearl;
  ctx.beginPath(); ctx.arc(0, -s * 0.08 + bob, s * 0.21, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.95)';
  ctx.beginPath(); ctx.arc(-s * 0.07, -s * 0.16 + bob, s * 0.05, 0, Math.PI * 2); ctx.fill();
  // Twinkle
  const tw = (Math.sin(t * 3.5) + 1) / 2;
  ctx.strokeStyle = `rgba(255,255,220,${0.35 + tw * 0.6})`;
  ctx.lineWidth = 2; ctx.lineCap = 'round';
  const sx = s * 0.3, sy = -s * 0.34, r = s * (0.08 + tw * 0.07);
  ctx.beginPath();
  ctx.moveTo(sx - r, sy); ctx.lineTo(sx + r, sy);
  ctx.moveTo(sx, sy - r); ctx.lineTo(sx, sy + r);
  ctx.stroke();
  ctx.restore();
}

// The great clam exit: shut and grey-locked until all 3 pearls are gathered,
// then open with a golden glow. Pips above show pearl progress.
export function drawClam(ctx, x, y, s, t, pearls, open) {
  ctx.save();
  ctx.translate(x, y);
  if (open) {
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 0.95);
    glow.addColorStop(0, 'rgba(255,215,110,.8)');
    glow.addColorStop(1, 'rgba(255,215,110,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, s * 0.95, 0, Math.PI * 2); ctx.fill();
  }
  // Bottom shell (scalloped)
  const shellGrad = ctx.createLinearGradient(0, -s * 0.4, 0, s * 0.5);
  shellGrad.addColorStop(0, open ? '#c084fc' : '#8d7bb8');
  shellGrad.addColorStop(1, open ? '#7c3aed' : '#5b4a86');
  ctx.fillStyle = shellGrad;
  ctx.beginPath();
  ctx.moveTo(-s * 0.52, s * 0.05);
  for (let i = 0; i <= 6; i++) {
    const a = Math.PI - (i / 6) * Math.PI;
    ctx.lineTo(Math.cos(a) * s * 0.52, s * 0.05 + Math.sin(a) * s * 0.42 * -1 * -1);
  }
  ctx.closePath(); ctx.fill();
  // Ridges
  ctx.strokeStyle = 'rgba(40,16,80,.45)'; ctx.lineWidth = s * 0.035; ctx.lineCap = 'round';
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(0, s * 0.02);
    ctx.lineTo(i * s * 0.15, s * 0.4);
    ctx.stroke();
  }
  // Top shell, hinged open when unlocked
  ctx.save();
  ctx.translate(0, s * 0.05);
  ctx.rotate(open ? -0.85 - Math.sin(t * 2) * 0.06 : -0.08);
  ctx.fillStyle = open ? '#d8b4fe' : '#a793cc';
  ctx.beginPath();
  ctx.moveTo(-s * 0.52, 0);
  for (let i = 0; i <= 6; i++) {
    const a = Math.PI - (i / 6) * Math.PI;
    ctx.lineTo(Math.cos(a) * s * 0.52, -Math.sin(a) * s * 0.42);
  }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(40,16,80,.4)';
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(i * s * 0.15, -s * 0.36); ctx.stroke();
  }
  ctx.restore();
  if (open) {
    // Golden heart-pearl inside
    const g = ctx.createRadialGradient(-s * 0.05, -s * 0.05, 0, 0, 0, s * 0.26);
    g.addColorStop(0, '#fff7d6'); g.addColorStop(1, '#f5b301');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, s * 0.22, 0, Math.PI * 2); ctx.fill();
  } else {
    label(ctx, '🔒', 0, s * 0.08, { size: s * 0.42, align: 'center' });
  }
  // Pearl pips
  for (let i = 0; i < 3; i++) {
    const px = (i - 1) * s * 0.34, py = -s * 0.62;
    ctx.beginPath(); ctx.arc(px, py, s * 0.11, 0, Math.PI * 2);
    ctx.fillStyle = i < pearls ? '#ffe9f4' : 'rgba(10,40,60,.55)';
    ctx.fill();
    ctx.strokeStyle = i < pearls ? '#f2a9c9' : 'rgba(255,255,255,.5)';
    ctx.lineWidth = 1.6; ctx.stroke();
  }
  ctx.restore();
}

export function drawUrchin(ctx, x, y, s, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = '#1c2430'; ctx.lineCap = 'round';
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + Math.sin(t * 2 + i) * 0.04;
    const r1 = s * 0.16, r2 = s * (0.4 + (i % 2) * 0.08);
    ctx.lineWidth = s * 0.055;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.lineTo(Math.cos(a) * r2, Math.sin(a) * r2);
    ctx.stroke();
  }
  const body = ctx.createRadialGradient(-s * 0.06, -s * 0.06, 0, 0, 0, s * 0.24);
  body.addColorStop(0, '#4a3a5e'); body.addColorStop(1, '#171021');
  ctx.fillStyle = body;
  ctx.beginPath(); ctx.arc(0, 0, s * 0.23, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ff5964';
  ctx.beginPath(); ctx.arc(0, 0, s * 0.07, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

export function drawStarfish(ctx, x, y, s, t) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.sin(t * 1.6) * 0.18);
  ctx.fillStyle = '#ff9f1c';
  ctx.strokeStyle = '#d97b06'; ctx.lineWidth = s * 0.04; ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * Math.PI * 2;
    const r = i % 2 === 0 ? s * 0.42 : s * 0.19;
    const px = Math.cos(a) * r, py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#ffe3b3';
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i / 5) * Math.PI * 2;
    ctx.beginPath(); ctx.arc(Math.cos(a) * s * 0.24, Math.sin(a) * s * 0.24, s * 0.045, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#7a4300';
  ctx.beginPath(); ctx.arc(-s * 0.07, -s * 0.03, s * 0.035, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(s * 0.07, -s * 0.03, s * 0.035, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#7a4300'; ctx.lineWidth = s * 0.03; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(0, s * 0.02, s * 0.08, 0.2, Math.PI - 0.2); ctx.stroke();
  ctx.restore();
}

export function drawShieldPickup(ctx, x, y, s, t) {
  ctx.save();
  ctx.translate(x, y + Math.sin(t * 2.6) * s * 0.05);
  const r = s * 0.34;
  const g = ctx.createRadialGradient(-r * 0.35, -r * 0.35, 0, 0, 0, r);
  g.addColorStop(0, 'rgba(255,255,255,.9)');
  g.addColorStop(0.5, 'rgba(170,235,255,.35)');
  g.addColorStop(1, 'rgba(90,200,255,.65)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(230,252,255,.95)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,.9)';
  ctx.beginPath(); ctx.ellipse(-r * 0.38, -r * 0.42, r * 0.2, r * 0.09, -0.7, 0, Math.PI * 2); ctx.fill();
  label(ctx, '🛡', 0, 1, { size: s * 0.34, align: 'center' });
  ctx.restore();
}

export function drawHeart(ctx, x, y, s, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(0, 0.32);
  ctx.bezierCurveTo(-0.55, -0.05, -0.34, -0.48, 0, -0.22);
  ctx.bezierCurveTo(0.34, -0.48, 0.55, -0.05, 0, 0.32);
  ctx.closePath();
  ctx.fillStyle = filled ? '#ff5964' : 'rgba(255,255,255,.18)';
  ctx.fill();
  ctx.strokeStyle = filled ? '#c9184a' : 'rgba(255,255,255,.45)';
  ctx.lineWidth = 0.06;
  ctx.stroke();
  if (filled) {
    ctx.fillStyle = 'rgba(255,255,255,.65)';
    ctx.beginPath(); ctx.ellipse(-0.16, -0.2, 0.1, 0.055, -0.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
