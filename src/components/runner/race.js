export const clamp = (n, min, max) => Math.max(min, Math.min(max, n))
export const approach = 1.05
export const clash = 0.85
const defaultNames = { hero: 'Fire Fox', boss: 'Red Dragon' }

// Only translate the original sample names, never user-written captions.
export function restoreProject(saved) {
  if (!saved) return createProject()
  return {
    ...saved,
    hero: saved.hero === 'Cáo lửa' ? defaultNames.hero : saved.hero,
    boss: saved.boss === 'Rồng đỏ' ? defaultNames.boss : saved.boss,
    showScore: saved.showScore ?? true,
  }
}

export function newRow(items, index) {
  const [a,b] = items
  return { lanes: index % 2 ? [b.id, a.id] : [a.id, b.id], pick: index % 2 }
}

export function createProject() {
  const items = [
    { id: 'star', name: 'Sao sức mạnh', points: 1, color: '#27cf81' },
    { id: 'trap', name: 'Khiên nguyền', points: -1, color: '#fa5269' },
  ]
  const rows = Array.from({ length: 5 }, (_, i) => newRow(items, i))
  return {
    ...defaultNames, heroSize: 100, bossSize: 100,
    items, files: {}, threshold: 4, interval: 1, hold: 2, mode: 'script',
    win: 'YOU WIN!', lose: 'YOU LOSE!', studioBg: false, showScore: true,
    rounds: [
      { result: 'score', rows: rows.map((row, i) => ({ ...row, pick: [0, 1, 1, 0, 0][i] ?? 0 })) },
      { result: 'score', rows },
    ],
  }
}

export function removeItem(project, id) {
  if (project.items.length <= 2) return project
  const items = project.items.filter(item => item.id !== id)
  const rounds = project.rounds.map(round => ({
    ...round,
    rows: round.rows.map(row => ({
      ...row,
      lanes: row.lanes.map((item, i) => item === id
        ? items.find(other => other.id !== row.lanes[1-i]).id : item),
    })),
  }))
  const files = { ...project.files }
  delete files[id]
  return { ...project, items, files, rounds }
}

export function resultFor(project, round, picks) {
  const score = picks.reduce((sum, id) => sum + project.items.find(item => item.id === id).points, 0)
  const won = round.result === 'score' ? score >= project.threshold : round.result === 'win'
  return { score, won, level: clamp(score, 0, 5) }
}

// Resolve random choices once per run. A paused or re-rendered frame must never reroll.
export function planRace(project, start, all, random = Math.random) {
  return project.rounds.slice(start, all ? undefined : start + 1).map(round => ({
    ...round,
    rows: round.rows.map(row => project.mode === 'random'
      ? { ...row, pick: random() < .5 ? 0 : 1 } : row),
  }))
}

export function initialFrame() {
  return { index: 0, time: 0, x: 0, picks: [], phase: 'run' }
}

export function stepRace(project, plan, frame, delta, manualLane) {
  const round = plan[frame.index]
  const time = frame.time + delta
  const elapsed = time - round.rows.length * project.interval
  const sinceResult = elapsed - approach - clash
  if (sinceResult >= project.hold && frame.index + 1 < plan.length) {
    return { ...initialFrame(), index: frame.index + 1 }
  }
  const phase = sinceResult >= 0 ? 'result' : elapsed >= approach ? 'fight' : elapsed >= 0 ? 'approach' : 'run'
  const lane = row => project.mode === 'manual' ? manualLane : row.pick
  const picks = frame.picks.slice()
  // Consume each crossed row exactly once, including a skipped frame.
  while (picks.length < round.rows.length && time >= (picks.length+1)*project.interval) {
    const row = round.rows[picks.length]
    picks.push(row.lanes[lane(row)])
  }
  const rawRow = Math.floor(frame.time / project.interval)
  const frac = frame.time / project.interval - rawRow
  const targetRow = rawRow > 0 && frac < 0.5 ? rawRow - 1 : rawRow
  const current = Math.min(round.rows.length - 1, Math.max(0, targetRow))
  const target = frame.phase === 'run' ? lane(round.rows[current]) * 2 - 1 : 0
  const x = frame.x + clamp(target - frame.x, -delta*8, delta*8)
  return { time, x, index: frame.index, picks, phase, done: sinceResult >= project.hold }
}
