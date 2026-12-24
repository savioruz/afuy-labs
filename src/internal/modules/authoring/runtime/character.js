// Studio-owned character renderer. Every expression uses the same silhouette and palette.
export async function loadCharacter(character) {
  if (!character) return null;
  if (character.render_type === 'code') {
    if (character.component_key !== 'bang-jo') throw new Error(`Unknown character component: ${character.component_key}`);
    return { draw: drawBangJo };
  }
  if (character.render_type === 'rig') return loadRig(character.rig);
  const sprites = new Map();
  await Promise.all(
    Object.entries(character.expressions).map(async ([expression, file]) => {
      const image = new Image();
      image.src = `./${file}`;
      await image.decode();
      sprites.set(expression, image);
    })
  );
  return {
    draw(g, expression, x, y, w, h) {
      const image = sprites.get(expression);
      if (!image) throw new Error(`Missing character expression: ${expression}`);
      const scale = Math.min(w / image.naturalWidth, h / image.naturalHeight);
      const width = image.naturalWidth * scale;
      const height = image.naturalHeight * scale;
      g.drawImage(image, x + (w - width) / 2, y + h - height, width, height);
    }
  };
}

// Coordinates are in the unposed rig canvas; each child joint follows its parent.
const RIG_CHILDREN = {
  torso: ['upperLegLeft', 'upperLegRight', 'head', 'upperArmLeft', 'upperArmRight'],
  upperArmLeft: ['lowerArmLeft'],
  upperArmRight: ['lowerArmRight'],
  upperLegLeft: ['lowerLegLeft'],
  upperLegRight: ['lowerLegRight']
};
const RIG_POSES = {
  standing: {},
  sitting: { upperLegLeft: -1.05, lowerLegLeft: 1.1, upperLegRight: -1.05, lowerLegRight: 1.1, upperArmLeft: -0.15, upperArmRight: -0.15 },
  riding: {
    torso: 0.15,
    head: -0.15,
    upperArmLeft: -0.85,
    lowerArmLeft: 0.35,
    upperArmRight: -0.85,
    lowerArmRight: 0.35,
    upperLegLeft: -0.9,
    lowerLegLeft: 1.25,
    upperLegRight: -0.9,
    lowerLegRight: 1.25
  }
};

const RIG_MOTION = {
  idle(t) {
    const breath = Math.sin(t * 1.7);
    return {
      offsetY: breath * 0.004,
      rotations: {
        torso: breath * 0.012,
        head: -breath * 0.012,
        upperArmLeft: breath * 0.02,
        upperArmRight: -breath * 0.02,
        lowerArmLeft: breath * 0.025,
        lowerArmRight: -breath * 0.025
      }
    };
  },
  talking(t) {
    const nod = Math.sin(t * 7.5);
    const gesture = Math.sin(t * 5.2);
    return {
      offsetY: Math.abs(nod) * 0.004,
      rotations: {
        head: nod * 0.11,
        torso: nod * 0.02,
        upperArmLeft: gesture * 0.06,
        lowerArmLeft: Math.sin(t * 5.2 + 0.6) * 0.08,
        upperArmRight: -0.22 - gesture * 0.16,
        lowerArmRight: -0.18 - Math.sin(t * 5.2 + 0.6) * 0.2
      }
    };
  },
  explaining(t) {
    const beat = Math.sin(t * 3);
    const follow = Math.sin(t * 3 + 0.5);
    return {
      offsetY: Math.abs(beat) * 0.004,
      rotations: {
        torso: beat * 0.03,
        head: Math.sin(t * 3 + 0.8) * 0.06,
        upperArmLeft: 0.16 + beat * 0.38,
        lowerArmLeft: 0.12 + follow * 0.34,
        upperArmRight: -0.16 + beat * 0.38,
        lowerArmRight: -0.12 + follow * 0.34
      }
    };
  },
  confused(t) {
    return {
      offsetY: Math.sin(t * 1.6) * 0.003,
      rotations: {
        torso: 0.05,
        head: 0.22 + Math.sin(t * 1.4) * 0.04 + Math.sin(t * 2.1) * 0.04,
        upperArmLeft: Math.sin(t * 1.5) * 0.06,
        upperArmRight: -0.9 + Math.sin(t * 1.8) * 0.04,
        lowerArmRight: -1.55 + Math.sin(t * 2.2) * 0.08
      }
    };
  },
  smug(t) {
    return {
      offsetY: Math.sin(t * 1.2) * 0.004,
      rotations: {
        torso: 0.05 + Math.sin(t * 0.9) * 0.035,
        head: -0.04 + Math.sin(t * 1.6) * 0.12,
        upperArmLeft: 0.08,
        lowerArmLeft: 0.16,
        upperArmRight: -0.08,
        lowerArmRight: -0.16
      }
    };
  },
  shocked(t) {
    const flail = Math.sin(t * 11);
    const follow = Math.sin(t * 11 + 1.2);
    return {
      offsetY: -(0.006 + Math.abs(Math.sin(t * 3.2)) * 0.014),
      rotations: {
        torso: -0.07 + Math.sin(t * 8) * 0.025,
        head: -0.12 + Math.sin(t * 9) * 0.05,
        upperArmLeft: 1.35 + flail * 0.22,
        lowerArmLeft: 0.3 + follow * 0.32,
        upperArmRight: -1.35 - flail * 0.22,
        lowerArmRight: -0.3 - follow * 0.32
      }
    };
  }
};

