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
  lastFast:{kind:"string",displayAs:"input",hidden:true,default:""},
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
const controller = createPresence(unbound, {get lastFast(){return settings.lastFast},set lastFast(v){settings.lastFast=v},get device(){return settings.device},get paused(){return settings.safetyPausedV2},set paused(v){settings.safetyPausedV2=v},pluginId:addon.id}, s=>{if(settings.diagnostic !== s)settings.diagnostic=s;}, {setInterval:(fn,ms)=>setInterval(fn,ms),clearInterval:id=>clearInterval(id)});
const actions = {retry:()=>{controller.rearm();ReactNative.Alert.alert('Device Presence Fixed','Ready for the next new identification. Discord was not disconnected.');},refresh:()=>ReactNative.Alert.alert('Device Presence Fixed',controller.diagnostic())};
return {SettingsPanel:()=>React.createElement(unbound.ui.SchemaPanel,{settings:defined,messages:locales.messages,useMessages:locales.useMessages,predicates,actions,pluginId:addon.id}),start:controller.start,stop:controller.stop};
