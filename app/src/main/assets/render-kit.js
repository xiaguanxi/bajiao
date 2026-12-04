// Rendering helpers: icon hydration that skips existing SVGs, and an in-place DOM morph
// so background progress updates patch the page instead of rebuilding it.
(()=>{
'use strict';
const iconCache=new Map();
const iconKey=name=>name.replace(/(^|-)(\w)/g,(m,dash,c)=>c.toUpperCase());
function iconSvg(name){
 let svg=iconCache.get(name);
 if(svg===undefined){
  const node=window.lucide?.icons?.[iconKey(name)];
  svg=node?window.lucide.createElement(node,{'data-lucide':name,'aria-hidden':'true',width:20,height:20,class:'lucide lucide-'+name}):null;
  iconCache.set(name,svg);
 }
 return svg?svg.cloneNode(true):null;
}
// Converts only <i data-lucide> placeholders; lucide.createIcons() would also rebuild every rendered SVG.
function hydrateIcons(root=document){
 const list=root.querySelectorAll('i[data-lucide]');
 for(const el of list){
  const svg=iconSvg(el.getAttribute('data-lucide'));
  if(!svg)continue;
  for(const {name,value} of Array.from(el.attributes)){
   if(name==='class')svg.setAttribute('class',svg.getAttribute('class')+' '+value);
   else if(name!=='data-lucide')svg.setAttribute(name,value);
  }
  el.replaceWith(svg);
 }
 return list.length;
}
const KEY_ATTRS=['data-key','data-task-id','data-chapter-id','data-segstream'];
function keyOf(node){
 if(node.nodeType!==1)return '';
 if(node.id)return '#'+node.id;
 for(const name of KEY_ATTRS){const value=node.getAttribute(name);if(value!=null)return name+'='+value;}
 return '';
}
const sameKind=(a,b)=>a.nodeType===b.nodeType&&a.nodeName===b.nodeName&&keyOf(a)===keyOf(b);
// Form controls, SVG and opaque nodes are swapped whole: their live state lives outside markup.
const SWAP=/^(INPUT|TEXTAREA|SELECT|OPTION|svg|VIDEO|AUDIO|CANVAS|IFRAME)$/;
function syncAttributes(el,next){
 for(const {name} of Array.from(el.attributes))if(!next.hasAttribute(name))el.removeAttribute(name);
 for(const {name,value} of Array.from(next.attributes))if(el.getAttribute(name)!==value)el.setAttribute(name,value);
}
function morphNode(el,next,opaque){
 if(el.nodeType!==1){if(el.nodeValue!==next.nodeValue)el.nodeValue=next.nodeValue;return;}
 if(el.isEqualNode(next))return;
 if(SWAP.test(el.nodeName)||opaque?.(el)){el.replaceWith(next);return;}
 syncAttributes(el,next);
 morphChildren(el,next,opaque);
}
function findLater(start,next){
 const key=keyOf(next);if(!key)return null;
 for(let node=start;node;node=node.nextSibling)if(sameKind(node,next))return node;
 return null;
}
// Updates parent's children to match source's children, reusing nodes by position or key.
function morphChildren(parent,source,opaque){
 let cur=parent.firstChild;
 for(const next of Array.from(source.childNodes)){
  if(cur&&sameKind(cur,next)){const following=cur.nextSibling;morphNode(cur,next,opaque);cur=following;continue;}
  const match=cur&&findLater(cur.nextSibling,next);
  if(match){parent.insertBefore(match,cur);morphNode(match,next,opaque);continue;}
  parent.insertBefore(next,cur);
 }
 while(cur){const following=cur.nextSibling;cur.remove();cur=following;}
}
window.BajiaoRenderKit={hydrateIcons,morphChildren};
})();
