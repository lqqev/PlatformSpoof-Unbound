import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {createPresence, rewriteLabelObject, rewriteArguments, rewriteFastConnectArguments, fastShape, sessionPlatform} from '../src/core.mjs';
test('browser label changes are immutable and do not edit device, OS or shared source properties',()=>{
 const p={browser:'Discord iOS',device:'iPhone',os:'iOS'};
 const changed=rewriteLabelObject(p,'desktop');
 assert.deepEqual(changed,{browser:'Discord Client',device:'iPhone',os:'iOS'});
 assert.deepEqual(p,{browser:'Discord iOS',device:'iPhone',os:'iOS'});
 assert.equal(rewriteLabelObject(p,'mobile'),p);
});
test('only IDENTIFY browser fields change, including legacy keys',()=>{
 const data={properties:{browser:'Discord iOS',device:'iPhone',os:'iOS',$browser:'Discord iOS',$device:'iPhone'},presence:{status:'online'},capabilities:7};
 const args=[2,data,'extra'];
 const [op,out,rest]=rewriteArguments(args,'desktop');
 assert.equal(op,2); assert.equal(rest,'extra');
 assert.deepEqual(out.properties,{browser:'Discord Client',device:'iPhone',os:'iOS',$browser:'Discord Client',$device:'iPhone'});
 assert.equal(data.properties.device,'iPhone'); assert.equal(out.presence,data.presence);
 const raw=JSON.stringify({op:2,d:data});
 assert.equal(JSON.parse(rewriteArguments([raw],'web')[0]).d.properties.browser,'Chrome');
 assert.equal(rewriteArguments([6,data],'desktop'),undefined);
 assert.equal(rewriteArguments([{op:3,d:data}],'web'),undefined);
 assert.equal(rewriteArguments(args,'mobile'),undefined);
 assert.equal(rewriteArguments(['malformed'],'desktop'),undefined);
});
test('session report is restricted to this socket, never other signed-in devices',()=>{
 const s={getSessions:()=>({all:{clientInfo:{client:'desktop'}},elsewhere:{clientInfo:{client:'web'}},self:{client_info:{client:'mobile'}}})};
 assert.equal(sessionPlatform({sessionId:'self'},s),'mobile');
 assert.equal(sessionPlatform({sessionId:'absent'},s),'unknown');
 assert.equal(sessionPlatform({},s),'unknown');
});
function fixture(){
 let platform='mobile', selected=null, auth=true, closes=0, connected=true, unavailable=false, sends=[], fastSends=[], statuses=[], listeners={}, timers=new Map(), id=0, time=1000, sharedReads=0, sharedWrites=0;
 const settings={device:'desktop',pluginId:'test'};
 const properties={browser:'Discord iOS',device:'iPhone'};
 const helper={getSuperProperties:()=>{sharedReads++;return properties},extendSuperProperties:x=>{sharedWrites++;Object.assign(properties,x)}};
 const createSocket=()=>({
   sessionId:'self',isSessionEstablished:()=>connected,
   webSocket:{readyState:1,close(){closes++; socket._doIdentify(); platform=sends.at(-1).properties.browser==='Discord Client'?'desktop':sends.at(-1).properties.browser==='Chrome'?'web':'mobile';}},
   send(op,data){sends.push(data)},
   _doIdentify(){this.send(2,{properties:{...properties}})},
   _doFastConnectIdentify(){connected=true}
 });
 let socket=createSocket();
 const fastModule={createFastConnectSocket(arg){if(arg?.useGetter){fastSends.push({first:helper.getSuperProperties(),second:helper.getSuperProperties()});return 'native-socket';}fastSends.push(arg);return 'native-socket'},identifyWebSocket(arg){fastSends.push(arg)}};
 const stores={GatewayConnection:{getSocket:()=>unavailable?undefined:socket,isConnected:()=>connected},Authentication:{isAuthenticated:()=>auth},SelectedChannel:{getVoiceChannelId:()=>selected},Sessions:{getSessions:()=>({self:{sessionId:'self',clientInfo:{client:platform}},elsewhere:{sessionId:'elsewhere',clientInfo:{client:'web'}}})}};
 const patch=(which,obj,key,fn)=>{const original=obj[key]; const wrapped=function(...args){const ctx={original,args,this:this}; if(which==='instead')return fn(ctx);if(which==='after'){ctx.result=original.apply(this,args);return fn(ctx)??ctx.result}return original.apply(this,fn(ctx)??args)}; obj[key]=wrapped;return ()=>{if(obj[key]===wrapped)obj[key]=original}};
 const api={flux:{getStore:name=>stores[name],onAction(name,fn){listeners[name]=fn;return()=>delete listeners[name]}},metro:{findByFilePath(path){return path.includes('getSuperProperties')?helper:path.includes('/fast_connect')?fastModule:unavailable?undefined:{socket}}},patcher:{instead:(...args)=>patch('instead',...args),before:(...args)=>patch('before',...args),after:(...args)=>patch('after',...args)},storage:{onChange(filter,fn){listeners.storage=()=>filter({store:'test',key:'device'})&&fn();return()=>delete listeners.storage}}};
 const clock={now:()=>time,setInterval(fn){timers.set(++id,fn);return id},clearInterval(id){timers.delete(id)}};
 const controller=createPresence(api,settings,s=>statuses.push(s),clock);
 return {controller,settings,properties,helper,sends,fastSends,fastModule,statuses,listeners,timers,send:()=>socket._doIdentify(),socket:()=>socket,replace:()=>socket=createSocket(),setVoice:x=>selected=x,setAuth:x=>auth=x,setUnavailable:x=>unavailable=x,setPlatform:x=>platform=x,closes:()=>closes,advance:ms=>{time+=ms},sharedActivity:()=>[sharedReads,sharedWrites]};
}
test('startup, mode changes and rearming never disconnect the gateway',()=>{
 const f=fixture();f.controller.start();
 assert.equal(f.statuses.at(-1),'reported:mobile');assert.equal(f.closes(),0);
 f.controller.rearm();f.setVoice('call');f.controller.refresh();assert.equal(f.closes(),0);
 f.send();assert.equal(f.sends.at(-1).properties.browser,'Discord Client');assert.equal(f.properties.browser,'Discord iOS');
 f.setPlatform('desktop');f.controller.refresh();assert.equal(f.statuses.at(-1),'confirmed:desktop');
 f.setPlatform('mobile');f.settings.device='web';f.listeners.storage();f.controller.rearm();f.send();
 assert.equal(f.sends.at(-1).properties.browser,'Chrome');assert.equal(f.closes(),0);
 f.controller.stop();f.send();assert.equal(f.sends.at(-1).properties.browser,'Discord iOS');assert.equal(f.timers.size,0);
});
test('normal relogin reapplies selection even while AuthenticationStore is still false',()=>{
 const f=fixture();f.controller.start();f.send();f.setPlatform('desktop');f.controller.refresh();
 f.setAuth(false);f.listeners.LOGOUT();f.replace();f.controller.refresh();
 f.send();assert.equal(f.sends.at(-1).properties.browser,'Discord Client');
 f.setAuth(true);f.setPlatform('desktop');f.listeners.CONNECTION_OPEN();
 assert.equal(f.statuses.at(-1),'confirmed:desktop');assert.equal(f.closes(),0);
 f.controller.stop();
});
test('failed unconfirmed identify pauses the patch; explicit rearm does not disconnect',()=>{
 const f=fixture();f.controller.start();f.send();
 f.setAuth(false);f.listeners.LOGOUT();assert.notEqual(f.settings.paused,true);f.advance(2600);f.controller.refresh();assert.equal(f.settings.paused,true);
 f.replace();f.controller.refresh();f.send();assert.equal(f.sends.at(-1).properties.browser,'Discord iOS');
 f.setAuth(true);f.controller.rearm();assert.equal(f.settings.paused,false);f.send();
 assert.equal(f.sends.at(-1).properties.browser,'Discord Client');assert.equal(f.closes(),0);
 f.controller.stop();
});
test('LOGOUT events with Authentication still true cannot suspend an identification',()=>{
 const f=fixture();f.controller.start();f.send();
 f.listeners.LOGOUT();f.advance(5000);f.controller.refresh();
 assert.notEqual(f.settings.paused,true);f.send();assert.equal(f.sends.at(-1).properties.browser,'Discord Client');
 f.setAuth(false);f.controller.refresh();f.advance(1000);f.setAuth(true);f.controller.refresh();f.advance(5000);f.controller.refresh();
 assert.notEqual(f.settings.paused,true);
 assert.match(f.controller.diagnostic(),/IDENTIFY \/ target: 2 \/ 2/);
 f.controller.stop();
});
test('settings persist and a replacement gateway is discovered; RESUME is unchanged',()=>{
 const f=fixture();f.setUnavailable(true);f.controller.start();assert.equal(f.statuses.at(-1),'missing');
 f.setUnavailable(false);f.controller.refresh();f.settings.device='web';f.listeners.storage();
 f.replace();f.controller.refresh();f.send();assert.equal(f.sends.at(-1).properties.browser,'Chrome');
 f.socket().send(6,{properties:{browser:'Discord iOS',device:'iPhone'}});assert.equal(f.sends.at(-1).properties.browser,'Discord iOS');
 assert.equal(f.closes(),0);f.controller.stop();
});
test('bundle loads and exposes settings + start/stop under the expected Unbound globals',()=>{
 const f=fixture(); const values={device:'desktop',diagnostic:'inactive'};let panel,alert;
 const unbound={i18n:{createLocales:m=>({messages:m,useMessages(){}})},storage:{define:s=>({schema:s,values}),onChange:()=>()=>{}},flux:{getStore:()=>undefined,onAction:()=>()=>{}},metro:{findByFilePath:()=>undefined},ui:{SchemaPanel:'panel'}};
 const ctx={unbound,ReactNative:{Alert:{alert:(title,message)=>{alert={title,message}}}},React:{createElement:(type,props)=>(panel={type,props})},addon:{id:'test'},setInterval:()=>1,clearInterval:()=>{}};
 const wrapper=vm.runInNewContext(fs.readFileSync(new URL('../dist/index.js',import.meta.url),'utf8'),ctx);
 const plugin=wrapper.__load();assert.equal(wrapper.__load(),plugin);
 plugin.start();plugin.SettingsPanel();assert.equal(panel.props.settings.values.diagnostic,'missing');assert.equal(typeof panel.props.actions.retry,'function');panel.props.actions.refresh();assert.match(alert.message,/Plugin: started/);assert.match(alert.message,/Gateway: none/);plugin.stop();panel.props.actions.refresh();assert.match(alert.message,/NOT STARTED/);
});

