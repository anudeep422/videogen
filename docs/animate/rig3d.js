// VideoGen Pro Motion Layer
// Small reusable AnimationMixer clip rig for the procedural 3D characters.
// This provides a first skeletal-animation foundation without external services or runtime downloads.
import * as THREE from '../lib/three.module.min.js';

const TAU = Math.PI * 2;
const wave = (a, b, c, d) => [a, b, c, d];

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
        : actionName === 'jump' ? 'jump' : 'idle';
      if (name !== active) {
        mixer.stopAllAction();
        actions[name].reset().play();
        active = name;
      }
      // Absolute timeline time keeps scrubbing deterministic on mobile and during export.
      mixer.setTime(Math.max(0, time));
    }
  };
}
