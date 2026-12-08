import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, type FrameInfo, type SharedValue } from 'react-native-reanimated';

import { CLIPS, compileClips, compileSet, FIDGETS, type ClipName } from './clips';
import { subscribeCharacter } from './controller';
import { IDLE, SECONDARY } from './idle';
import { breathDepth, breathPeriod, breathShape, drift, hash01, springStep, useFramesWhenVisible } from './living';
import { KAEL } from './kael.generated';
import { boneChains, FRAMING, type CharacterRig, type Framing } from './rig';

const RIGS: Record<string, CharacterRig> = { kael: KAEL };
const GLOW = require('../../assets/effects/glow.png');
/** The ASCEND accent (steel blue), used for the character's light. Matches colors.steel. */
const LIGHT = '#8FB0E8';

/** Slots whose attachment follows the face/hand state. Index = state value (see clips.ts EYES/MOUTH/HAND). */
const STATEFUL: Record<string, { key: 0 | 1 | 2; parts: (string | null)[] }> = {
  eye_r: { key: 0, parts: [null, 'eye_r_closed'] },
  eye_l: { key: 0, parts: [null, 'eye_l_closed'] },
  mouth: { key: 1, parts: [null, 'mouth_open', 'mouth_smile'] },
  hand_r: { key: 2, parts: ['hand_r', 'fist_r'] },
};

type Props = {
  character?: keyof typeof RIGS;
  /** Rendered height in points; width follows the framing. */
  height: number;
  framing?: Framing;
  /** Pause everything when false (the view also pauses when its screen is hidden or the app is backgrounded). */
  active?: boolean;
  /** Play this clip once shortly after mount (e.g. the level-up moment). */
  clip?: ClipName;
  /** Reactions sent with playCharacter(…, { channel }) play here. */
  channel?: string;
  /** Show the level-up light layer (aura, column, ring, motes). Off on calm surfaces. */
  effects?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
};

// ---- UI-thread math --------------------------------------------------------------------------

function ease(e: number, u: number) {
  'worklet';
  if (e === 1) return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
  if (e === 2) return 1 - Math.pow(1 - u, 3);
  if (e === 3) return u * u * u;
  if (e === 4) { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); }
  return u;
}

/** Value of a flat [t, v, ease, …] track at time t (holds the ends). */
function sample(k: number[], t: number) {
  'worklet';
  const n = k.length;
  if (n === 0) return 0;
  if (t <= k[0]) return k[1];
  for (let i = 3; i < n; i += 3) {
    if (t <= k[i]) {
      const t0 = k[i - 3], v0 = k[i - 2], d = k[i] - t0;
      return v0 + (k[i + 1] - v0) * ease(k[i + 2], d <= 0 ? 1 : (t - t0) / d);
    }
  }
  return k[n - 2];
}

/** 1 while the eyes are shut in a natural, irregular blink rhythm (sometimes a double blink). */
function blink(t: number) {
  'worklet';
  const cyc = 4.3;
  const n = Math.floor(t / cyc);
  const h = Math.abs(Math.sin(n * 12.9898 + 4.1) * 43758.5453) % 1;
  const at = 0.5 + h * (cyc - 1.1);
  const l = t - n * cyc;
  if (l > at && l < at + 0.11) return 1;
  if (h > 0.8 && l > at + 0.26 && l < at + 0.36) return 1;
  return 0;
}

/** A 4×4 matrix transform is `matrix` on iOS/Android but must be `matrix3d` on web (CSS `matrix()` takes 6 values). */
const MATRIX = Platform.OS === 'web' ? 'matrix3d' : 'matrix';

// Pose layout: 5 channels per bone, then [eyes, mouth, hand, aura, column, ring, motes, motesT]
const NCH = 5;

