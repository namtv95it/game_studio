import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../firebase';

const MAX_FIRESTORE_VALUE_LEN = 50000;

export const APP_STORAGE_KEYS = [
  'game_studio_stage_bg_color_v2',
  'game_studio_stage_bg_pattern_v2',
  'game_studio_stage_bg_opacity_v2',
  'game_studio_stage_bg_favorites_v1',
  'game_studio_stage_bg_type_v2',
  'game_studio_stage_bg_image_settings_v2',
  'game_studio_stage_bg_preset_v1',
  'game_studio_stage_bg_animated_effect_v1',
  'game_studio_stage_bg_animated_settings_v1',
  'game_studio_stage_bg_modal_tab_v1',
  'game_studio_stage_bg_preset_order_v1',
  'game_studio_progressive_fold_v3',
  'bomb_reveal_settings_v1',
  'game_studio_dual_bar_reveal_v2',
  'fire_burn_settings_v1',
  'flashlight_game_settings',
  'flashlight_beam_presets',
  'folded_paper_settings_v2',
  'lucky_wheel_settings_v2',
  'missing_piece_settings_v1',
  'multi_flashlight_game_settings_v2',
  'multi_shadow_game_settings_v1',
  'paper_pivot_settings_v1',
  'frosted_glass_meta_v2',
  'shadow_quiz_settings_v1',
  'shadow_game_settings_v3',
  'string_half_match_meta_v2',
];

let pendingUpdates = {};
let flushTimer = null;
let syncInitialized = false;
let lastSyncedUid = null;

function isSyncableValue(val) {
  if (typeof val !== 'string' || !val) return false;
  if (val.length > MAX_FIRESTORE_VALUE_LEN) return false;
  if (val.startsWith('data:image/')) return false;
  return true;
}

function flushPendingToFirestore() {
  flushTimer = null;
  if (!isFirebaseConfigured || !db || !auth?.currentUser) {
    pendingUpdates = {};
    return;
  }
  const updates = pendingUpdates;
  pendingUpdates = {};
  if (!Object.keys(updates).length) return;
  setDoc(
    doc(db, 'users', auth.currentUser.uid),
    { appStorage: updates },
    { merge: true }
  ).catch(() => {});
}

function scheduleFirestoreSync(key, value) {
  if (!isFirebaseConfigured || !db || !auth?.currentUser) return;
  if (!isSyncableValue(value)) return;
  pendingUpdates[key] = value;
  if (flushTimer) clearTimeout(flushTimer);
  flushTimer = setTimeout(flushPendingToFirestore, 600);
}

/**
 * Initializes one-time auth listener that syncs userStorage with Firestore on login:
 * - If Firestore already has a key, prioritizes Firestore and writes to localStorage.
 * - If Firestore does not have a key yet, uploads localStorage value (if any) to Firestore.
 */
export function initUserStorageSync() {
  if (syncInitialized || !isFirebaseConfigured || !auth || !db) return;
  syncInitialized = true;

  onAuthStateChanged(auth, async (user) => {
    if (!user) {
      lastSyncedUid = null;
      return;
    }
    if (lastSyncedUid === user.uid) return;
    lastSyncedUid = user.uid;

    try {
      const userRef = doc(db, 'users', user.uid);
      const snap = await getDoc(userRef);
      const cloudStorage = (snap.exists() ? snap.data()?.appStorage : null) || {};

      const updatedFromCloud = [];
      const toUpload = {};

      for (const [key, val] of Object.entries(cloudStorage)) {
        if (typeof val === 'string') {
          try {
            localStorage.setItem(key, val);
            updatedFromCloud.push(key);
          } catch {
            // Ignore localStorage quota errors
          }
        }
      }

      for (const key of APP_STORAGE_KEYS) {
        if (Object.prototype.hasOwnProperty.call(cloudStorage, key)) continue;
        try {
          const localVal = localStorage.getItem(key);
          if (isSyncableValue(localVal)) {
            toUpload[key] = localVal;
          }
        } catch {
          // Ignore localStorage read errors
        }
      }

      if (Object.keys(toUpload).length > 0) {
        await setDoc(userRef, { appStorage: toUpload }, { merge: true }).catch(() => {});
      }

      if (updatedFromCloud.length > 0 && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('user-storage-synced', { detail: { keys: updatedFromCloud } }));
      }
    } catch {
      // Fallback to localStorage silently
    }
  });
}

initUserStorageSync();

export function getUserStorageItem(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function setUserStorageItem(key, value) {
  const str = String(value);
  try {
    localStorage.setItem(key, str);
  } catch {
    // Ignore quota errors
  }
  scheduleFirestoreSync(key, str);
}

export function removeUserStorageItem(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore
  }
  if (isFirebaseConfigured && db && auth?.currentUser) {
    pendingUpdates[key] = null;
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = setTimeout(flushPendingToFirestore, 600);
  }
}