async function loadRig(rig) {
  const parts = new Map();
  await Promise.all(
    Object.entries(rig.parts).map(async ([name, part]) => {
      const image = new Image();
      image.src = `./${part.image}`;
      await image.decode();
      parts.set(name, { ...part, image });
    })
  );
  return {
    draw(g, expression, x, y, w, h, t, pose) {
      const time = Number.isFinite(t) ? t : 0;
      const rotations = RIG_POSES[pose] ?? RIG_POSES.standing;
      const motion = (RIG_MOTION[expression] ?? RIG_MOTION.idle)(time);
      const sway = Math.sin(time * 1.5) * 0.018;
      const drawPart = (name, parentX, parentY) => {
        const part = parts.get(name);
        if (!part) return;
        const jointX = (part.x + part.width * part.pivotX) * w;
        const jointY = (part.y + part.height * part.pivotY) * h;
        const idleSway = name === 'torso' ? sway : name === 'head' ? -sway * 0.7 : 0;
        g.save();
        g.translate(jointX - parentX, jointY - parentY);
        g.rotate((rotations[name] ?? 0) + (motion.rotations[name] ?? 0) + idleSway);
        g.drawImage(part.image, -part.width * part.pivotX * w, -part.height * part.pivotY * h, part.width * w, part.height * h);
        for (const child of RIG_CHILDREN[name] ?? []) drawPart(child, jointX, jointY);
        g.restore();
      };
      g.save();
      g.translate(x, y + motion.offsetY * h);
      drawPart('torso', 0, 0);
      g.restore();
    }
  };
}

function drawBangJo(g, expression, x, y, w, h, t) {
  g.save();
  g.translate(x + w / 2, y + h);
  g.scale(w / 300, h / 420);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = '#29252b';
  g.lineWidth = 7;
  // Jacket and shirt stay fixed across poses.
  g.fillStyle = '#285a8e';
  g.beginPath();
  g.moveTo(-54, -166);
  g.quadraticCurveTo(-120, -160, -132, -92);
  g.lineTo(-145, 0);
  g.lineTo(145, 0);
  g.lineTo(132, -92);
  g.quadraticCurveTo(120, -160, 54, -166);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#f4e7cb';
  g.beginPath();
  g.moveTo(-47, -165);
  g.lineTo(0, -20);
  g.lineTo(47, -165);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = '#bd8059';
  g.fillRect(-29, -205, 58, 55);
  g.strokeRect(-29, -205, 58, 55);
  g.beginPath();
  g.ellipse(0, -270, 94, 108, 0, 0, Math.PI * 2);
  g.fill();
  g.stroke();
  g.fillStyle = '#29252b';
  g.beginPath();
  g.moveTo(-91, -281);
  g.quadraticCurveTo(-109, -384, -15, -386);
  g.quadraticCurveTo(91, -391, 92, -288);
  g.quadraticCurveTo(55, -311, 39, -337);
  g.quadraticCurveTo(-4, -307, -86, -312);
  g.closePath();
  g.fill();
  const wide = expression === 'shocked';
  g.fillStyle = '#fffaf0';
  for (const eye of [-36, 36]) {
    g.beginPath();
    g.ellipse(eye, -278, wide ? 18 : 14, wide ? 22 : 16, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#29252b';
    g.beginPath();
    g.ellipse(eye + 2, -277, 6, 9, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fffaf0';
  }
  g.strokeStyle = '#29252b';
  g.beginPath();
  g.moveTo(-53, expression === 'confused' ? -313 : -306);
  g.lineTo(-20, -310);
  g.moveTo(20, expression === 'smug' ? -316 : -310);
  g.lineTo(53, -306);
  g.stroke();
  g.beginPath();
  if (wide || expression === 'talking') {
    const opening = wide ? 20 : 7 + 7 * Math.abs(Math.sin(t * 8));
    g.ellipse(0, -224, wide ? 17 : 22, opening, 0, 0, Math.PI * 2);
    g.fillStyle = '#572d2c';
    g.fill();
  } else {
    g.moveTo(-25, -226);
    g.quadraticCurveTo(0, expression === 'confused' ? -217 : -208, 27, -228);
    g.stroke();
  }
  if (expression === 'explaining') {
    g.strokeStyle = '#285a8e';
    g.lineWidth = 28;
    g.beginPath();
    g.moveTo(-94, -102);
    g.lineTo(-130, -175);
    g.stroke();
    g.fillStyle = '#bd8059';
    g.strokeStyle = '#29252b';
    g.lineWidth = 6;
    g.beginPath();
    g.ellipse(-132, -185, 18, 25, -0.35, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }
  g.restore();
}
