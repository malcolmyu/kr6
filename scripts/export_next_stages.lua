-- New campaign/iron levels use the shipped geometry and TSV wave parser.
EXPORT_ENTITIES_NO_WRITE=true;dofile('scripts/export_entities.lua')
local J=require('dkjson')
for stage=4,6 do
 local prefix=string.format('level%02d',stage);local out={}
 for _,suffix in ipairs({'data','paths','grid'})do out[suffix]=dofile(KR_PATH_GAME..'/data/levels/'..prefix..'_'..suffix..'.lua')end
 local f=assert(io.open('public/data/'..prefix..'.json','w'));f:write(J.encode(out));f:close()
 f=assert(io.open('public/data/'..prefix..'-atlas.json','w'));f:write(J.encode(dofile(string.format('runtime/desktop_assets/kr6-phone/images/ipadhd/go_stage%02d_bg.lua',stage))));f:close()
 assert(os.execute(string.format('cp runtime/desktop_assets/kr6-phone/images/ipadhd/go_stage%02d_bg-1.png public/assets/',stage))==0)
end
for _,script in ipairs({'waves','stage_art','navigation','teleport_nodes','wave_gems','map','level_select','enemy_book'})do dofile('scripts/export_'..script..'.lua')end

-- Controller fields are data; functions remain in the APK and are ported in StageMechanics.
local E=require('entity_db')
local function clean(t)
 if type(t)=='function'then return nil end
 if type(t)~='table'then return t end
 local r={};for k,v in pairs(t)do r[k]=clean(v)end;return r
end
local out={}
for _,name in ipairs({'controller_stage_05_tree','controller_stage_06_nivus','aura_stage_05_tree','mod_stage_05_tree_buff','mod_stage_05_tree_stun','aura_orc_shaman_heal','mod_orc_shaman_heal'})do out[name]=clean(E.entities[name])end
local f=assert(io.open('public/data/stage-mechanics.json','w'));f:write(J.encode(out));f:close()
local function read(path)local f=assert(io.open(path));local t=J.decode(f:read('*a'));f:close();return t end
local frames=read('public/data/enemy-melee-frames.json')
local animations=read('public/data/enemies-animations.json')
for _,name in ipairs({'enemy_crowcaller','enemy_goblin','enemy_orc_warrior','enemy_orc_shaman','enemy_wulf','enemy_worg','enemy_orc_wildling','enemy_headhunter'})do
 local prefix=E.entities[name].render.sprites[1].prefix;frames[prefix]={}
 for key,a in pairs(animations)do if key:sub(1,#prefix+1)==prefix..'_'then frames[prefix][key:sub(#prefix+2)]=a.to-a.from+1 end end
end
f=assert(io.open('public/data/enemy-melee-frames.json','w'));f:write(J.encode(frames));f:close()

local hud=read('public/data/hud.json');local portraits=dofile('runtime/desktop_assets/kr6-phone/images/ipadhd/gui_portraits.lua');local icons={}
for _,prefix in ipairs({'hero_portraits','hero_portraits_selected','hero_portraits_disabled'})do local name=prefix..'_0002';local frame=portraits[name];if not frame then for _,v in pairs(portraits)do for _,alias in ipairs(v.alias or{})do if alias==name then frame=v end end end end;assert(frame,name);icons[name]=frame;hud.images[name]={x=frame.size[1]/2,y=frame.size[2]/2}end
f=assert(io.open('public/data/hud.json','w'));f:write(J.encode(hud));f:close()
f=assert(io.open('/tmp/kr6-stage-portraits.json','w'));f:write(J.encode(icons));f:close();assert(os.execute('python3 scripts/export_gui_icons.py /tmp/kr6-stage-portraits.json')==0);os.remove('/tmp/kr6-stage-portraits.json')
