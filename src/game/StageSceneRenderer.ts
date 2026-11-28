import * as THREE from 'three'
import stageTemplates from '../../public/data/stage-mechanics.json' with {type:'json'}
import {ExoSprite} from './ExoSprite.ts'
import type {ExoDefinition} from './ExoSprite'
import type {SpriteAtlas,AtlasSprite,Animation} from './SpriteAtlas'
import type {StageMechanics,StageVisual} from './StageMechanics'
import {nativeSpriteOrder} from './NativePainterOrder.ts'
type Sprite={prefix?:string;name:string;exo?:boolean;animated?:boolean;z:number;anchor:{x:number;y:number};offset:{x:number;y:number};alpha?:number}
export class StageSceneRenderer {
 private parts=new Map<string,{art:ExoSprite|AtlasSprite;config:Sprite}[]>()
 private scene:THREE.Scene
 private atlas:SpriteAtlas
 private animations:Record<string,Animation>
 private exos:Record<string,ExoDefinition>
 private templates:Record<string,{render?:{sprites:Sprite[]}}>
 private stage:StageMechanics
 constructor(scene:THREE.Scene,atlas:SpriteAtlas,animations:Record<string,Animation>,exos:Record<string,ExoDefinition>,templates:Record<string,{render?:{sprites:Sprite[]}}>,stage:StageMechanics){this.scene=scene;this.atlas=atlas;this.animations=animations;this.exos=exos;this.templates={...templates,...stageTemplates} as typeof templates;this.stage=stage}

 advance(time:number){
  for(const [id,parts]of this.parts)if(!this.stage.visuals.has(id)){for(const p of parts)p.art.dispose();this.parts.delete(id)}
  for(const [id,v]of this.stage.visuals){
   let parts=this.parts.get(id)
   if(!parts){parts=(this.templates[v.template]?.render?.sprites??[]).map(config=>{const art=config.exo?new ExoSprite(this.atlas,this.exos[config.prefix!]):this.atlas.create();this.scene.add(art.root);return{art,config}});this.parts.set(id,parts)}
   for(const {art,config}of parts){
    art.root.visible=!v.pose.hidden;if(v.pose.hidden)continue
    art.root.position.set(v.pos.x+config.offset.x,v.pos.y+config.offset.y,1);art.root.rotation.z=v.rotation??0
    art.setOrder(...nativeSpriteOrder({...config,z:v.pose.z??config.z},v.pos,100000+Number(id.slice(6)),1))
    art.setOpacity((v.pose.alpha??config.alpha??255)/255)
    const name=v.pose.name??config.name,age=time-v.pose.at
    if(art instanceof ExoSprite)art.animate(name,age,v.pose.loop??true)
    else if(this.animations[`${config.prefix}_${name}`])art.animate(this.animations[`${config.prefix}_${name}`],age,30,config.anchor)
    else if(config.animated&&this.animations[name])art.animate(this.animations[name],age,30,config.anchor)
    else art.setFrame(name,config.anchor)
   }
  }
 }
 dispose(){for(const parts of this.parts.values())for(const p of parts)p.art.dispose();this.parts.clear()}
}
