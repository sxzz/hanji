import { DEFAULT_LOCALE, LOCALES } from '../locales/index.ts'
import { THEME_COLOR_DARK, THEME_COLOR_LIGHT } from '#shared/brand.ts'
import { COLUMNS, DEFAULT_HIDDEN_COLUMNS, REGIONS } from '#shared/types.ts'
import {
  FLAGS_KEY,
  HIDDEN_KEY,
  LOCALE_KEY,
  OUTLINE_KEY,
  RESTORING_ATTRIBUTE,
} from './preference-restore.ts'
import { COLOR_KEY, STYLE_KEY } from './theme.ts'

const RESTORE_TIMEOUT_MS = 4000
const json = JSON.stringify

/**
 * Runs in <head> before first paint, also in the client-only 200.html and
 * 404.html shells that never render app.vue. It applies the stored style and
 * colour scheme directly. Translations and column projection belong to Vue, so
 * when the SSG defaults would be visibly wrong it only hides the page until
 * the client reveals it; the timeout covers an app bundle that fails to load.
 * Values written by older builds may still carry JSON quotes, hence `g`.
 */
export const HEAD_SCRIPT = `
try{
var d=document.documentElement,o=d.lang,g=function(k){var v=localStorage.getItem(k);return v===null?'':v.replace(/^"|"$/g,'')};
var s=g(${json(STYLE_KEY)});if(s==='sans'||s==='serif')d.dataset.style=s;
var t=g(${json(COLOR_KEY)}),dark=t==='dark'||(t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches);if(dark)d.classList.add('dark');
var m=document.querySelectorAll('meta[name="theme-color"]');for(var i=0;i<m.length;i++)m[i].content=dark?${json(THEME_COLOR_DARK)}:${json(THEME_COLOR_LIGHT)};
var a=${json(LOCALES)},l=g(${json(LOCALE_KEY)}),w='';
if(a.indexOf(l)>=0)w=l;else{var n=navigator.languages||[navigator.language||''];for(var i=0;i<n.length;i++){var x=String(n[i]).toLowerCase(),b=x.split('-'),z=b[0];if(z==='en'){w='en-US';break}if(z==='ja'){w='ja-JP';break}if(z==='ko'){w='ko-KR';break}if(z==='zh'){w=b.indexOf('hk')>=0||b.indexOf('mo')>=0?'zh-HK':b.indexOf('tw')>=0||b.indexOf('hant')>=0?'zh-TW':'zh-CN';break}}}
var p=!!w&&w!==${json(DEFAULT_LOCALE)};
if(g(${json(FLAGS_KEY)})==='true'||g(${json(OUTLINE_KEY)})==='true')p=true;
var h,r=localStorage.getItem(${json(HIDDEN_KEY)});try{h=r===null?${json(DEFAULT_HIDDEN_COLUMNS)}:JSON.parse(r)}catch(e){h=${json(DEFAULT_HIDDEN_COLUMNS)}}if(!Array.isArray(h))h=${json(DEFAULT_HIDDEN_COLUMNS)};
h=${json(COLUMNS)}.filter(function(k){return h.indexOf(k)>=0});
if(${json(REGIONS)}.every(function(k){return h.indexOf(k)>=0}))h=${json(DEFAULT_HIDDEN_COLUMNS)};
if(h.length!==${DEFAULT_HIDDEN_COLUMNS.length}||h.some(function(k,i){return k!==${json(DEFAULT_HIDDEN_COLUMNS)}[i]}))p=true;
if(p){if(w)d.lang=w;d.setAttribute(${json(RESTORING_ATTRIBUTE)},'');setTimeout(function(){if(d.hasAttribute(${json(RESTORING_ATTRIBUTE)})){d.lang=o;d.removeAttribute(${json(RESTORING_ATTRIBUTE)})}},${RESTORE_TIMEOUT_MS})}
}catch(e){}`
