(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  let audioCtx = null;
  function playTone(freq, duration = 0.12, type = "sine", volume = 0.08, endFreq = null) {
    try {
      if (!audioCtx) {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        audioCtx = new AudioContext();
      }
      if (audioCtx.state === "suspended") audioCtx.resume();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      if (endFreq) {
        osc.frequency.exponentialRampToValueAtTime(endFreq, audioCtx.currentTime + duration);
      }
      gain.gain.setValueAtTime(volume, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (_err) {
      // Ignore audio errors if blocked by browser policy
    }
  }

  const INK_PALETTE = {
    sumi: { name: "Sumi", element: "Earth", color: "#1e1a17", glow: "rgba(30, 26, 23, 0.22)" },
    vermilion: { name: "Vermilion", element: "Fire", color: "#a83226", glow: "rgba(168, 50, 38, 0.26)" },
    indigo: { name: "Indigo", element: "Water", color: "#25415e", glow: "rgba(37, 65, 94, 0.26)" },
    verdigris: { name: "Verdigris", element: "Air", color: "#2b6e58", glow: "rgba(43, 110, 88, 0.26)" },
    ochre: { name: "Ochre", element: "Aether", color: "#c49234", glow: "rgba(196, 146, 52, 0.28)" },
  };

  const state = {
    level: 1,
    gameState: "playing", // "playing" | "victory" | "gameover"
    levelComplete: false,
    width: 0,
    height: 0,
    dpr: 1,
    lastTime: 0,
    time: 0,
    grainPattern: null,
    activeInk: "sumi",
    calibrationPulse: 0,
    spectroscope: {
      prismAngle: -0.25,
      beamSpread: 0.3,
      targetBaseAngle: 0.15,
      targetSpread: 0.22,
      isDragging: false,
      dragMode: null, // "prism" | "spread"
      hovered: null, // "prism" | "spread" | element key | null
      alignmentScore: 0,
    },
    locks: {
      vermilion: { unlocked: false, requiredBands: [0], reqLabel: "BAND 1" },
      indigo: { unlocked: false, requiredBands: [3], reqLabel: "BAND 4" },
      verdigris: { unlocked: false, requiredBands: [2], reqLabel: "BAND 3" },
      sumi: { unlocked: false, requiredBands: [0, 1, 2, 3], reqLabel: "ALL 4" },
    },
    player: {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      speed: 230,
      dashSpeed: 560,
      dashTimer: 0,
      dashDuration: 0.22,
      dashCooldown: 0,
      dashCooldownDuration: 0.75,
      dashCost: 25,
      radius: 18,
      facing: 1, // 1 = right, -1 = left
      status: "idle", // "idle" | "moving" | "dashing" | "calibrating"
      animTime: 0,
      inkCharge: 100,
    },
    batteries: [100, 100],
    keys: {
      up: false,
      down: false,
      left: false,
      right: false,
      dash: false,
    },
    motes: [],
    inkSpills: [
      { nx: 0.2, ny: 0.28, anchorX: 0.2, anchorY: 0.28, radius: 26, inkKey: "sumi", phase: 0.2, pattern: "patrolX", vx: 0.1, vy: 0 },
      { nx: 0.8, ny: 0.3, anchorX: 0.8, anchorY: 0.3, radius: 25, inkKey: "indigo", phase: 1.5, pattern: "orbit", vx: 0, vy: 0 },
      { nx: 0.2, ny: 0.74, anchorX: 0.2, anchorY: 0.74, radius: 28, inkKey: "vermilion", phase: 2.8, pattern: "patrolY", vx: 0, vy: 0.1 },
      { nx: 0.8, ny: 0.74, anchorX: 0.8, anchorY: 0.74, radius: 26, inkKey: "verdigris", phase: 4.1, pattern: "bounce", vx: -0.09, vy: -0.07 },
    ],
  };

  function createParchmentGrain() {
    const tile = document.createElement("canvas");
    tile.width = 160;
    tile.height = 160;
    const tCtx = tile.getContext("2d");

    for (let i = 0; i < 950; i++) {
      const x = Math.random() * tile.width;
      const y = Math.random() * tile.height;
      const alpha = Math.random() * 0.035;
      tCtx.fillStyle = Math.random() > 0.5
        ? `rgba(110, 78, 42, ${alpha})`
        : `rgba(255, 250, 238, ${alpha})`;
      tCtx.fillRect(x, y, 1.5, 1.5);
    }

    return ctx.createPattern(tile, "repeat");
  }

  function initMotes() {
    const keys = Object.keys(INK_PALETTE);
    state.motes = Array.from({ length: 12 }, (_, i) => ({
      angle: (i / 12) * Math.PI * 2,
      radiusFactor: 0.2 + (i % 3) * 0.08,
      speed: 0.25 + (i % 4) * 0.08,
      size: 2.5 + (i % 3) * 1.2,
      inkKey: keys[i % keys.length],
    }));
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);
    state.width = rect.width;
    state.height = rect.height;

    canvas.width = Math.round(rect.width * state.dpr);
    canvas.height = Math.round(rect.height * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    if (state.player.x === 0 && state.player.y === 0) {
      state.player.x = state.width * 0.24;
      state.player.y = state.height * 0.55;
    }
  }

  /**
   * Draws the scroll parchment background, guide lines, and wooden scroll rods.
   */
  function drawBackground() {
    const { width, height } = state;

    const baseGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.45,
      Math.min(width, height) * 0.12,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.78
    );
    if (state.level >= 2) {
      baseGrad.addColorStop(0, "#efe0c2");
      baseGrad.addColorStop(0.65, "#d8bd91");
      baseGrad.addColorStop(1, "#ad8656");
    } else {
      baseGrad.addColorStop(0, "#faf3e3");
      baseGrad.addColorStop(0.65, "#f1e4c9");
      baseGrad.addColorStop(1, "#dfc89e");
    }

    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, width, height);

    if (state.grainPattern) {
      ctx.fillStyle = state.grainPattern;
      ctx.fillRect(0, 0, width, height);
    }

    ctx.strokeStyle = "rgba(92, 61, 36, 0.08)";
    ctx.lineWidth = 1;
    const step = 48;
    for (let y = step; y < height; y += step) {
      ctx.beginPath();
      ctx.moveTo(36, y);
      ctx.lineTo(width - 36, y);
      ctx.stroke();
    }

    const rodWidth = 14;
    [0, width - rodWidth].forEach((x) => {
      const rodGrad = ctx.createLinearGradient(x, 0, x + rodWidth, 0);
      rodGrad.addColorStop(0, "#3b2818");
      rodGrad.addColorStop(0.5, "#6b4a2b");
      rodGrad.addColorStop(1, "#2a1b10");
      ctx.fillStyle = rodGrad;
      ctx.fillRect(x, 0, rodWidth, height);

      ctx.fillStyle = "#b89146";
      ctx.fillRect(x - 1, 8, rodWidth + 2, 10);
      ctx.fillRect(x - 1, height - 18, rodWidth + 2, 10);
    });

    ctx.strokeStyle = "rgba(92, 61, 36, 0.25)";
    ctx.lineWidth = 1.2;
    ctx.strokeRect(28, 16, width - 56, height - 32);
  }

  function getElementNodes() {
    const cx = state.width * 0.5;
    const cy = state.height * 0.46;
    const radius = Math.min(state.width, state.height) * 0.34;

    const nodes = [
      { key: "vermilion", label: "FIRE", x: cx + Math.cos(-Math.PI * 0.75) * radius, y: cy + Math.sin(-Math.PI * 0.75) * radius * 0.75 },
      { key: "indigo", label: "WATER", x: cx + Math.cos(-Math.PI * 0.25) * radius, y: cy + Math.sin(-Math.PI * 0.25) * radius * 0.75 },
      { key: "verdigris", label: "AIR", x: cx + Math.cos(Math.PI * 0.25) * radius, y: cy + Math.sin(Math.PI * 0.25) * radius * 0.75 },
      { key: "sumi", label: "EARTH", x: cx + Math.cos(Math.PI * 0.75) * radius, y: cy + Math.sin(Math.PI * 0.75) * radius * 0.75 },
    ];

    if (state.level >= 2) {
      nodes.push({
        key: "ochre",
        label: "AETHER",
        x: cx,
        y: cy - radius * 0.88,
      });
    }

    return nodes;
  }

  function hitTestSpectroscope(mx, my) {
    const cx = state.width * 0.5;
    const cy = state.height * 0.46;
    const dist = Math.hypot(mx - cx, my - cy);
    if (dist <= 44) {
      return "prism";
    }
    if (dist > 44 && dist <= 78) {
      return "spread";
    }
    for (const node of getElementNodes()) {
      if (Math.hypot(mx - node.x, my - node.y) <= 28) {
        return node.key;
      }
    }
    return null;
  }

  function normalizeAngle(a) {
    return Math.atan2(Math.sin(a), Math.cos(a));
  }

  function computeAlignment() {
    const { prismAngle, beamSpread, targetBaseAngle, targetSpread } = state.spectroscope;
    const tolerance = state.level >= 2 ? 0.055 : 0.08;
    let totalScore = 0;
    const alignedBands = [];
    for (let i = 0; i < 4; i++) {
      const bandAngle = prismAngle + (i - 1.5) * beamSpread;
      const targetAngle = targetBaseAngle + (i - 1.5) * targetSpread;
      const diff = Math.abs(normalizeAngle(bandAngle - targetAngle));
      alignedBands.push(diff < tolerance);
      totalScore += Math.max(0, 1 - diff / 0.45);
    }
    state.spectroscope.alignmentScore = Math.round((totalScore / 4) * 100);

    // Unlock each element only when its corresponding absorption lines are aligned
    let newlyUnlocked = false;
    Object.values(state.locks).forEach((lock) => {
      const wasUnlocked = lock.unlocked;
      lock.unlocked = lock.requiredBands.every((idx) => alignedBands[idx]);
      if (!wasUnlocked && lock.unlocked) newlyUnlocked = true;
    });
    if (newlyUnlocked) playTone(660, 0.16, "triangle", 0.08, 880);

    const locks = Object.values(state.locks);
    const unlockedCount = locks.filter((l) => l.unlocked).length;
    const locksEl = document.getElementById("locksValue");
    if (locksEl) locksEl.textContent = `${unlockedCount}/${locks.length}`;

    const allUnlocked = unlockedCount === locks.length;
    if (allUnlocked && !state.levelComplete) {
      state.levelComplete = true;
      state.gameState = "victory";
      playTone(523, 0.14, "triangle", 0.09);
      setTimeout(() => playTone(659, 0.14, "triangle", 0.09), 110);
      setTimeout(() => playTone(784, 0.24, "triangle", 0.1), 220);
      const overlay = document.getElementById("victoryOverlay");
      const titleEl = document.getElementById("victoryTitle");
      const msgEl = document.getElementById("victoryMessage");
      const nextBtn = document.getElementById("nextLevelBtn");
      if (titleEl) titleEl.textContent = `Level ${state.level} Complete`;
      if (msgEl) {
        msgEl.textContent = state.level === 1
          ? "All elemental locks have been aligned and unlocked!"
          : "High-pressure studio mastered! All 5 elemental locks unlocked!";
      }
      if (nextBtn) {
        nextBtn.textContent = state.level === 1 ? "Continue to Level 2" : "Replay Level 2";
      }
      if (overlay) overlay.hidden = false;
    }

    return state.spectroscope.alignmentScore;
  }

  /**
   * Draws the incident beam and dispersed coloured light bands emerging from the prism.
   */
  function drawLightDispersion(cx, cy, pulse) {
    const { prismAngle, beamSpread, targetBaseAngle, targetSpread } = state.spectroscope;
    const bandColors = [
      INK_PALETTE.vermilion.color,
      INK_PALETTE.ochre.color,
      INK_PALETTE.verdigris.color,
      INK_PALETTE.indigo.color,
    ];

    // Incident light beam entering the prism
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(prismAngle + Math.PI);
    const incidentGrad = ctx.createLinearGradient(0, 0, 140, 0);
    incidentGrad.addColorStop(0, "rgba(255, 250, 238, 0.75)");
    incidentGrad.addColorStop(1, "rgba(255, 250, 238, 0)");
    ctx.strokeStyle = incidentGrad;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(24, 0);
    ctx.lineTo(140, 0);
    ctx.stroke();
    ctx.restore();

    // Dispersed coloured light bands emerging from the prism
    bandColors.forEach((col, i) => {
      const angle = prismAngle + (i - 1.5) * beamSpread;
      const targetAngle = targetBaseAngle + (i - 1.5) * targetSpread;
      const aligned = Math.abs(normalizeAngle(angle - targetAngle)) < 0.08;
      const length = (aligned ? 185 : 168) * pulse;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);

      // Outer dispersion glow
      const glowGrad = ctx.createLinearGradient(0, 0, length, 0);
      glowGrad.addColorStop(0, col);
      glowGrad.addColorStop(1, "rgba(250, 243, 227, 0)");
      ctx.strokeStyle = glowGrad;
      ctx.lineWidth = aligned ? 9 : 6;
      ctx.globalAlpha = aligned ? 0.5 : 0.32;
      ctx.beginPath();
      ctx.moveTo(24, 0);
      ctx.lineTo(length, 0);
      ctx.stroke();

      // Inner focused spectral core
      ctx.lineWidth = aligned ? 3 : 2;
      ctx.globalAlpha = aligned ? 0.92 : 0.68;
      ctx.beginPath();
      ctx.moveTo(24, 0);
      ctx.lineTo(length * 0.92, 0);
      ctx.stroke();

      ctx.restore();
    });
  }

  /**
   * Draws the central ink-stroke spectroscope machine, adjustable light bands,
   * and target absorption lines.
   */
  function drawSpectroscopeEquipment() {
    const cx = state.width * 0.5;
    const cy = state.height * 0.46;
    const active = INK_PALETTE[state.activeInk];
    const pulse = 1 + Math.sin(state.time * 2.4) * 0.03 + state.calibrationPulse * 0.08;
    const { prismAngle, beamSpread, targetBaseAngle, targetSpread, hovered, isDragging } = state.spectroscope;

    const bandColors = [
      INK_PALETTE.vermilion.color,
      INK_PALETTE.ochre.color,
      INK_PALETTE.verdigris.color,
      INK_PALETTE.indigo.color,
    ];

    // Target absorption lines on outer spectral arc
    let alignedCount = 0;
    bandColors.forEach((col, i) => {
      const targetAngle = targetBaseAngle + (i - 1.5) * targetSpread;
      const bandAngle = prismAngle + (i - 1.5) * beamSpread;
      const diff = Math.abs(normalizeAngle(bandAngle - targetAngle));
      const aligned = diff < 0.08;
      if (aligned) alignedCount += 1;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(targetAngle);

      // Target absorption line
      ctx.strokeStyle = aligned ? col : "rgba(168, 50, 38, 0.42)";
      ctx.lineWidth = aligned ? 3.5 : 2;
      ctx.setLineDash(aligned ? [] : [5, 4]);
      ctx.beginPath();
      ctx.moveTo(125, 0);
      ctx.lineTo(178, 0);
      ctx.stroke();

      // Absorption target node (correct = glowing ink ring + check, incorrect = hollow dashed/amber-red)
      ctx.setLineDash([]);
      if (aligned) {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(186, 0, 7, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#faf3e3";
        ctx.font = "bold 9px Georgia, serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("✓", 186, 0.5);
      } else {
        ctx.fillStyle = "rgba(250, 243, 227, 0.85)";
        ctx.strokeStyle = "rgba(168, 50, 38, 0.65)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(186, 0, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "rgba(168, 50, 38, 0.75)";
        ctx.font = "bold 8px Georgia, serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("×", 186, 0.5);
      }
      ctx.restore();
    });

    // Alignment status banner on parchment
    ctx.save();
    ctx.font = "bold 12px Georgia, serif";
    ctx.textAlign = "center";
    if (alignedCount === 4) {
      ctx.fillStyle = "#2b6e58";
      ctx.fillText("SPECTRUM ALIGNED (4/4)", cx, cy + 108);
    } else {
      ctx.fillStyle = "#a83226";
      ctx.fillText(`MISALIGNED (${alignedCount}/4 BANDS MATCHED)`, cx, cy + 108);
    }
    ctx.restore();

    drawLightDispersion(cx, cy, pulse);

    ctx.save();
    ctx.translate(cx, cy);
    // Outer aperture / spread ring
    ctx.strokeStyle = hovered === "spread" || (isDragging && state.spectroscope.dragMode === "spread") ? "#c49234" : "#8a682e";
    ctx.lineWidth = hovered === "spread" ? 4.5 : 3;
    ctx.beginPath();
    ctx.arc(0, 0, 68, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const inner = i % 3 === 0 ? 58 : 62;
      ctx.strokeStyle = "rgba(92, 61, 36, 0.55)";
      ctx.lineWidth = i % 3 === 0 ? 1.8 : 1;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
      ctx.lineTo(Math.cos(a) * 68, Math.sin(a) * 68);
      ctx.stroke();
    }

    ctx.fillStyle = active.glow;
    ctx.beginPath();
    ctx.arc(0, 0, 44 * pulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.rotate(prismAngle);
    ctx.fillStyle = "rgba(255, 252, 245, 0.78)";
    ctx.strokeStyle = active.color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.lineTo(28, 22);
    ctx.lineTo(-28, 22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    const needleAngle = prismAngle + Math.sin(state.time * 1.1) * 0.15;
    ctx.strokeStyle = INK_PALETTE.vermilion.color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(needleAngle) * 52, Math.sin(needleAngle) * 52);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Draws elemental symbol nodes and orbiting spectral ink motes.
   */
  function drawGameObjects() {
    const cx = state.width * 0.5;
    const cy = state.height * 0.46;

    getElementNodes().forEach((el) => {
      const ink = INK_PALETTE[el.key];
      const lock = state.locks[el.key];
      const isSelected = state.activeInk === el.key;
      const isHovered = state.spectroscope.hovered === el.key;

      ctx.save();
      ctx.translate(el.x, el.y);

      ctx.fillStyle = lock.unlocked
        ? (isSelected || isHovered ? ink.glow : "rgba(250, 243, 227, 0.88)")
        : "rgba(223, 200, 158, 0.55)";
      ctx.strokeStyle = lock.unlocked ? ink.color : "rgba(92, 61, 36, 0.45)";
      ctx.lineWidth = isSelected ? 2.4 : isHovered ? 2 : 1.4;
      if (!lock.unlocked) ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.beginPath();
      if (el.label === "FIRE" || el.label === "AIR") {
        ctx.moveTo(0, -11);
        ctx.lineTo(10, 8);
        ctx.lineTo(-10, 8);
      } else {
        ctx.moveTo(0, 11);
        ctx.lineTo(10, -8);
        ctx.lineTo(-10, -8);
      }
      ctx.closePath();
      ctx.stroke();

      if (el.label === "AIR" || el.label === "EARTH") {
        ctx.beginPath();
        ctx.moveTo(-9, 1);
        ctx.lineTo(9, 1);
        ctx.stroke();
      }

      // Lock / Unlock badge
      if (!lock.unlocked) {
        ctx.fillStyle = "#5c3d24";
        ctx.fillRect(12, -22, 10, 8);
        ctx.strokeStyle = "#5c3d24";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(17, -22, 3.5, Math.PI, 0);
        ctx.stroke();
      } else {
        ctx.fillStyle = ink.color;
        ctx.beginPath();
        ctx.arc(17, -18, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#faf3e3";
        ctx.font = "bold 7px Georgia, serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("✓", 17, -17.5);
      }

      ctx.fillStyle = lock.unlocked ? ink.color : "rgba(92, 61, 36, 0.75)";
      ctx.font = "bold 10px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText(el.label, 0, 40);

      ctx.font = "9px Georgia, serif";
      ctx.fillStyle = lock.unlocked ? "#2b6e58" : "#a83226";
      ctx.fillText(lock.unlocked ? "UNLOCKED" : `REQ: ${lock.reqLabel}`, 0, 52);

      ctx.restore();
    });

    // Orbiting spectral ink motes
    state.motes.forEach((mote) => {
      const a = mote.angle + state.time * mote.speed;
      const r = Math.min(state.width, state.height) * mote.radiusFactor;
      const mx = cx + Math.cos(a) * r;
      const my = cy + Math.sin(a) * r * 0.75;
      const ink = INK_PALETTE[mote.inkKey];

      ctx.fillStyle = ink.color;
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(mx, my, mote.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    });

    drawInkSpills();
  }

  /**
   * Draws animated blotting ink spill obstacles on the parchment.
   */
  function drawInkSpills() {
    state.inkSpills.forEach((spill) => {
      const sx = state.width * spill.nx;
      const sy = state.height * spill.ny;
      const ink = INK_PALETTE[spill.inkKey];
      const wobble = Math.sin(state.time * 2.2 + spill.phase) * 2.2;

      ctx.save();
      ctx.translate(sx, sy);

      // Outer blotter soak halo
      ctx.fillStyle = ink.glow;
      ctx.beginPath();
      ctx.arc(0, 0, spill.radius + 6 + wobble * 0.5, 0, Math.PI * 2);
      ctx.fill();

      // Animated organic ink-puddle body
      ctx.fillStyle = ink.color;
      ctx.beginPath();
      const lobes = 10;
      for (let i = 0; i <= lobes; i++) {
        const a = (i / lobes) * Math.PI * 2;
        const r = spill.radius + Math.sin(a * 3 + state.time * 2 + spill.phase) * 2.8;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r * 0.88;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      // Glossy wet-ink highlight
      ctx.fillStyle = "rgba(255, 250, 238, 0.28)";
      ctx.beginPath();
      ctx.ellipse(-spill.radius * 0.28, -spill.radius * 0.24, spill.radius * 0.26, spill.radius * 0.14, -0.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    });
  }

  /**
   * Draws the player character with 2D sprite-style graphics (Calligrapher Apprentice).
   */
  function drawPlayer() {
    const p = state.player;
    const ink = INK_PALETTE[state.activeInk];
    const isMoving = p.status === "moving";
    const bob = isMoving ? Math.abs(Math.sin(p.animTime * 10)) * 3 : Math.sin(p.animTime * 2.5) * 1.2;
    const stride = isMoving ? Math.sin(p.animTime * 10) * 4 : 0;

    ctx.save();
    ctx.translate(p.x, p.y);

    // Dash aura
    if (p.status === "dashing") {
      ctx.fillStyle = ink.glow;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ground shadow
    ctx.fillStyle = "rgba(42, 27, 16, 0.2)";
    ctx.beginPath();
    ctx.ellipse(0, 16, 13, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.scale(p.facing, 1);
    ctx.translate(0, -bob);

    // Feet / stride
    ctx.fillStyle = "#2a1b10";
    ctx.fillRect(-7 + stride, 10, 5, 6);
    ctx.fillRect(2 - stride, 10, 5, 6);

    // Calligrapher cloak / robe
    ctx.fillStyle = ink.color;
    ctx.strokeStyle = "#1e1a17";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-11, 12);
    ctx.lineTo(-8, -6);
    ctx.lineTo(8, -6);
    ctx.lineTo(11, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sash / belt
    ctx.fillStyle = "#b89146";
    ctx.fillRect(-8, 1, 16, 3);

    // Head
    ctx.fillStyle = "#f5dec0";
    ctx.beginPath();
    ctx.arc(0, -12, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Eye
    ctx.fillStyle = "#1e1a17";
    ctx.beginPath();
    ctx.arc(3, -12.5, 1.3, 0, Math.PI * 2);
    ctx.fill();

    // Wide-brimmed scholar hat
    ctx.fillStyle = "#5c3d24";
    ctx.beginPath();
    ctx.ellipse(0, -17, 13, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, -18, 6.5, Math.PI, 0);
    ctx.fill();
    ctx.stroke();

    // Held calligraphy brush staff
    ctx.strokeStyle = "#5c3d24";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(9, 8);
    ctx.lineTo(13, -18);
    ctx.stroke();

    ctx.fillStyle = ink.color;
    ctx.beginPath();
    ctx.arc(13.5, -20, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function update(dt) {
    if (state.gameState !== "playing") return;
    state.time += dt;
    if (state.calibrationPulse > 0) {
      state.calibrationPulse = Math.max(0, state.calibrationPulse - dt * 1.8);
    }

    const p = state.player;
    let dx = 0;
    let dy = 0;
    if (state.keys.left) dx -= 1;
    if (state.keys.right) dx += 1;
    if (state.keys.up) dy -= 1;
    if (state.keys.down) dy += 1;

    const isMoving = dx !== 0 || dy !== 0;
    if (p.dashTimer > 0) p.dashTimer = Math.max(0, p.dashTimer - dt);
    if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt);

    const isDashing = p.dashTimer > 0;

    if (!isDashing) {
      let regen = dt * 12;
      if (state.batteries[0] < 100) {
        const add = Math.min(100 - state.batteries[0], regen);
        state.batteries[0] += add;
        regen -= add;
      }
      if (regen > 0 && state.batteries[1] < 100) {
        state.batteries[1] = Math.min(100, state.batteries[1] + regen);
      }
    }

    updateBatteryHUD();

    if (isMoving) {
      const len = Math.hypot(dx, dy);
      const currentSpeed = isDashing ? p.dashSpeed : p.speed;
      p.vx = (dx / len) * currentSpeed;
      p.vy = (dy / len) * currentSpeed;
      if (dx !== 0) p.facing = dx > 0 ? 1 : -1;
      p.status = isDashing ? "dashing" : state.calibrationPulse > 0.2 ? "calibrating" : "moving";
    } else {
      p.vx = 0;
      p.vy = 0;
      p.status = state.calibrationPulse > 0.2 ? "calibrating" : "idle";
    }

    const statusEl = document.getElementById("playerStatusValue");
    if (statusEl) {
      statusEl.textContent = p.status.charAt(0).toUpperCase() + p.status.slice(1);
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.animTime += dt;

    // Collision boundaries: inner parchment studio frame
    const minX = 28 + p.radius;
    const maxX = state.width - 28 - p.radius;
    const minY = 16 + p.radius + 6;
    const maxY = state.height - 16 - p.radius;
    p.x = Math.max(minX, Math.min(maxX, p.x));
    p.y = Math.max(minY, Math.min(maxY, p.y));

    // Collision boundary: central spectroscope pedestal
    const specX = state.width * 0.5;
    const specY = state.height * 0.46;
    const minDist = 68 + p.radius;
    const distX = p.x - specX;
    const distY = p.y - specY;
    const dist = Math.hypot(distX, distY);
    if (dist > 0 && dist < minDist) {
      p.x = specX + (distX / dist) * minDist;
      p.y = specY + (distY / dist) * minDist;
    }

    // Move blotting ink spill obstacles in Level 2+ with distinct fair patterns
    if (state.level >= 2) {
      state.inkSpills.forEach((spill) => {
        if (spill.pattern === "patrolX") {
          spill.nx = spill.anchorX + Math.sin(state.time * 1.1 + spill.phase) * 0.11;
        } else if (spill.pattern === "patrolY") {
          spill.ny = spill.anchorY + Math.sin(state.time * 1.2 + spill.phase) * 0.13;
        } else if (spill.pattern === "orbit") {
          spill.nx = spill.anchorX + Math.cos(state.time * 1.3 + spill.phase) * 0.07;
          spill.ny = spill.anchorY + Math.sin(state.time * 1.3 + spill.phase) * 0.09;
        } else {
          spill.nx += spill.vx * dt;
          spill.ny += spill.vy * dt;
          if (spill.nx < 0.14 || spill.nx > 0.86) spill.vx *= -1;
          if (spill.ny < 0.22 || spill.ny > 0.84) spill.vy *= -1;
        }
      });
    }

    // Collision boundary: blotting ink spill obstacles (blocks movement & saps battery)
    state.inkSpills.forEach((spill) => {
      const sx = state.width * spill.nx;
      const sy = state.height * spill.ny;
      const blockDist = spill.radius + p.radius;
      const dxSpill = p.x - sx;
      const dySpill = p.y - sy;
      const d = Math.hypot(dxSpill, dySpill);
      if (d > 0 && d < blockDist) {
        p.x = sx + (dxSpill / d) * blockDist;
        p.y = sy + (dySpill / d) * blockDist;
        // Saps limited battery energy on contact
        let sap = dt * 18;
        if (state.batteries[1] > 0) {
          const used = Math.min(state.batteries[1], sap);
          state.batteries[1] -= used;
          sap -= used;
        }
        if (sap > 0 && state.batteries[0] > 0) {
          state.batteries[0] = Math.max(0, state.batteries[0] - sap);
        }
        if (state.batteries[0] + state.batteries[1] <= 0.1) {
          state.gameState = "gameover";
          playTone(220, 0.35, "sawtooth", 0.07, 110);
          const gameOverOverlay = document.getElementById("gameOverOverlay");
          if (gameOverOverlay) gameOverOverlay.hidden = false;
        }
      }
    });
  }

  /**
   * Draws Level 1 tutorial room instructions and live completion status.
   */
  function drawTutorialOverlay() {
    const locks = Object.values(state.locks);
    const unlockedCount = locks.filter((l) => l.unlocked).length;
    const totalLocks = locks.length;
    const allUnlocked = unlockedCount === totalLocks;

    ctx.save();
    ctx.fillStyle = "rgba(250, 243, 227, 0.88)";
    ctx.strokeStyle = "rgba(92, 61, 36, 0.35)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(42, 26, 305, 82, 6);
    ctx.fill();
    ctx.stroke();

    const title = state.level === 1 ? "LEVEL 1: TUTORIAL STUDIO" : `LEVEL ${state.level}: HIGH-PRESSURE STUDIO`;
    ctx.fillStyle = "#1e1a17";
    ctx.font = "bold 11px Georgia, serif";
    ctx.fillText(title, 54, 44);

    ctx.font = "10px Georgia, serif";
    ctx.fillStyle = "#5c3d24";
    ctx.fillText("• Move: WASD/Arrows | Dash: Shift (uses battery)", 54, 62);
    ctx.fillStyle = state.spectroscope.alignmentScore === 100 ? "#2b6e58" : "#5c3d24";
    ctx.fillText(`• Align light bands (${state.spectroscope.alignmentScore}% resonance)`, 54, 78);
    ctx.fillStyle = allUnlocked ? "#2b6e58" : "#5c3d24";
    ctx.fillText(`${allUnlocked ? "✓" : "•"} Unlock elemental locks (${unlockedCount}/${totalLocks}) & avoid spills`, 54, 94);

    if (allUnlocked) {
      ctx.fillStyle = "rgba(43, 110, 88, 0.92)";
      ctx.beginPath();
      ctx.roundRect(state.width * 0.5 - 155, 26, 310, 30, 6);
      ctx.fill();

      ctx.fillStyle = "#faf3e3";
      ctx.font = "bold 11px Georgia, serif";
      ctx.textAlign = "center";
      ctx.fillText("LEVEL 1 COMPLETE — ALL ELEMENTS UNLOCKED!", state.width * 0.5, 45);
    }

    ctx.restore();
  }

  function render() {
    ctx.clearRect(0, 0, state.width, state.height);
    drawBackground();
    drawGameObjects();
    drawSpectroscopeEquipment();
    drawPlayer();
    drawTutorialOverlay();
  }

  function gameLoop(timestamp) {
    const dt = state.lastTime ? Math.min((timestamp - state.lastTime) / 1000, 0.1) : 0;
    state.lastTime = timestamp;

    update(dt);
    render();
    requestAnimationFrame(gameLoop);
  }

  function updateBatteryHUD() {
    [0, 1].forEach((i) => {
      const fill = document.getElementById(`batteryFill${i + 1}`);
      const pct = document.getElementById(`batteryPct${i + 1}`);
      if (!fill || !pct) return;
      const val = Math.round(state.batteries[i]);
      fill.style.width = `${val}%`;
      fill.classList.toggle("low", val <= 25);
      pct.textContent = `${val}%`;
    });
  }

  function bindUI() {
    const swatches = document.querySelectorAll(".ink-swatch");
    const spectrumValue = document.getElementById("spectrumValue");
    const resonanceValue = document.getElementById("resonanceValue");
    const calibrateBtn = document.getElementById("calibrateBtn");
    const resetBtn = document.getElementById("resetBtn");

    const setKey = (code, pressed) => {
      if (code === "ArrowUp" || code === "KeyW") state.keys.up = pressed;
      if (code === "ArrowDown" || code === "KeyS") state.keys.down = pressed;
      if (code === "ArrowLeft" || code === "KeyA") state.keys.left = pressed;
      if (code === "ArrowRight" || code === "KeyD") state.keys.right = pressed;
      if (code === "ShiftLeft" || code === "ShiftRight") {
        state.keys.dash = pressed;
        if (pressed) triggerDash();
      }
    };

    function triggerDash() {
      const p = state.player;
      const totalEnergy = state.batteries[0] + state.batteries[1];
      if (p.dashTimer > 0 || p.dashCooldown > 0 || totalEnergy < p.dashCost) {
        return;
      }
      let cost = p.dashCost;
      if (state.batteries[1] > 0) {
        const used = Math.min(state.batteries[1], cost);
        state.batteries[1] -= used;
        cost -= used;
      }
      if (cost > 0) {
        state.batteries[0] = Math.max(0, state.batteries[0] - cost);
      }
      p.dashTimer = p.dashDuration;
      p.dashCooldown = p.dashCooldownDuration;
      playTone(320, 0.12, "sine", 0.08, 640);
      updateBatteryHUD();
    }

    window.addEventListener("keydown", (e) => {
      if (e.code === "KeyR") {
        resetGame();
        return;
      }
      setKey(e.code, true);
    });
    window.addEventListener("keyup", (e) => setKey(e.code, false));

    const selectInk = (inkKey) => {
      state.activeInk = inkKey;
      swatches.forEach((b) => b.classList.toggle("active", b.dataset.element === inkKey));
      spectrumValue.textContent = INK_PALETTE[inkKey].name;
    };

    const getCanvasCoords = (e) => {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };

    canvas.addEventListener("pointerdown", (e) => {
      const { x, y } = getCanvasCoords(e);
      const hit = hitTestSpectroscope(x, y);
      if (hit === "prism" || hit === "spread") {
        state.spectroscope.isDragging = true;
        state.spectroscope.dragMode = hit;
        canvas.style.cursor = "grabbing";
      } else if (hit) {
        selectInk(hit);
        state.calibrationPulse = 0.6;
      }
    });

    canvas.addEventListener("pointermove", (e) => {
      const { x, y } = getCanvasCoords(e);
      if (state.spectroscope.isDragging) {
        const totalEnergy = state.batteries[0] + state.batteries[1];
        if (totalEnergy <= 0.5) return;

        const cx = state.width * 0.5;
        const cy = state.height * 0.46;
        if (state.spectroscope.dragMode === "prism") {
          state.spectroscope.prismAngle = Math.atan2(y - cy, x - cx);
        } else if (state.spectroscope.dragMode === "spread") {
          const dist = Math.hypot(x - cx, y - cy);
          state.spectroscope.beamSpread = Math.max(0.08, Math.min(0.45, dist / 240));
        }

        // Adjusting spectroscope consumes a small amount of battery energy
        const adjustCost = 0.25;
        if (state.batteries[1] > 0) {
          state.batteries[1] = Math.max(0, state.batteries[1] - adjustCost);
        } else {
          state.batteries[0] = Math.max(0, state.batteries[0] - adjustCost);
        }
        updateBatteryHUD();
        resonanceValue.textContent = `${computeAlignment()}%`;
        return;
      }

      const hit = hitTestSpectroscope(x, y);
      state.spectroscope.hovered = hit;
      canvas.style.cursor = hit === "prism" || hit === "spread" ? "grab" : hit ? "pointer" : "default";
    });

    window.addEventListener("pointerup", () => {
      if (state.spectroscope.isDragging) {
        state.spectroscope.isDragging = false;
        state.spectroscope.dragMode = null;
        const hit = state.spectroscope.hovered;
        canvas.style.cursor = hit === "prism" || hit === "spread" ? "grab" : "default";
      }
    });

    swatches.forEach((btn) => {
      btn.addEventListener("click", () => selectInk(btn.dataset.element));
    });

    calibrateBtn.addEventListener("click", () => {
      state.calibrationPulse = 1;
      resonanceValue.textContent = `${Math.floor(82 + Math.random() * 17)}%`;
    });

    function resetGame() {
      state.activeInk = "sumi";
      state.calibrationPulse = 0;
      state.levelComplete = false;
      state.gameState = "playing";
      state.batteries = [100, 100];
      state.player.x = state.width * 0.24;
      state.player.y = state.height * 0.55;
      state.spectroscope.prismAngle = -0.25;
      state.spectroscope.beamSpread = 0.3;
      const victoryOverlay = document.getElementById("victoryOverlay");
      const gameOverOverlay = document.getElementById("gameOverOverlay");
      if (victoryOverlay) victoryOverlay.hidden = true;
      if (gameOverOverlay) gameOverOverlay.hidden = true;
      swatches.forEach((b) => b.classList.toggle("active", b.dataset.element === "sumi"));
      spectrumValue.textContent = INK_PALETTE.sumi.name;
      updateBatteryHUD();
      resonanceValue.textContent = `${computeAlignment()}%`;
    }

    resetBtn.addEventListener("click", resetGame);

    const restartGameBtn = document.getElementById("restartGameBtn");
    if (restartGameBtn) {
      restartGameBtn.addEventListener("click", resetGame);
    }

    const nextLevelBtn = document.getElementById("nextLevelBtn");
    if (nextLevelBtn) {
      nextLevelBtn.addEventListener("click", () => {
        if (state.level === 1) {
          state.level = 2;
          state.locks.ochre = { unlocked: false, requiredBands: [0, 1, 2, 3], reqLabel: "ALL 4" };
          state.locks.sumi = { unlocked: false, requiredBands: [1, 2], reqLabel: "BANDS 2+3" };
        }
        state.levelComplete = false;
        state.gameState = "playing";
        const levelEl = document.getElementById("levelValue");
        if (levelEl) levelEl.textContent = String(state.level);
        state.spectroscope.targetBaseAngle = -0.45;
        state.spectroscope.targetSpread = 0.29;
        state.spectroscope.prismAngle = 0.35;
        state.spectroscope.beamSpread = 0.16;
        const overlay = document.getElementById("victoryOverlay");
        if (overlay) overlay.hidden = true;
        resonanceValue.textContent = `${computeAlignment()}%`;
      });
    }
  }

  function init() {
    state.grainPattern = createParchmentGrain();
    resizeCanvas();
    initMotes();
    bindUI();
    document.getElementById("resonanceValue").textContent = `${computeAlignment()}%`;
    window.addEventListener("resize", resizeCanvas);
    requestAnimationFrame(gameLoop);
  }

  init();
})();
