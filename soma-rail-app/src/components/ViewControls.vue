<template>
  <div class="view-controls" :class="{ 'fade-out': shouldFade, touch }">
    <div v-if="touch" class="row">
      <span class="label">Channel</span>
      <span class="value">{{ channelName }}</span>
      <button type="button" @click="$emit('channels')">Change</button>
    </div>
    <div class="row">
      <span class="label">Scenery</span>
      <span class="value">{{ sceneryText }}</span>
      <button type="button" :disabled="!view" @click="$emit('next-biome')">Next</button>
    </div>
    <div class="row">
      <span class="label">Dreamlike</span>
      <span class="value">{{ dreamText }}</span>
      <button type="button" class="switch" :class="{ on: dreamWanted }" :disabled="!view" :aria-pressed="dreamWanted" @click="$emit('toggle-dreamlike')">
        {{ dreamWanted ? 'On' : 'Off' }}
      </button>
    </div>
    <div v-if="touch && wakeSupported" class="row">
      <span class="label">Keep screen on</span>
      <span class="value">{{ wakeNote }}</span>
      <button type="button" class="switch" :class="{ on: keepAwake }" :aria-pressed="keepAwake" @click="$emit('update:keep-awake', !keepAwake)">
        {{ keepAwake ? 'On' : 'Off' }}
      </button>
    </div>
    <div v-if="!touch" class="row">
      <span class="label">Distraction slows train</span>
      <span class="value"></span>
      <button type="button" class="switch" :class="{ on: distractionSlows }" :aria-pressed="distractionSlows" @click="$emit('update:distraction-slows', !distractionSlows)">
        {{ distractionSlows ? 'On' : 'Off' }}
      </button>
    </div>
    <div class="row">
      <span class="label">Max frame rate</span>
      <span class="group">
        <button v-for="n in [30, 60, 120]" :key="n" type="button" :class="{ on: fps === n }" :aria-pressed="fps === n" @click="$emit('update:fps', n)">{{ n }}</button>
      </span>
    </div>
    <div v-if="!(view && view.budgetFixed)" class="row">
      <span class="label">Splats</span>
      <span class="value">{{ view && view.budgetQueued ? 'Queued' : '' }}</span>
      <span class="group tight">
        <button v-for="n in [300000, 600000, 900000]" :key="n" type="button" :class="{ on: budget === n }" :aria-pressed="budget === n" :disabled="!view" @click="$emit('update:budget', n)">{{ n / 1000 }}k</button>
      </span>
    </div>
    <div class="row">
      <span class="label">About</span>
      <span class="value"></span>
      <button type="button" @click="$emit('credits')">Credits</button>
    </div>
  </div>
</template>

<script setup>
// Controls for the train window, shown with the rest of the overlay while the mouse is moving.
import { computed, ref, onMounted, onUnmounted } from 'vue';
import { CONFIG } from '../config';

const props = defineProps({
  // { biome, level, inTunnel, next: { biome, level } | null } from the train window, or null before it starts
  view: { type: Object, default: null },
  distractionSlows: { type: Boolean, default: true },
  fps: { type: Number, default: 60 },
  budget: { type: Number, default: 600000 },      // splats in all; a change arrives through a tunnel
  // a touch screen: no distraction mechanic to switch, and a switch to keep the screen awake where the browser can
  touch: { type: Boolean, default: false },
  keepAwake: { type: Boolean, default: false },
  wakeSupported: { type: Boolean, default: false },
  wakeNote: { type: String, default: '' },
  channelName: { type: String, default: '' },     // touch: the channels live in a dialog, opened from a row here
  lastMouseMoveTime: { type: Number, default: Date.now() },
});
defineEmits(['next-biome', 'toggle-dreamlike', 'update:distraction-slows', 'update:fps', 'update:budget', 'update:keep-awake', 'channels', 'credits']);

