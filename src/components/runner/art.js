import hero from '../../assets/maze-rescue/baseCharImg.webp'
import lv1 from '../../assets/maze-rescue/lvCharSlots_lv1_woodenSword.webp'
import lv2 from '../../assets/maze-rescue/lvCharSlots_lv2_silverKnight.webp'
import lv3 from '../../assets/maze-rescue/lvCharSlots_lv3_goldenKnight.webp'
import lv4 from '../../assets/maze-rescue/lvCharSlots_lv4_iceKnight.webp'
import lv5 from '../../assets/maze-rescue/lvCharSlots_lv5_phoenixKnight.webp'
import boss from '../../assets/maze-rescue/bossImg_dragon.webp'
import star from '../../assets/maze-rescue/reward_levelUp.webp'
import trap from '../../assets/maze-rescue/trap_levelDown.webp'
import heart from '../../assets/maze-rescue/reward_healthUp.webp'

export const defaults = { hero, lv1, lv2, lv3, lv4, lv5, boss, star, trap }
export function resolveArt(files, items) {
  const art = { ...defaults }
  for (const item of items) art[item.id] ??= heart
  // A custom hero should never revert to the fox when a level has no image.
  if (files.hero) {
    for (let i = 1; i <= 5; i++) delete art['lv' + i]
  }
  Object.assign(art, files)
  let prev = art.hero
  for (let i = 1; i <= 5; i++) {
    prev = art['lv' + i] ?? prev
    art['lv' + i] = prev
  }
  return art
}
