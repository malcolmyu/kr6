import animationFrames from '../../public/data/enemy-melee-frames.json' with {type:'json'}
import rules from '../../public/data/stage-mechanics.json' with {type:'json'}
import {EnemyPath} from './EnemyPath.ts'
import type {GameSession,EnemyInstance,EnemyTemplate} from './GameSession'
import type {StageMechanics} from './StageMechanics'
interface TimedAttack {cooldown:number;animation:string;sound:string;cast_time:number;range?:number;max_target_hp?:number;min_targets?:number;entity?:string;count_group_max?:number}
interface SupportState {ready:number;cast?:number;applied?:boolean;end?:number}
/** Crowcaller summon and orc shaman healing, using native template timings. */
export class EnemySupport {
 private states=new WeakMap<EnemyInstance,SupportState>()
 private healing:{source:EnemyInstance;end:number;next:number}[]=[]
 private buffs=new Map<EnemyInstance,{end:number;next:number}>()
 private session:GameSession
 private stage:StageMechanics
 private random:()=>number
 constructor(session:GameSession,stage:StageMechanics,random:()=>number){this.session=session;this.stage=stage;this.random=random}
 private maxHp(e:EnemyInstance){const hp=e.template.health.hp_max;return Array.isArray(hp)?hp[1]:hp}
 advanceEnemy(e:EnemyInstance){
  if(e.name!=='enemy_crowcaller'&&e.name!=='enemy_orc_shaman')return false
  const a=(e.template as EnemyTemplate&{timed_attacks:{list:TimedAttack[]}}).timed_attacks.list[0],s=this.session,t=s.time
  let state=this.states.get(e);if(!state){state={ready:e.born+a.cooldown};this.states.set(e,state)}
  if(e.hp<=0||e.escapedAt!==undefined||e.template.unit.is_stunned){if(state.cast!==undefined){state.cast=undefined;e.skillLocked=false;e.visualOverride=undefined}return false}
  if(state.cast!==undefined){
   e.skillLocked=true
   if(!state.applied&&t-state.cast+1e-9>=a.cast_time){
    state.applied=true
    if(e.name==='enemy_crowcaller'&&!e.blocked&&e.path instanceof EnemyPath)s.summonEnemy(a.entity!,e.path,6)
    if(e.name==='enemy_orc_shaman'){this.healing.push({source:e,end:t+rules.aura_orc_shaman_heal.aura.duration,next:t});this.stage.add('aura_orc_shaman_heal',e.path.position,'in',false,1)}
   }
   if(t>=state.end!){state.cast=undefined;e.skillLocked=false;e.visualOverride=undefined;return false}return true
  }
  if(t<=state.ready||e.meleeAttack||e.rangedAttackActive||e.template.enemy.can_do_magic===false)return false
  const ready=e.name==='enemy_crowcaller'?e.path.remainingNodes>((e.template as EnemyTemplate&{spawn_crow_node_limit?:number}).spawn_crow_node_limit??60)&&s.enemies.filter(x=>x.name==='enemy_crow'&&x.hp>0).length<(a.count_group_max??10):s.enemies.filter(x=>x!==e&&x.hp>0&&x.hp<this.maxHp(x)*(a.max_target_hp??.7)&&!(x.template.vis.flags&128)&&(x.path.position.x-e.path.position.x)**2+(x.path.position.y-e.path.position.y)**2/.49<=(a.range??100)**2).length>=(a.min_targets??2)
  if(!ready)return false
  state.cast=t;state.applied=false;state.end=t+(((animationFrames as Record<string,Record<string,number>>)[e.template.render.sprites[0].prefix]?.[a.animation]??30)/30);state.ready=t+a.cooldown;e.skillLocked=true;e.visualOverride={name:a.animation,at:t,loop:false};s.onSound(a.sound);return true
 }
 advance(){
  const t=this.session.time,a=rules.aura_orc_shaman_heal.aura,h=rules.mod_orc_shaman_heal.hps
  for(let i=this.healing.length-1;i>=0;i--){const cast=this.healing[i];if(t>cast.end||cast.source.hp<=0){this.healing.splice(i,1);continue}if(t<cast.next)continue;cast.next=t+a.cycle_time
   for(const e of this.session.enemies){if(e===cast.source||e.hp<=0||e.escapedAt!==undefined||e.template.vis.flags&a.vis_bans||e.template.vis.bans&a.vis_flags)continue;const p=e.path.position,q=cast.source.path.position;if((p.x-q.x)**2+(p.y-q.y)**2/.49>a.radius**2)continue;const old=this.buffs.get(e);this.buffs.set(e,{end:t+.5,next:old?.next??t+.2})}
  }
  for(const [e,b]of this.buffs){if(t>b.end||e.hp<=0){this.buffs.delete(e);continue}if(t+1e-9<b.next)continue;b.next=t+h.heal_every;e.hp=Math.min(this.maxHp(e),e.hp+(h.heal_per_second_min[1]+Math.floor(this.random()*(h.heal_per_second_max[1]-h.heal_per_second_min[1]+1)))*h.heal_every)}
 }
}