export const CharacterView = memo(function CharacterView({ character = 'kael', height, framing = 'thigh', active = true, clip, channel = 'home', effects = false, style, accessibilityLabel }: Props) {
  const rig = RIGS[character];
  const reduce = useReducedMotion();
  const [cx, cy, cw, ch] = FRAMING[framing];
  const k = height / ch;
  const [W, H] = rig.size;

  const model = useMemo(() => {
    const names = rig.bones.map((b) => b.name);
    const index = new Map(names.map((n, i) => [n, i]));
    // secondary bones: [bone index, f, z, hang, kick] and, for hang, the parent chain (excluding itself)
    const sec = SECONDARY.filter((x) => index.has(x.bone)).map((x) => {
      const bi = index.get(x.bone)!;
      const parents: number[] = [];
      let p = rig.bones[bi].parent;
      while (p) { const pi = index.get(p)!; parents.push(pi); p = rig.bones[pi].parent; }
      return { bi, f: x.f, z: x.z, hang: x.hang, kick: x.kick, parents };
    });
    return {
      names,
      compiled: compileClips(names),
      fidgets: compileSet(FIDGETS, names),
      idle: names.map((n) => IDLE[n] ?? []),
      sec,
      torso: index.get('torso') ?? 0,
      chains: boneChains(rig),
      pivots: rig.bones.map((b) => b.pivot),
    };
  }, [rig]);

  // ---- UI-thread state. Each mount starts at its own point in time, so no two views move in step.
  const [seed] = useState(() => [Math.random() * 600, Math.random() * 4]);
  const t0 = seed[0];
  const time = useSharedValue(t0);
  const breathPh = useSharedValue(0);
  /** [index, start time, fade-in seconds] of the playing reaction (index -1 = none). */
  const clipS = useSharedValue([-1, 0, 0.2]);
  /** The reaction that was interrupted, fading out: [index, start time, fade start]. */
  const prevS = useSharedValue([-1, 0, 0]);
  /** Idle fidget: [index, start, speed, next start time, last index, weight]. */
  const fidS = useSharedValue([-1, 0, 1, t0 + 3 + seed[1], -1, 1]);
  /** Springs: [position, velocity] per secondary bone, plus [last torso y, initialised]. */
  const springS = useSharedValue<number[]>(new Array(model.sec.length * 2 + 2).fill(0));
  const pose = useSharedValue<number[]>(new Array(model.names.length * NCH + 8).fill(0));
  /** Face/hand state, eyes·100 + mouth·10 + hand: written only when it changes, so the swap layers rarely update. */
  const face = useSharedValue(0);
  /** Level-up light [aura, column, ring, motes, clip time]: written only while it is (or just was) lit. */
  const fx = useSharedValue<number[]>([0, 0, 0, 0, 0]);
  const motion = useSharedValue(reduce ? 0 : 1);
  useEffect(() => { motion.set(reduce ? 0 : 1); }, [reduce, motion]);

  const step = useCallback((f: FrameInfo) => {
    'worklet';
    const dt = Math.min(f.timeSincePreviousFrame ?? 16, 50) / 1000;
    const t = time.get() + dt;
    time.set(t);
    breathPh.set(breathPh.get() + dt / breathPeriod(t));
    const m = motion.get();
    const c = model.compiled;
    const fz = model.fidgets;
    const nb = model.names.length;
    const out = new Array(nb * NCH + 8).fill(0);
    const idleRot = new Array(nb).fill(0);

    // -- reaction (and the one it interrupted, fading out over 0.35 s)
    const cs = clipS.get();
    let ci = cs[0];
    const ct = t - cs[1];
    if (ci >= 0 && ct > c.dur[ci] + 0.3) { ci = -1; clipS.set([-1, 0, 0.2]); }
    const w = ci >= 0 ? Math.min(1, ct / cs[2], Math.max(0, (c.dur[ci] + 0.15 - ct) / 0.15)) : 0;
    const ps = prevS.get();
    let pi = ps[0];
    const pt = t - ps[1];
    let wp = 0;
    if (pi >= 0) {
      const u = (t - ps[2]) / 0.35;
      if (u >= 1 || pt > c.dur[pi] + 0.15) { pi = -1; prevS.set([-1, 0, 0]); }
      else wp = Math.min(1, Math.max(0, (c.dur[pi] + 0.15 - pt) / 0.15)) * (1 - u * u * (3 - 2 * u));
    }
    const reacting = ci >= 0 || pi >= 0;

    // -- fidget: scheduled only when no reaction is playing; fades out if one starts
    const fs = fidS.get();
    let fi = fs[0];
    let fw = fs[5] + ((reacting ? 0 : 1) - fs[5]) * Math.min(1, dt * 5);
    let fct = (t - fs[1]) * fs[2];
    let next = fs[3], last = fs[4];
    if (fi >= 0 && fct > fz.dur[fi]) { last = fi; fi = -1; next = t + 5 + hash01(Math.floor(t * 7), 2.7) * 9; }
    if (fi < 0 && !reacting && m > 0 && t >= next && fz.names.length > 1) {
      let pick = Math.floor(hash01(Math.floor(t * 13), 8.1) * fz.names.length);
      if (pick === last) pick = (pick + 1) % fz.names.length;
      fi = pick;
      fs[1] = t;
      fs[2] = 0.88 + hash01(Math.floor(t * 5), 4.4) * 0.24; // each one a little faster or slower
      fct = 0;
      fw = 1;
    }
    fidS.set([fi, fi >= 0 ? fs[1] : 0, fs[2], next, last, fw]);

    // -- idle + reaction + fidget, per bone and channel
    const bt = breathShape(breathPh.get() % 1) * breathDepth(t);
    for (let b = 0; b < nb; b++) {
      const terms = model.idle[b];
      for (let j = 0; j < terms.length; j += 5) {
        const chn = terms[j], amp = terms[j + 1], kind = terms[j + 2];
        const v = m * amp * (kind === 0 ? bt : drift(t, terms[j + 3], terms[j + 4]));
        out[b * NCH + chn] += v;
        if (chn === 0) idleRot[b] += v;
      }
      for (let ch_ = 0; ch_ < NCH; ch_++) {
        let v = 0;
        if (ci >= 0) { const tr = c.tracks[ci][b][ch_]; if (tr.length) v += w * sample(tr, ct); }
        if (pi >= 0) { const tr = c.tracks[pi][b][ch_]; if (tr.length) v += wp * sample(tr, pt); }
        if (fi >= 0) { const tr = fz.tracks[fi][b][ch_]; if (tr.length) { const fv = fw * sample(tr, fct); v += fv; if (ch_ === 0) idleRot[b] += m * fv; } }
        out[b * NCH + ch_] += m * v;
      }
    }

    // -- secondary motion: springs give mass, lag and follow-through
    const sp = springS.get();
    const ns = model.sec.length;
    const ty = out[model.torso * NCH + 2];
    const vy = sp[ns * 2 + 1] ? (ty - sp[ns * 2]) / Math.max(dt, 0.001) : 0;
    for (let i = 0; i < ns; i++) {
      const s2 = model.sec[i];
      let lean = 0;
      for (let q = 0; q < s2.parents.length; q++) lean += idleRot[s2.parents[q]];
      const o = s2.bi * NCH;
      const target = out[o] + s2.hang * lean + s2.kick * vy * m;
      if (m === 0 || !sp[ns * 2 + 1]) { sp[i * 2] = target; sp[i * 2 + 1] = 0; out[o] = target; }
      else out[o] = springStep(sp, i * 2, target, s2.f, s2.z, dt);
    }
    sp[ns * 2] = ty; sp[ns * 2 + 1] = 1;
    springS.set(sp);

    // -- face and hand: the reaction's, else the fidget's, else open eyes with natural blinks
    const base = nb * NCH;
    let eyes = 0, mouth = 0, hand = 0;
    const faceSrc = ci >= 0 ? c.faces[ci] : fi >= 0 && fw > 0.5 ? fz.faces[fi] : null;
    const ft = ci >= 0 ? ct : fct;
    if (faceSrc) for (let i = 0; i < faceSrc.length; i += 4) if (ft >= faceSrc[i]) { eyes = faceSrc[i + 1]; mouth = faceSrc[i + 2]; hand = faceSrc[i + 3]; }
    if (ci >= 0 || pi >= 0) {
      for (let j = 0; j < 4; j++) {
        let v = 0;
        if (ci >= 0 && c.fx[ci][j].length) v += w * sample(c.fx[ci][j], ct);
        if (pi >= 0 && c.fx[pi][j].length) v += wp * sample(c.fx[pi][j], pt);
        out[base + 3 + j] = v;
      }
      out[base + 7] = ci >= 0 ? ct : pt;
    }
    if (eyes === 0 && m > 0) eyes = blink(t);
    out[base] = eyes; out[base + 1] = mouth; out[base + 2] = hand;
    pose.set(out);
    const fc = eyes * 100 + mouth * 10 + hand;
    if (fc !== face.get()) face.set(fc);
    const lit = out[base + 3] + out[base + 4] + out[base + 5] + out[base + 6];
    const was = fx.get();
    if (lit > 0 || was[0] + was[1] + was[2] + was[3] > 0) fx.set([out[base + 3], out[base + 4], out[base + 5], out[base + 6], out[base + 7]]);
  }, [model, time, breathPh, motion, clipS, prevS, fidS, springS, pose, face, fx]);

  // ---- run only when it can be seen. Reduce Motion: only while a reaction plays (face changes only).
  const playingUntil = useRef(0);
  const refresh = useFramesWhenVisible(step, active, () => !reduce || Date.now() < playingUntil.current);

  // ---- triggers
  const play = useCallback((name: ClipName) => {
    if (name === 'character_idle') { clipS.set([-1, 0, 0.2]); return; }
    const i = model.compiled.names.indexOf(name);
    if (i < 0) return;
    const dur = CLIPS[name as keyof typeof CLIPS].dur;
    const now = time.get();
    const cur = clipS.get();
    // interrupting a reaction: let the old one fade out under the new one instead of snapping
    if (cur[0] >= 0 && now - cur[1] < model.compiled.dur[cur[0]] + 0.15) prevS.set([cur[0], cur[1], now]);
    clipS.set([i, now, cur[0] >= 0 ? 0.3 : 0.2]);
    playingUntil.current = Date.now() + (dur + 0.4) * 1000;
    refresh();
    if (reduce) setTimeout(refresh, (dur + 0.5) * 1000);
  }, [model, reduce, refresh, clipS, prevS, time]);
  useEffect(() => subscribeCharacter(channel, play), [channel, play]);
  useEffect(() => {
    if (!clip) return;
    const t = setTimeout(() => play(clip), 180);
    return () => clearTimeout(t);
  }, [clip, play]);

  const slots = rig.slots.map((s, i) => ({ ...s, chain: model.chains[i] }));
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel ?? 'Your character'} pointerEvents="none"
      style={[{ width: cw * k, height, overflow: 'hidden' }, style]}>
      <View style={{ position: 'absolute', left: -cx * k, top: -cy * k, width: W * k, height: H * k }}>
        {effects && <Behind fx={fx} k={k} H={H} />}
        {slots.map((s) => (
          <SlotLayer key={s.name} rig={rig} slot={s} k={k} pose={pose} face={face} pivots={model.pivots} />
        ))}
        {effects && <Motes fx={fx} k={k} />}
      </View>
    </View>
  );
});

