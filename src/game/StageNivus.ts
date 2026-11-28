import rules from '../../public/data/stage-mechanics.json' with {type:'json'}
import {EnemyPath} from './EnemyPath.ts'
import type {GameSession,EnemyInstance} from './GameSession'
import type {StageMechanics} from './StageMechanics'
import type {Point} from './types'
const c=rules.controller_stage_06_nivus
/** Stage-six resident mage: the three click spells rotate between appearances. */
export class StageNivus {
 private session:GameSession
 private scene:StageMechanics
 private templates:Record<string,any>
 private random:()=>number
 private mode=0
 private mage=''
 private bubble=''
 private books:string[]=[]
 private ready=0
 private active=false
 private missileAt=0
 constructor(session:GameSession,scene:StageMechanics,templates:Record<string,unknown>,random:()=>number){this.session=session;this.scene=scene;this.templates=templates;this.random=random;this.appear()}
 private spell(){return [c.books,c.disintegrate,c.brooms][this.mode]}
 private pose(name:string,loop=false){const v=this.scene.visuals.get(this.mage);if(v)v.pose={name,at:this.session.time,loop}}
 private appear(){
  const spell=this.spell();this.active=false;this.mage=this.scene.add(c.nivus_t,spell.spawn_pos,'in',false);this.ready=this.session.time+20/30;this.missileAt=this.ready+c.magic_missiles.cooldown
  this.scene.after(20/30,()=>{this.pose('idle',true);this.bubble=this.scene.add(spell.bubble_t,{x:spell.spawn_pos.x+40,y:spell.spawn_pos.y+40})})
  if(this.mode===0){this.books=[];for(let i=0;i<3;i++)this.scene.after(20/30+i*c.books.delay_between_books,()=>{if(this.active)return;this.pose(c.books.animation_charge);this.scene.after(11/30,()=>{if(this.active)return;const o=c.books.offsets[i];this.books.push(this.scene.add(c.books.book_charge_t,{x:spell.spawn_pos.x+o.x,y:spell.spawn_pos.y+o.y}));this.scene.add(c.books.book_charge_fx_t,{x:spell.spawn_pos.x,y:spell.spawn_pos.y+50},undefined,false,.4)});this.scene.after(32/30,()=>{if(!this.active)this.pose('idle',true)})})}
 }
 private targets(visFlags:number,visBans:number){return this.session.enemies.filter(e=>e.hp>0&&e.escapedAt===undefined&&!(e.template.vis.flags&visBans)&&!(e.template.vis.bans&visFlags)&&this.session.combat.targetValid(e)).sort((a,b)=>a.path.remainingNodes-b.path.remainingNodes)}
 advance(){
  const s=this.session;if(this.active||s.time<this.ready||s.waves.wave===0)return
  if(s.time>this.missileAt){this.missileAt=s.time+c.magic_missiles.cooldown;const targets=this.targets(2,0).filter(e=>(e.path.position.x-512)**2+(e.path.position.y-350)**2/.49<c.magic_missiles.max_range**2);if(targets.length){this.pose(c.magic_missiles.animation_in);for(let i=0;i<3;i++)this.scene.after((19+i*7+2)/30,()=>{if(this.active)return;const target=targets[i%targets.length];if(target.hp<=0)return;this.pose(c.magic_missiles.animation_shoot);this.missile(target)});this.scene.after(52/30,()=>{if(!this.active)this.pose('idle',true)})}}
 }
 private missile(target:EnemyInstance){
  const p=this.scene.visuals.get(this.mage)?.pos;if(!p)return;const from={x:p.x-12,y:p.y+27},id=this.scene.add(c.magic_missiles.bullet,from),v=this.scene.visuals.get(id)!,b=this.templates[c.magic_missiles.bullet].bullet;let speed=b.min_speed
  const step=()=>{if(target.hp<=0||target.escapedAt!==undefined){this.scene.visuals.delete(id);return}const dx=target.path.position.x+target.template.unit.hit_offset.x-v.pos.x,dy=target.path.position.y+target.template.unit.hit_offset.y-v.pos.y,d=Math.hypot(dx,dy);speed=Math.min(b.max_speed,speed+30*Math.ceil(speed/30*b.acceleration_factor));if(d<=speed/30){this.scene.visuals.delete(id);this.scene.damage(target,b.damage_min+Math.floor(this.random()*(b.damage_max-b.damage_min+1)),b.damage_type);this.scene.add(b.hit_fx,v.pos,undefined,false,.4);return}v.pos.x+=dx/d*speed/30;v.pos.y+=dy/d*speed/30;v.rotation=Math.atan2(dy,dx);this.scene.after(1/30,step)};this.scene.after(1/30,step)
 }
 click(pos:Point){
  const s=this.session,mage=this.scene.visuals.get(this.mage);if(!mage||Math.abs(pos.x-mage.pos.x)>40||pos.y<mage.pos.y||pos.y>mage.pos.y+70)return false
  if(this.active||s.time<this.ready)return true
  const spell=this.spell(),targets=this.targets(spell.vis_flags,spell.vis_bans);if(!targets.length)return true
  this.active=true;this.scene.visuals.delete(this.bubble)
  if(this.mode===0){this.pose(c.books.animation_shoot);s.onSound(c.books.sound_cast);const target=targets[0],to=target.path.position
   for(const [i,id]of this.books.entries()){const book=this.scene.visuals.get(id);if(!book)continue;const from={...book.pos};this.scene.visuals.delete(id);this.scene.after(c.books.cast_time+i/10,()=>this.launchBook(from,to,i))}
   this.finish(62/30)
  }else if(this.mode===1){
   const target=targets.find(e=>e.hp>=c.disintegrate.min_hp&&e.hp<=c.disintegrate.max_hp)??[...targets].sort((a,b)=>b.hp-a.hp)[0]
   this.pose(c.disintegrate.animation_out);s.onSound(c.disintegrate.sound_teleport)
   this.scene.after(49/30,()=>{mage.pos={x:target.path.position.x-48,y:target.path.position.y};this.pose(c.disintegrate.animation_in);s.onSound(c.disintegrate.sound_teleport)})
   this.scene.after(77/30,()=>{this.pose(c.disintegrate.animation_cast);this.scene.after(c.disintegrate.cast_time,()=>{s.onSound(c.disintegrate.sound_cast);if(target.hp>0){this.scene.damage(target,1e20,4096);this.scene.add(c.disintegrate.vanish_fx_t,target.path.position,undefined,false,.6)}})})
   this.finish(5)
  }else{
   this.pose(c.brooms.animation)
   this.scene.after(c.brooms.cast_time,()=>{const first=targets.find(e=>e.path.remainingNodes>=c.brooms.min_nodes)??targets[0];const group=[first,...targets.filter(e=>e!==first&&Math.hypot(e.path.position.x-first.path.position.x,e.path.position.y-first.path.position.y)<150)].slice(0,3)
    for(const [i,e]of group.entries())this.scene.after(i*.2,()=>{if(e.hp<=0||!(e.path instanceof EnemyPath))return;this.scene.add(c.brooms.magic_fx_t,e.path.position,undefined,false,.6);s.transformEnemy(e,'enemy_nivus_broom')})
   });this.finish(52/30)
  }
  return true
 }
 private launchBook(from:Point,to:Point,index:number){
  const s=this.session,duration=40/30,id=this.scene.add(c.books.bullet_t,from),v=this.scene.visuals.get(id)!,start=s.time;const landing={x:to.x+(index-1)*12,y:to.y}
  const step=()=>{const u=Math.min(1,(s.time-start)/duration);v.pos={x:from.x+(landing.x-from.x)*u,y:from.y+(landing.y-from.y)*u+200*u*(1-u)};v.rotation=u*10;if(u<1){this.scene.after(1/30,step);return}this.scene.visuals.delete(id);this.scene.allies.spawnSummon('soldier_nivus_book',landing,16)};this.scene.after(1/30,step)
 }
 private finish(delay:number){this.scene.after(delay+.5,()=>{this.pose('out');this.scene.after(.6,()=>{this.scene.visuals.delete(this.mage);this.scene.after(c.delay_between_spells,()=>{this.mode=(this.mode+1)%3;this.appear()})})})}
}
