import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as THREE from 'three'
import {GameSession} from '../src/game/GameSession.ts'
import {applyStageSetup} from '../src/game/StageSetup.ts'
import {EnvironmentRenderer} from '../src/game/EnvironmentRenderer.ts'
import {SpriteAtlas} from '../src/game/SpriteAtlas.ts'
const read=n=>JSON.parse(readFileSync(`public/data/${n}.json`))
const templates=read('entities'),common=read('towers-art')
for(let stage=4;stage<=6;stage++)for(const mode of ['campaign','iron']){
 const level=read(`level0${stage}`),program=read(`level0${stage}-${mode}`),art=read(`level0${stage}-art`)
 const textures=Object.fromEntries([...common.textures,...art.textures].map(n=>[n,new THREE.Texture()]))
 const atlas=new SpriteAtlas({...common.atlas,...art.atlas},textures)
 const s=new GameSession(level,program,templates,()=>.5,mode)
 applyStageSetup(s,stage,mode,true,true)
 const env=new EnvironmentRenderer(new THREE.Scene(),atlas,{...common.animations,...art.animations},{...common.exos,...art.exos},templates,level,mode,()=>.5,s.creatures,s.stageMechanics)
 s.callNextWave();s.advance(30);env.advance(s.time)
 assert(s.enemies.length>0);assert(s.heroes.team.length>=2)
 for(const e of s.enemies)assert(Number.isFinite(e.hp)&&Number.isFinite(e.path.position.x))
 env.dispose();atlas.dispose()
 console.log(`Stage ${stage} ${mode}: native scene and running session passed`)
}

// Drain spawned waves through the real damage/death pipeline to test event gates;
// this is a flow regression, not a balance or natural-play victory claim.
for(let stage=4;stage<=6;stage++)for(const mode of ['campaign','iron']){
 const s=new GameSession(read(`level0${stage}`),read(`level0${stage}-${mode}`),templates,()=>.5,mode)
 applyStageSetup(s,stage,mode,true,true);s.lives=10000
 const art=read(`level0${stage}-art`),atlas=new SpriteAtlas({...common.atlas,...art.atlas},Object.fromEntries([...common.textures,...art.textures].map(n=>[n,new THREE.Texture()])))
 const env=new EnvironmentRenderer(new THREE.Scene(),atlas,{...common.animations,...art.animations},{...common.exos,...art.exos},templates,s.levelData,mode,()=>.5,s.creatures,s.stageMechanics)
 for(let tick=0;tick<90000&&!s.outcome;tick++){
  if(s.waves.waitingForWave)s.callNextWave()
  for(const e of s.enemies)if(e.hp>0)s.combat.queueNativeDamage(e,{value:1e8,damage_type:1})
  s.advance(1/30)
  if(tick%30===0)env.advance(s.time)
 }
 env.dispose();atlas.dispose()
 assert.equal(s.outcome?.kind,'victory',`Stage ${stage} ${mode} must finish, wave ${s.waves.wave}`)
 console.log(`Stage ${stage} ${mode}: all ${s.waves.totalWaves} waves, native event gates and victory passed`)
}