// ---- one slot: a full-canvas layer moved by its bone chain ------------------------------------

function SlotLayer({ rig, slot, k, pose, face, pivots }: { rig: CharacterRig; slot: { name: string; attachment: string | null; chain: number[] }; k: number; pose: SharedValue<number[]>; face: SharedValue<number>; pivots: [number, number][] }) {
  const [W, H] = rig.size;
  const chain = slot.chain;
  const ox = (W * k) / 2, oy = (H * k) / 2;
  const style = useAnimatedStyle(() => {
    const p = pose.value;
    // The bone chain composed into ONE 2D affine matrix (x' = a·x + c·y + e, y' = b·x + d·y + f),
    // in the same order as the transform list it replaces:
    //   T(-centre) · Π[ T(pivot + offset) · R · S · T(-pivot) ] · T(centre)
    // (RN transforms about the view centre; the outer pair cancels that). One matrix per part per frame
    // instead of ~30 transform steps: the same motion for far less UI-thread work on phones.
    let a = 1, b = 0, c = 0, d = 1, e = -ox, f = -oy;
    for (let i = 0; i < chain.length; i++) {
      const bi = chain[i];
      const px = pivots[bi][0] * k, py = pivots[bi][1] * k;
      const o = bi * 5;
      const r = (p[o] * Math.PI) / 180;
      const cs = Math.cos(r), sn = Math.sin(r);
      const sx = 1 + p[o + 3], sy = 1 + p[o + 4];
      // N = T(px + dx, py + dy) · R(r) · S(sx, sy) · T(-px, -py)
      const na = cs * sx, nb = sn * sx, nc = -sn * sy, nd = cs * sy;
      const ne = px + p[o + 1] * k - (na * px + nc * py);
      const nf = py + p[o + 2] * k - (nb * px + nd * py);
      const a2 = a * na + c * nb, b2 = b * na + d * nb, c2 = a * nc + c * nd, d2 = b * nc + d * nd;
      const e2 = a * ne + c * nf + e, f2 = b * ne + d * nf + f;
      a = a2; b = b2; c = c2; d = d2; e = e2; f = f2;
    }
    e += a * ox + c * oy; f += b * ox + d * oy;
    return { transform: [{ [MATRIX]: [a, b, 0, 0, c, d, 0, 0, 0, 0, 1, 0, e, f, 0, 1] }] as never };
  });
  const st = STATEFUL[slot.name];
  const parts = st ? st.parts : [slot.attachment];
  return (
    <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: W * k, height: H * k }, style]}>
      {parts.map((name, idx) => (name && rig.parts[name]
        ? (st ? <SwapAttachment key={name} rig={rig} name={name} k={k} face={face} stateKey={st.key} stateValue={idx} /> : <StaticAttachment key={name} rig={rig} name={name} k={k} />)
        : null))}
    </Animated.View>
  );
}

