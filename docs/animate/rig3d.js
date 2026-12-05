// VideoGen Pro Motion Layer
// Small reusable AnimationMixer clip rig for the procedural 3D characters.
// This provides a first skeletal-animation foundation without external services or runtime downloads.
import * as THREE from '../lib/three.module.min.js';

const TAU = Math.PI * 2;
const wave = (...values) => values;

function makeClip(name, duration, tracks) {
  const keyTracks = tracks.map(([path, values]) =>
    new THREE.NumberKeyframeTrack(path, [0, duration * 0.25, duration * 0.5, duration * 0.75, duration], values)
  );
  return new THREE.AnimationClip(name, duration, keyTracks);
}

export function createMotionRig(character) {
  const {root, spine, head, armR, armL} = character;
  spine.name = 'rig_spine';
  head.name = 'rig_head';
  armR.top.name = 'rig_arm_upper_r';
  armL.top.name = 'rig_arm_upper_l';
  armR.mid.name = 'rig_arm_lower_r';
  armL.mid.name = 'rig_arm_lower_l';
  armR.end.name = 'rig_hand_r';
  armL.end.name = 'rig_hand_l';

  const mixer = new THREE.AnimationMixer(root);
  const clips = {
    idle: makeClip('pro_idle', 2.4, [
      ['rig_spine.rotation[z]', wave(0, 0.012, 0, -0.012, 0)],
      ['rig_head.rotation[z]', wave(0.01, 0, -0.01, 0, 0.01)],
      ['rig_hand_r.rotation[z]', wave(-0.015, 0.015, -0.015, 0.015, -0.015)],
      ['rig_hand_l.rotation[z]', wave(0.015, -0.015, 0.015, -0.015, 0.015)]
    ]),
    walk: makeClip('pro_walk_secondary', 1, [
      ['rig_spine.rotation[z]', wave(-0.025, 0.018, 0.025, -0.018, -0.025)],
      ['rig_head.rotation[z]', wave(0.025, -0.018, -0.025, 0.018, 0.025)],
      ['rig_hand_r.rotation[z]', wave(-0.08, 0.04, 0.08, -0.04, -0.08)],
      ['rig_hand_l.rotation[z]', wave(0.08, -0.04, -0.08, 0.04, 0.08)]
    ]),
    run: makeClip('pro_run_secondary', 0.62, [
      ['rig_spine.rotation[z]', wave(-0.045, 0.03, 0.045, -0.03, -0.045)],
      ['rig_head.rotation[z]', wave(0.035, -0.025, -0.035, 0.025, 0.035)],
      ['rig_hand_r.rotation[z]', wave(-0.14, 0.07, 0.14, -0.07, -0.14)],
      ['rig_hand_l.rotation[z]', wave(0.14, -0.07, -0.14, 0.07, 0.14)]
    ]),
    dance: makeClip('pro_dance', 1.6, [
      ['rig_spine.rotation[z]', wave(-0.12, 0.08, 0.12, -0.08, -0.12)],
      ['rig_head.rotation[z]', wave(0.08, -0.05, -0.08, 0.05, 0.08)],
      ['rig_hand_r.rotation[z]', wave(-0.3, 0.22, -0.25, 0.2, -0.3)],
      ['rig_hand_l.rotation[z]', wave(0.25, -0.2, 0.3, -0.22, 0.25)]
    ]),
    wave: makeClip('pro_wave', 1.2, [
      ['rig_hand_r.rotation[z]', wave(-0.08, 0.42, -0.32, 0.42, -0.08)],
      ['rig_hand_r.rotation[x]', wave(0, -0.18, 0.16, -0.18, 0)]
    ]),
    talk: makeClip('pro_talk', 0.9, [
      ['rig_spine.rotation[z]', wave(0, 0.018, 0, -0.018, 0)],
      ['rig_head.rotation[z]', wave(0, -0.035, 0.025, -0.02, 0)],
      ['rig_hand_r.rotation[z]', wave(0, -0.12, 0.08, -0.1, 0)]
    ]),
    jump: makeClip('pro_jump_secondary', 0.8, [
      ['rig_spine.rotation[z]', wave(0, -0.035, 0, 0.025, 0)],
      ['rig_head.rotation[z]', wave(0, 0.025, 0, -0.02, 0)]
    ]),
    namaste: makeClip('pro_namaste', 1.4, [
      ['rig_arm_upper_r.rotation[z]', wave(-0.12, -0.58, -0.58, -0.58, -0.12)],
      ['rig_arm_upper_l.rotation[z]', wave(0.12, 0.58, 0.58, 0.58, 0.12)],
      ['rig_arm_lower_r.rotation[x]', wave(0, -0.42, -0.42, -0.42, 0)],
      ['rig_arm_lower_l.rotation[x]', wave(0, -0.42, -0.42, -0.42, 0)],
      ['rig_head.rotation[z]', wave(0, -0.08, -0.12, -0.08, 0)]
    ]),
    clap: makeClip('pro_clap', 0.72, [
      ['rig_arm_upper_r.rotation[z]', wave(-0.12, -0.52, -0.38, -0.52, -0.12)],
      ['rig_arm_upper_l.rotation[z]', wave(0.12, 0.52, 0.38, 0.52, 0.12)],
      ['rig_arm_lower_r.rotation[x]', wave(0, -0.78, -0.62, -0.78, 0)],
      ['rig_arm_lower_l.rotation[x]', wave(0, -0.78, -0.62, -0.78, 0)]
    ]),
    victory: makeClip('pro_victory', 1.5, [
      ['rig_arm_upper_r.rotation[z]', wave(-0.12, -1.05, -1.05, -1.05, -0.12)],
      ['rig_arm_upper_l.rotation[z]', wave(0.12, 1.05, 1.05, 1.05, 0.12)],
      ['rig_arm_upper_r.rotation[x]', wave(0, -0.35, -0.35, -0.35, 0)],
      ['rig_arm_upper_l.rotation[x]', wave(0, -0.35, -0.35, -0.35, 0)]
    ]),
    point: makeClip('pro_point', 1.2, [
      ['rig_arm_upper_r.rotation[z]', wave(-0.12, -0.72, -0.72, -0.72, -0.12)],
      ['rig_arm_lower_r.rotation[x]', wave(0, -0.18, -0.18, -0.18, 0)],
      ['rig_hand_r.rotation[z]', wave(0, -0.22, -0.22, -0.22, 0)]
    ]),
    bow: makeClip('pro_bow', 1.35, [
      ['rig_spine.rotation[x]', wave(0, 0.22, 0.22, 0.1, 0)],
      ['rig_head.rotation[x]', wave(0, 0.16, 0.16, 0.08, 0)],
      ['rig_arm_upper_r.rotation[z]', wave(-0.12, -0.22, -0.22, -0.22, -0.12)],
      ['rig_arm_upper_l.rotation[z]', wave(0.12, 0.22, 0.22, 0.22, 0.12)]
    ]),
    salute: makeClip('pro_salute', 1.1, [
      ['rig_arm_upper_r.rotation[z]', wave(-0.12, -0.82, -0.82, -0.82, -0.12)],
      ['rig_arm_upper_r.rotation[x]', wave(0, -0.45, -0.45, -0.45, 0)],
      ['rig_arm_lower_r.rotation[x]', wave(0, -1.05, -1.05, -1.05, 0)],
      ['rig_head.rotation[z]', wave(0, -0.035, 0, -0.02, 0)]
    ]),
    think: makeClip('pro_think', 2.0, [
      ['rig_arm_upper_r.rotation[z]', wave(-0.12, -0.68, -0.68, -0.68, -0.12)],
      ['rig_arm_upper_r.rotation[x]', wave(0, -0.18, -0.18, -0.18, 0)],
      ['rig_arm_lower_r.rotation[x]', wave(0, -1.28, -1.28, -1.28, 0)],
      ['rig_hand_r.rotation[z]', wave(0, -0.22, -0.22, -0.22, 0)],
      ['rig_head.rotation[z]', wave(0, 0.13, 0.13, 0.1, 0)]
    ]),
    shrug: makeClip('pro_shrug', 1.25, [
      ['rig_arm_upper_r.rotation[z]', wave(-0.12, -0.55, -0.72, -0.55, -0.12)],
      ['rig_arm_upper_l.rotation[z]', wave(0.12, 0.55, 0.72, 0.55, 0.12)],
      ['rig_arm_lower_r.rotation[x]', wave(0, -0.72, -0.8, -0.72, 0)],
      ['rig_arm_lower_l.rotation[x]', wave(0, -0.72, -0.8, -0.72, 0)],
      ['rig_spine.rotation[z]', wave(0, 0.035, -0.035, 0.035, 0)]
    ]),
    'cross-arms': makeClip('pro_cross_arms', 1.6, [
      ['rig_arm_upper_r.rotation[z]', wave(-0.12, -0.32, -0.32, -0.32, -0.12)],
      ['rig_arm_upper_l.rotation[z]', wave(0.12, 0.32, 0.32, 0.32, 0.12)],
      ['rig_arm_upper_r.rotation[x]', wave(0, -0.62, -0.62, -0.62, 0)],
      ['rig_arm_upper_l.rotation[x]', wave(0, -0.62, -0.62, -0.62, 0)],
      ['rig_arm_lower_r.rotation[x]', wave(0, -1.0, -1.0, -1.0, 0)],
      ['rig_arm_lower_l.rotation[x]', wave(0, -1.0, -1.0, -1.0, 0)]
    ])
  };
  const actions = Object.fromEntries(Object.entries(clips).map(([name, clip]) => [name, mixer.clipAction(clip)]));
  let active = '';
  return {
    clips,
    mixer,
    apply(actionName, time) {
      const name = actionName === 'run' ? 'run'
        : actionName === 'walk' ? 'walk'
        : actionName === 'dance' ? 'dance'
        : actionName === 'wave' ? 'wave'
        : actionName === 'talk' || actionName === 'speak' ? 'talk'
        : actionName === 'jump' ? 'jump'
        : actionName === 'namaste' ? 'namaste'
        : actionName === 'clap' ? 'clap'
        : actionName === 'victory' ? 'victory'
        : actionName === 'point' ? 'point'
        : actionName === 'bow' ? 'bow'
        : actionName === 'salute' ? 'salute'
        : actionName === 'think' ? 'think'
        : actionName === 'shrug' ? 'shrug'
        : actionName === 'cross-arms' ? 'cross-arms' : 'idle';
      if (name !== active) {
        const previous = actions[active];
        const next = actions[name];
        next.reset().play();
        if (previous && previous.isRunning()) next.crossFadeFrom(previous, 0.18, false);
        active = name;
      }
      // Absolute timeline time keeps scrubbing deterministic on mobile and during export.
      mixer.setTime(Math.max(0, time));
    }
  };
}
