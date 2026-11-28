import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as THREE from 'three'
import {GameSession} from '../src/game/GameSession.ts'
import {applyStageSetup} from '../src/game/StageSetup.ts'
import {EnemyPath} from '../src/game/EnemyPath.ts'
import {EnvironmentRenderer} from '../src/game/EnvironmentRenderer.ts'
import {SpriteAtlas} from '../src/game/SpriteAtlas.ts'
import {parseProgress,recordVictory,recordIntroduction} from '../src/game/ProgressStore.ts'
import {SaveSlots} from '../src/game/SaveSlots.ts'
const read=n=>JSON.parse(readFileSync(`public/data/${n}.json`)),templates=read('entities'),common=read('towers-art')
function game(stage,mode='campaign'){
 const s=new GameSession(read(`level0${stage}`),read(`level0${stage}-${mode}`),templates,()=>.5,mode)
 applyStageSetup(s,stage,mode,true,true);s.lives=10000
 const a=read(`level0${stage}-art`),atlas=new SpriteAtlas({...common.atlas,...a.atlas},Object.fromEntries([...common.textures,...a.textures].map(n=>[n,new THREE.Texture()])))
 const env=new EnvironmentRenderer(new THREE.Scene(),atlas,{...common.animations,...a.animations},{...common.exos,...a.exos},templates,s.levelData,mode,()=>.5,s.creatures,s.stageMechanics)
 return {s,env,dispose:()=>{env.dispose();atlas.dispose()}}
}
function seed(s,name,near,pi=1){const path=new EnemyPath(s.levelData.paths.paths,s.levelData.navigation,pi,1);path.ni=40;const e=s.summonEnemy(name,path,0);e.template.motion.max_speed=0;s.advance(2/30);Object.assign(e.path.position,near);return e}
function advance(g,seconds){for(let i=0;i<Math.ceil(seconds*30);i++){g.s.advance(1/30);g.env.advance(g.s.time)}}
{
 const g=game(4),{s}=g,crane=s.towers.sites.find(x=>x.tower==='tower_stage_04_crane');assert(crane)
 const e=seed(s,'enemy_blackguard',{x:crane.pos.x+120,y:crane.pos.y-50});e.hp=500;e.template.health.hp_max=500
 const gold=s.gold;assert(s.stageMechanics.click(crane.pos));assert.equal(s.gold,gold-30);s.stageMechanics.click(crane.pos);assert.equal(s.gold,gold-30)
 advance(g,5);assert(e.hp<500,'crane projectile must deal real damage')
 s.stageMechanics.handle({name:'event',event_name:'wall_explosion'});assert.equal(s.levelData.paths.active[2],false)
 s.paused=true;const before=s.time;s.advance(60);assert.equal(s.time,before);assert.equal(s.levelData.paths.active[2],false);s.paused=false
 advance(g,10);assert.equal(s.levelData.paths.active[2],true)
 advance(g,2);assert.equal(s.cinematic,false)
 const blocked=s.towers.sites.find(x=>x.holder==='tower_holder_blocked_terrain_1_3');assert(blocked);s.gold=100;assert(s.stageMechanics.click(blocked.pos));assert.equal(s.gold,40);assert.equal(blocked.holder,'tower_holder_terrain_1_3')
 g.dispose();console.log('Stage 4: crane charge/shot/damage, pause-safe explosion, road opening and rubble clearing passed')
}
{
 const g=game(5),{s}=g,h=s.heroes.team.find(h=>h.name==='hero_stage_05_alleria');assert(h)
 const e=seed(s,'enemy_blackguard',{x:h.pos.x+100,y:h.pos.y});e.hp=500;e.template.health.hp_max=500
 advance(g,4);assert(e.hp<500,'Alleria arrows must hit');assert(s.barracks.soldiers.includes(h))
 s.waves.wave=1;Object.assign(e.path.position,{x:550,y:400});s.stageMechanics.click({x:598,y:410});advance(g,.8);assert(e.template.unit.is_stunned)
 advance(g,4.2);assert(!e.template.unit.is_stunned)
 s.stageMechanics.handle({name:'event',event_name:'fire'});assert.equal(s.levelData.paths.active[4],false);advance(g,6);assert.equal(s.levelData.paths.active[4],true);assert.equal(s.cinematic,false)
 g.dispose();console.log('Stage 5: original ally arrows, tree stun/release and fire road opening passed')
}
{
 const g=game(5,'iron'),{s}=g,site=s.towers.sites.find(x=>!x.tower);s.build(site.id,'ranger');advance(g,2);assert.equal(site.tower,'tower_ranger_lvl1')
 const e=seed(s,'enemy_blackguard',{x:site.pos.x+100,y:site.pos.y+30});e.hp=2000;e.template.health.hp_max=2000
 advance(g,4);assert(e.hp<2000,'forced iron ranger must deal damage');s.gold=10000;s.upgradeTower(site.id);advance(g,.2);s.upgradeTower(site.id);advance(g,2);assert.equal(site.tower,'tower_ranger_lvl3')
 g.dispose();console.log('Stage 5 iron: native ranger build, arrows and upgrades passed')
}
{
 const g=game(6),{s}=g,e=seed(s,'enemy_blackguard',{x:550,y:450});e.hp=600;e.template.health.hp_max=600
 advance(g,5);assert(s.stageMechanics.click({x:530,y:620}));advance(g,4);assert(s.barracks.soldiers.some(x=>x.name==='soldier_nivus_book'))
 advance(g,16);assert(s.stageMechanics.click({x:523,y:390}));advance(g,6);assert(e.hp<=0,'Nivus disintegration must kill')
 const second=seed(s,'enemy_blackguard',{x:550,y:450});second.hp=600;second.template.health.hp_max=600
 advance(g,16);assert(s.stageMechanics.click({x:470,y:530}));advance(g,3);assert(s.enemies.some(e=>e.name==='enemy_nivus_broom'))
 g.dispose();console.log('Stage 6: rotating Nivus books, disintegration and broom transformation passed')
}
{
 const g=game(4),{s}=g,crow=seed(s,'enemy_crowcaller',{x:500,y:400});advance(g,8);assert(s.enemies.some(e=>e.name==='enemy_crow'&&e.template.enemy.gold===0),'summoned crows must exist without gold rewards')
 const shaman=seed(s,'enemy_orc_shaman',{x:500,y:400}),a=seed(s,'enemy_blackguard',{x:510,y:400}),b=seed(s,'enemy_blackguard',{x:520,y:400});a.hp=b.hp=10;advance(g,10);assert(a.hp>10&&b.hp>10,'shaman must heal both wounded allies')
 g.dispose();console.log('New enemy abilities: crow summoning and shaman healing passed')
}
{
 const storage={data:new Map(),getItem(k){return this.data.get(k)??null},setItem(k,v){this.data.set(k,v)},removeItem(k){this.data.delete(k)}}
 const slots=new SaveSlots(storage);slots.select(1)
 let p={levels:{1:{campaign:3},2:{campaign:3},3:{campaign:3}}}
 for(let stage=4;stage<=6;stage++){p=recordVictory(p,stage,'campaign',{kind:'victory',stars:3,lives:20});p=recordVictory(p,stage,'iron',{kind:'victory',stars:1,lives:1})}
 p=recordIntroduction(p,'stage5');p={...p,lastPlayed:{stage:6,mode:'iron'},heroes:{hero_gerald:9000},powerXp:{reinforcements:16000}}
 slots.saveActive(p);const restored=new SaveSlots(storage).select(1).progress
 assert.deepEqual(restored.levels,p.levels);assert.deepEqual(restored.lastPlayed,p.lastPlayed);assert.equal(restored.heroes.hero_gerald,9000);assert(restored.onboarding.stage5);assert.equal(parseProgress(JSON.stringify({levels:{7:{campaign:3}},lastPlayed:{stage:7,mode:'campaign'}})).lastPlayed,undefined)
 console.log('All six campaign/iron results, XP, last played stage and stage-five introduction survive save/reload')
}