/** A part that is always shown: a plain view, nothing to update per frame. */
function StaticAttachment({ rig, name, k }: { rig: CharacterRig; name: string; k: number }) {
  const part = rig.parts[name];
  return (
    <View style={{ position: 'absolute', left: part.x * k, top: part.y * k, width: part.w * k, height: part.h * k }}>
      <Image source={part.src} style={{ width: '100%', height: '100%' }} contentFit="fill" />
    </View>
  );
}

/** A swappable part (eyes, mouth, hand): shown while `face` holds its state. `face` = eyes·100 + mouth·10 + hand. */
function SwapAttachment({ rig, name, k, face, stateKey, stateValue }: { rig: CharacterRig; name: string; k: number; face: SharedValue<number>; stateKey: number; stateValue: number }) {
  const part = rig.parts[name];
  const style = useAnimatedStyle(() => {
    const v = face.value;
    const s = stateKey === 0 ? Math.floor(v / 100) : stateKey === 1 ? Math.floor(v / 10) % 10 : v % 10;
    return { opacity: s === stateValue ? 1 : 0 };
  });
  return (
    <Animated.View style={[{ position: 'absolute', left: part.x * k, top: part.y * k, width: part.w * k, height: part.h * k }, style]}>
      <Image source={part.src} style={{ width: '100%', height: '100%' }} contentFit="fill" />
    </Animated.View>
  );
}

