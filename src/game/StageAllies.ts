import rules from '../../public/data/stage-mechanics.json' with {type:'json'}
import type {GameSession,EnemyInstance} from './GameSession'
import type {HeroUnit,HeroTemplate} from './HeroSystem'
import type {SoldierInstance,SoldierTemplate} from './BarracksCombat'
import type {Point} from './types'
import type {StageMechanics} from './StageMechanics'
interface Bullet {damage_min:number;damage_max:number;damage_type:number;flight_time?:number;g?:number;hit_distance?:number;hit_fx?:string;max_speed?:number}
export class StageAllies {
 private session:GameSession
 private scene:StageMechanics
 private templates:Record<string,any>
 private random:()=>number
 private blessings=new WeakMap<SoldierInstance,{active:boolean;speed:number;regen:number;hp:number;damage:[number,number][];visual?:string}>()
 private basic=0
 private multi=0
 private summon=0
 private busy=0
 private cat?:SoldierInstance
 private deadSince?:number
 constructor(session:GameSession,scene:StageMechanics,templates:Record<string,unknown>,random:()=>number){this.session=session;this.scene=scene;this.templates=templates;this.random=random}
 insertAlleria(){
  const s=this.session;if(s.heroes.team.some(h=>h.name==='hero_stage_05_alleria'))return
  const t=structuredClone(this.templates.hero_stage_05_alleria) as HeroTemplate
  const unit=s.barracks.insertHero('hero_stage_05_alleria',{x:620,y:270},s.time,t) as HeroUnit
  unit.level=1;unit.xp=0;unit.xpQueued=0;unit.portraitVisible=true;unit.nativeHeroLife=true
  s.heroes.team.push(unit)
 }
 spawnSummon(name:string,pos:Point,duration:number){
  const s=this.session,template=structuredClone(this.templates[name]) as SoldierTemplate
  const unit=s.barracks.insertHero(name,pos,s.time,template);unit.nativeHeroLife=true;unit.expiresAt=s.time+duration
  return unit
 }
 private bless(unit:SoldierInstance){
  let base=this.blessings.get(unit)
  if(!base){base={active:false,speed:unit.template.motion.max_speed,regen:unit.template.regen.health,hp:unit.template.health.hp_max,damage:unit.template.melee.attacks.map(a=>[a.damage_min,a.damage_max])};this.blessings.set(unit,base)}
  const active=unit.hp>0&&this.scene.treeBlessing(unit.pos),buff=rules.mod_stage_05_tree_buff
  if(base.active!==active){base.active=active
   if(unit.name==='hero_stage_05_alleria'){unit.template.motion.max_speed=base.speed*(active?buff.alleria_speed_buff:1);unit.template.regen.health=base.regen*(active?buff.alleria_regen_buff:1)}
   else{unit.template.health.hp_max=base.hp*(active?buff.cat_hp_buff:1);unit.hp=Math.min(unit.hp,unit.template.health.hp_max);unit.template.melee.attacks.forEach((a,i)=>{a.damage_min=base!.damage[i][0]*(active?buff.cat_dmg_buff:1);a.damage_max=base!.damage[i][1]*(active?buff.cat_dmg_buff:1)})}
   if(active)base.visual=this.scene.add('mod_stage_05_tree_buff',unit.pos,'loop')
   else if(base.visual){this.scene.visuals.delete(base.visual);base.visual=undefined}
  }
  if(base.visual){const v=this.scene.visuals.get(base.visual);if(v)v.pos={...unit.pos}}
 }
 private targets(pos:Point,min:number,max:number){return this.session.enemies.filter(e=>e.hp>0&&e.escapedAt===undefined&&this.session.combat.targetValid(e)&&(e.path.position.x-pos.x)**2+(e.path.position.y-pos.y)**2/.49<=max**2&&(e.path.position.x-pos.x)**2+(e.path.position.y-pos.y)**2/.49>min**2).sort((a,b)=>a.path.remainingNodes-b.path.remainingNodes)}
 projectile(name:string,from:Point,target:EnemyInstance){
  const s=this.session;const sound=this.templates[name].sound_events?.insert;if(sound)s.onSound(sound)
  const b=this.templates[name].bullet as Bullet,to=target.path.predict((b.flight_time??.6)*target.template.motion.max_speed),hit=target.template.unit.hit_offset
  to.x+=hit.x;to.y+=hit.y
  const id=this.scene.add(name,from),v=this.scene.visuals.get(id)!,start=s.time,duration=b.flight_time??Math.max(.15,Math.hypot(from.x-to.x,from.y-to.y)/(b.max_speed??300)),g=b.g??-900
  const step=()=>{const u=Math.min(1,(s.time-start)/duration);v.pos={x:from.x+(to.x-from.x)*u,y:from.y+(to.y-from.y)*u-.5*g*duration**2*u*(1-u)};v.rotation=Math.atan2((to.y-from.y)/duration-.5*g*duration+g*(s.time-start),(to.x-from.x)/duration);if(u<1){this.scene.after(1/30,step);return}this.scene.visuals.delete(id);if(target.hp>0&&target.escapedAt===undefined&&Math.hypot(target.path.position.x+hit.x-to.x,target.path.position.y+hit.y-to.y)<(b.hit_distance??30)){this.scene.damage(target,b.damage_min+Math.floor(this.random()*(b.damage_max-b.damage_min+1)),b.damage_type);if(b.hit_fx)this.scene.add(b.hit_fx,to,undefined,false,.5)}}
  this.scene.after(1/30,step)
 }
 advanceHero(h:HeroUnit,dt:number){
  const s=this.session,t=s.time
  this.bless(h)
  if(h.hp<=0){if(this.deadSince===undefined){this.deadSince=t;h.diedAt=t;h.visualOverride={name:'death',at:t,loop:false};h.scriptLocked=true;h.attack=undefined;h.target=undefined;this.busy=0;s.onSound('Stage05AlleriaSwiftwindDeath')}if(t-this.deadSince>=30){h.hp=h.template.health.hp_max;h.diedAt=undefined;h.deathHealthAt=undefined;h.scriptLocked=false;h.visualOverride={name:'in',at:t,loop:false};this.busy=t+43/30;this.deadSince=undefined;s.onSound('Stage05AlleriaSwiftwindTaunt')}return}
  if(s.cinematic||t<this.busy)return
  h.scriptLocked=false;if(h.visualOverride)h.visualOverride=undefined
  s.barracks.advanceSoldierMain(h,t,dt,s.towers.sites,s.enemies)
  if(h.attack||h.deploying||h.moving||h.template.unit?.is_stunned)return
  const attacks=this.templates.hero_stage_05_alleria.timed_attacks.list,multi=attacks[0],summon=attacks[1]
  const nearby=this.targets(h.pos,0,summon.range_check)
  if(t>this.summon+summon.cooldown&&nearby.length>=summon.min_targets&&!this.cat){
   this.summon=t;this.busy=t+40/30;h.scriptLocked=true;h.visualOverride={name:summon.animation,at:t,loop:false};s.onSound(summon.sound)
   this.scene.after(summon.cast_time,()=>{if(h.hp<=0)return;const template=structuredClone(this.templates.soldier_alleria_cat) as SoldierTemplate;const cat=s.barracks.insertHero('soldier_alleria_cat',{x:h.pos.x+10,y:h.pos.y-10},s.time,template);cat.nativeHeroLife=true;cat.expiresAt=s.time+15;this.cat=cat;cat.visualOverride={name:'raise',at:s.time,loop:false};this.scene.after(28/30,()=>{cat.visualOverride=undefined})});return
  }
  const targets=this.targets(h.pos,multi.min_range,multi.max_range)
  if(t>this.multi+multi.cooldown&&targets.length>=multi.min_targets){
   const shots=this.scene.treeBlessing(h.pos)?rules.mod_stage_05_tree_buff.alleria_multishots_buff:multi.shots
   this.multi=t;this.busy=t+(4+shots*7+12)/30;h.scriptLocked=true;h.visualOverride={name:'skill_1_in',at:t,loop:false};s.onSound(multi.sound)
   this.scene.after(4/30,()=>{if(h.hp>0)h.visualOverride={name:'skill_1_loop',at:s.time,loop:true}})
   for(let i=0;i<shots;i++)this.scene.after((4+i*7+4)/30,()=>{const target=this.targets(h.pos,multi.min_range,multi.max_range)[0];if(h.hp>0&&target)this.projectile(multi.bullet,{x:h.pos.x+8,y:h.pos.y+35},target)})
   this.scene.after((4+shots*7)/30,()=>{if(h.hp>0)h.visualOverride={name:'skill_1_out',at:s.time,loop:false}});return
  }
  const a=h.template.ranged!.attacks[0],target=this.targets(h.pos,a.min_range,a.max_range)[0]
  if(target&&t>this.basic+a.cooldown){this.basic=t;this.busy=t+20/30;h.scriptLocked=true;h.facingLeft=target.path.position.x<h.pos.x;h.visualOverride={name:'attack',at:t,loop:false};this.scene.after(a.shoot_time,()=>{if(h.hp>0)this.projectile(a.bullet,{x:h.pos.x+(h.facingLeft?-8:8),y:h.pos.y+35},target)})}
  s.barracks.finishHeroIdle(h,t,dt)
 }
 advanceSummon(unit:SoldierInstance,dt:number){
  const s=this.session;if(unit.name==='soldier_alleria_cat')this.bless(unit);if(unit.hp<=0||unit.expiresAt!==undefined&&s.time>=unit.expiresAt){s.entities?.remove(unit);if(this.cat===unit)this.cat=undefined;return}
  if(unit.visualOverride)return
  s.barracks.advanceSoldierMain(unit,s.time,dt,s.towers.sites,s.enemies);s.barracks.finishHeroIdle(unit,s.time,dt)
 }
}