test('Gateway store connection fallback is supported and diagnostics do not reveal identifiers',()=>{
 const f=fixture();
 const socket=f.socket(); delete socket.isSessionEstablished;f.controller.start();assert.equal(f.statuses.at(-1),'reported:mobile');
 // Hooked Gateway remains discoverable even if the helper is absent.
 f.socket().send(6,{});f.send();
 const report=f.controller.diagnostic();
 assert.match(report,/RESUME \(unchanged\)/);
 assert.match(report,/IDENTIFY_PACKET/);
 assert.match(report,/Account platforms: mobile, web/);
 assert.doesNotMatch(report,/elsewhere|sessionId/);
 f.controller.stop();
});

test('fast-connect options are narrowly changed without touching other fields or non-identify packets',()=>{
 const p={browser:'Discord iOS',device:'iPhone',os:'iOS',release_channel:'stable'};
 const input={gatewayOptions:{unexpected:'untouched'},identify:{properties:p,capabilities:9}};
 const out=rewriteFastConnectArguments([input,'other'],'desktop');
 assert.equal(out[0].identify.properties.browser,'Discord Client');assert.equal(out[0].identify.properties.device,'iPhone');
 assert.equal(out[0].identify.properties.os,'iOS');assert.equal(out[0].identify.capabilities,9);assert.equal(out[0].gatewayOptions,input.gatewayOptions);
 assert.equal(p.browser,'Discord iOS');assert.equal(out[1],'other');
 const serialized=rewriteFastConnectArguments([JSON.stringify({op:2,d:{properties:p}})],'web');
 assert.equal(JSON.parse(serialized[0]).d.properties.browser,'Chrome');
 assert.equal(rewriteFastConnectArguments([{op:6,d:{properties:p}}],'web'),undefined);
 assert.equal(rewriteFastConnectArguments([{arbitrary:{properties:p}}],'web'),undefined);
 const opts={superProperties:p,clientProperties:p,headers:{'X-Super-Properties':'original'}};
 const change=rewriteFastConnectArguments([opts],'web')[0];
 assert.equal(change.superProperties.browser,'Chrome');assert.equal(change.clientProperties,p);assert.equal(change.headers,opts.headers);assert.equal(p.browser,'Discord iOS');
 assert.equal(rewriteFastConnectArguments([{properties:p}],'web','createFastConnectSocket')[0].properties.browser,'Chrome');
 assert.equal(rewriteFastConnectArguments([{properties:p}],'web','identifyWebSocket')[0].properties.browser,'Chrome');
 assert.equal(rewriteFastConnectArguments([input],'mobile'),undefined);
});
test('early fast connect exports are patched and restored without initiating a connection',()=>{
 const f=fixture();f.controller.start();
 assert.equal(f.fastSends.length,0);assert.equal(f.closes(),0);
 const payload={identify:{properties:{browser:'Discord iOS',device:'iPhone',os:'iOS'}}};
 assert.equal(f.fastModule.createFastConnectSocket(payload),'native-socket');
 assert.equal(f.fastSends[0].identify.properties.browser,'Discord Client');
 assert.equal(f.properties.browser,'Discord iOS');
 assert.deepEqual(f.sharedActivity(),[0,0]);
 f.fastModule.identifyWebSocket(payload);
 assert.equal(f.fastSends[1].identify.properties.device,'iPhone');
 assert.match(f.controller.diagnostic(),/Early hooks \/ calls \/ changed: 2 \/ 2 \/ 2/);
 f.controller.stop();f.fastModule.createFastConnectSocket(payload);
 assert.equal(f.fastSends[2].identify.properties.browser,'Discord iOS');
 assert.equal(f.closes(),0);
});

