import {test} from 'node:test'
import assert from 'node:assert/strict'
import {routeRings} from './src/branchPath.js'

test('path starts at the root and stops each parent at the selected fork',()=>{
  const root={first:0,sides:4,count:10}
  const limb={first:60,sides:3,count:5,parent:root,fork:.36}
  const tip={first:105,sides:4,count:5,parent:limb,fork:.8}
  assert.deepEqual(routeRings(tip),[[0,4,3],[60,3,4],[105,4,5]])
})
test('a new selection leaves no sibling in the route',()=>{
  const root={first:0,sides:4,count:10}
  routeRings({first:44,sides:3,count:4,parent:root,fork:.5})
  assert.deepEqual(routeRings({first:59,sides:3,count:4,parent:root,fork:.9}),[[0,4,9],[59,3,4]])
})
