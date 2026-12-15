const {Plugin,Notice,setIcon}=require('obsidian');
const FOLDERS=['5 EQUIP (Hộp Công Cụ)/Attachments (Tệp Đính Kèm)/Library (Thư Viện Hình)'];
const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').toLowerCase();
module.exports=class TrongDoLibrary extends Plugin{
 async onload(){
  this.panels=new Map();this.queued=false;this.alive=true;
  this.addCommand({id:'open-trong-do-library',name:'Mở Thư Viện Hình',callback:()=>{const target=this.app.workspace.activeLeaf?.view?.getViewType?.()==='excalidraw'?this.app.workspace.activeLeaf.view:this.app.workspace.getLeavesOfType('excalidraw')[0]?.view;if(target)this.toggle(target,true);else new Notice('Mở một bản vẽ Excalidraw trước nhé.');}});
  this.observer=new MutationObserver(()=>{if(this.queued||!this.alive)return;this.queued=true;requestAnimationFrame(()=>{this.queued=false;if(this.alive)this.attach();});});
  this.observer.observe(document.body,{childList:true,subtree:true});
  this.registerEvent(this.app.workspace.on('layout-change',()=>this.attach()));this.attach();
 }
 attach(){for(const leaf of this.app.workspace.getLeavesOfType('excalidraw')){
  const v=leaf.view;const bar=v.containerEl.querySelector('.tray-misc-tools-container');
  if(!bar||bar.querySelector('.tdl-trigger'))continue;
  const b=bar.createEl('button',{cls:'ToolIcon ToolIcon_size_medium tdl-trigger',attr:{type:'button','aria-label':'Thư Viện Hình',title:'Thư Viện Hình — Thư viện hình của bạn'}});
  setIcon(b,'smile');b.addEventListener('pointerdown',e=>e.stopPropagation());b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();this.toggle(v);});
 }}
 files(){return this.app.vault.getFiles().filter(f=>FOLDERS.some(folder=>f.path.startsWith(folder+'/'))&&['png','webp','jpg','jpeg'].includes(f.extension.toLowerCase())).sort((a,b)=>a.basename.localeCompare(b.basename,'vi'));}
 toggle(v,force=false){if(this.panels.has(v)&&!force){this.close(v);return;}
  if(this.panels.has(v))return;
  v.excalidrawAPI?.toggleSidebar({name:'library',force:false});
  const host=v.contentEl||v.containerEl;const panel=host.createDiv({cls:'tdl-panel'});this.panels.set(v,panel);
  panel.addEventListener('pointerdown',e=>e.stopPropagation());
  const header=panel.createDiv({cls:'tdl-header'});const title=header.createDiv();title.createEl('h2',{text:'Thư Viện Hình'});title.createEl('div',{text:'Bỏ ảnh vào 5 EQUIP/Attachments/Library (Thư Viện Hình)',cls:'tdl-subtitle'});
  const close=header.createEl('button',{cls:'tdl-close',attr:{'aria-label':'Đóng thư viện',title:'Đóng'}});setIcon(close,'x');close.onclick=()=>this.close(v);
  const search=panel.createEl('input',{cls:'tdl-search',attr:{type:'search',placeholder:'Tìm hình: tăng trưởng, WHO, đòn bẩy…','aria-label':'Tìm trong Thư Viện Hình'}});
  const collection=panel.createEl('select',{cls:'tdl-collection',attr:{'aria-label':'Chọn bộ hình'}});collection.createEl('option',{text:'Tất cả bộ hình',value:''});const meta=panel.createDiv({cls:'tdl-meta'});const grid=panel.createDiv({cls:'tdl-grid'});
  const render=()=>{grid.empty();const q=normalize(search.value);const files=this.files().filter(f=>normalize(f.basename).includes(q)&&(!collection.value||f.path.includes(collection.value)));meta.setText(`${files.length} hình · Bấm hình để chèn`);
   if(!files.length)grid.createDiv({cls:'tdl-empty',text:'Chưa có hình. Thả ảnh (png, jpg, webp) vào thư mục Library (Thư Viện Hình) rồi mở lại.'});
   for(const file of files){const card=grid.createEl('button',{cls:'tdl-card',attr:{title:'Chèn '+file.basename,'aria-label':'Chèn '+file.basename}});card.createEl('img',{attr:{src:this.app.vault.getResourcePath(file),alt:file.basename,loading:'lazy',draggable:'false'}});card.createEl('span',{text:file.basename});card.onclick=async()=>{if(card.disabled)return;card.disabled=true;try{await this.insert(v,file);new Notice('Đã chèn: '+file.basename);}catch(err){console.error('Thư Viện Hình:',err);new Notice('Chưa chèn được hình: '+err.message);}finally{card.disabled=false;}};}
  };search.addEventListener('input',render);collection.addEventListener('change',render);render();v.containerEl.querySelector('.tdl-trigger')?.classList.add('tdl-active');search.focus();
 }
 close(v){this.panels.get(v)?.remove();this.panels.delete(v);v.containerEl.querySelector('.tdl-trigger')?.classList.remove('tdl-active');}
 async insert(v,file){const plugin=this.app.plugins.plugins['obsidian-excalidraw-plugin'];if(!plugin?.ea||!v.excalidrawAPI)throw Error('Bản vẽ chưa sẵn sàng.');const ea=plugin.ea.getAPI(v);try{ea.setView(v);ea.clear();const state=v.excalidrawAPI.getAppState();const zoom=state.zoom.value;const width=state.width||v.containerEl.clientWidth;const height=state.height||v.containerEl.clientHeight;const panelWidth=this.panels.get(v)?.offsetWidth||0;const x=(Math.max(160,width-panelWidth)/2)/zoom-state.scrollX;const y=(height/2)/zoom-state.scrollY;const id=await ea.addImage(x,y,file,false,false);if(!id)throw Error('Không đọc được ảnh.');const el=ea.getElement(id);const factor=180/el.width;el.width=180;el.height*=factor;el.x=x-el.width/2;el.y=y-el.height/2;await ea.addElementsToView(false,true,true);v.excalidrawAPI.updateScene({appState:{selectedElementIds:{[id]:true}}});return id;}finally{ea.destroy?.();}}
 onunload(){this.alive=false;this.observer?.disconnect();for(const v of [...this.panels.keys()])this.close(v);document.querySelectorAll('.tdl-trigger').forEach(e=>e.remove());}
};
