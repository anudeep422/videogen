// VideoGen local GLB character renderer. Uses the vendored Three.js r163 GLTFLoader.
import * as THREE from '../lib/three.module.min.js';
import {GLTFLoader} from './GLTFLoader.js';

const loader = new GLTFLoader();
const cache = new Map();

function decodeBase64(base64){
  const raw = atob(base64), bytes = new Uint8Array(raw.length);
  for(let i=0;i<raw.length;i++) bytes[i] = raw.charCodeAt(i);
  return bytes.buffer;
}

export function getRiggedModel(o, onReady){
  if(!o || !o.gltfData) return null;
  const key = o.id || (o.gltfData.length + ':' + o.gltfData.slice(0,48));
  if(cache.has(key)) return cache.get(key);
  const entry = {loading:true, model:null, mixer:null, actions:new Map(), active:null, error:null};
  cache.set(key, entry);
  try{
    loader.parse(decodeBase64(o.gltfData), '', gltf => {
      const root = gltf.scene || gltf.scenes?.[0];
      if(!root){ entry.error = new Error('The GLB file has no scene'); entry.loading = false; return; }
      root.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(root);
      const size = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      const height = Math.max(size.y, 0.001);
      const scale = 8.8 / height;
      root.scale.setScalar(scale);
      root.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
      root.traverse(node => {
        if(node.isMesh){
          node.castShadow = true;
          node.receiveShadow = true;
          if(node.material){ const mats = Array.isArray(node.material) ? node.material : [node.material]; mats.forEach(m => { if(m.map) m.map.colorSpace = THREE.SRGBColorSpace; }); }
        }
      });
      entry.root = root;
      entry.animations = gltf.animations || [];
      entry.mixer = new THREE.AnimationMixer(root);
      entry.loading = false;
      if(onReady) onReady();
    }, err => { entry.error = err || new Error('Unable to read GLB'); entry.loading = false; if(onReady) onReady(); });
  }catch(err){ entry.error = err; entry.loading = false; }
  return entry;
}

export function renderRiggedModel(entry, scene, renderer, camera, time, actionName){
  if(!entry || entry.loading || !entry.root) return false;
  const clips = entry.animations || [];
  const requested = String(actionName || '').toLowerCase();
  let clip = clips.find(c => requested && c.name.toLowerCase().includes(requested));
  if(!clip) clip = clips.find(c => /idle|stand|breath/i.test(c.name)) || clips[0];
  const clipKey = clip ? clip.uuid : 'static';
  if(clipKey !== entry.active){
    entry.mixer.stopAllAction();
    if(clip){ const action = entry.mixer.clipAction(clip); action.reset().play(); action.clampWhenFinished = false; action.setLoop(THREE.LoopRepeat, Infinity); }
    entry.active = clipKey;
  }
  if(clip) entry.mixer.setTime(Math.max(0, time));
  scene.add(entry.root);
  renderer.render(scene, camera);
  scene.remove(entry.root);
  return true;
}