// ---- level-up light: aura + column + ring behind, motes in front ----------------------------

function Behind({ fx, k, H }: { fx: SharedValue<number[]>; k: number; H: number }) {
  const chest = { x: 490 * k, y: 470 * k };
  const auraSize = 1100 * k;
  const aura = useAnimatedStyle(() => ({ opacity: 0.55 * fx.value[0], transform: [{ scale: 0.85 + 0.15 * fx.value[0] }] }));
  const column = useAnimatedStyle(() => ({ opacity: 0.5 * fx.value[1], transform: [{ scaleX: 0.4 + 0.6 * fx.value[1] }] }));
  const ring = useAnimatedStyle(() => {
    const r = fx.value[2];
    return { opacity: r > 0 && r < 1 ? 0.7 * (1 - r) : 0, transform: [{ scale: 0.25 + 1.35 * r }] };
  });
  const ringSize = 900 * k;
  return (
    <>
      <Animated.View style={[{ position: 'absolute', left: chest.x - auraSize / 2, top: chest.y - auraSize / 2, width: auraSize, height: auraSize }, aura]}>
        <Image source={GLOW} style={{ width: '100%', height: '100%' }} tintColor={LIGHT} />
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', left: chest.x - 160 * k, top: 0, width: 320 * k, height: H * k }, column]}>
        <LinearGradient colors={['rgba(143,176,232,0)', 'rgba(143,176,232,0.55)', 'rgba(255,255,255,0.35)', 'rgba(143,176,232,0)']} locations={[0, 0.35, 0.6, 1]} style={{ flex: 1, borderRadius: 160 * k }} />
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', left: chest.x - ringSize / 2, top: chest.y + 120 * k - ringSize / 2, width: ringSize, height: ringSize, borderRadius: ringSize / 2, borderWidth: Math.max(1.5, 10 * k), borderColor: LIGHT }, ring]} />
    </>
  );
}

const MOTES = [
  { x: 300, y: 1180, s: 12, d: 0.0 }, { x: 690, y: 1100, s: 9, d: 0.35 }, { x: 400, y: 1300, s: 7, d: 0.7 },
  { x: 610, y: 1260, s: 11, d: 0.15 }, { x: 250, y: 900, s: 8, d: 0.55 }, { x: 740, y: 860, s: 10, d: 0.9 },
];

function Motes({ fx, k }: { fx: SharedValue<number[]>; k: number }) {
  return <>{MOTES.map((m, i) => <Mote key={i} m={m} k={k} fx={fx} />)}</>;
}

function Mote({ m, k, fx }: { m: (typeof MOTES)[number]; k: number; fx: SharedValue<number[]> }) {
  const style = useAnimatedStyle(() => {
    const on = fx.value[3];
    const ct = fx.value[4];
    const u = ((ct * 0.45 + m.d) % 1 + 1) % 1; // rise and fade, staggered
    return { opacity: on * Math.sin(Math.PI * u) * 0.9, transform: [{ translateY: -u * 520 * k }] };
  });
  return <Animated.View style={[{ position: 'absolute', left: m.x * k, top: m.y * k, width: m.s * k, height: m.s * k, borderRadius: m.s * k, backgroundColor: '#E8F0FF', shadowColor: LIGHT, shadowOpacity: 0.9, shadowRadius: 6 }, style]} />;
}
