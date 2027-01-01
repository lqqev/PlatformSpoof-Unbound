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

function identifyAs(properties, device, identify) {
  if (!properties || !LABELS[device]) return identify();
  const original = quietly(() => properties.getSuperProperties());
  if (!record(original) || typeof original.browser !== 'string' || typeof original.device !== 'string') return identify();
  const saved = { browser: original.browser, device: original.device };
  try { properties.extendSuperProperties(LABELS[device]); }
  catch { quietly(() => properties.extendSuperProperties(saved)); return identify(); }
  try { return identify(); }
  finally { quietly(() => properties.extendSuperProperties(saved)); }
}

function rewriteIdentify(data, device) {
  if (!LABELS[device] || !record(data) || !record(data.properties)) return data;
  const p = data.properties;
  if (!own(p,'browser') && !own(p,'$browser') && !own(p,'device') && !own(p,'$device')) return data;
  const next = { ...p };
  for (const key of ['browser','$browser','device','$device']) {
    if (own(p,key) && typeof p[key] === 'string') next[key] = LABELS[device][key.replace('$','')];
  }
  if (Object.keys(next).every(k => next[k] === p[k])) return data;
  return { ...data, properties: next };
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

function createPresence(api, settings, onStatus, clock = globalThis) {
  let running = false, socket, patches = [], unsub = [], timer, pending = false, lastAttempt = null;
  let lastStatus = '', authLost = false, seenAuth = false;
  const store = name => quietly(() => api.flux.getStore(name, { lazy: false }));
  const find = (name, options) => quietly(() => api.metro.findByFilePath(name, options));
  const choice = () => known(settings.device) ? settings.device : 'desktop';
  const authenticated = () => quietly(() => store('Authentication')?.isAuthenticated?.());
  function status(s) { if (lastStatus !== s) { lastStatus = s; quietly(() => onStatus(s)); } }
  const clear = list => { for (const fn of list.splice(0)) quietly(() => fn?.()); };
  function permitted() {
    const auth = authenticated();
    if (auth === true) seenAuth = true;
    if (auth === false && seenAuth) { authLost = true; pending = false; }
    return auth !== false && !authLost;
  }
  function attach(next) {
    if (!next || next === socket || typeof next.isSessionEstablished !== 'function' || (typeof next.send !== 'function' && typeof next._doIdentify !== 'function')) return;
    clear(patches); socket = next;
    for (const method of ['_doIdentify','_doFastConnectIdentify']) {
      if (typeof next[method] !== 'function') continue;
      const remove = quietly(() => api.patcher.instead(next, method, ({original,args,this:self}) => {
        const properties = find('../discord_common/js/packages/analytics-utils/getSuperProperties.tsx', {interop:false,lazy:false})
          ?? quietly(() => api.metro.findByProps('getSuperProperties','extendSuperProperties',{interop:false,lazy:false}));
        if (!running || !permitted() || choice() === 'mobile') return original.apply(self,args);
        return identifyAs(properties, choice(), () => original.apply(self,args));
      }));
      if (typeof remove === 'function') patches.push(remove);
    }
    if (typeof next.send === 'function') {
      const remove = quietly(() => api.patcher.before(next,'send',({args}) => {
        if (!running || !permitted()) return;
        return quietly(() => rewriteArguments(args, choice()));
      }));
      if (typeof remove === 'function') patches.push(remove);
    }
  }
  function discover() {
    const gateway = store('GatewayConnection');
    const fromStore = quietly(() => gateway?.getSocket?.());
    const mod = find('modules/gateway/GatewaySocketSingleton.tsx',{lazy:false});
    for (const candidate of [fromStore,mod?.socket,mod?.default?.socket,mod?.default,mod]) {
      if (candidate && typeof candidate.isSessionEstablished === 'function' && (typeof candidate.send === 'function' || typeof candidate._doIdentify === 'function')) { attach(candidate); break; }
    }
  }
  function tick() {
    if (!running) return;
    discover();
    if (!permitted()) { status('auth'); return; }
    if (!socket || !patches.length) { status('missing'); return; }
    if (!quietly(() => socket.isSessionEstablished())) { status('waiting'); return; }
    const server = sessionPlatform(socket,store('Sessions'));
    const desired = choice();
    if (server === desired) { pending = false; status('confirmed:'+server); return; }
    if (!pending) { status(server === 'unknown' ? 'unknown' : 'reported:'+server); return; }
    // Never close a socket if the voice state or authentication state is unknown.
    const voiceStore = store('SelectedChannel');
    if (!voiceStore || typeof voiceStore.getVoiceChannelId !== 'function' || authenticated() !== true) { status('blocked'); return; }
    const voice = quietly(() => voiceStore.getVoiceChannelId());
    if (voice !== null) { status(voice ? 'voice' : 'blocked'); return; }
    if (server === 'unknown') { status('unknown'); return; }
    const ws = socket.webSocket ?? socket.ws ?? socket._ws;
    if (!ws || typeof ws.close !== 'function' || (typeof ws.readyState === 'number' && ws.readyState !== 1)) { status('blocked'); return; }
    // One explicit attempt only, even if the client automatically RESUMEs or the server rejects the label.
    pending = false;
    lastAttempt = Date.now();
    status('retrying');
    try { ws.close(1000,'Device presence changed'); } catch { status('blocked'); }
  }
  function refresh() { quietly(tick); }
  function start() {
    if (running) return;
    running = true; authLost = false; seenAuth = false; lastStatus = ''; lastAttempt = null;
    for (const action of ['CONNECTION_OPEN','CONNECTION_RESUMED','SESSIONS_REPLACE','VOICE_STATE_UPDATES','LOGOUT']) {
      const fn = quietly(() => api.flux.onAction(action, () => {
        if (action === 'LOGOUT') { authLost = true; pending = false; }
        refresh();
      }));
      if (typeof fn === 'function') unsub.push(fn);
    }
    const change = quietly(() => api.storage.onChange(e => e.store === settings.pluginId && (e.key === 'device' || e.key === null), () => { pending = false; refresh(); }));
    if (typeof change === 'function') unsub.push(change);
    timer = clock.setInterval(refresh,1200); refresh();
  }
  function stop() {
    running = false; pending = false;
    if (timer !== undefined) clock.clearInterval(timer);
    timer = undefined; clear(unsub); clear(patches); socket = undefined; status('inactive');
  }
  function requestRetry() {
    if (!running || authLost || (lastAttempt !== null && Date.now() - lastAttempt < 15000)) return;
    pending = true; refresh();
  }
  return { start,stop,refresh,requestRetry };
}

// Runtime UI for Unbound 1.0+.
const locales = unbound.i18n.createLocales({
  DEVICE:'Show this phone as', DEVICE_HINT:'Applies to new Gateway identifications. Other signed-in devices are unaffected.',
  DESKTOP:'Desktop', WEB:'Web', MOBILE:'Mobile (actual device)', CONSOLE:'Console', VR:'VR (Meta Quest 3)',
  RETRY:'Reconnect once', RETRY_HINT:'Optional: briefly disconnects Discord. May require signing in again. Waits until voice is idle.',
  CONFIRM:'Reconnect Discord once? This may require signing in again.',
  REFRESH:'Refresh diagnosis',
  CONF_DESKTOP:'This phone reports Desktop', CONF_WEB:'This phone reports Web', CONF_MOBILE:'This phone reports Mobile', CONF_OTHER:'This phone reports the selected device',
  REPORTED_DESKTOP:'Server still reports Desktop', REPORTED_WEB:'Server still reports Web', REPORTED_MOBILE:'Server still reports Mobile', REPORTED_OTHER:'Server reports a different device',
  MISSING:'Gateway hooks not available yet', WAITING:'Waiting for Discord to connect', UNKNOWN:'Could not verify this phone’s session',
  BLOCKED:'Reconnect paused: safe connection state unavailable', VOICE:'Reconnect will wait until you leave the voice call', RETRYING:'One reconnect requested',
  AUTH:'Authentication unavailable. No reconnect attempted.', INACTIVE:'Plugin inactive'
});
const schema = {kind:'settings',properties:{
  device:{kind:'choice',displayAs:'radio',title:'DEVICE',subtitle:'DEVICE_HINT',default:'desktop',options:[{const:'desktop',title:'DESKTOP'},{const:'web',title:'WEB'},{const:'mobile',title:'MOBILE'},{const:'embedded',title:'CONSOLE'},{const:'vr',title:'VR'}]},
  diagnostic:{kind:'string',displayAs:'input',hidden:true,default:'inactive'},
  retry:{kind:'button',displayAs:'button',title:'RETRY',subtitle:'RETRY_HINT',action:'retry',confirm:'CONFIRM'},
  refresh:{kind:'button',displayAs:'button',title:'REFRESH',action:'refresh'}
}};
const notices = {
  confDesktop:['CONF_DESKTOP','confirmed:desktop'],confWeb:['CONF_WEB','confirmed:web'],confMobile:['CONF_MOBILE','confirmed:mobile'],
  confOther:['CONF_OTHER','confirmed:embedded','confirmed:vr'],reportDesktop:['REPORTED_DESKTOP','reported:desktop'],reportWeb:['REPORTED_WEB','reported:web'],
  reportMobile:['REPORTED_MOBILE','reported:mobile'],reportOther:['REPORTED_OTHER','reported:embedded','reported:vr'],
  missing:['MISSING','missing'],waiting:['WAITING','waiting'],unknown:['UNKNOWN','unknown'],blocked:['BLOCKED','blocked'],voice:['VOICE','voice'],retrying:['RETRYING','retrying'],auth:['AUTH','auth'],inactive:['INACTIVE','inactive']
};
const predicates = {};
for (const [key,[title,...values]] of Object.entries(notices)) {
  schema.properties[key] = {kind:'notice',displayAs:'notice',title,visibleWhen:{predicate:true},tone:key.startsWith('conf')?'info':'warning'};
  predicates[key] = {visibleWhen:s=>values.includes(s.diagnostic)};
}
const defined = unbound.storage.define(schema);
const settings = defined.values;
const controller = createPresence(unbound, {get device(){return settings.device},pluginId:addon.id}, s=>{if(settings.diagnostic !== s)settings.diagnostic=s;});
const actions = {retry:()=>controller.requestRetry(),refresh:()=>controller.refresh()};
return {SettingsPanel:()=>React.createElement(unbound.ui.SchemaPanel,{settings:defined,messages:locales.messages,useMessages:locales.useMessages,predicates,actions,pluginId:addon.id}),start:controller.start,stop:controller.stop};

}();return this.__plugin;}})