test('shared property helper and HTTP headers are never read or written by plugin across fast and normal identify',()=>{
 const f=fixture(); f.controller.start();
 const original={browser:'Discord iOS',device:'iPhone'};
 const opts={identify:{properties:original},superProperties:original,headers:{'X-Super-Properties':'unchanged'}};
 f.fastModule.createFastConnectSocket(opts);
 f.send();
 const transmitted=f.fastSends[0];
 assert.equal(transmitted.identify.properties.browser,'Discord Client');
 assert.equal(transmitted.identify.properties.device,'iPhone');
 assert.equal(transmitted.superProperties,original);
 assert.equal(transmitted.headers,opts.headers);
 assert.equal(original.browser,'Discord iOS');
 assert.deepEqual(f.sharedActivity(),[0,0]);
 f.controller.stop();
});

test('native getter is always untouched',()=>{
 const f=fixture();f.controller.start();
 assert.equal(f.helper.getSuperProperties().browser,'Discord iOS');
 f.fastModule.createFastConnectSocket({useGetter:true});
 const got=f.fastSends[0];
 assert.equal(got.first.browser,'Discord iOS');assert.equal(got.first.device,'iPhone');
 assert.equal(got.second.browser,'Discord iOS');
 assert.equal(f.helper.getSuperProperties().browser,'Discord iOS');
 assert.equal(f.properties.browser,'Discord iOS');assert.equal(f.sharedActivity()[1],0);
 f.controller.stop();f.controller.start();assert.match(f.controller.diagnostic(),/saved.*desktop unchanged createFastConnectSocket/);
 f.controller.stop();f.fastModule.createFastConnectSocket({useGetter:true});
 assert.equal(f.fastSends[1].first.browser,'Discord iOS');
});
test('fast connect diagnostic includes only known schema labels and argument types, not values',()=>{
 const shape=fastShape(['not-a-credential',{superProperties:{browser:'Discord iOS',device:'iPhone'},other:'private'}]);
 assert.match(shape,/a1.superProperties.browser\/device/);
 assert.doesNotMatch(shape,/Discord iOS|iPhone|private|not-a-credential/);
});