const NAMES = {
  downs: 'Farmland', pinewood: 'Pine forest', saltflat: 'Salt flat', nightcity: 'City at night',
  karst: 'Karst', dunes: 'Desert', himalaya: 'Himalaya', motorway: 'Night motorway', winter: 'Winter',
  fuji: 'Japan', tropics: 'Tropics', alps: 'Alps', monsoon: 'Monsoon', tuscany: 'Tuscany', autumn: 'Autumn lake',
  atlantic: 'Atlantic coast', estuary: 'Estuary', bayou: 'Bayou', placeholder: 'Test ground',
  savannah: 'Savannah', port: 'Port', fjord: 'Fjord',
};
const nameOf = (b) => NAMES[b] || b || '';

// The current scenery's name. From the moment a change of scenery is asked for until the train is
// out of the tunnel that brings it: an arrow and the name of what is coming (pressing Next again
// changes it, for as long as that is still possible); then that name alone.
const sceneryText = computed(() => {
  const v = props.view;
  if (!v) return '';
  if (v.heading) return `→ ${nameOf(v.heading)}`;
  return nameOf(v.biome);
});
// what the listener has asked for: the pending level if a change is on its way
const dreamWanted = computed(() => { const v = props.view; return !!v && (v.next ? v.next.level : v.level) === 1; });
const dreamText = computed(() => { const v = props.view; return v && v.next && v.next.level !== v.level ? 'Queued' : ''; });

const currentTime = ref(Date.now());
let intervalId = null;
onMounted(() => { intervalId = setInterval(() => { if (document.hidden) return; currentTime.value = Date.now(); }, 100); });
onUnmounted(() => { if (intervalId) clearInterval(intervalId); });
const shouldFade = computed(() => currentTime.value - props.lastMouseMoveTime > CONFIG.UI_FADE_DELAY);
</script>

<style scoped>
.view-controls {
  position: fixed;
  top: 20px;
  right: 30px;
  background: rgba(0, 0, 0, 0.85);
  backdrop-filter: blur(10px);
  border-radius: 12px;
  padding: 14px 16px;
  color: #fff;
  min-width: 300px;
  max-width: 400px;
  z-index: 100;
  transition: opacity 0.5s ease;
  opacity: 1;
  font-size: 14px;
}
.view-controls.fade-out { opacity: 0; pointer-events: none; }
.row { display: flex; align-items: center; gap: 10px; min-height: 34px; }
.row + .row { border-top: 1px solid rgba(255, 255, 255, 0.1); }
.label { flex: 0 0 auto; color: rgba(255, 255, 255, 0.85); }
.value { flex: 1 1 auto; text-align: right; color: rgba(255, 255, 255, 0.55); font-size: 13px; min-width: 0; overflow-wrap: anywhere; }
.group { flex: 1 1 auto; display: flex; justify-content: flex-end; gap: 4px; }
.group.tight { flex: 0 0 auto; }
button {
  flex: 0 0 auto;
  background: rgba(255, 255, 255, 0.1);
  border: 1px solid rgba(255, 255, 255, 0.35);
  color: #fff;
  border-radius: 6px;
  padding: 4px 10px;
  min-width: 46px;
  font: inherit;
  font-size: 13px;
  cursor: pointer;
  transition: background 0.2s ease, border-color 0.2s ease;
}
button:hover:not(:disabled) { background: rgba(255, 255, 255, 0.2); border-color: rgba(255, 255, 255, 0.7); }
button:focus-visible { outline: 2px solid #66d9ef; outline-offset: 2px; }
button:disabled { opacity: 0.4; cursor: default; }
button.on { background: rgba(102, 217, 239, 0.28); border-color: #66d9ef; }
@media (max-width: 720px) {
  .view-controls { top: auto; bottom: 20px; left: 20px; right: 20px; max-width: none; min-width: 0; }
}
/* touch: targets a finger can hit */
.view-controls.touch { padding: 8px 14px; }
.view-controls.touch .row { min-height: 44px; }
.view-controls.touch button { min-width: 56px; min-height: 34px; padding: 6px 12px; font-size: 14px; }
/* on its side a phone has little height: closer rows, so the sheet still fits above the Hide bar */
@media (orientation: landscape) and (max-height: 480px) {
  .view-controls.touch { padding: 4px 14px; }
  .view-controls.touch .row { min-height: 38px; }
  .view-controls.touch button { min-height: 30px; padding: 4px 12px; }
}
</style>
