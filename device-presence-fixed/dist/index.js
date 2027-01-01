({__plugin:null,__load(){if(this.__plugin)return this.__plugin;this.__plugin=function(){"use strict";
// Based on Device Presence 1.0.1 by LittleStrawberry (GPL-3.0).
// Only the existing gateway's IDENTIFY is modified. No separate connection or credential handling.
const LABELS = {
  desktop: { browser: 'Discord Client', device: 'Desktop' },
  web: { browser: 'Chrome', device: 'Desktop' },
  embedded: { browser: 'Discord Embedded', device: 'Xbox' },
  vr: { browser: 'Discord VR', device: 'Meta Quest 3' }
};
const known = x => x === 'mobile' || Object.prototype.hasOwnProperty.call(LABELS, x);
const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const own = (x,k) => Object.prototype.hasOwnProperty.call(x,k);
const quietly = fn => { try { return fn(); } catch {} };

// Never edit the shared super-properties object or the native HTTP configuration.
// Preserve the real device/OS fields; only an existing browser label in IDENTIFY is changed.
function rewriteLabelObject(props, device) {
  if(!LABELS[device] || !record(props))return props;
  const keys=['browser','$browser'].filter(k=>own(props,k)&&typeof props[k]==='string'&&props[k]!==LABELS[device].browser);
  if(!keys.length)return props;
  const next={...props};
  for(const key of keys)next[key]=LABELS[device].browser;
  return next;
}

function rewriteIdentify(data, device) {
  if(!record(data)||!record(data.properties))return data;
  const next=rewriteLabelObject(data.properties,device);
  return next===data.properties?data:{...data,properties:next};
}

// Existing GatewaySocket.send may take (op, data), an envelope, or a JSON envelope.
function rewriteArguments(args, device) {
  if (!LABELS[device]) return;
  if (args[0] === 2) {
    const d = rewriteIdentify(args[1], device);
    return d !== args[1] ? [args[0], d, ...args.slice(2)] : undefined;
  }
  const raw = args[0];
  const envelope = typeof raw === 'string' ? quietly(() => JSON.parse(raw)) : raw;
  if (!record(envelope) || envelope.op !== 2) return;
  const d = rewriteIdentify(envelope.d, device);
  if (d === envelope.d) return;
  const value = { ...envelope, d };
  return [typeof raw === 'string' ? JSON.stringify(value) : value, ...args.slice(1)];
}

function sessionPlatform(socket, sessions) {
  const id = socket?.sessionId ?? socket?._sessionId ?? quietly(() => socket?.getSessionId?.());
  const all = quietly(() => sessions?.getSessions?.());
  if (typeof id !== 'string' || !all || typeof all !== 'object') return 'unknown';
  const entries = all instanceof Map ? [...all.entries()] : Object.entries(all);
  for (const [key,s] of entries) {
    if (!record(s) || key === 'all' || key === 'active') continue;
    if (String(key) !== id && s.sessionId !== id && s.session_id !== id) continue;
    const client = s.clientInfo?.client ?? s.client_info?.client;
    return known(client) ? client : 'unknown';
  }
  return 'unknown';
}

function packetOpcode(args) {
  if (typeof args[0] === 'number') return args[0];
  const envelope = typeof args[0] === 'string' ? quietly(() => JSON.parse(args[0])) : args[0];
  return record(envelope) ? envelope.op : undefined;
}

// Inspect only the two labels relevant to this plugin, never the credential fields.
function identifyHasTarget(args, device) {
  if (!LABELS[device]) return false;
  const raw = args[0];
  const env = typeof raw === 'string' ? quietly(()=>JSON.parse(raw)) : raw;
  const data = raw === 2 ? args[1] : record(env) && env.op === 2 ? env.d : undefined;
  const props = data?.properties;
  if(!record(props))return false;
  const browser = props.browser ?? props.$browser;
  return browser===LABELS[device].browser;
}

// Only used for calls to the named native Gateway Fast Connect exports. Never walk
// HTTP headers or arbitrary nested object keys. All modified objects are copied.
const FAST_CONTAINERS=['properties','superProperties','super_properties','identifyProperties','clientProperties','identify','identifyPayload','identifyData','payload','data','d','options','config'];
const hasLabels=o=>record(o)&&(own(o,'browser')||own(o,'$browser'))&&(own(o,'device')||own(o,'$device'));
function asOptions(arg) {
  if(typeof arg==='string' && arg.trimStart().startsWith('{'))return quietly(()=>JSON.parse(arg));
  return arg;
}
// Safe schema-only diagnostic: no values, credentials, URLs or arbitrary property names.
function fastShape(args) {
  const labels=[];
  const seen=new Set();
  function visit(o,path,depth){
    if(!record(o)||depth>3||seen.has(o))return;
    seen.add(o);
    if(hasLabels(o))labels.push(path+'.browser/device');
    for(const k of FAST_CONTAINERS)if(own(o,k)&&record(o[k]))visit(o[k],path+'.'+k,depth+1);
  }
  const kinds=args.slice(0,8).map((arg,i)=>{
    const value=asOptions(arg);
    visit(value,'a'+i,0);
    return value!==arg?'json':Array.isArray(arg)?'array':arg===null?'null':typeof arg;
  });
  return kinds.join(',')+' | '+(labels.slice(0,4).join(',')||'no label fields');
}
function rewriteFastConnectArguments(args, device, method='createFastConnectSocket') {
  if(!LABELS[device] || !['createFastConnectSocket','identifyWebSocket'].includes(method))return undefined;
  function envelope(input) {
    if(!own(input,'op')||typeof input.op!=='number')return undefined;
    if(input.op!==2)return input;
    const next=rewriteIdentify(input.d,device);
    return next===input.d?input:{...input,d:next};
  }
  function strict(input,depth=0,explicit=false) {
    if(!record(input)||depth>3)return input;
    const packet=envelope(input);if(packet!==undefined)return packet;
    if(explicit||method==='identifyWebSocket'||own(input,'capabilities')||own(input,'client_state')){
      const changed=rewriteIdentify(input,device);if(changed!==input)return changed;
      if((explicit||method==='identifyWebSocket')&&hasLabels(input))return rewriteLabelObject(input,device);
    }
    for(const key of ['identify','identifyPayload','identifyData','identifyProperties']){
      if(!own(input,key)||!record(input[key]))continue;
      const next=strict(input[key],depth+1,true);
      if(next!==input[key])return {...input,[key]:next};
    }
    return input;
  }
  // Compatibility fallback: choose only the first plausible browser/device object
  // inside a known Fast Connect option; don't also rewrite duplicate shared inputs.
  function broad(input,depth=0) {
    if(!record(input)||depth>3)return input;
    const packet=envelope(input);if(packet!==undefined)return packet;
    if(hasLabels(input))return rewriteLabelObject(input,device);
    for(const key of FAST_CONTAINERS){
      if(!own(input,key)||!record(input[key]))continue;
      const next=broad(input[key],depth+1);
      if(next!==input[key])return {...input,[key]:next};
    }
    return input;
  }
  function apply(visitor){
    for(let i=0;i<args.length;i++){
      const arg=args[i],original=asOptions(arg);
      const modified=quietly(()=>visitor(original));
      if(modified!==undefined&&modified!==original){
        const next=args.slice();
        next[i]=original!==arg?JSON.stringify(modified):modified;
        return next;
      }
    }
  }
  return apply(strict)??apply(broad);
}

function accountPlatforms(sessions) {
  const all = quietly(() => sessions?.getSessions?.());
  if (!all || typeof all !== 'object') return 'unknown';
  const vals = all instanceof Map ? [...all.values()] : Object.entries(all).filter(([k])=>k!=='all'&&k!=='active').map(([,v])=>v);
  const clients = [...new Set(vals.map(v=>v?.clientInfo?.client ?? v?.client_info?.client).filter(known))].sort();
  return clients.join(', ') || 'unknown';
}

function createPresence(api, settings, onStatus, clock = globalThis) {
  let running = false, socket, gateway, patches = [], fastPatches=[], fastPatched=new WeakMap(), unsub = [], timer, attempt = false, paused = false, authFalseSince=null;
  let lastStatus = 'inactive', gatewayUnpatch, source = 'none', lastSnapshot = '', lastAuth = null;
  let stats={identify:0,target:0,resume:0,fast:0,fastCalls:0,fastChanges:0,copyChanges:0};
  let lastFastScan=null, propertiesModule, propertyUnpatch, activeFastScope=null, lastFastShape='not called';
  const now=()=>typeof clock.now==='function'?clock.now():Date.now();
  const logs = [];
  const note = event => { logs.push(event); if(logs.length>28)logs.shift(); };
  const store = name => quietly(() => api.flux.getStore(name, { lazy: false }));
  const find = (name, options) => quietly(() => api.metro.findByFilePath(name, options));
  const choice = () => known(settings.device) ? settings.device : 'desktop';
  const authenticated = () => quietly(() => store('Authentication')?.isAuthenticated?.());
  const connection = () => {
    const s = quietly(() => socket?.isSessionEstablished?.());
    return typeof s === 'boolean' ? s : quietly(() => gateway?.isConnected?.());
  };
  function status(s) { if (lastStatus !== s) { lastStatus = s; note('STATUS '+s); quietly(() => onStatus(s)); } }
  const clear = list => { for (const fn of list.splice(0)) quietly(() => fn?.()); };
  function suspendIfUnconfirmed() {
    if (!attempt) return;
    attempt = false;
    paused = true;
    quietly(()=>{settings.paused=true;});
    note('SAFETY_PAUSE_UNCONFIRMED_IDENTIFY');
  }
  function observeAuth() {
    const auth = authenticated();
    if(auth !== lastAuth){
      if(lastAuth === true && auth === false) authFalseSince=now();
      else if(auth !== false) authFalseSince=null;
      lastAuth = auth;
      note('AUTH '+(typeof auth==='boolean'?auth:'unknown'));
    }
    // A LOGOUT Flux event by itself is not evidence that credentials were lost.
    // Debounce a real authenticated -> unauthenticated transition, and pause only
    // when the outgoing IDENTIFY actually carried the changed device labels.
    if(auth===false && authFalseSince!==null && now()-authFalseSince>=2500) {suspendIfUnconfirmed();authFalseSince=null;}
    return auth;
  }
  // A real IDENTIFY can occur while AuthenticationStore is still updating during login.
  // We never initiate a connection, so never latch off merely because auth was previously false.
  function mayApply() { return running && !paused && choice() !== 'mobile'; }
  const isGateway = next => !!next && (typeof next.send === 'function' || typeof next._doIdentify === 'function' || typeof next._doFastConnectIdentify === 'function');
  function trackProperties(mod) {
    if(!running||!mod)return;
    const candidate=typeof mod.getSuperProperties==='function'?mod:mod.default;
    if(!candidate||candidate===propertiesModule||typeof candidate.getSuperProperties!=='function')return;
    quietly(()=>propertyUnpatch?.());propertiesModule=candidate;
    propertyUnpatch=quietly(()=>api.patcher.after(candidate,'getSuperProperties',({result})=>{
      // Local, copied return value only during the early native identify call.
      // Never extend/replace shared values, write a cache, or touch an HTTP helper.
      if(!activeFastScope||!mayApply()||activeFastScope.used||!hasLabels(result))return;
      const next=rewriteLabelObject(result,activeFastScope.device);
      if(next===result)return;
      activeFastScope.used=true;stats.copyChanges++;attempt=true;
      note('EARLY_GETTER_COPY '+activeFastScope.device);
      return next;
    }));
    note(typeof propertyUnpatch==='function'?'GETTER_COPY_HOOK':'GETTER_COPY_UNAVAILABLE');
  }
  function discoverProperties() {
    if(propertyUnpatch)return;
    trackProperties(find('../discord_common/js/packages/analytics-utils/getSuperProperties.tsx',{interop:false,lazy:false})
      ?? quietly(()=>api.metro.findByProps('getSuperProperties','extendSuperProperties',{interop:false,lazy:false})));
  }
  function trackFastModule(mod) {
    if(!running || !mod)return;
    for(const candidate of [mod,mod.default]) {
      if(!candidate || (typeof candidate!=='object'&&typeof candidate!=='function'))continue;
      let keys=fastPatched.get(candidate);
      if(!keys){keys=new Set();fastPatched.set(candidate,keys);}
      for(const method of ['createFastConnectSocket','identifyWebSocket']){
        if(keys.has(method)||typeof candidate[method]!=='function')continue;
        const remove=quietly(()=>api.patcher.instead(candidate,method,({original,args,this:self})=>{
          stats.fastCalls++;note('EARLY '+method);lastFastShape=method+' '+(quietly(()=>fastShape(args))??'shape unavailable');
          if(!mayApply())return original.apply(self,args);
          const modified=quietly(()=>rewriteFastConnectArguments(args,choice(),method));
          if(modified){stats.fastChanges++;attempt=true;note('EARLY_LABEL '+choice());}
          // Prefer the explicit options. If labels are built inside Fast Connect,
          // allow exactly one synchronous getter read to return a cloned browser label.
          // This scope is removed even if the call throws, and is never held across promises.
          if(modified)return original.apply(self,modified);
          discoverProperties();
          const previous=activeFastScope;activeFastScope={device:choice(),used:false};
          try{return original.apply(self,args);}finally{activeFastScope=previous;}
        }));
        if(typeof remove==='function'){keys.add(method);fastPatches.push(remove);note('EARLY_HOOK '+method);}
        else {keys.add(method);note('EARLY_HOOK_FAILED '+method);}
      }
    }
  }
  function discoverFast() {
    if(lastFastScan!==null && now()-lastFastScan<5000)return;
    lastFastScan=now();
    discoverProperties();
    trackFastModule(find('modules/gateway/native/fast_connect.tsx',{interop:false,lazy:false}));
    if(!fastPatches.length)trackFastModule(quietly(()=>api.metro.findByProps('createFastConnectSocket','closeFastConnectSocket',{interop:false,lazy:false})));
    // identifyWebSocket is a named SDK export; use it only if there's an exact matching export.
    trackFastModule(quietly(()=>api.metro.findByProps('identifyWebSocket',{interop:false,lazy:false})));
  }
  function attach(next, from = 'gateway') {
    if (!isGateway(next) || next === socket) return;
    clear(patches); socket = next; source = from;
    note('GATEWAY '+from);
    for (const method of ['_doIdentify','_doFastConnectIdentify']) {
      if (typeof next[method] !== 'function') continue;
      const remove = quietly(() => api.patcher.instead(next, method, ({original,args,this:self}) => {
        if(method==='_doFastConnectIdentify')stats.fast++;
        note(method === '_doIdentify' ? 'IDENTIFY_METHOD' : 'FAST_IDENTIFY_METHOD');
        // Observation only. No shared props are changed at any time.
        return original.apply(self,args);
      }));
      if (typeof remove === 'function') {patches.push(remove);note('HOOK '+method);}
      else note('HOOK_FAILED '+method);
    }
    if (typeof next.send === 'function') {
      const remove = quietly(() => api.patcher.before(next,'send',({args}) => {
        if (!running) return;
        const op = packetOpcode(args);
        if (op===6) {stats.resume++;note('RESUME (unchanged)');return;}
        if (op!==2) return;
        stats.identify++;note('IDENTIFY_PACKET');
        if (!mayApply()) {note('IDENTIFY_ORIGINAL');return;}
        const nextArgs = quietly(() => rewriteArguments(args, choice()));
        const target=quietly(()=>identifyHasTarget(nextArgs??args,choice()))===true;
        if(target){attempt=true;stats.target++;}
        note(nextArgs ? 'IDENTIFY_LABEL '+choice() : target?'IDENTIFY_ALREADY_TARGET':'IDENTIFY_LABEL_UNVERIFIED');
        return nextArgs;
      }));
      if (typeof remove === 'function') {patches.push(remove);note('HOOK send');}
      else note('HOOK_FAILED send');
    }
  }
  function trackGateway(value) {
    if (!value || typeof value.getSocket !== 'function' || value === gateway) return;
    quietly(()=>gatewayUnpatch?.());
    gateway = value; note('GATEWAY_STORE');
    gatewayUnpatch = quietly(()=>api.patcher.after(value,'getSocket',({result})=>{if(running)attach(result,'store');}));
  }
  function moduleSocket(mod) {
    for (const candidate of [mod?.socket,mod?.default?.socket,mod?.default,mod]) {
      if (isGateway(candidate) && (candidate === mod?.socket || candidate === mod?.default?.socket || typeof candidate.isSessionEstablished === 'function' || typeof candidate._doIdentify === 'function')) {
        attach(candidate,'singleton');return true;
      }
    }
    return false;
  }
  function discover() {
    discoverFast();
    trackGateway(store('GatewayConnection'));
    if (!gateway) trackGateway(quietly(()=>api.metro.findByProps('getSocket','isConnected','lastTimeConnectedChanged',{lazy:false})));
    const fromStore = quietly(() => gateway?.getSocket?.());
    if(isGateway(fromStore)) {attach(fromStore,'store');return;}
    moduleSocket(find('modules/gateway/GatewaySocketSingleton.tsx',{lazy:false}));
  }
  function tick() {
    if (!running) return;
    discover();
    const auth=observeAuth();
    const sessions=store('Sessions');
    const server=sessionPlatform(socket,sessions);
    const connected=connection();
    const snapshot=String(connected)+' / '+server+' / '+accountPlatforms(sessions);
    if(snapshot!==lastSnapshot){lastSnapshot=snapshot;note('CONNECTED / PHONE / ACCOUNT: '+snapshot);}
    if (paused) { status('safety'); return; }
    if (!socket || !patches.length) { status('missing'); return; }
    if (connected !== true) { status(auth===false?'auth':'waiting'); return; }
    const desired = choice();
    if (server === desired) { attempt = false; status('confirmed:'+server); return; }
    status(server === 'unknown' ? 'unknown' : 'reported:'+server);
    // Deliberately passive. No socket.close(), connect(), invalid-session or logout calls.

  }
  function refresh() { try{tick();}catch{note('REFRESH_ERROR');status('error');} }
  function start() {
    if (running) return;
    running = true; attempt = false; paused = settings.paused === true; lastStatus = ''; lastSnapshot='';lastAuth=null;authFalseSince=null;lastFastScan=null;lastFastShape='not called';activeFastScope=null;stats={identify:0,target:0,resume:0,fast:0,fastCalls:0,fastChanges:0,copyChanges:0};logs.length=0;note('START');
    // Discover before scheduling; some iOS runtimes expose timers directly rather than on globalThis.
    refresh();
    for (const action of ['CONNECTION_OPEN','CONNECTION_RESUMED','SESSIONS_REPLACE','LOGIN_SUCCESS','LOGOUT']) {
      const fn = quietly(() => api.flux.onAction(action, () => {
        if(action==='LOGOUT') note('LOGOUT_EVENT auth='+String(authenticated() ?? 'unknown'));
        else if(['CONNECTION_OPEN','CONNECTION_RESUMED','LOGIN_SUCCESS'].includes(action))note(action);
        refresh();
      }));
      if (typeof fn === 'function') unsub.push(fn);
    }
    for (const [filter,callback] of [
      [()=>api.metro.filters.byFilePath('../discord_common/js/packages/analytics-utils/getSuperProperties.tsx'),trackProperties],
      [()=>api.metro.filters.byFilePath('modules/gateway/native/fast_connect.tsx'),trackFastModule],
      [()=>api.metro.filters.byProps('identifyWebSocket'),trackFastModule],
      [()=>api.metro.filters.byFilePath('modules/gateway/GatewaySocketSingleton.tsx'),moduleSocket],
      [()=>api.metro.filters.byFluxStore('GatewayConnection',true),trackGateway]
    ]) {
      const fn=quietly(()=>api.metro.onModuleLoaded(filter(),v=>{if(running){callback(v);refresh();}}));
      if(typeof fn==='function')unsub.push(fn);
    }
    const change = quietly(() => api.storage.onChange(e => e.store === settings.pluginId && (e.key === 'device' || e.key === null), () => { attempt = false; note('SETTING '+choice());refresh(); }));
    if (typeof change === 'function') unsub.push(change);
    try{timer = clock.setInterval(refresh,1200);}catch{note('TIMER_UNAVAILABLE');}
  }
  function stop() {
    running = false; attempt = false;
    if (timer !== undefined) quietly(()=>clock.clearInterval(timer));
    timer = undefined; clear(unsub); clear(patches);clear(fastPatches);fastPatched=new WeakMap();quietly(()=>propertyUnpatch?.());propertyUnpatch=undefined;propertiesModule=undefined;activeFastScope=null; quietly(()=>gatewayUnpatch?.());gatewayUnpatch=undefined;socket = gateway = undefined;source='none';status('inactive');
  }
  function rearm() {
    if (!running) {note('REARM_NOT_RUNNING');return;}
    paused = false;attempt=false;
    quietly(()=>{settings.paused=false;});
    note('ARMED_FOR_NEXT_IDENTIFY');refresh();
  }
  function diagnostic() {
    refresh();
    const sessions=store('Sessions');
    return [
      'Device Presence Fixed 1.1.6',
      'Plugin: '+(running?'started':'NOT STARTED (enable the plugin)'),
      'Selected: '+choice(),
      'Mode: browser-only / isolated Fast Connect',
      'Status: '+lastStatus,
      'Safety pause: '+(paused?'on':'off'),
      'Gateway: '+source+' / '+patches.length+' hooks',
      'Connected: '+String(connection() ?? 'unknown'),
      'Authentication: '+String(authenticated() ?? 'unknown'),
      'This phone: '+sessionPlatform(socket,sessions),
      'Account platforms: '+accountPlatforms(sessions),
      'IDENTIFY / target: '+stats.identify+' / '+stats.target,
      'RESUME / fast: '+stats.resume+' / '+stats.fast,
      'Early hooks / calls / changed: '+fastPatches.length+' / '+stats.fastCalls+' / '+stats.fastChanges,
      'Getter copies: '+stats.copyChanges,
      'Early call shape: '+lastFastShape,
      'Recent events:', ...logs.slice(-8)
    ].join('\n');
  }
  return { start,stop,refresh,rearm,diagnostic };
}

// Runtime UI for Unbound 1.0+.
const locales = unbound.i18n.createLocales({
  DEVICE:'Show this phone as', DEVICE_HINT:'Compatibility mode: changes only a copied browser label during identification. No global property writes or forced reconnect.',
  DESKTOP:'Desktop', WEB:'Web', MOBILE:'Mobile (actual device)', CONSOLE:'Console', VR:'VR (Meta Quest 3)',
  RETRY:'Apply on next identification', RETRY_HINT:'Re-enables a paused patch without disconnecting your account. An existing session cannot be changed immediately.',
  REFRESH:'View diagnostics', REFRESH_HINT:'Shows local Gateway activity and server-reported platforms. No tokens or session IDs.',
  CONF_DESKTOP:'This phone reports Desktop', CONF_WEB:'This phone reports Web', CONF_MOBILE:'This phone reports Mobile', CONF_OTHER:'This phone reports the selected device',
  REPORTED_DESKTOP:'Server still reports Desktop', REPORTED_WEB:'Server still reports Web', REPORTED_MOBILE:'Server still reports Mobile', REPORTED_OTHER:'Server reports a different device',
  MISSING:'Gateway hooks not available yet', WAITING:'Waiting for Discord to connect', UNKNOWN:'Could not verify this phone’s session',
  SAFETY:'Paused after an unconfirmed identification and authentication loss. Use Apply on next identification to retry.',
  AUTH:'Waiting for the next login or connection.', INACTIVE:'Plugin inactive'
});
const schema = {kind:'settings',properties:{
  device:{kind:'choice',displayAs:'radio',title:'DEVICE',subtitle:'DEVICE_HINT',default:'desktop',options:[{const:'desktop',title:'DESKTOP'},{const:'web',title:'WEB'},{const:'mobile',title:'MOBILE'},{const:'embedded',title:'CONSOLE'},{const:'vr',title:'VR'}]},
  diagnostic:{kind:'string',displayAs:'input',hidden:true,default:'inactive'},
  safetyPausedV2:{kind:'boolean',displayAs:'switch',hidden:true,default:false},
  retry:{kind:'button',displayAs:'button',title:'RETRY',subtitle:'RETRY_HINT',action:'retry'},
  refresh:{kind:'button',displayAs:'button',title:'REFRESH',subtitle:'REFRESH_HINT',action:'refresh'}
}};
const notices = {
  confDesktop:['CONF_DESKTOP','confirmed:desktop'],confWeb:['CONF_WEB','confirmed:web'],confMobile:['CONF_MOBILE','confirmed:mobile'],
  confOther:['CONF_OTHER','confirmed:embedded','confirmed:vr'],reportDesktop:['REPORTED_DESKTOP','reported:desktop'],reportWeb:['REPORTED_WEB','reported:web'],
  reportMobile:['REPORTED_MOBILE','reported:mobile'],reportOther:['REPORTED_OTHER','reported:embedded','reported:vr'],
  missing:['MISSING','missing'],waiting:['WAITING','waiting'],unknown:['UNKNOWN','unknown'],safety:['SAFETY','safety'],auth:['AUTH','auth'],inactive:['INACTIVE','inactive']
};
const predicates = {};
for (const [key,[title,...values]] of Object.entries(notices)) {
  schema.properties[key] = {kind:'notice',displayAs:'notice',title,visibleWhen:{predicate:true},tone:key.startsWith('conf')?'info':'warning'};
  predicates[key] = {visibleWhen:s=>values.includes(s.diagnostic)};
}
const defined = unbound.storage.define(schema);
const settings = defined.values;
const controller = createPresence(unbound, {get device(){return settings.device},get paused(){return settings.safetyPausedV2},set paused(v){settings.safetyPausedV2=v},pluginId:addon.id}, s=>{if(settings.diagnostic !== s)settings.diagnostic=s;}, {setInterval:(fn,ms)=>setInterval(fn,ms),clearInterval:id=>clearInterval(id)});
const actions = {retry:()=>{controller.rearm();ReactNative.Alert.alert('Device Presence Fixed','Ready for the next new identification. Discord was not disconnected.');},refresh:()=>ReactNative.Alert.alert('Device Presence Fixed',controller.diagnostic())};
return {SettingsPanel:()=>React.createElement(unbound.ui.SchemaPanel,{settings:defined,messages:locales.messages,useMessages:locales.useMessages,predicates,actions,pluginId:addon.id}),start:controller.start,stop:controller.stop};

}();return this.__plugin;}})