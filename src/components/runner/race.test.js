import assert from 'node:assert/strict'
import test from 'node:test'
import { createProject, initialFrame, planRace, removeItem, restoreProject, resultFor, stepRace } from './race.js'

test('new and saved samples use English names without resetting a hidden scoreboard', () => {
  const p = restoreProject()
  assert.deepEqual([p.hero,p.boss,p.win,p.lose], ['Fire Fox','Red Dragon','YOU WIN!','YOU LOSE!'])
  const old = {...p,hero:'Cáo lửa',boss:'Rồng đỏ',showScore:false}
  assert.deepEqual(restoreProject(old), {...p,showScore:false})
  const custom = {...old,hero:'Pip',boss:'Spike',win:'Victory!',lose:'Try again!'}
  assert.deepEqual(restoreProject(custom),custom)
})

test('sample scripts collect the displayed items, lose and then win', () => {
  const project = createProject()
  const plan = planRace(project, 0, true)
  let frame = initialFrame()
  const outcomes = new Map()
  const phases = new Set()
  for (let n = 0; n < 2000 && !frame.done; n++) {
    frame = stepRace(project, plan, frame, 1 / 60, 1)
    phases.add(frame.phase)
    if (frame.phase === 'result') {
      assert.equal(frame.picks.length, 5)
      outcomes.set(frame.index, resultFor(project, plan[frame.index], frame.picks))
    }
  }
  assert.equal(frame.done, true)
  assert.deepEqual([...phases], ['run', 'approach', 'fight', 'result'])
  assert.deepEqual([...outcomes.values()], [
    {score:1, level:1, won:false}, {score:5, level:5, won:true},
  ])
})

test('a single preview uses the selected round and manual input at each crossing', () => {
  const project = {...createProject(), mode:'manual'}
  const plan = planRace(project, 1, false)
  assert.equal(plan.length, 1)
  let frame = stepRace(project, plan, initialFrame(), .9, 0)
  assert.deepEqual(frame.picks, [])
  frame = stepRace(project, plan, frame, .11, 1)
  assert.deepEqual(frame.picks, ['trap'])
  frame = stepRace(project, plan, frame, 2, 0)
  assert.deepEqual(frame.picks, ['trap','trap','star'])
  frame = stepRace(project, plan, frame, 2, 1)
  assert.deepEqual(frame.picks, ['trap','trap','star','star','trap'])
})

test('custom points, ties, stage caps and forced outcomes', () => {
  const p = createProject()
  p.items[0].points = 4
  p.items[1].points = -5
  const round = p.rounds[0]
  assert.deepEqual(resultFor(p,round,['star']), {score:4, level:4, won:true})
  assert.deepEqual(resultFor(p,round,['star','trap']), {score:-1, level:0, won:false})
  assert.deepEqual(resultFor(p,{result:'lose'},['star','star']), {score:8, level:5, won:false})
  assert.equal(resultFor(p,{result:'win'},['trap']).won, true)
})

test('random lanes are resolved once without modifying the script', () => {
  const p = {...createProject(), mode:'random'}
  const plan = planRace(p,0,true,()=>.8)
  assert.ok(plan.every(round=>round.rows.every(row=>row.pick===1)))
  assert.deepEqual(p.rounds[0].rows.map(row=>row.pick), [0,1,1,0,0])
})

test('removing an item replaces references in every round and preserves other files', () => {
  const p = createProject()
  p.items.push({id:'bonus',points:3})
  p.files = {star:'a', trap:'b'}
  const next = removeItem(p,'star')
  assert.deepEqual(next.files, {trap:'b'})
  for (const round of next.rounds) {
    for (const row of round.rows) assert.deepEqual(row.lanes.slice().sort(), ['bonus','trap'])
  }
  assert.equal(removeItem(next,'trap'), next)
})
