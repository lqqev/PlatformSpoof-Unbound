// Runtime UI for Unbound 1.0+.
const locales = unbound.i18n.createLocales({
  DEVICE:'Show this phone as', DEVICE_HINT:'Applies to new Gateway identifications. Other signed-in devices are unaffected.',
  DESKTOP:'Desktop', WEB:'Web', MOBILE:'Mobile (actual device)', CONSOLE:'Console', VR:'VR (Meta Quest 3)',
  RETRY:'Reconnect once', RETRY_HINT:'Optional: briefly disconnects Discord. May require signing in again. Waits until voice is idle.',
  CONFIRM:'Reconnect Discord once? This may require signing in again.',
  REFRESH:'View diagnostics', REFRESH_HINT:'Shows local Gateway activity and server-reported platforms. No tokens or session IDs.',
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
  refresh:{kind:'button',displayAs:'button',title:'REFRESH',subtitle:'REFRESH_HINT',action:'refresh'}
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
const controller = createPresence(unbound, {get device(){return settings.device},pluginId:addon.id}, s=>{if(settings.diagnostic !== s)settings.diagnostic=s;}, {setInterval:(fn,ms)=>setInterval(fn,ms),clearInterval:id=>clearInterval(id)});
const actions = {retry:()=>controller.requestRetry(),refresh:()=>ReactNative.Alert.alert('Device Presence Fixed',controller.diagnostic())};
return {SettingsPanel:()=>React.createElement(unbound.ui.SchemaPanel,{settings:defined,messages:locales.messages,useMessages:locales.useMessages,predicates,actions,pluginId:addon.id}),start:controller.start,stop:controller.stop};
