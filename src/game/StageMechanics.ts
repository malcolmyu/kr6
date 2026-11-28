import {StageNivus} from './StageNivus.ts'
import {StageAllies} from './StageAllies.ts'
import {EnemySupport} from './EnemySupport.ts'
import config from '../../public/data/stage-mechanics.json' with {type:'json'}
import type {GameSession,EnemyInstance} from './GameSession'
import type {Point,GameMode} from './types'
import type {WaveCommand} from './WaveRunner'
export interface StagePose {name?:string;at:number;loop?:boolean;hidden?:boolean;z?:number;alpha?:number}
export interface StageVisual {id:string;template:string;pos:Point;pose:StagePose;expires?:number;rotation?:number}
/** Shipped level04/05 update and scripts_game35918/36098/36305 timelines.
 * Simulation time owns these events, so pausing cannot advance a cutscene.
 */
export class StageMechanics {
 private nivus?:StageNivus
 readonly allies:StageAllies
 readonly enemies:EnemySupport
 readonly rangerPoses=new Map<string,{name:string;at:number;flip:boolean;idleAt:number}>()
 readonly poses=new Map<string,StagePose>()
 readonly visuals=new Map<string,StageVisual>()
 private jobs:{at:number;run:()=>void}[]=[]
 private triggered=new Set<string>()
 private serial=0
 private bushStarted=false
 private craneReadyAt?:number
 private craneShot=false
 private treeReadyAt=0
 private stuns=new Map<EnemyInstance,number>()
 readonly session:GameSession
 readonly stage:number
 private mode:GameMode
 private random:()=>number
 private templates:Record<string,unknown>
 constructor(session:GameSession,stage:number,mode:GameMode,random:()=>number,templates:Record<string,unknown>){
  this.session=session;this.stage=stage;this.mode=mode;this.random=random;this.templates=templates;this.enemies=new EnemySupport(session,this,random);this.allies=new StageAllies(session,this,templates,random)
  if(stage===4){session.levelData.paths.active[2]=mode!=='campaign';if(mode!=='campaign'){this.add('decal_stage_04_wall_explosion',{x:512,y:384},'idle');this.pose('decal_stage_04_mask_1',{z:3100})}}
  if(stage===6)this.nivus=new StageNivus(session,this,templates,random)
  if(stage===5){session.levelData.paths.active[4]=mode!=='campaign';if(mode!=='campaign')this.pose('decal_stage_05_upper_path',{hidden:true})}
 }
 after(delay:number,run:()=>void){this.jobs.push({at:this.session.time+delay,run})}
 pose(template:string,pose:Omit<StagePose,'at'>&{at?:number}){this.poses.set(template,{at:this.session.time,...pose})}
 add(template:string,pos:Point,name?:string,loop=true,expires?:number){const id=`stage-${++this.serial}`;this.visuals.set(id,{id,template,pos:{...pos},pose:{name,at:this.session.time,loop},expires:expires===undefined?undefined:this.session.time+expires});return id}
 cinematic(active:boolean,pos?:Point,zoom=1.3){const s=this.session;s.cinematic=active;s.heroes.curtains=active;s.heroes.guiHidden=active;if(pos)s.heroes.camera={pos,zoom,duration:2,at:s.time}}
 initialize(skipIntro:boolean){
  if(this.stage!==5||this.mode!=='campaign')return
  if(skipIntro){this.allies.insertAlleria();return}
  const s=this.session;this.cinematic(true,{x:660,y:480},2)
  // Original cat approach, then Alleria's arrival and two native dialogue balloons.
  const cat=this.add('soldier_alleria_cat',{x:542,y:434},'walk'),v=this.visuals.get(cat)!
  const move=(to:Point,done:()=>void)=>{const step=()=>{const dx=to.x-v.pos.x,dy=to.y-v.pos.y,d=Math.hypot(dx,dy),speed=(this.templates.soldier_alleria_cat as {motion:{max_speed:number}}).motion.max_speed/30;if(d<=Math.max(10,speed)){v.pos={...to};v.pose.name='idle';done();return}v.pose.name='walk';v.pos.x+=dx/d*speed;v.pos.y+=dy/d*speed;this.after(1/30,step)};step()}
  this.after(40/30,()=>move({x:464,y:363},()=>this.after(.5,()=>move({x:570,y:270},()=>this.after(.5,()=>{
   this.allies.insertAlleria();const h=s.heroes.team.find(h=>h.name==='hero_stage_05_alleria')!;h.visualOverride={name:'in',at:s.time,loop:false};this.after(1.75,()=>{s.heroes.balloon={id:'S05_INTRO_01',pos:{x:620,y:320}};this.after(2,()=>{s.heroes.balloon={id:'S05_INTRO_02',pos:{x:620,y:320}};this.after(2,()=>{s.heroes.balloon=undefined;this.visuals.delete(cat);h.visualOverride=undefined;this.cinematic(false,{x:512,y:360})})})})
  })))))
 }
 handle(command:WaveCommand){
  if(command.name!=='event'||!command.event_name||this.triggered.has(command.event_name))return
  const s=this.session;this.triggered.add(command.event_name)
  if(this.stage===4&&command.event_name==='wall_explosion'){
   this.cinematic(true,{x:300,y:450});this.add('decal_stage_04_wall_explosion',{x:512,y:384},'start',false)
   this.after(290/30,()=>{this.pose('decal_stage_04_mask_1',{z:3100});this.pose('decal_stage_04_mask_3',{hidden:true});const crane=s.towers.sites.find(t=>t.tower==='tower_stage_04_crane');if(crane){crane.tower=undefined;crane.holder='tower_holder_blocked_terrain_1_3';crane.canBeModified=false;s.entities?.scheduleTower(crane,crane.holder,Math.round(s.time*30)+1)}})
   this.after(295/30,()=>{this.pose('decal_stage_04_mask_4',{hidden:true});s.levelData.paths.active[2]=true;s.waves.signal('wall_explosion_end')})
   this.after(339/30,()=>{for(const v of this.visuals.values())if(v.template==='decal_stage_04_wall_explosion')v.pose={name:'idle',at:s.time,loop:true};this.cinematic(false,{x:400,y:400})})
  }
  if(this.stage===5&&command.event_name==='fire'){
   this.cinematic(true,{x:600,y:600},1.5);this.pose('decal_stage_05_upper_path',{name:'openpath',loop:false})
   const bush=this.templates.decal_stage_05_upper_path as unknown as {sound_fling:string;sound_explosion:string}
   this.after(44/30,()=>s.onSound(bush.sound_fling));this.after(89/30,()=>s.onSound(bush.sound_explosion))
   this.after(139/30,()=>{this.pose('decal_stage_05_light',{alpha:0});this.pose('decal_stage_05_light_spores',{alpha:0});this.add('decal_stage_05_fire',{x:-189,y:770});this.add('decal_stage_05_fire_light',{x:-189,y:770});s.levelData.paths.active[4]=true;s.waves.signal('fire_end');this.cinematic(false,{x:600,y:450})})
   this.after(160/30,()=>this.pose('decal_stage_05_upper_path',{hidden:true}))
  }
 }
 advance(){
  const s=this.session,t=s.time
  this.enemies.advance()
  this.nivus?.advance()
  for(const site of s.towers.sites){
   if(!site.tower?.startsWith('tower_ranger_')){this.rangerPoses.delete(site.id);continue}
   const template=this.templates[site.tower] as {attacks:{range:number;list:{bullet:string;cooldown:number;shoot_time:number;bullet_start_offset:Record<string,Point>}[]}},a=template.attacks.list[0]
   let pose=this.rangerPoses.get(site.id);if(!pose){pose={name:'idle_1',at:t-a.cooldown,flip:false,idleAt:0};this.rangerPoses.set(site.id,pose)}
   if(site.towerBlocked||site.attackDisabled||site.building||t-pose.at<a.cooldown)continue
   const target=s.enemies.filter(e=>e.hp>0&&e.escapedAt===undefined&&s.combat.targetValid(e)&&(e.path.position.x-site.pos.x)**2+(e.path.position.y-site.pos.y)**2/.49<=template.attacks.range**2).sort((a,b)=>a.path.remainingNodes-b.path.remainingNodes)[0]
   if(!target)continue
   const angle=(Math.atan2(target.path.position.y-site.pos.y-44,target.path.position.x-site.pos.x)*180/Math.PI+360)%360,name=angle>=10&&angle<170?'attack_3':angle>=215&&angle<315?'attack_2':'attack_1'
   pose.name=name;pose.at=t;pose.flip=target.path.position.x<site.pos.x;pose.idleAt=t+1;const source=site.tower,offset=a.bullet_start_offset[name]
   this.after(a.shoot_time,()=>{if(site.tower===source&&target.hp>0)this.allies.projectile(a.bullet,{x:site.pos.x+2+offset.x*(pose!.flip?-1:1),y:site.pos.y+44+offset.y},target)})
  }
  // A job can emit a wave signal and enqueue the next timeline in the same tick.
  for(let i=0;i<this.jobs.length;){if(this.jobs[i].at>t+1e-9){i++;continue}const job=this.jobs.splice(i,1)[0];job.run()}
  for(const [id,v]of this.visuals)if(v.expires!==undefined&&t>=v.expires)this.visuals.delete(id)
  if(this.stage===5&&this.mode==='campaign'&&s.waves.wave>=9&&!this.bushStarted){this.bushStarted=true;this.pose('decal_stage_05_upper_path',{name:'goblinout',loop:false});this.after(134/30,()=>s.onSound((this.templates.decal_stage_05_upper_path as unknown as {sound_barrel:string}).sound_barrel));this.after(286/30,()=>{if(!this.triggered.has('fire'))this.pose('decal_stage_05_upper_path',{name:'idlebarrel',loop:true})})}
  if(this.craneReadyAt!==undefined&&t>=this.craneReadyAt&&!this.craneShot){
   const target=this.targets({x:512,y:384},1400)[0],site=s.towers.sites.find(t=>t.tower==='tower_stage_04_crane')
   if(target&&site){this.craneShot=true;this.pose('tower_stage_04_crane',{name:'attack',loop:false});s.onSound('Stage04DwarvenCraneBasicAttack');const pos=target.path.predict(target.template.motion.max_speed/3);this.after(19/30,()=>this.craneProjectile(site.pos,pos));this.after(36/30,()=>{this.pose('tower_stage_04_crane',{name:'idle_1',loop:true});this.craneReadyAt=undefined;this.craneShot=false})}
  }
  for(const [e,end]of this.stuns)if(t>=end||e.hp<=0){e.template.unit.stun_count=Math.max(0,(e.template.unit.stun_count??1)-1);e.template.unit.is_stunned=!!e.template.unit.stun_count;this.stuns.delete(e)}
 }
 private targets(pos:Point,radius:number){return this.session.enemies.filter(e=>e.hp>0&&e.escapedAt===undefined&&!(e.template.vis.flags&128)&&this.session.combat.targetValid(e)&&(e.path.position.x-pos.x)**2+(e.path.position.y-pos.y)**2/.49<=radius**2).sort((a,b)=>a.path.remainingNodes-b.path.remainingNodes)}
 treeBlessing(pos:Point){return this.stage===5&&this.session.waves.wave>0&&this.session.time>=this.treeReadyAt&&(pos.x-598)**2+(pos.y-390)**2/.49<=260**2}
 damage(e:EnemyInstance,value:number,type:number){this.session.combat.queueSharedDamage(e,{value,damage_type:type},undefined,()=>{})}
 private craneProjectile(from:Point,to:Point){
  const s=this.session,start=s.time,id=this.add('bullet_stage_04_crane',{x:from.x+110,y:from.y+60},'idle');const visual=this.visuals.get(id)!,origin={...visual.pos}
  const step=()=>{const age=s.time-start,u=Math.min(1,age/(40/30));visual.pos={x:origin.x+(to.x-origin.x)*u,y:origin.y+(to.y-origin.y)*u+800*u*(1-u)};visual.rotation=age*10;if(u<1){this.after(1/30,step);return}this.visuals.delete(id);s.onSound('Stage04DwarvenCraneBasicAttackImpact');this.add('fx_stage_04_crane',to,undefined,false,.6);this.add('decal_stage_04_crane_hit',to,undefined,false,1);for(const e of this.targets(to,60))this.damage(e,60+Math.floor(this.random()*61),8)}
  this.after(1/30,step)
 }
 click(pos:Point){
  const s=this.session;if(s.paused||s.cinematic||s.outcome)return false
  if(this.nivus?.click(pos))return true
  if(this.stage===4){const blocked=s.towers.sites.find(t=>!t.tower&&t.holder==='tower_holder_blocked_terrain_1_3'&&Math.hypot(t.pos.x-pos.x,t.pos.y-pos.y)<40);if(blocked){if(s.gold>=60){s.gold-=60;blocked.holder='tower_holder_terrain_1_3';blocked.canBeModified=true;s.entities?.scheduleTower(blocked,blocked.holder,Math.round(s.time*30)+1);s.onSound('GUIClearHolder')}return true}const site=s.towers.sites.find(t=>t.tower==='tower_stage_04_crane');if(site&&Math.abs(site.pos.x-pos.x)<50&&pos.y>site.pos.y-20&&pos.y<site.pos.y+130){if(this.craneReadyAt===undefined&&s.gold>=30&&!this.triggered.has('wall_explosion')){s.gold-=30;this.pose('tower_stage_04_crane',{name:'reload',loop:false});this.craneReadyAt=s.time+68/30;this.after(20/30,()=>s.onSound('Stage04DwarvenCraneActivation'))}return true}}
  if(this.stage===5&&Math.abs(pos.x-598)<100&&Math.abs(pos.y-410)<100){
   if(s.waves.wave>0&&s.time>=this.treeReadyAt){const c=config.controller_stage_05_tree;this.treeReadyAt=s.time+c.stun_delay+((this.mode==='iron'?c.cooldown_iron:c.cooldown));this.pose(c.tree_t,{name:'stun',loop:false});s.onSound(c.sound_activation);this.add(c.decal_stun_t,{x:598,y:410},undefined,false,2);this.after(c.stun_delay,()=>{for(const e of this.targets({x:598,y:390},c.radius)){this.damage(e,c.damage_min+Math.floor(this.random()*(c.damage_max-c.damage_min+1)),c.damage_type);if(!this.stuns.has(e))e.template.unit.stun_count=(e.template.unit.stun_count??0)+1;e.template.unit.is_stunned=true;this.stuns.set(e,s.time+4)}});this.after(2,()=>this.pose(c.tree_t,{name:'idlecharging',loop:true}));this.after(this.treeReadyAt-s.time,()=>{this.pose(c.tree_t,{name:'idle',loop:true});s.onSound(c.recover_sound)})}return true
  }
  return false
 }
}
