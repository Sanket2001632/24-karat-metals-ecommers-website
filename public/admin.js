const $=s=>document.querySelector(s);
let csrfToken='';
let sessionToken='';try{sessionToken=localStorage.getItem('24km-admin-sid')||sessionStorage.getItem('24km-admin-sid')||sessionStorage.getItem('24km-sid')||'';}catch{}
function saveSessionToken(token){sessionToken=token||'';try{if(sessionToken){localStorage.setItem('24km-admin-sid',sessionToken);sessionStorage.setItem('24km-admin-sid',sessionToken);}else{localStorage.removeItem('24km-admin-sid');sessionStorage.removeItem('24km-admin-sid');sessionStorage.removeItem('24km-sid');}}catch{}}
const PRODUCT_DRAFT_KEY='24km-admin-product-draft';
const money=n=>'₹'+Number(n||0).toLocaleString('en-IN');
async function api(path,options={}){
 const headers={...(options.headers||{})};if(!(options.body instanceof FormData))headers['Content-Type']='application/json';
 if(sessionToken)headers['X-Session-Token']=sessionToken;
 if(options.method&&options.method!=='GET')headers['X-CSRF-Token']=csrfToken;
 const response=await fetch('/api/'+path,{credentials:'same-origin',...options,headers});
 const rawText=await response.text();
 let body=null;try{body=rawText?JSON.parse(rawText):null;}catch{}
 if(!body||typeof body!=='object'){
  const ct=response.headers.get('content-type')||'unknown';
  throw new Error(`Unexpected server response (HTTP ${response.status}, ${ct}). Please refresh the page and try again.`);
 }
 if(!response.ok||!body.success)throw new Error(body.error?.message||'The request failed.');return body.data;
}
async function refreshCsrf(){const data=await api('csrf');csrfToken=data.token;if(data.sessionToken)saveSessionToken(data.sessionToken);}
const STOREFRONT_SYNC_CHANNEL='24km-storefront-sync';
const STOREFRONT_SYNC_KEY='24km-store-sync-ts';
let storefrontSyncChannel=null;
try{if(typeof BroadcastChannel==='function')storefrontSyncChannel=new BroadcastChannel(STOREFRONT_SYNC_CHANNEL);}catch{}
function notifyStorefrontUpdated(scopes=['all']){
 const payload={ts:Date.now(),scopes:Array.isArray(scopes)?scopes:[scopes]};
 try{storefrontSyncChannel?.postMessage(payload);}catch{}
 try{localStorage.setItem(STOREFRONT_SYNC_KEY,JSON.stringify(payload));}catch{}
}
function adminToast(msg,isError=false){const el=$('#toast');if(!el||!msg)return;el.textContent=msg;el.classList.toggle('is-success',!isError);el.classList.toggle('is-error',Boolean(isError));el.classList.add('show');clearTimeout(adminToast.timer);adminToast.timer=setTimeout(()=>el.classList.remove('show'),3200);}
function showStatus(id,message,isError=false,{linkStorefront=true}={}){const el=$(id);if(!el)return;el.classList.remove('admin-ok','admin-error','admin-note');if(!message){el.textContent='';return;}el.classList.add(isError?'admin-error':'admin-ok');if(!isError&&linkStorefront&&id!=='#loginMessage'){el.innerHTML=`<span>✓ ${escapeText(message)}</span><a class="admin-ok-link" href="/" target="_blank" rel="noopener noreferrer">View live storefront ↗</a>`;}else{el.textContent=message;}const r=el.getBoundingClientRect();if(r.top<72||r.bottom>window.innerHeight){el.scrollIntoView({behavior:'smooth',block:'nearest'});}}
function showError(id,message){showStatus(id,message,Boolean(message),{linkStorefront:false});}
function adminConfirm({title='Confirm action',message='',confirmLabel='Confirm',danger=true}={}){
 const modal=$('#adminConfirmModal'),titleEl=$('#adminConfirmTitle'),msgEl=$('#adminConfirmMessage'),okBtn=$('#adminConfirmOk'),cancelBtn=$('#adminConfirmCancel');
 if(!modal||!titleEl||!msgEl||!okBtn||!cancelBtn)return Promise.resolve(true);
 titleEl.textContent=title;
 msgEl.textContent=message;
 okBtn.textContent=confirmLabel;
 okBtn.classList.toggle('admin-danger-btn',Boolean(danger));
 modal.classList.remove('admin-hidden');
 okBtn.focus();
 return new Promise(resolve=>{
  const cleanup=result=>{
   modal.classList.add('admin-hidden');
   okBtn.removeEventListener('click',onOk);
   cancelBtn.removeEventListener('click',onCancel);
   modal.removeEventListener('click',onBackdrop);
   document.removeEventListener('keydown',onKey);
   resolve(result);
  };
  const onOk=()=>cleanup(true);
  const onCancel=()=>cleanup(false);
  const onBackdrop=e=>{if(e.target===modal)cleanup(false);};
  const onKey=e=>{if(e.key==='Escape')cleanup(false);};
  okBtn.addEventListener('click',onOk);
  cancelBtn.addEventListener('click',onCancel);
  modal.addEventListener('click',onBackdrop);
  document.addEventListener('keydown',onKey);
 });
}
const adminPageInfo={
  overview:['STORE OVERVIEW','Dashboard','Manage your store from one workspace.'],
  orders:['SALES','Orders','Review customer purchases and update their fulfilment status.'],
  banners:['STOREFRONT','Banners & Highlights','Edit the top hero banner, storefront highlight cards, and promotional banners.'],
  products:['CATALOGUE','Add a product','Create or edit a product listing for your storefront.'],
  catalogue:['CATALOGUE','Catalogue management','Manage product listings, Shop by category images, and publication status.'],
  inventory:['OPERATIONS','Inventory','Record stock movements with a reason for every adjustment.'],
  filters:['STOREFRONT','Filter sidepanel & hierarchy','Edit sidebar headings, section order, category/material options, and Amazon-style drill-down hierarchy.'],
  theme:['STOREFRONT','Store theme, palette & WhatsApp','Customise Metal Idols colour families, text & typography, backgrounds, header, banners, footer, and WhatsApp chat.'],
  integrations:['RUNTIME & GATEWAYS','Environment, Payment & Delivery','Monitor server environment variables & key readiness, and configure storefront payment and shipping rules.']
};
function setupAdminPages(){const source=$('#dashboardTop');if(!source)return;const content=$('.admin-content'),heading=source.querySelector('.admin-page-heading'),metrics=$('#metrics'),alertsPanel=$('#lowStockAlertsPanel');const definitions={overview:[],orders:['ordersPanel'],banners:['heroBannerPanel','trustStripPanel','bannersPanel'],products:['productEditorPanel'],catalogue:['cataloguePanel'],filters:['filterSidebarPanel'],inventory:['inventoryPanel'],theme:['themePanel'],integrations:['integrationsPanel']};const root=document.createElement('div');root.id='adminPageViews';if(heading)content.insertBefore(heading,source);content.insertBefore(root,source);for(const [name,panels] of Object.entries(definitions)){const page=document.createElement('section');page.className='admin-view-page';page.dataset.adminPage=name;page.id=`adminView-${name}`;if(name==='overview'){page.append(metrics);if(alertsPanel)page.append(alertsPanel);const shortcuts=document.createElement('div');shortcuts.className='admin-shortcuts';shortcuts.innerHTML='<a href="#banners" data-admin-route="banners"><span>❖</span><strong>Banners &amp; Highlight cards</strong><small>Edit hero slides, 4 trust cards, and store banners.</small></a><a href="#orders" data-admin-route="orders"><span>▤</span><strong>Review orders</strong><small>Check recent purchases and fulfilment updates.</small></a><a href="#products" data-admin-route="products"><span>＋</span><strong>Add a product</strong><small>Create a new product listing for your catalogue.</small></a><a href="#catalogue" data-admin-route="catalogue"><span>◇</span><strong>Catalogue &amp; category images</strong><small>Upload Shop by category photos, update stock, and publish.</small></a><a href="#filters" data-admin-route="filters"><span>⫶</span><strong>Filter sidepanel &amp; hierarchy</strong><small>Edit filters, reorder sections, and set Brass → Category drill-down.</small></a><a href="#integrations" data-admin-route="integrations"><span>⚙</span><strong>Env, Payment &amp; Delivery</strong><small>Check server environment status and set payment &amp; shipping rules.</small></a>';page.append(shortcuts);}for(const id of panels){const panel=document.getElementById(id);if(panel)page.append(panel);}root.append(page);}source.remove();}
function showAdminPage(name=location.hash.replace(/^#/,'')){if(!adminPageInfo[name])name='overview';document.querySelectorAll('[data-admin-page]').forEach(page=>page.classList.toggle('admin-page-hidden',page.dataset.adminPage!==name));document.querySelectorAll('[data-admin-route]').forEach(link=>link.classList.toggle('active',link.dataset.adminRoute===name));const [kicker,title,description]=adminPageInfo[name];const heading=$('.admin-page-heading');if(heading){heading.querySelector('.section-kicker').textContent=kicker;heading.querySelector('h1').textContent=title;heading.querySelector('p').textContent=description;}document.title=`${title} · 24 Karat Metals Admin`;}
setupAdminPages();showAdminPage();window.addEventListener('hashchange',()=>showAdminPage());
function adminState(signedIn){$('#loginPanel').classList.toggle('admin-hidden',signedIn);$('#dashboard').classList.toggle('admin-hidden',!signedIn);$('#logoutButton').classList.toggle('admin-hidden',!signedIn)}
let adminLowStockState={threshold:5,enabled:true,lowStock:0,outOfStock:0,products:[]};
let showLowStockProductsOnly=false;
function isProductLowStock(p){return Boolean(p&&p.status!=='archived'&&Number(p.stock)<Number(adminLowStockState.threshold||5));}
function computeLowStockFromState(counts=null){
 if(counts){
  adminLowStockState={
   threshold:Number(counts.low_stock_threshold||5),
   enabled:counts.low_stock_alerts_enabled!==false,
   lowStock:Number(counts.low_stock||0),
   outOfStock:Number(counts.out_of_stock||0),
   products:Array.isArray(counts.low_stock_products)?counts.low_stock_products:[]
  };
 }
 return adminLowStockState;
}
function renderDashboardMetrics(counts){
 const el=$('#metrics');
 if(!el)return;
 const threshold=Number(adminLowStockState.threshold||5);
 const enabled=Boolean(adminLowStockState.enabled);
 const lowCount=Number(counts?.low_stock??adminLowStockState.lowStock??0);
 const outCount=Number(counts?.out_of_stock??adminLowStockState.outOfStock??0);
 const lowClass=enabled&&outCount>0?'is-critical is-clickable':(enabled&&lowCount>0?'is-alert is-clickable':'is-clickable');
 const lowSub=!enabled
  ?`Threshold: < ${threshold} units (alerts paused)`
  :lowCount===0
   ?`Threshold: < ${threshold} units · All healthy`
   :outCount>0
    ?`Below ${threshold} units · ${outCount} out of stock`
    :`Below ${threshold} units · Click to inspect`;
 el.innerHTML=[
  {label:'Products',value:counts?.products??(window.adminProducts?.length||0),sub:'Total catalogue listings',extraClass:'',attrs:''},
  {label:'Published',value:counts?.published??((window.adminProducts||[]).filter(p=>p.status==='published').length),sub:'Visible on storefront',extraClass:'',attrs:''},
  {label:'Low stock alerts',value:lowCount,sub:lowSub,extraClass:lowClass,attrs:'data-jump-low-stock="1" title="Inspect low-stock products and alert threshold"'},
  {label:'Orders awaiting action',value:counts?.pending_orders??0,sub:'Pending, confirmed or processing',extraClass:'',attrs:''}
 ].map(m=>`<div class="metric ${m.extraClass}" ${m.attrs}><small>${escapeText(m.label)}</small><strong>${Number(m.value||0).toLocaleString('en-IN')}</strong><span class="metric-sub">${escapeText(m.sub)}</span></div>`).join('');
}
function syncInventorySelectOptions(products){
 const sel=$('#inventoryProduct');
 if(!sel)return;
 const prev=sel.value;
 const threshold=Number(adminLowStockState.threshold||5);
 const enabled=Boolean(adminLowStockState.enabled);
 sel.innerHTML=(Array.isArray(products)?products:[]).map(p=>{
  const stk=Number(p.stock||0);
  const tag=enabled&&p.status!=='archived'&&stk<threshold?(stk<=0?' · [OUT OF STOCK]':' · [LOW STOCK]'):'';
  return `<option value="${p.id}">${escapeText(p.name)} · ${stk} in stock${tag}</option>`;
 }).join('');
 if(prev&&[...sel.options].some(o=>o.value===prev))sel.value=prev;
}
function syncLowStockCatalogueBanner(){
 const list=Array.isArray(window.adminProducts)?window.adminProducts:[];
 const lowList=list.filter(isProductLowStock);
 const lowCount=lowList.length;
 const threshold=Number(adminLowStockState.threshold||5);
 const enabled=Boolean(adminLowStockState.enabled);
 if(lowCount===0&&showLowStockProductsOnly)showLowStockProductsOnly=false;
 const toggleBtn=$('#toggleLowStockProductsBtn');
 if(toggleBtn){
  toggleBtn.textContent=showLowStockProductsOnly
   ?`Filter: Low stock only (${lowCount})`
   :`Filter: Low stock < ${threshold} (${lowCount})`;
  toggleBtn.setAttribute('aria-pressed',showLowStockProductsOnly?'true':'false');
 }
 const banner=$('#lowStockCatalogueBanner');
 const bannerText=$('#lowStockCatalogueBannerText');
 const viewBtn=$('#viewLowStockOnlyBtn');
 if(banner&&bannerText){
  const shouldShow=enabled&&lowCount>0;
  banner.classList.toggle('admin-hidden',!shouldShow);
  if(shouldShow){
   const outCount=lowList.filter(p=>Number(p.stock)<=0).length;
   const outNote=outCount>0?` (${outCount} out of stock)`:'';
   bannerText.textContent=`⚠ Low-stock alert: ${lowCount} active ${lowCount===1?'product has':'products have'} fewer than ${threshold} units in stock${outNote}.`;
   if(viewBtn)viewBtn.textContent=showLowStockProductsOnly?'Show all products':'Show low stock only';
  }
 }
}
function renderLowStockAlertSystem(){
 const state=adminLowStockState;
 const threshold=Number(state.threshold||5);
 const enabled=Boolean(state.enabled);
 const alerts=Array.isArray(state.products)?state.products:[];
 const lowCount=alerts.length;
 const outCount=alerts.filter(p=>Number(p.stock)<=0).length;

 if($('#overviewThresholdInput'))$('#overviewThresholdInput').value=String(threshold);
 if($('#inventoryThresholdInput'))$('#inventoryThresholdInput').value=String(threshold);
 if($('#overviewAlertsEnabledToggle'))$('#overviewAlertsEnabledToggle').checked=enabled;
 if($('#inventoryAlertsEnabledToggle'))$('#inventoryAlertsEnabledToggle').checked=enabled;
 if($('#overviewAlertsEnabledText'))$('#overviewAlertsEnabledText').textContent=enabled?'On':'Off';
 if($('#inventoryAlertsEnabledText'))$('#inventoryAlertsEnabledText').textContent=enabled?'On':'Off';

 const panel=$('#lowStockAlertsPanel');
 if(panel){
  panel.classList.toggle('is-critical-active',enabled&&outCount>0);
  panel.classList.toggle('is-alert-active',enabled&&lowCount>0&&outCount===0);
 }
 const badge=$('#overviewLowStockBadge');
 if(badge){
  badge.className='low-stock-badge '+(
   !enabled?'is-paused':(outCount>0?'is-critical':(lowCount>0?'is-warning':'is-ok'))
  );
  badge.textContent=!enabled
   ?`Alerts paused (${lowCount} below ${threshold})`
   :lowCount===0
    ?`All stocked (>= ${threshold})`
    :outCount>0
     ?`${lowCount} alerts · ${outCount} out of stock`
     :`${lowCount} low-stock ${lowCount===1?'alert':'alerts'}`;
 }
 const sub=$('#overviewLowStockSub');
 if(sub){
  sub.textContent=enabled
   ?`Automatically highlighting active products with stock quantities strictly below ${threshold} ${threshold===1?'unit':'units'}.`
   :`Automated alert banners are currently paused. Threshold remains configured at ${threshold} ${threshold===1?'unit':'units'}.`;
 }
 const listWrap=$('#overviewLowStockList');
 if(listWrap){
  if(!enabled){
   listWrap.innerHTML=`<div class="low-stock-empty-note is-paused">Automated alert highlighting is paused. ${lowCount} active ${lowCount===1?'product is':'products are'} currently below ${threshold} units. Turn alerts back On and save to re-enable banners.</div>`;
  }else if(alerts.length===0){
   listWrap.innerHTML=`<div class="low-stock-empty-note">✓ All non-archived products have ${threshold} or more units in stock.</div>`;
  }else{
   listWrap.innerHTML=`<div class="low-stock-list-wrap"><table><thead><tr><th>Product</th><th>SKU</th><th>Status</th><th>Stock level</th><th>Actions</th></tr></thead><tbody>${alerts.map(p=>{
    const stk=Number(p.stock||0);
    const isOut=stk<=0;
    const rowCls=isOut?'is-out-of-stock-row':'is-low-stock-row';
    const pill=isOut
     ?`<span class="admin-stock-pill is-out">0 · Out of stock</span>`
     :`<span class="admin-stock-pill is-low">${stk} left (&lt; ${threshold})</span>`;
    return `<tr class="${rowCls}"><td><strong>${escapeText(p.name)}</strong><br><small>${escapeText(p.category_name||'Uncategorized')}</small></td><td>${escapeText(p.sku)}</td><td>${escapeText(p.status)}</td><td>${pill}</td><td><button type="button" class="secondary-button" data-restock-product="${p.id}">Restock →</button> <button type="button" class="secondary-button" data-edit-product="${p.id}">Edit</button></td></tr>`;
   }).join('')}</tbody></table></div>`;
  }
 }

 const invBadge=$('#inventoryLowStockBadge');
 if(invBadge){
  invBadge.className='low-stock-badge '+(
   !enabled?'is-paused':(outCount>0?'is-critical':(lowCount>0?'is-warning':'is-ok'))
  );
  invBadge.textContent=!enabled?'Paused':(lowCount>0?`${lowCount} below ${threshold}`:`All >= ${threshold}`);
 }
 const invList=$('#inventoryLowStockList');
 if(invList){
  if(!enabled){
   invList.innerHTML=`<div class="low-stock-empty-note is-paused">Automated alerts paused (${lowCount} below ${threshold} units).</div>`;
  }else if(alerts.length===0){
   invList.innerHTML=`<div class="low-stock-empty-note">✓ Every active product has at least ${threshold} units.</div>`;
  }else{
   invList.innerHTML=alerts.slice(0,8).map(p=>{
    const stk=Number(p.stock||0);
    const isOut=stk<=0;
    return `<div class="inventory-alert-mini-row ${isOut?'is-out':''}"><div class="inventory-alert-mini-meta"><strong>${escapeText(p.name)}</strong><small>SKU: ${escapeText(p.sku)} · ${isOut?'Out of stock (0 units)':`${stk} units remaining (threshold: ${threshold})`}</small></div><button type="button" class="secondary-button" data-restock-product="${p.id}">Restock</button></div>`;
   }).join('')+(alerts.length>8?`<p class="admin-note" style="margin:0">+ ${alerts.length-8} more low-stock items visible in Overview and Catalogue.</p>`:'');
  }
 }
 syncLowStockCatalogueBanner();
}
async function loadDashboard(){
 const [counts,categories,orders,allCategories,products,theme,integrationsData]=await Promise.all([api('admin/dashboard'),api('categories'),api('admin/orders'),api('admin/categories'),api('admin/products'),api('admin/store-settings'),api('admin/integrations').catch(()=>null)]);
 computeLowStockFromState(counts);
 renderDashboardMetrics(counts);
 const catSel=$('#productCategory');
 if(catSel){
  const prevCat=catSel.value;
  catSel.innerHTML=categories.map(c=>`<option value="${c.id}">${escapeText(c.name)}</option>`).join('');
  if(prevCat&&[...catSel.options].some(o=>o.value===prevCat))catSel.value=prevCat;
 }
 renderOrders(orders);renderLowStockAlertSystem();renderProducts(products);renderCategories(allCategories);syncInventorySelectOptions(products);window.storeSettingsData={...(window.storeSettingsData||{}),...theme};initThemeStudio(theme);syncImageRatioControls(theme?.theme_config,theme?.updated_at);syncTrustStripControls(theme?.trust_strip,{fromServer:true});syncFilterSidebarControls(theme?.filter_sidebar,allCategories,products);if($('#whatsappNumberInput'))$('#whatsappNumberInput').value=theme.whatsapp_number||'';renderWhatsappLivePreview();
 if(integrationsData)renderIntegrationsPanel(integrationsData);
 populateDestinationSelects(allCategories,products);
 restoreProductDraftIfEmpty();
 renderProductLiveCardPreview();
 await Promise.all([loadHeroBanner(),loadBanners()]);
}
function escapeText(value){const e=document.createElement('span');e.textContent=String(value??'');return e.innerHTML}
const adminPageSizes={orders:10,products:10,categories:25},adminCurrentPages={orders:1,products:1,categories:1};
let showFlaggedProductsOnly=false;
function isProductFlagged(p){return Boolean(p&&(p.category_flag==='needs_recategorization'||p.category_id===null||p.category_id===undefined||p.category_id===''));}
function syncFlaggedProductsBanner(){
 const list=Array.isArray(window.adminProducts)?window.adminProducts:[];
 const flaggedCount=list.filter(isProductFlagged).length;
 if(flaggedCount===0&&showFlaggedProductsOnly)showFlaggedProductsOnly=false;
 const toggleBtn=$('#toggleFlaggedProductsBtn');
 if(toggleBtn){
  toggleBtn.textContent=showFlaggedProductsOnly?`Filter: Flagged only (${flaggedCount})`:(flaggedCount>0?`Filter: All products (${flaggedCount} flagged)`:'Filter: All products');
  toggleBtn.setAttribute('aria-pressed',showFlaggedProductsOnly?'true':'false');
 }
 const banner=$('#flaggedProductsBanner');
 const bannerText=$('#flaggedProductsBannerText');
 const bannerBtn=$('#viewFlaggedOnlyBtn');
 if(banner&&bannerText){
  banner.classList.toggle('admin-hidden',flaggedCount===0);
  if(flaggedCount>0){
   bannerText.textContent=`⚠ ${flaggedCount} ${flaggedCount===1?'product is':'products are'} flagged for re-categorization (set to Draft and hidden from the public storefront). Click Edit to assign a category.`;
   if(bannerBtn)bannerBtn.textContent=showFlaggedProductsOnly?'Show all products':'Show flagged products';
  }
 }
}
function pageRows(type,rows){const size=adminPageSizes[type],pages=Math.max(1,Math.ceil(rows.length/size));adminCurrentPages[type]=Math.min(adminCurrentPages[type],pages);const page=adminCurrentPages[type],start=(page-1)*size;return rows.slice(start,start+size)}
function paintPager(selector,type,total){const box=$(selector),size=adminPageSizes[type],pages=Math.ceil(total/size),page=adminCurrentPages[type];if(!pages||pages<2){box.innerHTML=total?`<span>Showing ${total} ${type}</span>`:'';return}const start=Math.max(1,Math.min(page-2,pages-4)),end=Math.min(pages,start+4);let nums='';for(let n=start;n<=end;n++)nums+=`<button type="button" class="${n===page?'active':''}" data-admin-paginate="${type}" data-page="${n}" aria-label="Page ${n}" ${n===page?'aria-current="page"':''}>${n}</button>`;box.innerHTML=`<span>Showing ${(page-1)*size+1}–${Math.min(page*size,total)} of ${total}</span><div class="admin-page-buttons"><button type="button" data-admin-paginate="${type}" data-page="${page-1}" ${page===1?'disabled':''}>Previous</button>${start>1?'<span class="admin-page-ellipsis">…</span>':''}${nums}${end<pages?'<span class="admin-page-ellipsis">…</span>':''}<button type="button" data-admin-paginate="${type}" data-page="${page+1}" ${page===pages?'disabled':''}>Next</button></div>`}
function renderProducts(rows){
 const all=Array.isArray(rows)?rows:[];
 window.adminProducts=all;
 syncFlaggedProductsBanner();
 syncLowStockCatalogueBanner();
 let filtered=all;
 if(showFlaggedProductsOnly)filtered=filtered.filter(isProductFlagged);
 if(showLowStockProductsOnly)filtered=filtered.filter(isProductLowStock);
 const visible=pageRows('products',filtered);
 paintPager('#adminProductsPagination','products',filtered.length);
 const threshold=Number(adminLowStockState.threshold||5);
 const alertsEnabled=Boolean(adminLowStockState.enabled);
 $('#adminProductsBody').innerHTML=visible.length?visible.map(p=>{
  const waOn=Boolean(p.whatsapp_enabled);
  const orderVal=p.display_order!==null&&p.display_order!==undefined?Number(p.display_order):'';
  const flagged=isProductFlagged(p);
  const prevCat=p.flagged_category_name?` (was “${escapeText(p.flagged_category_name)}”)`:'';
  const flagBadge=flagged?`<br><span class="admin-flag-pill">⚠ Needs category · Flagged${prevCat}</span>`:'';
  const stk=Number(p.stock||0);
  const isLow=alertsEnabled&&isProductLowStock(p);
  const isOut=isLow&&stk<=0;
  const rowCls=isOut?'is-out-of-stock-row':(isLow?'is-low-stock-row':'');
  const stockBadge=isOut
   ?`<span class="admin-stock-pill is-out">Out of stock</span>`
   :(isLow?`<span class="admin-stock-pill is-low">Low (&lt; ${threshold})</span>`:'');
  const restockBtn=isLow?` <button type="button" class="secondary-button" data-restock-product="${p.id}">Restock</button>`:'';
  return `<tr class="${rowCls}"><td>${escapeText(p.name)}${flagBadge}</td><td><div class="catalogue-order-cell"><input type="number" min="0" max="999999" step="1" class="catalogue-order-input" data-product-order="${p.id}" value="${orderVal}" placeholder="—" aria-label="Display order for ${escapeText(p.name)}"><button class="secondary-button" data-save-product-order="${p.id}" type="button">Save</button></div></td><td>${escapeText(p.sku)}</td><td><div class="admin-stock-cell"><span>${stk}</span>${stockBadge}${restockBtn}</div></td><td><button type="button" class="catalogue-wa-toggle ${waOn?'is-on':''}" data-toggle-product-whatsapp="${p.id}" data-whatsapp-enabled="${waOn?1:0}" aria-pressed="${waOn?'true':'false'}">${waOn?'On · Customizable':'Off'}</button></td><td><select data-product-status="${p.id}"><option value="draft" ${p.status==='draft'?'selected':''}>Draft</option><option value="published" ${p.status==='published'?'selected':''}>Published</option><option value="archived" ${p.status==='archived'?'selected':''}>Archived</option></select></td><td><button class="secondary-button" data-edit-product="${p.id}" type="button">Edit</button> <button class="secondary-button" data-delete-product="${p.id}" type="button">Delete</button></td></tr>`;
 }).join(''):`<tr><td colspan="7">${showLowStockProductsOnly?`No active products are below ${threshold} units.`:(showFlaggedProductsOnly?'No flagged products found.':'No products yet.')}</td></tr>`;
}
function renderCategoryImages(rows){
 const grid=$('#categoryImagesGrid');
 if(!grid)return;
 grid.innerHTML=rows.length?rows.map(c=>{
  const hasImg=Boolean(c.image_path&&String(c.image_path).trim());
  const bust=c.updated_at?`?v=${encodeURIComponent(c.updated_at)}`:'';
  const imgSrc=hasImg?`${c.image_path}${bust}`:'';
  return `<div class="category-admin-card" data-category-card="${c.id}"><div class="category-admin-thumb" data-category-thumb="${c.id}">${hasImg?`<img src="${escapeText(imgSrc)}" alt="${escapeText(c.image_alt||c.name)}">`:`<span class="category-admin-thumb-badge">Default art · ${escapeText(c.name)}</span>`}</div><div class="category-admin-body"><div class="category-admin-head"><strong>${escapeText(c.name)}</strong><span class="category-status-pill ${c.status==='active'?'':'inactive'}">${escapeText(c.status)}</span></div><input type="file" accept="image/jpeg,image/png,image/webp" data-category-file="${c.id}" aria-label="Choose image for ${escapeText(c.name)}"><input type="text" maxlength="255" placeholder="Image alt text (optional)" value="${escapeText(c.image_alt||'')}" data-category-alt="${c.id}"><div class="category-admin-actions"><button type="button" class="primary-button" data-upload-category-image="${c.id}">Upload image <span>↑</span></button><button type="button" class="secondary-button ${hasImg?'':'admin-hidden'}" data-delete-category-image="${c.id}">Remove</button></div></div></div>`;
 }).join(''):'<small>No categories yet.</small>';
}
function renderCategories(rows){
 const list=Array.isArray(rows)?rows:[];
 window.adminCategories=list;
 renderCategoryImages(list);
 const visible=pageRows('categories',list);
 paintPager('#adminCategoriesPagination','categories',list.length);
 $('#adminCategoriesBody').innerHTML=visible.map(c=>{
  const count=Number(c.product_count??(Array.isArray(window.adminProducts)?window.adminProducts.filter(p=>Number(p.category_id)===Number(c.id)).length:0));
  return `<tr><td>${escapeText(c.name||'')}</td><td><span class="admin-cat-count-pill">${count} ${count===1?'product':'products'}</span></td><td><input type="number" min="0" max="999999" step="1" data-category-order="${c.id}" value="${Number(c.display_order||0)}" aria-label="Display order for ${escapeText(c.name||'')}"> <button class="secondary-button" data-save-category-order="${c.id}" type="button">Save</button></td><td><select data-category-status="${c.id}"><option value="active" ${c.status==='active'?'selected':''}>Active</option><option value="inactive" ${c.status==='inactive'?'selected':''}>Inactive</option></select></td><td><button type="button" class="secondary-button admin-delete-cat-btn" data-delete-category="${c.id}">Delete</button></td></tr>`;
 }).join('')||'<tr><td colspan="5">No categories yet.</td></tr>';
}
const DELIVERY_PARTNER_LABELS={manual:'Manual Courier',shiprocket:'Shiprocket',delhivery:'Delhivery',bluedart:'Blue Dart',indiapost:'India Post'};
const SHIPMENT_STATUS_LABELS={'':'Not dispatched',label_created:'Label created',picked_up:'Picked up',in_transit:'In transit',out_for_delivery:'Out for delivery',delivered:'Delivered'};
function safeHttpsUrl(raw){try{const u=new URL(String(raw||'').trim());return u.protocol==='https:'?u.toString():'';}catch{return '';}}
function renderOrders(rows){const list=Array.isArray(rows)?rows:[];window.adminOrders=list;const visible=pageRows('orders',list);paintPager('#ordersPagination','orders',list.length);const orderStates=['pending','confirmed','processing','shipped','delivered','cancelled'];$('#ordersBody').innerHTML=visible.length?visible.map(o=>{const dpLabel=DELIVERY_PARTNER_LABELS[o.delivery_partner]||o.delivery_partner||'Manual Courier';const trackNo=String(o.tracking_number||'').trim();const trackHref=safeHttpsUrl(o.tracking_url);const shipBadge=o.shipment_status?(SHIPMENT_STATUS_LABELS[o.shipment_status]||o.shipment_status):'';const trackSummary=trackNo?`<span class="order-tracking-pill">${escapeText(dpLabel)} · ${escapeText(trackNo)}</span>`:`<span class="order-tracking-pill is-empty">${escapeText(dpLabel)} · Pending</span>`;const trackAction=trackHref?`<br><a class="order-track-link" href="${escapeText(trackHref)}" target="_blank" rel="noopener noreferrer">Track ↗</a>`:(shipBadge?`<br><small>${escapeText(shipBadge)}</small>`:'');return `<tr><td><strong>${escapeText(o.order_number)}</strong><br><small>${o.created_at?new Date(String(o.created_at).replace(' ','T')+'Z').toLocaleDateString():'—'}</small></td><td>${escapeText(o.recipient)}<br><small>${escapeText(o.phone)}</small></td><td>${money(o.total)}</td><td>${escapeText(o.payment_status)}<br><small>${escapeText(o.payment_method)}</small></td><td>${trackSummary}${trackAction}</td><td><select data-order="${o.id}" data-current="${escapeText(o.fulfilment_status)}">${orderStates.map(st=>`<option value="${st}" ${o.fulfilment_status===st?'selected':''}>${st}</option>`).join('')}</select></td><td><button class="secondary-button" data-view-order="${o.id}" type="button">View</button></td></tr>`;}).join(''):'<tr><td colspan="7">No orders match this view.</td></tr>';}
document.addEventListener('click',e=>{const button=e.target.closest('[data-admin-paginate]');if(!button)return;const type=button.dataset.adminPaginate;adminCurrentPages[type]=Number(button.dataset.page);if(type==='orders')renderOrders(window.adminOrders||[]);if(type==='products')renderProducts(window.adminProducts||[]);if(type==='categories')renderCategories(window.adminCategories||[]);});
$('#toggleFlaggedProductsBtn')?.addEventListener('click',()=>{showFlaggedProductsOnly=!showFlaggedProductsOnly;adminCurrentPages.products=1;renderProducts(window.adminProducts||[]);});
$('#viewFlaggedOnlyBtn')?.addEventListener('click',()=>{showFlaggedProductsOnly=!showFlaggedProductsOnly;adminCurrentPages.products=1;renderProducts(window.adminProducts||[]);});
$('#toggleLowStockProductsBtn')?.addEventListener('click',()=>{showLowStockProductsOnly=!showLowStockProductsOnly;adminCurrentPages.products=1;renderProducts(window.adminProducts||[]);});
$('#viewLowStockOnlyBtn')?.addEventListener('click',()=>{showLowStockProductsOnly=!showLowStockProductsOnly;adminCurrentPages.products=1;renderProducts(window.adminProducts||[]);});
function focusRestockProduct(productId){
 const pid=Number(productId);
 if(!Number.isInteger(pid)||pid<=0)return;
 if(location.hash!=='#inventory')location.hash='#inventory';
 showAdminPage('inventory');
 const sel=$('#inventoryProduct');
 if(sel&&[...sel.options].some(o=>Number(o.value)===pid))sel.value=String(pid);
 const form=$('#inventoryForm');
 const deltaInput=form?.querySelector('[name="quantity_delta"]');
 const reasonInput=form?.querySelector('[name="reason"]');
 if(reasonInput&&!reasonInput.value.trim())reasonInput.value='Low-stock replenishment';
 showStatus('#inventoryMessage','');
 $('#inventoryPanel')?.scrollIntoView({behavior:'smooth',block:'start'});
 setTimeout(()=>deltaInput?.focus(),120);
}
async function openProductEditorById(productId){
 const product=(window.adminProducts||[]).find(p=>Number(p.id)===Number(productId));
 if(!product)return;
 showStatus('#productMessage','');
 if(location.hash!=='#products')location.hash='#products';
 showAdminPage('products');
 clearProductDraft();
 try{const imgs=await api(`admin/products/${product.id}/images`);applyProductToForm(product,imgs);}catch(error){applyProductToForm(product,[]);showError('#productMessage',error.message);}
 $('#productForm')?.scrollIntoView({behavior:'smooth',block:'start'});
}
async function saveLowStockThresholdSettings({thresholdRaw,enabled,statusSelector,button}){
 showError(statusSelector,'');
 const num=Number(thresholdRaw);
 if(!Number.isInteger(num)||num<1||num>10000){
  showError(statusSelector,'Low-stock threshold must be a whole number between 1 and 10,000.');
  adminToast('Enter a whole number between 1 and 10,000.',true);
  return;
 }
 if(button)button.disabled=true;
 try{
  const snap=await api('admin/inventory/alert-settings',{
   method:'PATCH',
   body:JSON.stringify({low_stock_threshold:num,low_stock_alerts_enabled:Boolean(enabled)})
  });
  computeLowStockFromState(snap);
  renderDashboardMetrics();
  renderLowStockAlertSystem();
  syncInventorySelectOptions(window.adminProducts||[]);
  renderProducts(window.adminProducts||[]);
  const msg=snap.low_stock_alerts_enabled
   ?`Saved successfully — Alerting below ${snap.low_stock_threshold} units (${snap.low_stock} matching ${snap.low_stock===1?'product':'products'}).`
   :`Saved successfully — Threshold set to ${snap.low_stock_threshold} units (automated alerts paused).`;
  showStatus(statusSelector,msg,false,{linkStorefront:false});
  adminToast(`✓ Alert threshold saved (< ${snap.low_stock_threshold} units)`);
 }catch(error){
  showError(statusSelector,error.message);
  adminToast(error.message,true);
 }finally{
  if(button)button.disabled=false;
 }
}
$('#overviewAlertsEnabledToggle')?.addEventListener('change',e=>{
 if($('#overviewAlertsEnabledText'))$('#overviewAlertsEnabledText').textContent=e.target.checked?'On':'Off';
});
$('#inventoryAlertsEnabledToggle')?.addEventListener('change',e=>{
 if($('#inventoryAlertsEnabledText'))$('#inventoryAlertsEnabledText').textContent=e.target.checked?'On':'Off';
});
$('#overviewAlertThresholdForm')?.addEventListener('submit',e=>{
 e.preventDefault();
 saveLowStockThresholdSettings({
  thresholdRaw:$('#overviewThresholdInput')?.value,
  enabled:Boolean($('#overviewAlertsEnabledToggle')?.checked),
  statusSelector:'#overviewAlertMessage',
  button:$('#saveOverviewThresholdBtn')
 });
});
$('#inventoryAlertThresholdForm')?.addEventListener('submit',e=>{
 e.preventDefault();
 saveLowStockThresholdSettings({
  thresholdRaw:$('#inventoryThresholdInput')?.value,
  enabled:Boolean($('#inventoryAlertsEnabledToggle')?.checked),
  statusSelector:'#inventoryAlertMessage',
  button:$('#saveInventoryThresholdBtn')
 });
});
document.addEventListener('click',e=>{
 const restockBtn=e.target.closest('[data-restock-product]');
 if(restockBtn){
  focusRestockProduct(restockBtn.dataset.restockProduct);
  return;
 }
 const metricJump=e.target.closest('[data-jump-low-stock]');
 if(metricJump){
  $('#lowStockAlertsPanel')?.scrollIntoView({behavior:'smooth',block:'start'});
  return;
 }
 const overviewEdit=e.target.closest('#lowStockAlertsPanel [data-edit-product]');
 if(overviewEdit){
  openProductEditorById(overviewEdit.dataset.editProduct);
 }
});
async function loadOrders(){try{adminCurrentPages.orders=1;const p=new URLSearchParams();if($('#orderSearch').value.trim())p.set('q',$('#orderSearch').value.trim());if($('#orderStatus').value)p.set('status',$('#orderStatus').value);window.adminOrders=await api('admin/orders?'+p.toString());renderOrders(window.adminOrders);showStatus('#ordersMessage','');}catch(e){showError('#ordersMessage',e.message)}}
async function start(){try{await refreshCsrf();const me=await api('me');if(!me.user||!['admin','super_admin'].includes(me.user.role)){adminState(false);return;}adminState(true);await loadDashboard()}catch{adminState(false)}}
$('#loginForm').addEventListener('submit',async e=>{e.preventDefault();showError('#loginMessage','');try{if(!csrfToken)await refreshCsrf();const res=await api('auth/login',{method:'POST',body:JSON.stringify({email:$('#loginEmail').value,password:$('#loginPassword').value})});if(!res.user||!['admin','super_admin'].includes(res.user.role))throw new Error('Staff administrator access is required.');if(res.sessionToken)saveSessionToken(res.sessionToken);if(res.csrfToken)csrfToken=res.csrfToken;else await refreshCsrf();adminState(true);await loadDashboard()}catch(error){showError('#loginMessage',error.message)}});
$('#logoutButton').addEventListener('click',async()=>{try{await api('auth/logout',{method:'POST',body:'{}'});saveSessionToken('');await refreshCsrf()}finally{adminState(false)}});
document.querySelectorAll('.admin-nav-link').forEach(link=>link.addEventListener('click',()=>{document.querySelectorAll('.admin-nav-link').forEach(item=>item.classList.remove('active'));link.classList.add('active')}));
function parseRatioValue(ratioStr){
 const parts=String(ratioStr||'1 / 1').split('/').map(Number);
 return(parts.length===2&&parts[0]>0&&parts[1]>0)?(parts[0]/parts[1]):1;
}
function getRatioMeta(group,value){
 const list=(window.storeImageRatios&&window.storeImageRatios[group])||[];
 return list.find(item=>item.value===value)||list[0]||{value,label:value,hint:'',maxDim:1400};
}
function populateRatioSelects(){
 const catalog=window.storeImageRatios||{};
 const map=[['#productRatioSelect','product'],['#heroRatioSelect','hero'],['#bannerRatioSelect','banner'],['#categoryRatioSelect','category'],['#logoRatioSelect','logo']];
 for(const [sel,key] of map){
  const el=$(sel);
  if(!el||el.dataset.ready)continue;
  el.dataset.ready='1';
  el.innerHTML=(catalog[key]||[]).map(item=>`<option value="${escapeText(item.value)}">${escapeText(item.label)}</option>`).join('');
 }
}
function focusToObjectPosition(focus){
 if(focus==='top')return 'center top';
 if(focus==='bottom')return 'center bottom';
 return 'center center';
}
function applyAdminPreviewCssVars(){
 const root=document.documentElement.style;
 const prodRatio=$('#productRatioSelect')?.value||'1 / 1';
 const prodFit=$('#productFitSelect')?.value||'cover';
 const heroRatio=$('#heroRatioSelect')?.value||'4 / 3';
 const bannerRatio=$('#bannerRatioSelect')?.value||'16 / 9';
 const catRatio=$('#categoryRatioSelect')?.value||'16 / 10';
 const logoRatio=$('#logoRatioSelect')?.value||'3 / 1';
 const logoFit=$('#logoFitSelect')?.value||'contain';
 root.setProperty('--admin-product-ratio',prodRatio);
 root.setProperty('--admin-product-fit',prodFit);
 root.setProperty('--admin-hero-ratio',heroRatio);
 root.setProperty('--admin-banner-ratio',bannerRatio);
 root.setProperty('--admin-category-ratio',catRatio);
 root.setProperty('--admin-logo-ratio',logoRatio);
 root.setProperty('--admin-logo-fit',logoFit);
 const prodHint=$('#productRatioHint');
 if(prodHint)prodHint.textContent=`Recommended: ${getRatioMeta('product',prodRatio).hint} (${prodFit})`;
 const heroHint=$('#heroRatioHint');
 if(heroHint)heroHint.textContent=`Recommended: ${getRatioMeta('hero',heroRatio).hint}`;
 const bannerHint=$('#bannerRatioHint');
 if(bannerHint)bannerHint.textContent=`Recommended: ${getRatioMeta('banner',bannerRatio).hint}`;
 const catHint=$('#categoryRatioHint');
 if(catHint)catHint.textContent=`Recommended: ${getRatioMeta('category',catRatio).hint}`;
 const logoHint=$('#logoRatioHint');
 if(logoHint)logoHint.textContent=`Recommended: ${getRatioMeta('logo',logoRatio).hint} (${logoFit})`;
}
let logoPendingObjectUrl='';
function clearPendingLogoPreviewUrl(){
 if(logoPendingObjectUrl){
  URL.revokeObjectURL(logoPendingObjectUrl);
  logoPendingObjectUrl='';
 }
}
function syncLogoAdminPreview(cfg,updatedAt){
 const c=cfg||{};
 const defaultPath=window.storeDefaultLogoPath||'/assets/aistudio/24_Karat_metals__1__c142ce5d.png';
 const resolvedSrc=logoPendingObjectUrl||(typeof window.resolveStoreLogoSrc==='function'?window.resolveStoreLogoSrc(c,updatedAt||window.storeSettingsData?.updated_at):defaultPath);
 const altText=String(c.logo_alt||'24 Karat Metals').trim()||'24 Karat Metals';
 const previewImg=$('#logoAdminPreviewImg');
 if(previewImg){
  if(previewImg.getAttribute('src')!==resolvedSrc)previewImg.setAttribute('src',resolvedSrc);
  previewImg.setAttribute('alt',altText);
  previewImg.onload=()=>{
   const dimEl=$('#logoDimensionsNote');
   if(dimEl&&previewImg.naturalWidth&&previewImg.naturalHeight){
    const ratio=(previewImg.naturalWidth/previewImg.naturalHeight).toFixed(2);
    dimEl.textContent=`${previewImg.naturalWidth} × ${previewImg.naturalHeight} px (${ratio}:1)`;
   }
  };
 }
 const sourceNote=$('#logoSourceNote');
 if(sourceNote){
  if(logoPendingObjectUrl){
   sourceNote.textContent='Pending upload preview (not saved yet)';
  }else{
   const isCustom=Boolean(c.logo_path&&c.logo_path!==defaultPath);
   sourceNote.textContent=isCustom?'Custom uploaded store logo':'Default 24 Karat Metals logo';
  }
 }
 const resetBtn=$('#resetStoreLogoBtn');
 if(resetBtn){
  const isCustom=Boolean(c.logo_path&&c.logo_path!==defaultPath);
  resetBtn.disabled=!isCustom&&!logoPendingObjectUrl;
 }
 const headerLogo=$('#adminHeaderBrandLogo');
 if(headerLogo&&!logoPendingObjectUrl){
  if(headerLogo.getAttribute('src')!==resolvedSrc)headerLogo.setAttribute('src',resolvedSrc);
  headerLogo.setAttribute('alt',altText);
 }
 const themePrevLogo=$('#themePreviewLogo');
 if(themePrevLogo){
  if(themePrevLogo.getAttribute('src')!==resolvedSrc)themePrevLogo.setAttribute('src',resolvedSrc);
  themePrevLogo.setAttribute('alt',altText);
 }
}
function syncImageRatioControls(cfg,updatedAt){
 populateRatioSelects();
 const c=cfg||{};
 if($('#productRatioSelect')&&c.product_image_ratio)$('#productRatioSelect').value=c.product_image_ratio;
 if($('#productFitSelect')&&c.product_image_fit)$('#productFitSelect').value=c.product_image_fit;
 if($('#heroRatioSelect')&&c.hero_image_ratio)$('#heroRatioSelect').value=c.hero_image_ratio;
 if($('#bannerRatioSelect')&&c.banner_image_ratio)$('#bannerRatioSelect').value=c.banner_image_ratio;
 if($('#categoryRatioSelect')&&c.category_image_ratio)$('#categoryRatioSelect').value=c.category_image_ratio;
 if($('#logoRatioSelect')&&c.logo_image_ratio)$('#logoRatioSelect').value=c.logo_image_ratio;
 if($('#logoFitSelect')&&c.logo_image_fit)$('#logoFitSelect').value=c.logo_image_fit;
 if($('#storeLogoAltInput')&&c.logo_alt!==undefined)$('#storeLogoAltInput').value=c.logo_alt||'24 Karat Metals';
 applyAdminPreviewCssVars();
 syncLogoAdminPreview(c,updatedAt);
 renderProductUploadPreview();
 renderHeroBannerPreview();
 renderPromoBannerPreview();
}
async function saveImageLayoutSetting(patch,statusSelector,successText){
 try{
  const data=await api('admin/store-settings',{method:'PATCH',body:JSON.stringify({theme_config:patch})});
  if(data?.theme_config){
   window.storeSettingsData={...(window.storeSettingsData||{}),...data};
   publishedThemeState={theme_preset:data.theme_preset,theme_config:{...data.theme_config}};
   if(draftThemeConfig)draftThemeConfig={...draftThemeConfig,...patch};
   syncImageRatioControls(data.theme_config,data.updated_at);
   if(window.applyStoreThemeToElement&&$('#themeStudioPreview')){
    window.applyStoreThemeToElement($('#themeStudioPreview'),draftThemeConfig||data.theme_config);
   }
   showStatus(statusSelector,successText);
  }
  notifyStorefrontUpdated(['settings']);
  adminToast('✓ Saved successfully — live on storefront');
 }catch(error){
  if(statusSelector)showError(statusSelector,error.message);
  adminToast(error.message,true);
 }
}
async function cropImageToRatio(file,ratioStr,{focus='center',maxDim=1400,enabled=true}={}){
 if(!enabled||!file||!file.type?.startsWith('image/'))return file;
 const targetRatio=parseRatioValue(ratioStr);
 const url=URL.createObjectURL(file);
 try{
  const img=await new Promise((resolve,reject)=>{
   const image=new Image();
   image.onload=()=>resolve(image);
   image.onerror=()=>reject(new Error('Could not decode image for cropping.'));
   image.src=url;
  });
  const iw=img.naturalWidth,ih=img.naturalHeight;
  if(!iw||!ih)return file;
  const srcRatio=iw/ih;
  if(Math.abs(srcRatio-targetRatio)<0.015&&Math.max(iw,ih)<=maxDim)return file;
  let sx=0,sy=0,sw=iw,sh=ih;
  if(srcRatio>targetRatio){
   sh=ih;
   sw=Math.max(1,Math.round(ih*targetRatio));
   sx=Math.max(0,Math.round((iw-sw)/2));
  }else if(srcRatio<targetRatio){
   sw=iw;
   sh=Math.max(1,Math.round(iw/targetRatio));
   if(focus==='top')sy=0;
   else if(focus==='bottom')sy=Math.max(0,ih-sh);
   else sy=Math.max(0,Math.round((ih-sh)/2));
  }
  const scale=Math.min(1,maxDim/Math.max(sw,sh));
  const dw=Math.max(1,Math.round(sw*scale));
  const dh=Math.max(1,Math.round(sh*scale));
  const canvas=document.createElement('canvas');
  canvas.width=dw;
  canvas.height=dh;
  const ctx=canvas.getContext('2d');
  if(!ctx)return file;
  ctx.imageSmoothingEnabled=true;
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(img,sx,sy,sw,sh,0,0,dw,dh);
  const outType=['image/jpeg','image/png','image/webp'].includes(file.type)?file.type:'image/jpeg';
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,outType,0.92));
  if(!blob)return file;
  return new File([blob],file.name,{type:outType,lastModified:Date.now()});
 }catch{
  return file;
 }finally{
  URL.revokeObjectURL(url);
 }
}
let productUploadPreviewUrls=[];
function clearProductUploadPreview(){
 productUploadPreviewUrls.forEach(u=>URL.revokeObjectURL(u));
 productUploadPreviewUrls=[];
 const box=$('#productUploadPreview');
 if(box)box.innerHTML='';
}
function renderProductUploadPreview(){
 const box=$('#productUploadPreview');
 const input=$('#productImageInput');
 if(!box||!input)return;
 productUploadPreviewUrls.forEach(u=>URL.revokeObjectURL(u));
 productUploadPreviewUrls=[];
 const files=[...(input.files||[])];
 if(!files.length){box.innerHTML='';renderProductLiveCardPreview();return;}
 const focus=$('#productCropFocus')?.value||'center';
 const objPos=focusToObjectPosition(focus);
 box.innerHTML=files.map(file=>{
  const url=URL.createObjectURL(file);
  productUploadPreviewUrls.push(url);
  return `<div class="upload-preview-card"><div class="upload-preview-frame"><img src="${url}" alt="${escapeText(file.name)}" style="object-position:${objPos}"></div><small>${escapeText(file.name)}</small></div>`;
 }).join('');
 renderProductLiveCardPreview();
}
let currentEditingProductImages=[];
function renderProductLiveCardPreview(){
 const box=$('#productCardLivePreview');
 const form=$('#productForm');
 if(!box||!form)return;
 const name=form.elements.name?.value?.trim()||'Product title preview';
 const catSel=form.elements.category_id;
 const catName=(catSel?.value&&catSel?.options?.[catSel.selectedIndex]?.text)||'Uncategorized';
 const material=form.elements.metal_type?.value||'Brass';
 const size=form.elements.size_label?.value?.trim()||'Standard';
 const priceRaw=Number(form.elements.price?.value);
 const price=Number.isFinite(priceRaw)&&priceRaw>0?priceRaw:0;
 const compareRaw=Number(form.elements.compare_at_price?.value);
 const compareAt=Number.isFinite(compareRaw)&&compareRaw>price?compareRaw:0;
 const stockRaw=Number(form.elements.stock?.value);
 const status=form.elements.status?.value||'published';
 const waOn=Boolean(form.elements.whatsapp_enabled?.checked);
 const altText=form.elements.alt_text?.value?.trim()||name;
 const focus=$('#productCropFocus')?.value||'center';
 const objPos=focusToObjectPosition(focus);
 const pendingUrl=productUploadPreviewUrls[0]||'';
 const sortedGallery=[...currentEditingProductImages].sort((a,b)=>(Number(a.sort_order)||0)-(Number(b.sort_order)||0));
 const galleryUrl=sortedGallery[0]?.image_path||'';
 const imgSrc=pendingUrl||galleryUrl;
 const statusLabel=status==='draft'?'DRAFT (HIDDEN)':(status==='archived'?'ARCHIVED':(stockRaw===0&&!form.dataset.productId?'OUT OF STOCK':'CRAFTED FOR YOU'));
 const isDraftBadge=status!=='published';
 const mediaHtml=imgSrc
  ?`<img src="${escapeText(imgSrc)}" alt="${escapeText(altText)}" style="object-position:${objPos}">`
  :`<span class="product-live-card-fallback">${material==='Copper'?'✧':(material==='Brass'?'ॐ':'✦')}</span>`;
 box.innerHTML=`<div class="product-live-card">
  <div class="product-live-card-media" style="background:${material==='Copper'?'#eadfd0':(material==='Brass'?'#eee3cf':'#e7e5df')}">
   ${mediaHtml}
   <span class="product-live-badge ${isDraftBadge?'is-draft':''}">${escapeText(statusLabel)}</span>
   ${waOn?'<span class="product-live-wa">WhatsApp Custom</span>':''}
  </div>
  <div class="product-live-card-body">
   <span class="product-live-kicker">${escapeText(material)} · ${escapeText(catName)}</span>
   <h4 class="product-live-title">${escapeText(name)}</h4>
   <span class="product-live-size">${escapeText(size)}</span>
   <div class="product-live-price-row">
    <span class="product-live-price">${price>0?money(price):'₹0'}${compareAt?` <del>${money(compareAt)}</del>`:''}</span>
    <span class="product-live-add">${status==='published'?'ADD +':'PREVIEW'}</span>
   </div>
  </div>
 </div>`;
}
$('#productImageInput')?.addEventListener('change',renderProductUploadPreview);
['#productRatioSelect','#productFitSelect','#productCropFocus'].forEach(sel=>{
 $(sel)?.addEventListener('change',()=>{
  applyAdminPreviewCssVars();
  renderProductUploadPreview();
 });
});
$('#applyProductRatioBtn')?.addEventListener('click',()=>{
 const ratio=$('#productRatioSelect')?.value||'1 / 1';
 const fit=$('#productFitSelect')?.value||'cover';
 saveImageLayoutSetting({product_image_ratio:ratio,product_image_fit:fit},'#productMessage',`Saved successfully — Product card ratio (${ratio.replace(/\s+/g,'')}, ${fit}) is now live on the storefront.`);
});
['#heroRatioSelect','#heroCropFocus'].forEach(sel=>{
 $(sel)?.addEventListener('change',()=>{
  applyAdminPreviewCssVars();
  renderHeroBannerPreview();
  renderHeroSlideUploadPreview();
 });
});
$('#applyHeroRatioBtn')?.addEventListener('click',()=>{
 const ratio=$('#heroRatioSelect')?.value||'4 / 3';
 saveImageLayoutSetting({hero_image_ratio:ratio},'#heroBannerMessage',`Saved successfully — Top hero banner ratio (${ratio.replace(/\s+/g,'')}) is now live on the storefront.`);
});
['#bannerRatioSelect','#bannerCropFocus'].forEach(sel=>{
 $(sel)?.addEventListener('change',()=>{
  applyAdminPreviewCssVars();
  renderPromoBannerPreview();
 });
});
$('#applyBannerRatioBtn')?.addEventListener('click',()=>{
 const ratio=$('#bannerRatioSelect')?.value||'16 / 9';
 saveImageLayoutSetting({banner_image_ratio:ratio},'#bannerMessage',`Saved successfully — Promotional banner ratio (${ratio.replace(/\s+/g,'')}) is now live on the storefront.`);
});
['#categoryRatioSelect','#categoryCropFocus'].forEach(sel=>{
 $(sel)?.addEventListener('change',()=>{
  applyAdminPreviewCssVars();
  const objPos=focusToObjectPosition($('#categoryCropFocus')?.value||'center');
  document.querySelectorAll('.category-admin-thumb img').forEach(img=>{img.style.objectPosition=objPos;});
 });
});
$('#applyCategoryRatioBtn')?.addEventListener('click',()=>{
 const ratio=$('#categoryRatioSelect')?.value||'16 / 10';
 saveImageLayoutSetting({category_image_ratio:ratio},'#categoryImageMessage',`Saved successfully — Category card ratio (${ratio.replace(/\s+/g,'')}) is now live on the storefront.`);
});
['#logoRatioSelect','#logoFitSelect'].forEach(sel=>{
 $(sel)?.addEventListener('change',()=>{
  applyAdminPreviewCssVars();
  const ratio=$('#logoRatioSelect')?.value||'3 / 1';
  const fit=$('#logoFitSelect')?.value||'contain';
  if(draftThemeConfig){
   draftThemeConfig.logo_image_ratio=ratio;
   draftThemeConfig.logo_image_fit=fit;
   if(window.applyStoreThemeToElement&&$('#themeStudioPreview')){
    window.applyStoreThemeToElement($('#themeStudioPreview'),draftThemeConfig);
   }
  }
 });
});
$('#storeLogoAltInput')?.addEventListener('input',e=>{
 const nextAlt=e.target.value;
 if(draftThemeConfig)draftThemeConfig.logo_alt=nextAlt;
 const baseCfg={...(draftThemeConfig||publishedThemeState?.theme_config||{}),logo_alt:nextAlt};
 syncLogoAdminPreview(baseCfg,window.storeSettingsData?.updated_at);
});
$('#toggleLogoBgBtn')?.addEventListener('click',()=>{
 const stage=$('#logoAdminPreviewStage');
 const btn=$('#toggleLogoBgBtn');
 if(!stage||!btn)return;
 const isDark=stage.classList.toggle('is-dark');
 btn.textContent=isDark?'Preview on light header':'Preview on dark header';
});
$('#storeLogoInput')?.addEventListener('change',e=>{
 const file=e.target.files?.[0];
 clearPendingLogoPreviewUrl();
 showError('#logoMessage','');
 if(file){
  logoPendingObjectUrl=URL.createObjectURL(file);
  syncLogoAdminPreview(draftThemeConfig||publishedThemeState?.theme_config||{});
  if(window.applyStoreThemeToElement&&$('#themeStudioPreview')){
   window.applyStoreThemeToElement($('#themeStudioPreview'),draftThemeConfig||publishedThemeState?.theme_config||{});
  }
 }else{
  syncLogoAdminPreview(publishedThemeState?.theme_config||{});
 }
});
$('#applyLogoRatioBtn')?.addEventListener('click',()=>{
 const ratio=$('#logoRatioSelect')?.value||'3 / 1';
 const fit=$('#logoFitSelect')?.value||'contain';
 const alt=$('#storeLogoAltInput')?.value?.trim()||'24 Karat Metals';
 saveImageLayoutSetting({logo_image_ratio:ratio,logo_image_fit:fit,logo_alt:alt},'#logoMessage',`Saved successfully — Logo ratio (${ratio.replace(/\s+/g,'')}, ${fit}) is now live on the storefront.`);
});
$('#uploadStoreLogoBtn')?.addEventListener('click',async()=>{
 showError('#logoMessage','');
 const input=$('#storeLogoInput');
 const file=input?.files?.[0];
 if(!file){
  showError('#logoMessage','Please choose a logo image file (PNG, JPEG, or WebP) first.');
  return;
 }
 const btn=$('#uploadStoreLogoBtn');
 btn.disabled=true;
 try{
  const ratio=$('#logoRatioSelect')?.value||'3 / 1';
  const fit=$('#logoFitSelect')?.value||'contain';
  const focus=$('#logoCropFocus')?.value||'center';
  const autoCrop=Boolean($('#logoAutoCrop')?.checked);
  const alt=$('#storeLogoAltInput')?.value?.trim()||'24 Karat Metals';
  const ratioMeta=getRatioMeta('logo',ratio);
  const preparedFile=await cropImageToRatio(file,ratio,{focus,maxDim:ratioMeta.maxDim||1800,enabled:autoCrop});
  const formData=new FormData();
  formData.append('image',preparedFile);
  formData.append('logo_image_ratio',ratio);
  formData.append('logo_image_fit',fit);
  formData.append('logo_alt',alt);
  const data=await api('admin/store-logo',{method:'POST',body:formData});
  clearPendingLogoPreviewUrl();
  if(input)input.value='';
  if(data?.theme_config){
   window.storeSettingsData={...(window.storeSettingsData||{}),...data};
   publishedThemeState={theme_preset:data.theme_preset,theme_config:{...data.theme_config}};
   draftThemeConfig={...(draftThemeConfig||{}),...data.theme_config};
   syncImageRatioControls(data.theme_config,data.updated_at);
   syncThemeControls();
  }
  showStatus('#logoMessage','Saved successfully — New store logo is live on the storefront.');
  notifyStorefrontUpdated(['settings']);
  adminToast('✓ Saved successfully — store logo live');
 }catch(error){
  showError('#logoMessage',error.message);
  adminToast(error.message,true);
 }finally{
  btn.disabled=false;
 }
});
$('#resetStoreLogoBtn')?.addEventListener('click',async()=>{
 showError('#logoMessage','');
 if(logoPendingObjectUrl){
  clearPendingLogoPreviewUrl();
  if($('#storeLogoInput'))$('#storeLogoInput').value='';
  syncImageRatioControls(publishedThemeState?.theme_config||{},window.storeSettingsData?.updated_at);
  showStatus('#logoMessage','Cleared pending logo selection.',false,{linkStorefront:false});
  return;
 }
 const confirmed=await adminConfirm({title:'Reset store logo',message:'Restore the default 24 Karat Metals logo (3:1 horizontal lockup) on the storefront header and footer?',confirmLabel:'Restore default'});
 if(!confirmed)return;
 const btn=$('#resetStoreLogoBtn');
 btn.disabled=true;
 try{
  const data=await api('admin/store-logo',{method:'DELETE'});
  if(data?.theme_config){
   window.storeSettingsData={...(window.storeSettingsData||{}),...data};
   publishedThemeState={theme_preset:data.theme_preset,theme_config:{...data.theme_config}};
   draftThemeConfig={...(draftThemeConfig||{}),...data.theme_config};
   syncImageRatioControls(data.theme_config,data.updated_at);
   syncThemeControls();
  }
  showStatus('#logoMessage','Saved successfully — Default 24 Karat Metals logo restored on storefront.');
  notifyStorefrontUpdated(['settings']);
  adminToast('✓ Saved successfully — default logo restored');
 }catch(error){
  showError('#logoMessage',error.message);
  adminToast(error.message,true);
 }finally{
  syncLogoAdminPreview(publishedThemeState?.theme_config||{});
 }
});
function clearProductDraft(){try{localStorage.removeItem(PRODUCT_DRAFT_KEY);}catch{}}
function saveProductDraft(){
 const form=$('#productForm');
 if(!form||form.dataset.productId)return;
 const draft={};
 for(const key of ['name','category_id','sku','description','metal_type','size_label','price','compare_at_price','stock','status','display_order','alt_text']){
  if(form.elements[key])draft[key]=form.elements[key].value;
 }
 draft.whatsapp_enabled=Boolean(form.elements.whatsapp_enabled?.checked);
 try{localStorage.setItem(PRODUCT_DRAFT_KEY,JSON.stringify(draft));}catch{}
}
function restoreProductDraftIfEmpty(){
 const form=$('#productForm');
 if(!form||form.dataset.productId)return;
 let draft=null;
 try{const raw=localStorage.getItem(PRODUCT_DRAFT_KEY);draft=raw?JSON.parse(raw):null;}catch{}
 if(!draft||typeof draft!=='object')return;
 const hasMeaningful=Boolean(draft.name||draft.sku||draft.description||draft.price);
 if(!hasMeaningful)return;
 for(const key of ['name','category_id','sku','description','metal_type','size_label','price','compare_at_price','stock','status','display_order','alt_text']){
  if(form.elements[key]&&draft[key]!==undefined&&draft[key]!=='')form.elements[key].value=draft[key];
 }
 if(form.elements.whatsapp_enabled&&draft.whatsapp_enabled!==undefined)form.elements.whatsapp_enabled.checked=Boolean(draft.whatsapp_enabled);
 syncWhatsappToggleLabel();
}
function applyProductToForm(product,images){
 const form=$('#productForm');
 if(!form||!product)return;
 form.dataset.productId=String(product.id);
 if(form.elements.image)form.elements.image.value='';
 clearProductUploadPreview();
 syncProductMaterialOptions(product.metal_type||'Brass');
 const catSel=form.elements.category_id;
 if(catSel){
  catSel.querySelectorAll('[data-temp-cat-placeholder]').forEach(opt=>opt.remove());
  if(product.category_id===null||product.category_id===undefined||product.category_id===''){
   const opt=document.createElement('option');
   opt.value='';
   opt.textContent='— Select category (flagged product) —';
   opt.disabled=true;
   opt.dataset.tempCatPlaceholder='1';
   catSel.prepend(opt);
  }else if(![...catSel.options].some(o=>o.value===String(product.category_id))){
   const opt=document.createElement('option');
   opt.value=String(product.category_id);
   opt.textContent=product.category_name||`Category #${product.category_id}`;
   opt.dataset.tempCatPlaceholder='1';
   catSel.append(opt);
  }
 }
 for(const key of ['name','category_id','sku','description','metal_type','size_label','price','compare_at_price','status','display_order']){
  if(form.elements[key])form.elements[key].value=product[key]??'';
 }
 if(form.elements.whatsapp_enabled)form.elements.whatsapp_enabled.checked=Boolean(product.whatsapp_enabled);
 syncWhatsappToggleLabel();
 form.elements.stock.disabled=true;
 $('#productFormHeading').textContent='Edit product';
 $('#saveProductButton').innerHTML='Save changes <span>→</span>';
 $('#cancelProductEdit').textContent='Add another product';
 $('#cancelProductEdit').classList.remove('admin-hidden');
 currentEditingProductImages=Array.isArray(images)?images:[];
 if(Array.isArray(images))renderImageGallery(product.id,images);
 renderProductLiveCardPreview();
 if(isProductFlagged(product)){
  const prevNote=product.flagged_category_name?` (previous category “${product.flagged_category_name}” was deleted)`:'';
  showError('#productMessage',`Flagged product${prevNote}. Please assign a new category before publishing.`);
 }
}
$('#productForm')?.addEventListener('input',()=>{saveProductDraft();renderProductLiveCardPreview();});
$('#productForm')?.addEventListener('change',()=>{saveProductDraft();renderProductLiveCardPreview();});
function syncWhatsappToggleLabel(){const cb=$('#productWhatsappToggle'),txt=$('#productWhatsappToggleText');if(cb&&txt)txt.textContent=cb.checked?'On':'Off';}
$('#productWhatsappToggle')?.addEventListener('change',()=>{syncWhatsappToggleLabel();renderProductLiveCardPreview();});
$('#productForm').addEventListener('submit',async e=>{
 e.preventDefault();
 showError('#productMessage','');
 const form=e.currentTarget;
 const values=Object.fromEntries(new FormData(form));
 const files=[...(form.elements.image?.files||[])];
 let id=form.dataset.productId;
 const rawCat=String(values.category_id??'').trim();
 const catNum=Number(rawCat);
 if(!rawCat||!Number.isInteger(catNum)||catNum<=0){
  showError('#productMessage','Please select a category for this product before saving.');
  adminToast('Please select a category.',true);
  form.elements.category_id?.focus();
  return;
 }
 if(!String(values.name||'').trim()||!String(values.sku||'').trim()||!String(values.description||'').trim()||!String(values.size_label||'').trim()||!(Number(values.price)>0)){
  const msg='Please fill in product name, SKU, description, size, and a valid price (> ₹0).';
  showError('#productMessage',msg);
  adminToast(msg,true);
  return;
 }
 const rawOrder=String(values.display_order??'').trim();
 const data={name:values.name,category_id:catNum,sku:values.sku,description:values.description,metal_type:values.metal_type,size_label:values.size_label,price:Number(values.price),compare_at_price:values.compare_at_price?Number(values.compare_at_price):null,status:values.status||'published',display_order:rawOrder===''?null:Number(rawOrder),whatsapp_enabled:Boolean(form.elements.whatsapp_enabled?.checked)};
 try{
  const ratio=$('#productRatioSelect')?.value||'1 / 1';
  const fit=$('#productFitSelect')?.value||'cover';
  const focus=$('#productCropFocus')?.value||'center';
  const autoCrop=Boolean($('#productAutoCrop')?.checked);
  const savedCfg=publishedThemeState?.theme_config||{};
  if(files.length&&(savedCfg.product_image_ratio!==ratio||savedCfg.product_image_fit!==fit)){
   await api('admin/store-settings',{method:'PATCH',body:JSON.stringify({theme_config:{product_image_ratio:ratio,product_image_fit:fit}})});
  }
  let productId=id;
  let createResult=null;
  if(id){
   await api(`admin/products/${id}`,{method:'PATCH',body:JSON.stringify(data)});
  }else{
   data.stock=Math.max(0,Number(values.stock||0));
   createResult=await api('admin/products',{method:'POST',body:JSON.stringify(data)});
   productId=createResult.id;
   form.dataset.productId=String(productId);
   id=String(productId);
  }
  const existingImagesList=await api(`admin/products/${productId}/images`);
  const existingImages=existingImagesList.length;
  if(existingImages+files.length>10)throw new Error('Each product can have up to 10 photos.');
  const ratioMeta=getRatioMeta('product',ratio);
  for(const [index,rawFile] of files.entries()){
   const preparedFile=await cropImageToRatio(rawFile,ratio,{focus,maxDim:ratioMeta.maxDim||1200,enabled:autoCrop});
   const imageData=new FormData();
   imageData.append('image',preparedFile);
   imageData.append('alt_text',values.alt_text||values.name);
   imageData.append('sort_order',String(existingImages+index));
   await api(`admin/products/${productId}/images`,{method:'POST',body:imageData});
  }
  clearProductDraft();
  if(form.elements.image)form.elements.image.value='';
  clearProductUploadPreview();
  await loadDashboard();
  const updatedImages=await api(`admin/products/${productId}/images`);
  const savedProduct=(window.adminProducts||[]).find(p=>Number(p.id)===Number(productId))||{...data,id:Number(productId)};
  applyProductToForm(savedProduct,updatedImages);
  const lowAlertNote=createResult?.low_stock_triggered?` (⚠ Low stock alert: ${createResult.stock} units is below threshold of ${createResult.low_stock_threshold})`:'';
  showStatus('#productMessage',`Saved successfully — Product “${savedProduct.name}” (${updatedImages.length} ${updatedImages.length===1?'photo':'photos'}) is updated.${lowAlertNote}`);
  notifyStorefrontUpdated(['products','settings']);
  if(createResult?.low_stock_triggered){
   adminToast(`⚠ Low-stock alert: “${savedProduct.name}” has ${createResult.stock} units (< ${createResult.low_stock_threshold})`,true);
  }else{
   adminToast('✓ Saved successfully — product updated');
  }
 }catch(error){
  showError('#productMessage',error.message);
  adminToast(error.message,true);
 }
});
$('#cancelProductEdit').addEventListener('click',()=>{const form=$('#productForm');clearProductDraft();delete form.dataset.productId;currentEditingProductImages=[];form.elements.category_id?.querySelectorAll('[data-temp-cat-placeholder]').forEach(opt=>opt.remove());form.reset();if(form.elements.status)form.elements.status.value='published';clearProductUploadPreview();syncWhatsappToggleLabel();form.elements.stock.disabled=false;$('#productImageGallery').innerHTML='';$('#productFormHeading').textContent='Create a product';$('#saveProductButton').innerHTML='Save product <span>→</span>';$('#cancelProductEdit').textContent='Cancel edit';$('#cancelProductEdit').classList.add('admin-hidden');showStatus('#productMessage','');renderProductLiveCardPreview();});
$('#adminProductsBody').addEventListener('click',async e=>{const saveOrderBtn=e.target.closest('[data-save-product-order]');if(saveOrderBtn){const pid=Number(saveOrderBtn.dataset.saveProductOrder);const input=$(`[data-product-order="${pid}"]`);const raw=String(input?.value??'').trim();const nextOrder=raw===''?null:Number(raw);saveOrderBtn.disabled=true;try{await api(`admin/products/${pid}`,{method:'PATCH',body:JSON.stringify({display_order:nextOrder})});const msg=nextOrder!==null?`Saved successfully — Product display order set to #${nextOrder} on storefront.`:'Saved successfully — Product display order cleared (automatic).';showStatus('#catalogueMessage',msg);notifyStorefrontUpdated(['products']);adminToast('✓ Saved successfully — display order updated');await loadDashboard()}catch(error){showError('#catalogueMessage',error.message);adminToast(error.message,true);saveOrderBtn.disabled=false}return;}const waToggle=e.target.closest('[data-toggle-product-whatsapp]');if(waToggle){const pid=Number(waToggle.dataset.toggleProductWhatsapp);const nextVal=waToggle.dataset.whatsappEnabled!=='1';waToggle.disabled=true;try{await api(`admin/products/${pid}`,{method:'PATCH',body:JSON.stringify({whatsapp_enabled:nextVal})});const msg=nextVal?'Saved successfully — WhatsApp customization enabled on storefront.':'Saved successfully — WhatsApp customization disabled on storefront.';showStatus('#catalogueMessage',msg);notifyStorefrontUpdated(['products']);adminToast('✓ Saved successfully — WhatsApp toggle updated');await loadDashboard()}catch(error){showError('#catalogueMessage',error.message);adminToast(error.message,true);waToggle.disabled=false}return;}const remove=e.target.closest('[data-delete-product]');if(remove){const product=window.adminProducts?.find(p=>Number(p.id)===Number(remove.dataset.deleteProduct));if(!product)return;const confirmed=await adminConfirm({title:'Delete product',message:`Delete “${product.name}”? This removes the listing and its uploaded photos from your store.`,confirmLabel:'Delete product'});if(!confirmed)return;remove.disabled=true;try{await api(`admin/products/${product.id}`,{method:'DELETE',body:'{}'});const editForm=$('#productForm');if(editForm&&Number(editForm.dataset.productId)===Number(product.id)){$('#cancelProductEdit')?.click();}showStatus('#catalogueMessage',`Saved successfully — Deleted “${product.name}” from storefront.`);notifyStorefrontUpdated(['products']);adminToast('✓ Saved successfully — product deleted');await loadDashboard()}catch(error){showError('#catalogueMessage',error.message);adminToast(error.message,true);remove.disabled=false;}return;}const button=e.target.closest('[data-edit-product]');if(!button)return;const product=window.adminProducts?.find(p=>Number(p.id)===Number(button.dataset.editProduct));if(!product)return;showStatus('#productMessage','');if(location.hash!=='#products')location.hash='#products';showAdminPage('products');clearProductDraft();try{const imgs=await api(`admin/products/${product.id}/images`);applyProductToForm(product,imgs);}catch(error){applyProductToForm(product,[]);showError('#productMessage',error.message)}const form=$('#productForm');form.scrollIntoView({behavior:'smooth',block:'start'});});
function renderImageGallery(productId,images){currentEditingProductImages=Array.isArray(images)?images:[];$('#productImageGallery').innerHTML=images.length?`<strong>Product photos</strong>`+images.map(image=>`<div class="product-image-row"><img src="${escapeText(image.image_path)}" alt="${escapeText(image.alt_text)}"><input type="number" min="0" max="99" value="${Number(image.sort_order)}" aria-label="Image display order"><button class="secondary-button" type="button" data-save-image-order="${image.id}" data-product="${productId}">Order</button><button class="secondary-button" type="button" data-delete-image="${image.id}" data-product="${productId}">Remove</button></div>`).join(''):'<small>No photos uploaded yet.</small>';renderProductLiveCardPreview();}
$('#productImageGallery').addEventListener('click',async e=>{const remove=e.target.closest('[data-delete-image]');const save=e.target.closest('[data-save-image-order]');if(!remove&&!save)return;if(remove){const confirmed=await adminConfirm({title:'Remove product photo',message:'Remove this photo from the product gallery?',confirmLabel:'Remove photo'});if(!confirmed)return;remove.disabled=true;}try{if(remove){await api(`admin/products/${remove.dataset.product}/images/${remove.dataset.deleteImage}`,{method:'DELETE',body:'{}'});showStatus('#productMessage','Saved successfully — Photo removed from storefront.');adminToast('✓ Saved successfully — photo removed');}if(save){save.disabled=true;const row=save.closest('.product-image-row');await api(`admin/products/${save.dataset.product}/images/${save.dataset.saveImageOrder}`,{method:'PATCH',body:JSON.stringify({sort_order:Number(row.querySelector('input').value)})});showStatus('#productMessage','Saved successfully — Photo order updated on storefront.');adminToast('✓ Saved successfully — photo order updated');}notifyStorefrontUpdated(['products']);renderImageGallery((remove||save).dataset.product,await api(`admin/products/${(remove||save).dataset.product}/images`));}catch(error){showError('#productMessage',error.message);adminToast(error.message,true);if(remove)remove.disabled=false;if(save)save.disabled=false;}});
$('#adminProductsBody').addEventListener('change',async e=>{const select=e.target.closest('[data-product-status]');if(!select)return;if(select.value==='archived'){const confirmed=await adminConfirm({title:'Archive product',message:'Archive this product? It will stop appearing on the storefront.',confirmLabel:'Archive'});if(!confirmed){await loadDashboard();return;}}try{await api(`admin/products/${select.dataset.productStatus}`,{method:'PATCH',body:JSON.stringify({status:select.value})});showStatus('#catalogueMessage',`Saved successfully — Product status set to ${select.value} on storefront.`);notifyStorefrontUpdated(['products']);adminToast('✓ Saved successfully — status updated');await loadDashboard()}catch(error){showError('#catalogueMessage',error.message);adminToast(error.message,true);await loadDashboard()}});
$('#adminCategoriesBody').addEventListener('change',async e=>{const select=e.target.closest('[data-category-status]');if(!select)return;if(select.value==='inactive'){const confirmed=await adminConfirm({title:'Deactivate category',message:'Deactivate this category? Products remain stored but will no longer appear publicly.',confirmLabel:'Deactivate'});if(!confirmed){await loadDashboard();return;}}try{await api(`admin/categories/${select.dataset.categoryStatus}`,{method:'PATCH',body:JSON.stringify({status:select.value})});showStatus('#categoryMessage',`Saved successfully — Category status set to ${select.value} on storefront.`);notifyStorefrontUpdated(['categories','products','settings']);adminToast('✓ Saved successfully — category status updated');await loadDashboard()}catch(error){showError('#categoryMessage',error.message);adminToast(error.message,true);await loadDashboard()}});
function openCategoryDeleteDialog(category){
 const modal=$('#categoryDeleteModal');
 const titleEl=$('#deleteCatModalTitle');
 const descEl=$('#deleteCatModalDesc');
 const optionsWrap=$('#deleteCatOptionsWrap');
 const recatCard=$('#deleteCatOptRecat');
 const flagCard=$('#deleteCatOptFlag');
 const targetSelect=$('#deleteCatTargetSelect');
 const errEl=$('#deleteCatModalError');
 const cancelBtn=$('#deleteCatCancelBtn');
 const confirmBtn=$('#deleteCatConfirmBtn');
 if(!modal||!category)return;
 const catName=String(category.name||'').trim();
 const prodCount=Number(category.product_count??(Array.isArray(window.adminProducts)?window.adminProducts.filter(p=>Number(p.category_id)===Number(category.id)).length:0));
 const otherCats=(Array.isArray(window.adminCategories)?window.adminCategories:[]).filter(c=>Number(c.id)!==Number(category.id));
 const recatRadio=modal.querySelector('input[name="deleteCatAction"][value="recategorize"]');
 const flagRadio=modal.querySelector('input[name="deleteCatAction"][value="flag"]');

 titleEl.textContent=`Delete “${catName}” permanently?`;
 errEl.textContent='';
 confirmBtn.disabled=false;
 cancelBtn.disabled=false;
 confirmBtn.textContent='Delete category permanently';

 const syncSelectedStyle=()=>{
  const mode=modal.querySelector('input[name="deleteCatAction"]:checked')?.value||'flag';
  recatCard?.classList.toggle('is-selected',mode==='recategorize');
  flagCard?.classList.toggle('is-selected',mode==='flag');
  if(targetSelect)targetSelect.disabled=mode!=='recategorize'||otherCats.length===0;
 };

 if(prodCount===0){
  descEl.textContent=`Category “${catName}” has 0 associated products. Deleting it removes the category permanently from Admin, Filter Hierarchy, and the public storefront. This action cannot be undone.`;
  optionsWrap.classList.add('admin-hidden');
 }else{
  descEl.textContent=`Category “${catName}” has ${prodCount} associated ${prodCount===1?'product':'products'}. Choose how to handle those products before permanently deleting this category:`;
  optionsWrap.classList.remove('admin-hidden');
  if(otherCats.length>0){
   targetSelect.innerHTML=otherCats.map(c=>`<option value="${c.id}">${escapeText(c.name)}${c.status==='inactive'?' (Inactive)':''}</option>`).join('');
   if(recatRadio){recatRadio.disabled=false;recatRadio.checked=true;}
   if(flagRadio)flagRadio.checked=false;
   recatCard?.classList.remove('is-disabled');
   targetSelect.disabled=false;
  }else{
   targetSelect.innerHTML='<option value="">No other categories available</option>';
   if(recatRadio){recatRadio.disabled=true;recatRadio.checked=false;}
   if(flagRadio)flagRadio.checked=true;
   recatCard?.classList.add('is-disabled');
   targetSelect.disabled=true;
  }
  syncSelectedStyle();
 }

 modal.classList.remove('admin-hidden');
 (prodCount>0&&otherCats.length>0?targetSelect:confirmBtn).focus();

 const cleanup=()=>{
  modal.classList.add('admin-hidden');
  optionsWrap.removeEventListener('change',syncSelectedStyle);
  cancelBtn.removeEventListener('click',onCancel);
  confirmBtn.removeEventListener('click',onConfirm);
  modal.removeEventListener('click',onBackdrop);
  document.removeEventListener('keydown',onKey);
 };
 const onCancel=()=>{if(!confirmBtn.disabled)cleanup();};
 const onBackdrop=e=>{if(e.target===modal&&!confirmBtn.disabled)cleanup();};
 const onKey=e=>{if(e.key==='Escape'&&!confirmBtn.disabled)cleanup();};

 const onConfirm=async()=>{
  errEl.textContent='';
  let payload={};
  if(prodCount>0){
   const action=modal.querySelector('input[name="deleteCatAction"]:checked')?.value;
   if(action==='recategorize'){
    const targetId=Number(targetSelect?.value);
    if(!Number.isInteger(targetId)||targetId<=0){
     errEl.textContent='Please choose another category to move these products into, or select flag-mark.';
     return;
    }
    payload={product_action:'recategorize',target_category_id:targetId};
   }else{
    payload={product_action:'flag'};
   }
  }
  confirmBtn.disabled=true;
  cancelBtn.disabled=true;
  confirmBtn.textContent='Deleting…';
  try{
   const result=await api(`admin/categories/${category.id}`,{method:'DELETE',body:JSON.stringify(payload)});
   cleanup();
   if(typeof filterPreviewState==='object'&&filterPreviewState&&filterPreviewState.category===catName){
    filterPreviewState.category='All';
   }
   const editForm=$('#productForm');
   const editingId=editForm?.dataset?.productId?Number(editForm.dataset.productId):0;
   await loadDashboard();
   if(editingId){
    const updatedProduct=(window.adminProducts||[]).find(p=>Number(p.id)===editingId);
    if(updatedProduct){
     applyProductToForm(updatedProduct,currentEditingProductImages);
    }
   }
   const affected=Number(result.affected_products??result.associated_products??0);
   let statusText=`Saved successfully — Category “${catName}” permanently deleted from Admin and storefront.`;
   if(affected>0){
    if(result.product_action==='recategorize'){
     statusText=`Saved successfully — Deleted “${catName}” and re-categorized ${affected} ${affected===1?'product':'products'} to “${result.target_category_name}”.`;
    }else{
     statusText=`Saved successfully — Deleted “${catName}” and flag-marked ${affected} ${affected===1?'product':'products'} as Draft for re-categorization.`;
    }
   }
   showStatus('#categoryMessage',statusText);
   notifyStorefrontUpdated(['categories','products','settings']);
   adminToast(`✓ Saved successfully — category “${catName}” deleted`);
  }catch(error){
   errEl.textContent=error?.message||'Could not delete category.';
   confirmBtn.disabled=false;
   cancelBtn.disabled=false;
   confirmBtn.textContent='Delete category permanently';
  }
 };

 optionsWrap.addEventListener('change',syncSelectedStyle);
 cancelBtn.addEventListener('click',onCancel);
 confirmBtn.addEventListener('click',onConfirm);
 modal.addEventListener('click',onBackdrop);
 document.addEventListener('keydown',onKey);
}
$('#adminCategoriesBody').addEventListener('click',async e=>{
 const deleteBtn=e.target.closest('[data-delete-category]');
 if(deleteBtn){
  const catId=Number(deleteBtn.dataset.deleteCategory);
  const category=(window.adminCategories||[]).find(c=>Number(c.id)===catId);
  if(category)openCategoryDeleteDialog(category);
  return;
 }
 const button=e.target.closest('[data-save-category-order]');
 if(!button)return;
 const input=$(`[data-category-order="${button.dataset.saveCategoryOrder}"]`);
 try{
  await api(`admin/categories/${button.dataset.saveCategoryOrder}`,{method:'PATCH',body:JSON.stringify({display_order:Number(input.value)})});
  showStatus('#categoryMessage','Saved successfully — Category display order saved to storefront.');
  notifyStorefrontUpdated(['categories','settings']);
  adminToast('✓ Saved successfully — category order saved');
  await loadDashboard();
 }catch(error){
  showError('#categoryMessage',error.message);
  adminToast(error.message,true);
 }
});
async function openOrderDetails(orderId){
 const box=$('#orderDetails');
 if(!box)return;
 box.textContent='Loading order…';
 try{
  const {order}=await api(`admin/orders/${orderId}`);
  const a=order.address||{};
  const trackHref=safeHttpsUrl(order.tracking_url);
  const dpOpts=[['manual','Manual / Own Courier'],['shiprocket','Shiprocket'],['delhivery','Delhivery'],['bluedart','Blue Dart'],['indiapost','India Post']].map(([val,lbl])=>`<option value="${val}" ${(order.delivery_partner||'manual')===val?'selected':''}>${lbl}</option>`).join('');
  const shipOpts=Object.entries(SHIPMENT_STATUS_LABELS).map(([val,lbl])=>`<option value="${val}" ${(order.shipment_status||'')===val?'selected':''}>${lbl}</option>`).join('');
  const payOpts=['unpaid','pending','paid','failed','refunded'].map(st=>`<option value="${st}" ${(order.payment_status||'unpaid')===st?'selected':''}>${st}</option>`).join('');
  box.innerHTML=`<button class="icon-button order-detail-close" type="button" aria-label="Close">×</button><h3>${escapeText(order.order_number)}</h3><p><strong>${escapeText(order.recipient)}</strong> · ${escapeText(order.phone)}<br>${escapeText(a.line1)}, ${escapeText(a.city)}, ${escapeText(a.state)} ${escapeText(a.postal_code)}</p><p>Payment: ${escapeText(order.payment_status)} · ${escapeText(order.payment_method)} (${escapeText(order.payment_gateway||'cod_only')})<br>Fulfilment: ${escapeText(order.fulfilment_status)}<br>Subtotal ${money(order.subtotal)} · Delivery ${money(order.shipping)} · Total ${money(order.total)}</p><ul>${order.items.map(i=>`<li>${escapeText(i.product_name)} · ${escapeText(i.sku)} · ${i.quantity} × ${money(i.unit_price)} = ${money(i.line_total)}</li>`).join('')}</ul><form id="adminOrderTrackingForm" data-order-id="${order.id}" class="order-tracking-box" novalidate><h4>Delivery partner &amp; shipment tracking</h4><div class="order-tracking-grid"><label>Delivery partner<select name="delivery_partner">${dpOpts}</select></label><label>Shipment milestone<select name="shipment_status">${shipOpts}</select></label><label>AWB / Tracking number<input type="text" name="tracking_number" maxlength="80" value="${escapeText(order.tracking_number||'')}" placeholder="e.g. SR123456789"></label><label>Payment status<select name="payment_status">${payOpts}</select></label><label style="grid-column:1 / -1">Tracking link (HTTPS · leave blank to auto-fill from store tracking prefix)<input type="url" name="tracking_url" maxlength="255" value="${escapeText(order.tracking_url||'')}" placeholder="https://shiprocket.co/tracking/..."></label></div><div class="order-tracking-actions"><button type="submit" class="primary-button" id="saveOrderTrackingBtn">Save tracking &amp; shipment <span>→</span></button>${trackHref?`<a class="order-track-link" href="${escapeText(trackHref)}" target="_blank" rel="noopener noreferrer">Open tracking link ↗</a>`:''}</div><div id="orderTrackingMessage" class="admin-ok" role="status"></div></form><small>State and tracking changes are recorded in the audit log.</small>`;
 }catch(error){
  box.textContent=error.message;
 }
}
$('#ordersBody').addEventListener('click',e=>{const button=e.target.closest('[data-view-order]');if(button)openOrderDetails(button.dataset.viewOrder);});
$('#orderDetails').addEventListener('click',e=>{if(e.target.closest('.order-detail-close'))$('#orderDetails').innerHTML=''});
$('#orderDetails').addEventListener('submit',async e=>{
 const form=e.target.closest('#adminOrderTrackingForm');
 if(!form)return;
 e.preventDefault();
 showError('#orderTrackingMessage','');
 const orderId=form.dataset.orderId;
 const fd=new FormData(form);
 const tracking_number=String(fd.get('tracking_number')||'').trim();
 const tracking_url=String(fd.get('tracking_url')||'').trim();
 if(tracking_number&&!/^[A-Za-z0-9._-]{3,80}$/.test(tracking_number)){
  showError('#orderTrackingMessage','Tracking / AWB number must be 3–80 letters, numbers, dots, dashes, or underscores.');
  return;
 }
 if(tracking_url){
  try{
   const u=new URL(tracking_url);
   if(u.protocol!=='https:')throw new Error('https');
  }catch{
   showError('#orderTrackingMessage','Tracking link must start with https:// (or leave blank).');
   return;
  }
 }
 const btn=$('#saveOrderTrackingBtn');
 if(btn)btn.disabled=true;
 try{
  await api(`admin/orders/${orderId}`,{
   method:'PATCH',
   body:JSON.stringify({
    delivery_partner:String(fd.get('delivery_partner')||'manual'),
    shipment_status:String(fd.get('shipment_status')||''),
    payment_status:String(fd.get('payment_status')||'unpaid'),
    tracking_number,
    tracking_url
   })
  });
  await loadOrders();
  await openOrderDetails(orderId);
  showStatus('#orderTrackingMessage','Saved successfully — Courier tracking & shipment status updated.',false,{linkStorefront:false});
  adminToast('✓ Saved successfully — order tracking updated');
 }catch(error){
  showError('#orderTrackingMessage',error.message);
 }finally{
  if(btn)btn.disabled=false;
 }
});
$('#inventoryForm').addEventListener('submit',async e=>{e.preventDefault();showStatus('#inventoryMessage','');const form=e.currentTarget;const data=Object.fromEntries(new FormData(form));data.product_id=Number(data.product_id);data.quantity_delta=Number(data.quantity_delta);try{const result=await api('admin/inventory',{method:'POST',body:JSON.stringify(data)});form.reset();await loadDashboard();const alertSuffix=result.low_stock_triggered?` — ⚠ Low-stock alert: quantity is below threshold of ${result.low_stock_threshold} units.`:'';showStatus('#inventoryMessage',`Saved successfully — Stock updated. New storefront quantity: ${result.stock}.${alertSuffix}`);notifyStorefrontUpdated(['products']);if(result.low_stock_triggered){adminToast(`⚠ Low-stock alert: stock is now ${result.stock} (< ${result.low_stock_threshold} units)`,true);}else{adminToast(`✓ Saved successfully — stock: ${result.stock}`);}}catch(error){showError('#inventoryMessage',error.message)}});
$('#categoryImagesGrid')?.addEventListener('change',e=>{
 const fileInput=e.target.closest('[data-category-file]');
 if(!fileInput)return;
 const id=fileInput.dataset.categoryFile;
 const thumb=$(`[data-category-thumb="${id}"]`);
 const file=fileInput.files?.[0];
 if(!thumb)return;
 if(file){
  const previewUrl=URL.createObjectURL(file);
  const objPos=focusToObjectPosition($('#categoryCropFocus')?.value||'center');
  thumb.innerHTML=`<img src="${previewUrl}" alt="Preview" style="object-position:${objPos}">`;
 }
});
$('#categoryImagesGrid')?.addEventListener('click',async e=>{
 const uploadBtn=e.target.closest('[data-upload-category-image]');
 if(uploadBtn){
  const id=uploadBtn.dataset.uploadCategoryImage;
  const fileInput=$(`[data-category-file="${id}"]`);
  const altInput=$(`[data-category-alt="${id}"]`);
  const file=fileInput?.files?.[0];
  showError('#categoryImageMessage','');
  if(!file){showError('#categoryImageMessage','Please choose a JPEG, PNG, or WebP image for this category first.');return;}
  try{
   const ratio=$('#categoryRatioSelect')?.value||'16 / 10';
   const focus=$('#categoryCropFocus')?.value||'center';
   const autoCrop=Boolean($('#categoryAutoCrop')?.checked);
   const savedCfg=publishedThemeState?.theme_config||{};
   if(savedCfg.category_image_ratio!==ratio){
    await api('admin/store-settings',{method:'PATCH',body:JSON.stringify({theme_config:{category_image_ratio:ratio}})});
   }
   const ratioMeta=getRatioMeta('category',ratio);
   const preparedFile=await cropImageToRatio(file,ratio,{focus,maxDim:ratioMeta.maxDim||1280,enabled:autoCrop});
   const fd=new FormData();
   fd.append('image',preparedFile);
   if(altInput?.value?.trim())fd.append('image_alt',altInput.value.trim());
   const updated=await api(`admin/categories/${id}/image`,{method:'POST',body:fd});
   await loadDashboard();
   showStatus('#categoryImageMessage',`Saved successfully — Image uploaded for “${updated.name}” (${ratio.replace(/\s+/g,'')}) and live on the storefront.`);
   notifyStorefrontUpdated(['categories','products','settings']);
   adminToast(`✓ Saved successfully — ${updated.name} image live`);
  }catch(error){showError('#categoryImageMessage',error.message);}
  return;
 }
 const removeBtn=e.target.closest('[data-delete-category-image]');
 if(removeBtn){
  const id=removeBtn.dataset.deleteCategoryImage;
  const cat=window.adminCategories?.find(c=>Number(c.id)===Number(id));
  const confirmed=await adminConfirm({title:'Remove category image',message:`Remove the uploaded image for “${cat?.name||'this category'}” and restore default artwork?`,confirmLabel:'Remove image'});
  if(!confirmed)return;
  removeBtn.disabled=true;
  showError('#categoryImageMessage','');
  try{
   const updated=await api(`admin/categories/${id}/image`,{method:'DELETE',body:'{}'});
   await loadDashboard();
   const msg=`Saved successfully — Removed uploaded image for “${updated.name}”; default artwork restored on storefront.`;
   showStatus('#categoryImageMessage',msg);
   notifyStorefrontUpdated(['categories','products','settings']);
   adminToast('✓ Saved successfully — default category artwork restored');
  }catch(error){showError('#categoryImageMessage',error.message);adminToast(error.message,true);removeBtn.disabled=false;}
 }
});
$('#categoryForm')?.addEventListener('submit',async e=>{
 e.preventDefault();
 showError('#categoryMessage','');
 const form=e.currentTarget;
 if(!form)return;
 const nameEl=form.elements.name;
 const descEl=form.elements.description;
 const orderEl=form.elements.display_order;
 const submitBtn=form.querySelector('button[type="submit"]');
 const catName=String(nameEl?.value??'').trim().replace(/\s+/g,' ');
 const catDesc=String(descEl?.value??'').trim().replace(/\s+/g,' ').slice(0,255);
 const rawOrder=String(orderEl?.value??'').trim();

 if(!catName){
  showError('#categoryMessage','Please enter a category name.');
  adminToast('Please enter a category name.',true);
  nameEl?.focus();
  return;
 }
 if(catName.length<2||catName.length>100){
  showError('#categoryMessage','Category name must be between 2 and 100 characters.');
  adminToast('Category name must be between 2 and 100 characters.',true);
  nameEl?.focus();
  return;
 }
 if((window.adminCategories||[]).some(c=>String(c.name||'').trim().toLowerCase()===catName.toLowerCase())){
  showError('#categoryMessage',`Category “${catName}” already exists.`);
  adminToast(`Category “${catName}” already exists.`,true);
  nameEl?.focus();
  return;
 }
 const orderNum=Number(rawOrder);
 if(rawOrder===''||!Number.isInteger(orderNum)||orderNum<0||orderNum>999999){
  showError('#categoryMessage','Display order is required and must be a whole number (0 or higher).');
  adminToast('Please enter a valid display order (0 or higher).',true);
  orderEl?.focus();
  return;
 }

 const payload={name:catName,description:catDesc,display_order:orderNum};
 if(submitBtn)submitBtn.disabled=true;
 try{
  await api('admin/categories',{method:'POST',body:JSON.stringify(payload)});
  form.reset();
  if(orderEl)orderEl.value='0';
  adminCurrentPages.categories=1;
  await loadDashboard();
  showStatus('#categoryMessage',`Saved successfully — Category “${catName}” added and live in Categories, Filter Hierarchy, and on the public storefront.`);
  notifyStorefrontUpdated(['categories','products','settings']);
  adminToast(`✓ Saved successfully — category “${catName}” live on storefront`);
 }catch(error){
  const msg=error?.message||'Could not add category.';
  showError('#categoryMessage',msg);
  adminToast(msg,true);
 }finally{
  if(submitBtn)submitBtn.disabled=false;
 }
});
async function refreshBtnAction(btn,fn,doneMsg){if(!btn)return fn();btn.disabled=true;try{await fn();adminToast(doneMsg);}catch(error){adminToast(error.message);}finally{btn.disabled=false;}}
$('#refreshProducts').addEventListener('click',()=>refreshBtnAction($('#refreshProducts'),loadDashboard,'Catalogue refreshed.'));
$('#refreshDashboard').addEventListener('click',()=>refreshBtnAction($('#refreshDashboard'),loadDashboard,'Dashboard data refreshed.'));
const darkHeaderSwatches=[
 ['#13332c','Temple Forest'],
 ['#131921','Obsidian Night'],
 ['#3b2210','Sacred Espresso'],
 ['#581620','Royal Maroon'],
 ['#0f3c42','Peacock Deep'],
 ['#1c283e','Midnight Indigo'],
 ['#593025','Roasted Terracotta']
];
const themeColorGroups=[
 {title:'Brand & Metallic Accents',fields:[
  ['primary_color','Primary brand'],
  ['secondary_color','Hover / deep brand'],
  ['accent_color','Metallic gold / brass'],
  ['accent_soft','Button & badge tint']
 ]},
 {title:'Page Background & Text',fields:[
  ['page_bg','Page background'],
  ['surface_bg','Cards & sidebar'],
  ['heading_color','Heading text'],
  ['text_color','Body text'],
  ['muted_color','Muted / caption text']
 ]},
 {title:'Header & Category Bar',fields:[
  ['header_bg','Header background (dark)'],
  ['header_text','Header text'],
  ['nav_bg','Category bar bg'],
  ['nav_text','Category bar text']
 ],hasDarkHeaderSwatches:true},
 {title:'Hero & Story Banners',fields:[
  ['banner_bg','Hero banner bg'],
  ['banner_art_bg','Hero artwork bg'],
  ['banner_text','Hero banner text'],
  ['story_bg','Story banner bg'],
  ['story_text','Story banner text']
 ]},
 {title:'Footer',fields:[
  ['footer_bg','Footer background'],
  ['footer_text','Footer text']
 ]}
];
let publishedThemeState={theme_preset:'heritage',theme_config:null};
let draftThemePreset='heritage';
let draftThemeConfig=null;
function syncThemeControls(){
 const presets=window.storeThemePresets||{};
 const cfg={...(presets.heritage||{}),...(draftThemeConfig||{})};
 if(typeof window.isDarkThemeHex==='function'&&!window.isDarkThemeHex(cfg.header_bg)){
  cfg.header_bg='#13332c';
 }
 if(typeof window.isDarkThemeHex==='function'&&window.isDarkThemeHex(cfg.header_text)){
  cfg.header_text='#f8f5ec';
 }
 if($('#themePreset'))$('#themePreset').value=draftThemePreset;
 document.querySelectorAll('[data-theme-preset-card]').forEach(btn=>btn.classList.toggle('active',btn.dataset.themePresetCard===draftThemePreset));
 if($('#themeDisplayFont')&&cfg.display_font)$('#themeDisplayFont').value=cfg.display_font;
 if($('#themeBodyFont')&&cfg.body_font)$('#themeBodyFont').value=cfg.body_font;
 if($('#themeBodySize')&&cfg.body_size)$('#themeBodySize').value=cfg.body_size;
 if($('#themeHeadingWeight')&&cfg.heading_weight)$('#themeHeadingWeight').value=cfg.heading_weight;
 document.querySelectorAll('[data-theme-color]').forEach(input=>{
  const key=input.dataset.themeColor;
  if(cfg[key]){
   input.value=cfg[key];
   const codeEl=$(`[data-theme-hex="${key}"]`);
   if(codeEl)codeEl.textContent=cfg[key].toUpperCase();
  }
 });
 document.querySelectorAll('[data-dark-header-swatch]').forEach(btn=>{
  btn.classList.toggle('active',btn.dataset.darkHeaderSwatch===String(cfg.header_bg||'').toLowerCase());
 });
 if(window.applyStoreThemeToElement&&$('#themeStudioPreview')){
  window.applyStoreThemeToElement($('#themeStudioPreview'),cfg);
 }
}
function renderThemeStudioControls(){
 const cardsBox=$('#themePresetCards');
 const presets=window.storeThemePresets||{};
 if(cardsBox&&!cardsBox.dataset.ready){
  cardsBox.dataset.ready='1';
  cardsBox.innerHTML=Object.entries(presets).map(([id,p])=>`<button type="button" class="theme-preset-card" data-theme-preset-card="${escapeText(id)}"><div class="theme-preset-swatches"><i style="background:${escapeText(p.header_bg)}"></i><i style="background:${escapeText(p.primary_color)}"></i><i style="background:${escapeText(p.accent_color)}"></i><i style="background:${escapeText(p.banner_bg)}"></i><i style="background:${escapeText(p.footer_bg)}"></i></div><strong>${escapeText(p.label||id)}</strong><small>${escapeText(p.family||'')} · ${escapeText(p.display_font)}</small></button>`).join('');
 }
 const fonts=window.storeFontPairings||{display:[],body:[]};
 const dispSel=$('#themeDisplayFont');
 const bodySel=$('#themeBodyFont');
 if(dispSel&&!dispSel.dataset.ready){
  dispSel.dataset.ready='1';
  dispSel.innerHTML=fonts.display.map(f=>`<option value="${escapeText(f.value)}">${escapeText(f.label)}</option>`).join('');
 }
 if(bodySel&&!bodySel.dataset.ready){
  bodySel.dataset.ready='1';
  bodySel.innerHTML=fonts.body.map(f=>`<option value="${escapeText(f.value)}">${escapeText(f.label)}</option>`).join('');
 }
 const colorBox=$('#themeColorPickers');
 if(colorBox&&!colorBox.dataset.ready){
  colorBox.dataset.ready='1';
  const swatchRowHtml=`<div class="dark-header-swatches"><small>Dark header palette:</small>${darkHeaderSwatches.map(([hex,name])=>`<button type="button" class="dark-swatch-btn" data-dark-header-swatch="${hex}" title="${escapeText(name)} (${hex.toUpperCase()})" aria-label="Set dark header to ${escapeText(name)}" style="background:${hex}"></button>`).join('')}</div>`;
  colorBox.innerHTML=themeColorGroups.map(group=>`<div><div class="theme-color-group-label">${escapeText(group.title)}</div><div class="theme-colors-grid">${group.fields.map(([key,label])=>`<label class="theme-color-item"><input type="color" data-theme-color="${key}" value="#173d35" aria-label="${escapeText(label)}"><span class="theme-color-meta"><span>${escapeText(label)}</span><code data-theme-hex="${key}">#173D35</code></span></label>`).join('')}</div>${group.hasDarkHeaderSwatches?swatchRowHtml:''}</div>`).join('');
 }
}
function initThemeStudio(theme){
 renderThemeStudioControls();
 const presets=window.storeThemePresets||{};
 const preset=theme?.theme_preset||'heritage';
 const cfg={...(presets[preset]||presets.heritage||{}),...(theme?.theme_config||{})};
 publishedThemeState={theme_preset:preset,theme_config:{...cfg}};
 draftThemePreset=preset;
 draftThemeConfig={...cfg};
 window.currentThemePreset=preset;
 syncThemeControls();
}
$('#themePresetCards')?.addEventListener('click',e=>{
 const btn=e.target.closest('[data-theme-preset-card]');
 if(!btn)return;
 const id=btn.dataset.themePresetCard;
 const presets=window.storeThemePresets||{};
 if(!presets[id])return;
 const {label,family,...cleanPreset}=presets[id];
 void label;void family;
 const prev=draftThemeConfig||publishedThemeState?.theme_config||{};
 draftThemePreset=id;
 draftThemeConfig={
  ...cleanPreset,
  product_image_ratio:prev.product_image_ratio,
  product_image_fit:prev.product_image_fit,
  hero_image_ratio:prev.hero_image_ratio,
  banner_image_ratio:prev.banner_image_ratio,
  category_image_ratio:prev.category_image_ratio,
  logo_path:prev.logo_path,
  logo_alt:prev.logo_alt,
  logo_image_ratio:prev.logo_image_ratio,
  logo_image_fit:prev.logo_image_fit,
 };
 syncThemeControls();
 $('#themeMessage').textContent=`Loaded “${presets[id].label}” in live preview. Fine-tune any colour or font, then publish.`;
});
$('#themeColorPickers')?.addEventListener('click',e=>{
 const swatch=e.target.closest('[data-dark-header-swatch]');
 if(!swatch)return;
 if(!draftThemeConfig)draftThemeConfig={...(window.storeThemePresets?.heritage||{}),...(publishedThemeState?.theme_config||{})};
 draftThemeConfig.header_bg=swatch.dataset.darkHeaderSwatch;
 if(typeof window.isDarkThemeHex==='function'&&window.isDarkThemeHex(draftThemeConfig.header_text)){
  draftThemeConfig.header_text='#f8f5ec';
 }
 draftThemePreset='custom';
 syncThemeControls();
 showStatus('#themeMessage',`Dark header colour set to ${draftThemeConfig.header_bg.toUpperCase()} in live preview. Click Publish to save.`);
});
$('#themeColorPickers')?.addEventListener('input',e=>{
 const input=e.target.closest('[data-theme-color]');
 if(!input)return;
 const key=input.dataset.themeColor;
 if(!draftThemeConfig)draftThemeConfig={...(window.storeThemePresets?.heritage||{}),...(publishedThemeState?.theme_config||{})};
 let nextVal=input.value.toLowerCase();
 if(key==='header_bg'&&typeof window.isDarkThemeHex==='function'&&!window.isDarkThemeHex(nextVal)){
  nextVal=typeof window.darkenToHeaderHex==='function'?window.darkenToHeaderHex(nextVal):'#13332c';
  input.value=nextVal;
  showStatus('#themeMessage','Header background always stays dark to keep your gold logo and navigation clear.');
 }
 draftThemeConfig[key]=nextVal;
 if(key==='header_bg'&&typeof window.isDarkThemeHex==='function'&&window.isDarkThemeHex(draftThemeConfig.header_text)){
  draftThemeConfig.header_text='#f8f5ec';
 }
 draftThemePreset='custom';
 syncThemeControls();
});
['#themeDisplayFont','#themeBodyFont','#themeBodySize','#themeHeadingWeight'].forEach(sel=>{
 $(sel)?.addEventListener('change',e=>{
  if(!draftThemeConfig)draftThemeConfig={...(window.storeThemePresets?.heritage||{}),...(publishedThemeState?.theme_config||{})};
  const map={'#themeDisplayFont':'display_font','#themeBodyFont':'body_font','#themeBodySize':'body_size','#themeHeadingWeight':'heading_weight'};
  draftThemeConfig[map[sel]]=e.target.value;
  draftThemePreset='custom';
  syncThemeControls();
 });
});
$('#resetTheme')?.addEventListener('click',()=>{
 draftThemePreset=publishedThemeState.theme_preset||'heritage';
 draftThemeConfig={...(publishedThemeState.theme_config||window.storeThemePresets?.heritage||{})};
 syncImageRatioControls(draftThemeConfig,window.storeSettingsData?.updated_at);
 syncThemeControls();
 $('#themeMessage').textContent='Preview reset to the currently published theme.';
});
$('#publishTheme')?.addEventListener('click',async()=>{
 showError('#themeMessage','');
 try{
  const presets=window.storeThemePresets||{};
  const base=draftThemeConfig||{...(presets[draftThemePreset]||presets.heritage||{})};
  const {label,family,...cleanConfig}=base;
  void label;void family;
  const data=await api('admin/store-settings',{method:'PATCH',body:JSON.stringify({theme_preset:draftThemePreset,theme_config:cleanConfig})});
  window.storeSettingsData={...(window.storeSettingsData||{}),...data};
  publishedThemeState={theme_preset:data.theme_preset,theme_config:{...data.theme_config}};
  draftThemePreset=data.theme_preset;
  draftThemeConfig={...data.theme_config};
  window.currentThemePreset=data.theme_preset;
  syncImageRatioControls(data.theme_config,data.updated_at);
  syncThemeControls();
  showStatus('#themeMessage','Saved successfully — Theme, colour palette, and typography are live on the storefront.');
  notifyStorefrontUpdated(['settings']);
  adminToast('✓ Saved successfully — theme live on storefront');
 }catch(error){
  showError('#themeMessage',error.message);
 }
});
function renderWhatsappLivePreview(){
 const box=$('#whatsappLivePreview');
 const input=$('#whatsappNumberInput');
 if(!box||!input)return;
 const digits=String(input.value||'').replace(/[^\d]/g,'');
 if(digits){
  box.classList.remove('is-empty');
  box.innerHTML=`<span>Preview link: <strong>https://wa.me/${escapeText(digits)}</strong></span><small>Shown on all customizable product pages</small>`;
 }else{
  box.classList.add('is-empty');
  box.innerHTML='<span>Preview: Opens default WhatsApp compose sheet when no store number is set</span>';
 }
}
$('#whatsappNumberInput')?.addEventListener('input',renderWhatsappLivePreview);
$('#saveWhatsappNumber')?.addEventListener('click',async()=>{showError('#whatsappMessage','');const raw=$('#whatsappNumberInput')?.value||'';try{const data=await api('admin/store-settings',{method:'PATCH',body:JSON.stringify({whatsapp_number:raw})});if($('#whatsappNumberInput'))$('#whatsappNumberInput').value=data.whatsapp_number||'';renderWhatsappLivePreview();const msg=data.whatsapp_number?`Saved successfully — WhatsApp number (+${data.whatsapp_number}) is live on customizable product pages.`:'Saved successfully — WhatsApp number cleared on storefront.';showStatus('#whatsappMessage',msg);notifyStorefrontUpdated(['settings']);adminToast('✓ Saved successfully — WhatsApp updated');}catch(error){showError('#whatsappMessage',error.message);}});
$('#ordersBody').addEventListener('change',async e=>{const select=e.target.closest('[data-order]');if(!select||select.value===select.dataset.current)return;if(select.value==='cancelled'){const confirmed=await adminConfirm({title:'Cancel order',message:'Cancel this order and restore its stock?',confirmLabel:'Cancel order'});if(!confirmed){await loadOrders();return;}}select.disabled=true;try{await api(`admin/orders/${select.dataset.order}`,{method:'PATCH',body:JSON.stringify({fulfilment_status:select.value})});await loadDashboard();showStatus('#ordersMessage','Saved successfully — Order status updated and recorded.',false,{linkStorefront:false});adminToast('✓ Saved successfully — order status updated');}catch(error){showError('#ordersMessage',error.message);adminToast(error.message,true);await loadOrders()}});
$('#refreshOrders').addEventListener('click',()=>refreshBtnAction($('#refreshOrders'),loadOrders,'Orders refreshed.'));$('#orderStatus').addEventListener('change',loadOrders);let searchTimer;$('#orderSearch').addEventListener('input',()=>{clearTimeout(searchTimer);searchTimer=setTimeout(loadOrders,250)});

function isVideoFile(file){
 return Boolean(file&&(file.type?.startsWith('video/')||/\.(mp4|webm)$/i.test(file.name||'')));
}
function isVideoPath(url,mediaType){
 return mediaType==='video'||/\.(mp4|webm)(\?|$)/i.test(String(url||''));
}
function buildDestinationOptionsHtml(selected='',includeEmpty=false){
 const cats=Array.isArray(window.adminCategories)?window.adminCategories:[];
 const prods=Array.isArray(window.adminProducts)?window.adminProducts.filter(p=>p.status==='published'):[];
 const items=[];
 if(includeEmpty)items.push({value:'',label:'No link (display only)'});
 items.push({value:'/#productsSection',label:'All products section'});
 for(const c of cats){
  const slug=c.slug||String(c.name||'').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  items.push({value:`/category/${slug}`,label:`Category: ${c.name}`});
 }
 for(const p of prods){
  items.push({value:`/product/${p.id}`,label:`Product: ${p.name}`});
 }
 const hasSelected=items.some(i=>i.value===selected);
 let html=items.map(i=>`<option value="${escapeText(i.value)}" ${i.value===selected?'selected':''}>${escapeText(i.label)}</option>`).join('');
 if(selected&&!hasSelected){
  html+=`<option value="${escapeText(selected)}" selected>Custom: ${escapeText(selected)}</option>`;
 }
 return html;
}
function syncQuickTargetSelect(selectEl,inputEl){
 if(!selectEl||!inputEl)return;
 const cur=String(inputEl.value||'').trim();
 if([...selectEl.options].some(o=>o.value===cur))selectEl.value=cur;
}
function populateDestinationSelects(){
 const heroCtaSel=$('#heroCtaTargetSelect'),heroCtaInput=$('#heroCtaUrlInput');
 if(heroCtaSel){
  const cur=heroCtaInput?.value?.trim()||'/#productsSection';
  heroCtaSel.innerHTML=buildDestinationOptionsHtml(cur,false);
  syncQuickTargetSelect(heroCtaSel,heroCtaInput);
 }
 const slideSel=$('#heroSlideTargetSelect'),slideInput=$('#heroSlideTargetUrl');
 if(slideSel){
  const cur=slideInput?.value?.trim()||'/#productsSection';
  slideSel.innerHTML=buildDestinationOptionsHtml(cur,false);
  syncQuickTargetSelect(slideSel,slideInput);
 }
 const bannerSel=$('#bannerTargetSelect'),bannerInput=$('#bannerTargetUrlInput');
 if(bannerSel){
  const cur=bannerInput?.value?.trim()||'';
  bannerSel.innerHTML=buildDestinationOptionsHtml(cur,true);
  syncQuickTargetSelect(bannerSel,bannerInput);
 }
}
$('#heroCtaTargetSelect')?.addEventListener('change',e=>{
 if($('#heroCtaUrlInput')){
  $('#heroCtaUrlInput').value=e.target.value;
  currentHeroState.cta_url=e.target.value;
  renderHeroBannerPreview();
 }
});
$('#heroCtaUrlInput')?.addEventListener('input',()=>syncQuickTargetSelect($('#heroCtaTargetSelect'),$('#heroCtaUrlInput')));
$('#heroSlideTargetSelect')?.addEventListener('change',e=>{
 if($('#heroSlideTargetUrl'))$('#heroSlideTargetUrl').value=e.target.value;
 renderHeroSlideUploadPreview();
});
$('#heroSlideTargetUrl')?.addEventListener('input',()=>{
 syncQuickTargetSelect($('#heroSlideTargetSelect'),$('#heroSlideTargetUrl'));
 renderHeroSlideUploadPreview();
});
$('#bannerTargetSelect')?.addEventListener('change',e=>{
 if($('#bannerTargetUrlInput'))$('#bannerTargetUrlInput').value=e.target.value;
 renderPromoBannerPreview();
});
$('#bannerTargetUrlInput')?.addEventListener('input',()=>{
 syncQuickTargetSelect($('#bannerTargetSelect'),$('#bannerTargetUrlInput'));
 renderPromoBannerPreview();
});

let currentHeroState={};
let publishedHeroState={};
let localHeroPreviewUrl='';
let localHeroPreviewIsVideo=false;
let heroSlideUploadPreviewUrls=[];
function clonePlainJson(val,fallback={}){try{return JSON.parse(JSON.stringify(val??fallback));}catch{return fallback;}}
function clearHeroSlideUploadPreview(){
 heroSlideUploadPreviewUrls.forEach(u=>URL.revokeObjectURL(u));
 heroSlideUploadPreviewUrls=[];
 const box=$('#heroSlideUploadPreview');
 if(box)box.innerHTML='';
}
function renderHeroSlideUploadPreview(){
 const box=$('#heroSlideUploadPreview'),input=$('#heroSlideMediaInput');
 if(!box||!input)return;
 heroSlideUploadPreviewUrls.forEach(u=>URL.revokeObjectURL(u));
 heroSlideUploadPreviewUrls=[];
 const files=[...(input.files||[])];
 const title=$('#heroSlideTitle')?.value?.trim()||'';
 const sub=$('#heroSlideSubtitle')?.value?.trim()||'';
 const cta=$('#heroSlideCtaLabel')?.value?.trim()||'Shop collection';
 const target=$('#heroSlideTargetUrl')?.value?.trim()||'/#productsSection';
 const status=$('#heroSlideStatus')?.value||'active';
 if(!files.length&&!title&&!sub){box.innerHTML='';return;}
 const objPos=focusToObjectPosition($('#heroCropFocus')?.value||'center');
 const firstFile=files[0]||null;
 const firstUrl=firstFile?URL.createObjectURL(firstFile):'';
 if(firstUrl)heroSlideUploadPreviewUrls.push(firstUrl);
 const firstMediaTag=firstUrl
  ?(isVideoFile(firstFile)?`<video src="${firstUrl}" autoplay muted loop playsinline></video>`:`<img src="${firstUrl}" alt="${escapeText(firstFile.name)}" style="object-position:${objPos}">`)
  :'';
 const featuredCard=`<div class="hero-slide-preview-card">${firstMediaTag}<div class="hero-slide-preview-overlay"><strong>${escapeText(title||(firstFile?.name||'Hero slide preview'))}</strong>${sub?`<small>${escapeText(sub)}</small>`:''}<span class="hero-slide-preview-cta">${escapeText(cta)} ↗ <small style="opacity:.75">(${escapeText(target)} · ${escapeText(status)})</small></span></div></div>`;
 const extraThumbs=files.slice(1).map(file=>{
  const url=URL.createObjectURL(file);
  heroSlideUploadPreviewUrls.push(url);
  const mediaTag=isVideoFile(file)?`<video src="${url}" autoplay muted loop playsinline></video>`:`<img src="${url}" alt="${escapeText(file.name)}" style="object-position:${objPos}">`;
  return `<div class="upload-preview-card"><div class="upload-preview-frame" style="aspect-ratio:var(--admin-hero-ratio,4 / 3)">${mediaTag}</div><small>${isVideoFile(file)?'▶ ':''}${escapeText(file.name)}</small></div>`;
 }).join('');
 box.innerHTML=featuredCard+extraThumbs;
}
$('#heroSlideMediaInput')?.addEventListener('change',renderHeroSlideUploadPreview);
['#heroSlideTitle','#heroSlideSubtitle','#heroSlideCtaLabel','#heroSlideMediaAlt'].forEach(sel=>{
 $(sel)?.addEventListener('input',renderHeroSlideUploadPreview);
});
$('#heroSlideStatus')?.addEventListener('change',renderHeroSlideUploadPreview);

function renderHeroBannerPreview(hero,{fromServer=false}={}){
 const preview=$('#heroBannerPreview'),removeBtn=$('#removeHeroImageButton');
 if(hero){
  currentHeroState={...hero};
  if(fromServer)publishedHeroState=clonePlainJson(hero,{});
 }
 const data=currentHeroState;
 const slides=Array.isArray(data?.slides)?data.slides:[];
 const activeSlides=slides.filter(s=>s&&s.status==='active'&&s.media_path);
 let mediaSrc='',mediaIsVideo=false,mediaAlt=data.image_alt||data.tag_title||'THE HERITAGE EDIT';
 let tagTitle=data.tag_title||'THE HERITAGE EDIT';
 let tagSub=data.tag_subtitle||'Objects with a story';
 if(localHeroPreviewUrl){
  mediaSrc=localHeroPreviewUrl;
  mediaIsVideo=localHeroPreviewIsVideo;
 }else if(data?.image_path){
  mediaSrc=`${data.image_path}${data.updated_at?`?v=${encodeURIComponent(data.updated_at)}`:''}`;
  mediaIsVideo=isVideoPath(data.image_path,data.media_type);
 }else if(activeSlides.length){
  const first=activeSlides[0];
  mediaSrc=`${first.media_path}${first.updated_at?`?v=${encodeURIComponent(first.updated_at)}`:''}`;
  mediaIsVideo=isVideoPath(first.media_path,first.media_type);
  mediaAlt=first.media_alt||first.title||mediaAlt;
  if(first.title)tagTitle=first.title;
  tagSub=`${activeSlides.length} auto-scroll ${activeSlides.length===1?'slide':'slides'} active`;
 }
 const hasMedia=Boolean(mediaSrc);
 const objPos=focusToObjectPosition($('#heroCropFocus')?.value||'center');
 const mediaMarkup=hasMedia
  ?(mediaIsVideo
   ?`<video src="${escapeText(mediaSrc)}" autoplay muted loop playsinline></video>`
   :`<img src="${escapeText(mediaSrc)}" alt="${escapeText(mediaAlt)}" style="object-position:${objPos}">`)
  :'';
 const ctaLabel=data.cta_label?.trim()||'Explore collection';
 const ctaUrl=data.cta_url?.trim()||'/#productsSection';
 const heroNote=data.hero_note?.trim()||'Thoughtfully made. Forever cherished.';
 const proofTitle=data.proof_title?.trim()||'';
 const proofSub=data.proof_subtitle?.trim()||'';
 const artCaption=data.art_caption?.trim()||'COPPER · BRASS · CRAFT';
 if(preview){
  preview.innerHTML=`<div class="hero-preview-copy"><span class="hero-preview-eyebrow">${escapeText(data.eyebrow||'THE ART OF METAL, REIMAGINED')}</span><h3>${escapeText(data.title_line1||'Tradition in every')}<br><em>${escapeText(data.title_emphasis||'beautiful detail.')}</em></h3><p>${escapeText(data.description||'Discover copper and brass treasures...')}</p><div class="hero-preview-cta-row"><span class="hero-preview-cta-btn">${escapeText(ctaLabel)} ↗</span><span class="hero-preview-note">${escapeText(heroNote)}</span></div>${(proofTitle||proofSub)?`<div class="hero-preview-proof"><strong>${escapeText(proofTitle)}</strong>${proofSub?`<span>· ${escapeText(proofSub)}</span>`:''} <span style="opacity:.65">(${escapeText(ctaUrl)})</span></div>`:''}</div><div class="hero-preview-art ${hasMedia?'has-image':''}">${mediaMarkup}<div class="hero-preview-tag"><span>✦</span><span><strong>${escapeText(tagTitle)}</strong><small>${escapeText(tagSub)}</small></span></div><div class="hero-preview-caption">${escapeText(artCaption)}</div></div>`;
 }
 removeBtn?.classList.toggle('admin-hidden',!Boolean(data?.image_path&&String(data.image_path).trim()));
}
function renderHeroSlidesList(slides){
 const list=$('#heroSlidesList');
 if(!list)return;
 const rows=Array.isArray(slides)?slides:[];
 if(!rows.length){
  list.innerHTML='<small class="admin-note">No auto-scroll slides added yet. Upload multiple images or videos above to enable the auto-scrolling main hero carousel with interactive destination CTAs.</small>';
  return;
 }
 list.innerHTML=rows.map(s=>{
  const bust=s.updated_at?`?v=${encodeURIComponent(s.updated_at)}`:'';
  const src=escapeText(s.media_path+bust);
  const isVid=isVideoPath(s.media_path,s.media_type);
  const thumb=isVid
   ?`<video src="${src}" autoplay muted loop playsinline preload="metadata"></video><span class="hero-slide-kind">Video</span>`
   :`<img src="${src}" alt="${escapeText(s.media_alt||s.title||'Hero slide')}"><span class="hero-slide-kind">Image</span>`;
  return `<div class="hero-slide-item" data-hero-slide-id="${s.id}">
   <div class="hero-slide-thumb">${thumb}</div>
   <div class="hero-slide-fields">
    <label>Headline<input type="text" data-slide-field="title" maxlength="120" value="${escapeText(s.title||'')}"></label>
    <label>Subtitle<input type="text" data-slide-field="subtitle" maxlength="160" value="${escapeText(s.subtitle||'')}"></label>
    <label>Interactive CTA label<input type="text" data-slide-field="cta_label" maxlength="60" value="${escapeText(s.cta_label||'Explore collection')}"></label>
    <label>Quick pick destination<select data-slide-quick-target>${buildDestinationOptionsHtml(s.target_url||'/#productsSection',false)}</select></label>
    <label>Destination path<input type="text" data-slide-field="target_url" maxlength="255" value="${escapeText(s.target_url||'/#productsSection')}"></label>
    <label>Sort order<input type="number" data-slide-field="sort_order" min="0" max="999" value="${Number(s.sort_order||0)}"></label>
    <div class="hero-slide-actions">
     <small class="admin-note">${s.status==='active'?'Live in auto-scroll carousel':'Hidden (inactive)'}</small>
     <div class="hero-slide-btn-row">
      <button type="button" class="secondary-button" data-slide-save="${s.id}">Save changes</button>
      <button type="button" class="secondary-button" data-slide-toggle="${s.id}" data-slide-status="${escapeText(s.status)}">${s.status==='active'?'Deactivate':'Activate'}</button>
      <button type="button" class="secondary-button" data-slide-delete="${s.id}">Delete</button>
     </div>
    </div>
   </div>
  </div>`;
 }).join('');
}
async function loadHeroBanner(){
 const form=$('#heroBannerForm');
 if(!form)return;
 try{
  const hero=await api('admin/hero-banner');
  for(const key of ['eyebrow','title_line1','title_emphasis','description','cta_label','cta_url','hero_note','proof_title','proof_subtitle','tag_title','tag_subtitle','art_caption','image_alt']){
   if(form.elements[key])form.elements[key].value=hero[key]??'';
  }
  syncQuickTargetSelect($('#heroCtaTargetSelect'),$('#heroCtaUrlInput'));
  renderHeroBannerPreview(hero,{fromServer:true});
  renderHeroSlidesList(hero.slides);
 }catch(e){showError('#heroBannerMessage',e.message);}
}
$('#heroImageInput')?.addEventListener('change',e=>{
 if(localHeroPreviewUrl){URL.revokeObjectURL(localHeroPreviewUrl);localHeroPreviewUrl='';}
 localHeroPreviewIsVideo=false;
 const file=e.target.files?.[0];
 if(file){
  localHeroPreviewUrl=URL.createObjectURL(file);
  localHeroPreviewIsVideo=isVideoFile(file);
 }
 renderHeroBannerPreview();
});
$('#heroBannerForm')?.addEventListener('input',e=>{
 const name=e.target?.name;
 if(!name||name==='image')return;
 currentHeroState[name]=e.target.value;
 renderHeroBannerPreview();
});
$('#heroBannerForm')?.addEventListener('change',e=>{
 const name=e.target?.name;
 if(!name||name==='image')return;
 currentHeroState[name]=e.target.value;
 renderHeroBannerPreview();
});
async function prepareHeroImageFile(file){
 if(!file||isVideoFile(file))return file;
 const ratio=$('#heroRatioSelect')?.value||'4 / 3';
 const focus=$('#heroCropFocus')?.value||'center';
 const autoCrop=Boolean($('#heroAutoCrop')?.checked);
 const savedCfg=publishedThemeState?.theme_config||{};
 if(savedCfg.hero_image_ratio!==ratio){
  await api('admin/store-settings',{method:'PATCH',body:JSON.stringify({theme_config:{hero_image_ratio:ratio}})});
 }
 const ratioMeta=getRatioMeta('hero',ratio);
 return cropImageToRatio(file,ratio,{focus,maxDim:ratioMeta.maxDim||1600,enabled:autoCrop});
}
function buildHeroFormPayload(form){
 return {
  eyebrow:form.elements.eyebrow.value,
  title_line1:form.elements.title_line1.value,
  title_emphasis:form.elements.title_emphasis.value,
  description:form.elements.description.value,
  cta_label:form.elements.cta_label.value,
  cta_url:form.elements.cta_url?.value||'/#productsSection',
  hero_note:form.elements.hero_note.value,
  proof_title:form.elements.proof_title.value,
  proof_subtitle:form.elements.proof_subtitle.value,
  tag_title:form.elements.tag_title.value,
  tag_subtitle:form.elements.tag_subtitle.value,
  art_caption:form.elements.art_caption.value,
  image_alt:form.elements.image_alt.value
 };
}
$('#uploadHeroImageButton')?.addEventListener('click',async()=>{
 const form=$('#heroBannerForm');
 const file=form?.elements?.image?.files?.[0];
 showError('#heroBannerMessage','');
 if(!file){showError('#heroBannerMessage','Please choose an image or video banner file first.');return;}
 try{
  await api('admin/hero-banner',{method:'PATCH',body:JSON.stringify(buildHeroFormPayload(form))});
  const preparedFile=await prepareHeroImageFile(file);
  const fd=new FormData();
  fd.append('image',preparedFile);
  if(form.elements.image_alt?.value?.trim())fd.append('image_alt',form.elements.image_alt.value.trim());
  const updated=await api('admin/hero-banner/image',{method:'POST',body:fd});
  if(localHeroPreviewUrl){URL.revokeObjectURL(localHeroPreviewUrl);localHeroPreviewUrl='';}
  localHeroPreviewIsVideo=false;
  form.elements.image.value='';
  renderHeroBannerPreview(updated,{fromServer:true});
  renderHeroSlidesList(updated.slides);
  showStatus('#heroBannerMessage','Saved successfully — Hero banner details and media are live on the storefront.');
  notifyStorefrontUpdated(['hero','settings']);
  adminToast('✓ Saved successfully — hero banner live');
 }catch(error){showError('#heroBannerMessage',error.message);}
});
$('#heroBannerForm')?.addEventListener('submit',async e=>{
 e.preventDefault();
 showError('#heroBannerMessage','');
 const form=e.currentTarget;
 const payload=buildHeroFormPayload(form);
 try{
  let updated=await api('admin/hero-banner',{method:'PATCH',body:JSON.stringify(payload)});
  const file=form.elements.image.files[0];
  if(file){
   const preparedFile=await prepareHeroImageFile(file);
   const fd=new FormData();
   fd.append('image',preparedFile);
   if(form.elements.image_alt.value.trim())fd.append('image_alt',form.elements.image_alt.value.trim());
   updated=await api('admin/hero-banner/image',{method:'POST',body:fd});
   if(localHeroPreviewUrl){URL.revokeObjectURL(localHeroPreviewUrl);localHeroPreviewUrl='';}
   localHeroPreviewIsVideo=false;
   form.elements.image.value='';
  }
  renderHeroBannerPreview(updated,{fromServer:true});
  renderHeroSlidesList(updated.slides);
  showStatus('#heroBannerMessage','Saved successfully — Top hero & Heritage Edit banner published live on storefront.');
  notifyStorefrontUpdated(['hero','settings']);
  adminToast('✓ Saved successfully — hero banner live');
 }catch(error){
  showError('#heroBannerMessage',error.message);
 }
});
$('#removeHeroImageButton')?.addEventListener('click',async()=>{const btn=$('#removeHeroImageButton');const confirmed=await adminConfirm({title:'Remove banner media',message:'Remove the uploaded top banner image or video and restore default artwork?',confirmLabel:'Remove media'});if(!confirmed)return;showError('#heroBannerMessage','');if(btn)btn.disabled=true;try{const updated=await api('admin/hero-banner/image',{method:'DELETE',body:'{}'});if(localHeroPreviewUrl){URL.revokeObjectURL(localHeroPreviewUrl);localHeroPreviewUrl='';}localHeroPreviewIsVideo=false;$('#heroImageInput').value='';renderHeroBannerPreview(updated,{fromServer:true});renderHeroSlidesList(updated.slides);showStatus('#heroBannerMessage','Saved successfully — Uploaded hero banner media removed on storefront.');notifyStorefrontUpdated(['hero']);adminToast('✓ Saved successfully — hero media removed');}catch(error){showError('#heroBannerMessage',error.message);adminToast(error.message,true);}finally{if(btn)btn.disabled=false;}});

$('#heroSlidesForm')?.addEventListener('submit',async e=>{
 e.preventDefault();
 showError('#heroSlidesMessage','');
 const form=e.currentTarget;
 const files=[...($('#heroSlideMediaInput')?.files||[])];
 if(!files.length){showError('#heroSlidesMessage','Please select at least one image or video file.');return;}
 const btn=$('#addHeroSlideButton');
 if(btn)btn.disabled=true;
 try{
  const fd=new FormData();
  for(const rawFile of files){
   const prepared=await prepareHeroImageFile(rawFile);
   fd.append('media',prepared);
  }
  fd.append('title',$('#heroSlideTitle')?.value.trim()||'');
  fd.append('subtitle',$('#heroSlideSubtitle')?.value.trim()||'');
  fd.append('cta_label',$('#heroSlideCtaLabel')?.value.trim()||'Shop collection');
  fd.append('target_url',$('#heroSlideTargetUrl')?.value.trim()||'/#productsSection');
  fd.append('media_alt',$('#heroSlideMediaAlt')?.value.trim()||'');
  fd.append('sort_order',$('#heroSlideSortOrder')?.value||'0');
  fd.append('status',$('#heroSlideStatus')?.value||'active');
  const updated=await api('admin/hero-banner/slides',{method:'POST',body:fd});
  form.reset();
  if($('#heroSlideCtaLabel'))$('#heroSlideCtaLabel').value='Shop collection';
  if($('#heroSlideTargetUrl'))$('#heroSlideTargetUrl').value='/#productsSection';
  syncQuickTargetSelect($('#heroSlideTargetSelect'),$('#heroSlideTargetUrl'));
  clearHeroSlideUploadPreview();
  renderHeroBannerPreview(updated,{fromServer:true});
  renderHeroSlidesList(updated.slides);
  showStatus('#heroSlidesMessage',`Saved successfully — Added ${files.length} ${files.length===1?'slide':'slides'} to the live hero carousel.`);
  notifyStorefrontUpdated(['hero','settings']);
  adminToast('✓ Saved successfully — hero slides live');
 }catch(error){
  showError('#heroSlidesMessage',error.message);
 }finally{
  if(btn)btn.disabled=false;
 }
});
$('#heroSlidesList')?.addEventListener('change',e=>{
 const sel=e.target.closest('[data-slide-quick-target]');
 if(!sel)return;
 const card=sel.closest('.hero-slide-item');
 const input=card?.querySelector('[data-slide-field="target_url"]');
 if(input)input.value=sel.value;
});
$('#heroSlidesList')?.addEventListener('click',async e=>{
 const saveBtn=e.target.closest('[data-slide-save]');
 if(saveBtn){
  const card=saveBtn.closest('.hero-slide-item');
  const id=saveBtn.dataset.slideSave;
  const payload={
   title:card.querySelector('[data-slide-field="title"]')?.value||'',
   subtitle:card.querySelector('[data-slide-field="subtitle"]')?.value||'',
   cta_label:card.querySelector('[data-slide-field="cta_label"]')?.value||'Explore collection',
   target_url:card.querySelector('[data-slide-field="target_url"]')?.value||'/#productsSection',
   sort_order:Number(card.querySelector('[data-slide-field="sort_order"]')?.value||0)
  };
  saveBtn.disabled=true;
  showError('#heroSlidesMessage','');
  try{
   const updated=await api(`admin/hero-banner/slides/${id}`,{method:'PATCH',body:JSON.stringify(payload)});
   renderHeroBannerPreview(updated,{fromServer:true});
   renderHeroSlidesList(updated.slides);
   showStatus('#heroSlidesMessage','Saved successfully — Hero slide updated live on storefront.');
   notifyStorefrontUpdated(['hero']);
   adminToast('✓ Saved successfully — slide updated');
  }catch(err){showError('#heroSlidesMessage',err.message);saveBtn.disabled=false;}
  return;
 }
 const toggleBtn=e.target.closest('[data-slide-toggle]');
 if(toggleBtn){
  const id=toggleBtn.dataset.slideToggle;
  const nextStatus=toggleBtn.dataset.slideStatus==='active'?'inactive':'active';
  toggleBtn.disabled=true;
  showError('#heroSlidesMessage','');
  try{
   const updated=await api(`admin/hero-banner/slides/${id}`,{method:'PATCH',body:JSON.stringify({status:nextStatus})});
   renderHeroBannerPreview(updated,{fromServer:true});
   renderHeroSlidesList(updated.slides);
   showStatus('#heroSlidesMessage',`Saved successfully — Hero slide ${nextStatus==='active'?'activated':'deactivated'} on storefront.`);
   notifyStorefrontUpdated(['hero']);
   adminToast(`✓ Saved successfully — slide ${nextStatus}`);
  }catch(err){showError('#heroSlidesMessage',err.message);toggleBtn.disabled=false;}
  return;
 }
 const delBtn=e.target.closest('[data-slide-delete]');
 if(delBtn){
  const id=delBtn.dataset.slideDelete;
  const confirmed=await adminConfirm({title:'Delete hero slide',message:'Remove this image or video slide from the main banner carousel?',confirmLabel:'Delete slide'});
  if(!confirmed)return;
  delBtn.disabled=true;
  showError('#heroSlidesMessage','');
  try{
   const updated=await api(`admin/hero-banner/slides/${id}`,{method:'DELETE',body:'{}'});
   renderHeroBannerPreview(updated);
   renderHeroSlidesList(updated.slides);
   showStatus('#heroSlidesMessage','Saved successfully — Hero slide deleted from storefront.');
   notifyStorefrontUpdated(['hero']);
   adminToast('✓ Saved successfully — slide deleted');
  }catch(err){showError('#heroSlidesMessage',err.message);delBtn.disabled=false;}
 }
});

let localPromoBannerUrl='';
let localPromoBannerIsVideo=false;
function renderPromoBannerPreview(){
 const box=$('#promoBannerPreview');
 const form=$('#bannerForm');
 if(!form)return;
 const file=form.elements.banner_image?.files?.[0]||null;
 const title=form.elements.banner_title?.value?.trim()||'';
 const sub=form.elements.banner_alt_text?.value?.trim()||'';
 const ctaLabel=form.elements.banner_cta_label?.value?.trim()||'';
 const targetUrl=form.elements.banner_target_url?.value?.trim()||'';
 const isFestive=$('#bannerFestiveToggle')?.dataset?.festive==='yes';
 const status=form.elements.banner_status?.value||'active';
 if(localPromoBannerUrl){URL.revokeObjectURL(localPromoBannerUrl);localPromoBannerUrl='';localPromoBannerIsVideo=false;}
 if(!file&&!title&&!sub&&!ctaLabel&&!targetUrl){
  if(box){box.classList.add('hidden');box.innerHTML='';}
  return;
 }
 let mediaTag='';
 if(file){
  localPromoBannerUrl=URL.createObjectURL(file);
  localPromoBannerIsVideo=isVideoFile(file);
  const objPos=focusToObjectPosition($('#bannerCropFocus')?.value||'center');
  mediaTag=localPromoBannerIsVideo
   ?`<video src="${localPromoBannerUrl}" autoplay muted loop playsinline></video>`
   :`<img src="${localPromoBannerUrl}" alt="Banner preview" style="object-position:${objPos}">`;
 }
 const badges=[
  isFestive?'<span class="promo-banner-preview-badge">Festive banner</span>':'',
  status!=='active'?`<span class="promo-banner-preview-badge">${escapeText(status)}</span>`:''
 ].filter(Boolean).join('');
 const ctaHtml=targetUrl?`<span class="promo-banner-preview-cta">${escapeText(ctaLabel||'Shop collection')} →</span>`:'';
 if(box){
  box.classList.remove('hidden');
  box.innerHTML=`${mediaTag}<div class="promo-banner-preview-overlay"><div>${badges?`<div class="promo-banner-preview-meta">${badges}</div>`:''}<strong>${escapeText(title||'Promotional banner preview')}</strong>${sub?`<small>${escapeText(sub)}</small>`:(!file?'<small>Choose an image or video above to preview media</small>':'')}${ctaHtml}</div></div>`;
 }
}
$('#promoBannerInput')?.addEventListener('change',renderPromoBannerPreview);
$('#bannerForm')?.addEventListener('input',renderPromoBannerPreview);
$('#bannerForm')?.addEventListener('change',renderPromoBannerPreview);
const festiveToggle=$('#bannerFestiveToggle');
if(festiveToggle){festiveToggle.addEventListener('click',()=>{festiveToggle.dataset.festive=festiveToggle.dataset.festive==='yes'?'no':'yes';renderPromoBannerPreview();});}
async function loadBanners(){try{const banners=await api('admin/banners');window.adminBanners=Array.isArray(banners)?banners:[];renderBannersGallery(window.adminBanners);$('#bannerMessage').textContent='';}catch(e){showError('#bannerMessage',e.message)}}
function renderBannersGallery(banners){$('#bannersGallery').innerHTML=banners.length?banners.map(banner=>{const isVid=isVideoPath(banner.image_path,banner.media_type);const previewMedia=isVid?`<video src="${escapeText(banner.image_path)}" autoplay muted loop playsinline preload="metadata"></video>`:`<img src="${escapeText(banner.image_path)}" alt="${escapeText(banner.alt_text||banner.title)}">`;const targetInfo=banner.target_url?` · Links to: ${escapeText(banner.target_url)}`:'';return `<div class="banner-item" data-banner-id="${banner.id}"><div class="banner-preview">${previewMedia}</div><div class="banner-info"><h3>${escapeText(banner.title)}</h3><p>${isVid?'Video':'Image'} · ${banner.is_festive?'Festive':'Regular'} · ${escapeText(banner.status)} · Sort: ${Number(banner.sort_order)}${targetInfo}</p></div><div class="banner-actions"><button class="secondary-button" type="button" data-banner-toggle="${banner.id}" data-banner-status="${escapeText(banner.status)}">${banner.status==='active'?'Deactivate':'Activate'}</button><button class="secondary-button" type="button" data-banner-delete="${banner.id}">Delete</button></div></div>`;}).join(''):'<small>No banners configured yet.</small>';setupBannerToggle();}
$('#bannerForm').addEventListener('submit',async e=>{
 e.preventDefault();
 showError('#bannerMessage','');
 const form=e.currentTarget;
 const image=form.elements.banner_image?.files?.[0];
 if(!image){showError('#bannerMessage','Please choose a banner image or video file before saving.');return;}
 try{
  const ratio=$('#bannerRatioSelect')?.value||'16 / 9';
  const focus=$('#bannerCropFocus')?.value||'center';
  const autoCrop=Boolean($('#bannerAutoCrop')?.checked);
  const savedCfg=publishedThemeState?.theme_config||{};
  if(savedCfg.banner_image_ratio!==ratio){
   await api('admin/store-settings',{method:'PATCH',body:JSON.stringify({theme_config:{banner_image_ratio:ratio}})});
  }
  const ratioMeta=getRatioMeta('banner',ratio);
  const preparedMedia=isVideoFile(image)?image:await cropImageToRatio(image,ratio,{focus,maxDim:ratioMeta.maxDim||1800,enabled:autoCrop});
  const formData=new FormData();
  formData.append('title',form.elements.banner_title.value);
  formData.append('image',preparedMedia);
  formData.append('is_festive',$('#bannerFestiveToggle')?.dataset?.festive==='yes'?'1':'0');
  formData.append('sort_order',form.elements.banner_sort_order.value||'0');
  formData.append('status',form.elements.banner_status.value);
  formData.append('alt_text',form.elements.banner_alt_text.value);
  formData.append('target_url',form.elements.banner_target_url?.value?.trim()||'');
  formData.append('cta_label',form.elements.banner_cta_label?.value?.trim()||'');
  await api('admin/banners',{method:'POST',body:formData});
  form.reset();
  syncQuickTargetSelect($('#bannerTargetSelect'),$('#bannerTargetUrlInput'));
  if($('#bannerFestiveToggle'))$('#bannerFestiveToggle').dataset.festive='no';
  renderPromoBannerPreview();
  await loadBanners();
  showStatus('#bannerMessage',`Saved successfully — Promotional banner (${isVideoFile(image)?'Video':ratio.replace(/\s+/g,'')}) is live on storefront.`);
  notifyStorefrontUpdated(['banners','settings']);
  adminToast('✓ Saved successfully — banner live on storefront');
 }catch(error){
  showError('#bannerMessage',error.message);
 }
});
function setupBannerToggle(){document.querySelectorAll('[data-banner-toggle]').forEach(btn=>{btn.addEventListener('click',async()=>{const bannerId=btn.dataset.bannerToggle;const nextStatus=btn.dataset.bannerStatus==='active'?'inactive':'active';btn.disabled=true;try{await api(`admin/banners/${bannerId}`,{method:'PATCH',body:JSON.stringify({status:nextStatus})});await loadBanners();showStatus('#bannerMessage',`Saved successfully — Banner ${nextStatus==='active'?'activated':'deactivated'} on storefront.`);notifyStorefrontUpdated(['banners']);adminToast(`✓ Saved successfully — banner ${nextStatus}`);}catch(e){showError('#bannerMessage',e.message);btn.disabled=false;}});});document.querySelectorAll('[data-banner-delete]').forEach(btn=>{btn.addEventListener('click',async()=>{const confirmed=await adminConfirm({title:'Delete promotional banner',message:'Delete this promotional banner permanently?',confirmLabel:'Delete banner'});if(!confirmed)return;btn.disabled=true;try{await api(`admin/banners/${btn.dataset.bannerDelete}`,{method:'DELETE',body:'{}'});await loadBanners();showStatus('#bannerMessage','Saved successfully — Promotional banner deleted from storefront.');notifyStorefrontUpdated(['banners']);adminToast('✓ Saved successfully — banner deleted');}catch(e){showError('#bannerMessage',e.message);adminToast(e.message,true);btn.disabled=false;}});});}

const DEFAULT_TRUST_STRIP=[
 {icon:'✧',title:'Timeless craftsmanship',subtitle:'Made to be treasured'},
 {icon:'◇',title:'Copper & brass',subtitle:'Distinctive metal finishes'},
 {icon:'↗',title:'Easy, secure shopping',subtitle:'A smoother way to shop'},
 {icon:'♡',title:'Gifting made special',subtitle:'For every meaningful moment'}
];
const TRUST_SYMBOLS=['✧','◇','↗','♡','✦','ॐ','❋','★'];
let currentTrustStrip=DEFAULT_TRUST_STRIP.map(x=>({...x}));
let publishedTrustStrip=DEFAULT_TRUST_STRIP.map(x=>({...x}));
function renderTrustStripPreview(items){
 const box=$('#trustStripPreview');
 if(!box)return;
 const list=Array.isArray(items)&&items.length===4?items:DEFAULT_TRUST_STRIP;
 box.innerHTML=list.map(item=>`<div class="trust-strip-preview-item"><span class="trust-strip-preview-icon">${escapeText(item.icon||'✦')}</span><span class="trust-strip-preview-copy"><strong>${escapeText(item.title||'')}</strong>${item.subtitle?`<small>${escapeText(item.subtitle)}</small>`:''}</span></div>`).join('');
}
function readTrustStripForm(){
 return DEFAULT_TRUST_STRIP.map((def,idx)=>{
  const icon=document.querySelector(`[data-trust-field="icon"][data-trust-index="${idx}"]`)?.value.trim()||def.icon;
  const title=document.querySelector(`[data-trust-field="title"][data-trust-index="${idx}"]`)?.value.trim()||'';
  const subtitle=document.querySelector(`[data-trust-field="subtitle"][data-trust-index="${idx}"]`)?.value.trim()||'';
  return {icon,title,subtitle};
 });
}
function syncTrustStripControls(items,{fromServer=false}={}){
 const grid=$('#trustStripFieldsGrid');
 currentTrustStrip=DEFAULT_TRUST_STRIP.map((def,idx)=>{
  const src=Array.isArray(items)&&items[idx]?items[idx]:def;
  return {
   icon:String(src.icon||def.icon).trim()||def.icon,
   title:String(src.title||def.title).trim()||def.title,
   subtitle:src.subtitle!==undefined?String(src.subtitle):def.subtitle
  };
 });
 if(fromServer)publishedTrustStrip=currentTrustStrip.map(x=>({...x}));
 renderTrustStripPreview(currentTrustStrip);
 if(!grid)return;
 grid.innerHTML=currentTrustStrip.map((item,idx)=>{
  const symButtons=TRUST_SYMBOLS.map(sym=>`<button type="button" class="trust-symbol-btn" data-trust-pick="${idx}" data-trust-sym="${escapeText(sym)}" title="Use ${escapeText(sym)}">${escapeText(sym)}</button>`).join('');
  return `<div class="trust-strip-card-editor" data-trust-card="${idx}">
   <div class="trust-strip-card-head"><strong>Highlight card #${idx+1}</strong><div class="trust-symbol-row">${symButtons}</div></div>
   <label>Icon / Symbol<input type="text" maxlength="8" required data-trust-field="icon" data-trust-index="${idx}" value="${escapeText(item.icon)}"></label>
   <label>Heading<input type="text" maxlength="80" minlength="2" required data-trust-field="title" data-trust-index="${idx}" value="${escapeText(item.title)}"></label>
   <label>Subtitle<input type="text" maxlength="120" data-trust-field="subtitle" data-trust-index="${idx}" value="${escapeText(item.subtitle)}"></label>
  </div>`;
 }).join('');
}
$('#trustStripFieldsGrid')?.addEventListener('input',e=>{
 if(e.target?.closest('[data-trust-field]')){
  currentTrustStrip=readTrustStripForm();
  renderTrustStripPreview(currentTrustStrip);
 }
});
$('#trustStripFieldsGrid')?.addEventListener('click',e=>{
 const btn=e.target.closest('[data-trust-pick]');
 if(!btn)return;
 const idx=Number(btn.dataset.trustPick);
 const sym=btn.dataset.trustSym||'✦';
 const input=document.querySelector(`[data-trust-field="icon"][data-trust-index="${idx}"]`);
 if(input){
  input.value=sym;
  renderTrustStripPreview(readTrustStripForm());
 }
});
$('#trustStripForm')?.addEventListener('submit',async e=>{
 e.preventDefault();
 showError('#trustStripMessage','');
 const btn=$('#saveTrustStripBtn');
 const payload=readTrustStripForm();
 if(btn)btn.disabled=true;
 try{
  const updated=await api('admin/store-settings',{method:'PATCH',body:JSON.stringify({trust_strip:payload})});
  syncTrustStripControls(updated.trust_strip,{fromServer:true});
  showStatus('#trustStripMessage','Saved successfully — Storefront highlight strip is live on homepage.');
  notifyStorefrontUpdated(['settings']);
  adminToast('✓ Saved successfully — highlight cards live');
 }catch(error){
  showError('#trustStripMessage',error.message);
 }finally{
  if(btn)btn.disabled=false;
 }
});
$('#resetTrustStripBtn')?.addEventListener('click',async()=>{
 const confirmed=await adminConfirm({
  title:'Reset highlight cards',
  message:'Restore the 4 storefront highlight cards back to the original craft defaults?',
  confirmLabel:'Reset defaults'
 });
 if(!confirmed)return;
 showError('#trustStripMessage','');
 try{
  const updated=await api('admin/store-settings',{method:'PATCH',body:JSON.stringify({trust_strip:DEFAULT_TRUST_STRIP})});
  syncTrustStripControls(updated.trust_strip,{fromServer:true});
  showStatus('#trustStripMessage','Saved successfully — Restored default storefront highlight cards.');
  notifyStorefrontUpdated(['settings']);
  adminToast('✓ Saved successfully — default highlight cards restored');
 }catch(error){
  showError('#trustStripMessage',error.message);
 }
});

const DEFAULT_FILTER_SIDEBAR={
 hierarchy_mode:'material_then_category',
 reveal_children_on_select:true,
 hide_empty_children:true,
 show_counts:true,
 sections:[
  {id:'categories',title:'Shop by category',enabled:true,all_label:'All departments',in_stock_label:''},
  {id:'material',title:'Material',enabled:true,all_label:'All materials',in_stock_label:''},
  {id:'price',title:'Price',enabled:true,all_label:'',in_stock_label:''},
  {id:'availability',title:'Availability',enabled:true,all_label:'',in_stock_label:'In stock'}
 ],
 materials:[
  {value:'Brass',label:'Brass',enabled:true},
  {value:'Copper',label:'Copper',enabled:true}
 ],
 category_overrides:{},
 nested_categories_by_material:{},
 nested_materials_by_category:{}
};
const FILTER_SECTION_META={
 categories:{name:'Shop by category',desc:'Product departments list'},
 material:{name:'Material',desc:'Brass & Copper selector'},
 price:{name:'Price',desc:'Price slider & Min/Max range'},
 availability:{name:'Availability',desc:'In-stock toggle'}
};
let draftFilterSidebar=JSON.parse(JSON.stringify(DEFAULT_FILTER_SIDEBAR));
let filterPreviewState={material:'All',category:'All',inStockOnly:false};

function normalizeFilterSidebarDraft(raw){
 const src=(raw&&typeof raw==='object'&&!Array.isArray(raw))?raw:{};
 const defSecMap=new Map(DEFAULT_FILTER_SIDEBAR.sections.map(s=>[s.id,s]));
 const seenSec=new Set();
 const sections=[];
 if(Array.isArray(src.sections)){
  for(const s of src.sections){
   if(!s||typeof s!=='object'||!defSecMap.has(s.id)||seenSec.has(s.id))continue;
   seenSec.add(s.id);
   const d=defSecMap.get(s.id);
   sections.push({
    id:s.id,
    title:String(s.title??d.title).trim()||d.title,
    enabled:typeof s.enabled==='boolean'?s.enabled:d.enabled,
    all_label:String(s.all_label??d.all_label).trim()||d.all_label,
    in_stock_label:String(s.in_stock_label??d.in_stock_label).trim()||d.in_stock_label
   });
  }
 }
 for(const d of DEFAULT_FILTER_SIDEBAR.sections){if(!seenSec.has(d.id))sections.push({...d});}

 const defMatMap=new Map(DEFAULT_FILTER_SIDEBAR.materials.map(m=>[m.value.toLowerCase(),m]));
 const seenMat=new Set();
 const materials=[];
 if(Array.isArray(src.materials)){
  for(const m of src.materials.slice(0,30)){
   if(!m||typeof m!=='object')continue;
   const val=String(m.value??'').trim().replace(/\s+/g,' ').slice(0,60);
   if(val.length<2)continue;
   const key=val.toLowerCase();
   if(seenMat.has(key))continue;
   seenMat.add(key);
   const d=defMatMap.get(key);
   const canonicalVal=d?d.value:val;
   const rawLabel=String(m.label??canonicalVal).trim().replace(/\s+/g,' ').slice(0,60);
   materials.push({
    value:canonicalVal,
    label:rawLabel||canonicalVal,
    enabled:typeof m.enabled==='boolean'?m.enabled:(d?d.enabled:true)
   });
  }
 }
 for(const d of DEFAULT_FILTER_SIDEBAR.materials){
  if(!seenMat.has(d.value.toLowerCase())){
   seenMat.add(d.value.toLowerCase());
   materials.push({...d});
  }
 }
 const validMatValues=new Set(materials.map(m=>m.value));

 const category_overrides={};
 if(src.category_overrides&&typeof src.category_overrides==='object'&&!Array.isArray(src.category_overrides)){
  for(const [k,v] of Object.entries(src.category_overrides)){
   if(!k||!v||typeof v!=='object')continue;
   const ord=v.order!==null&&v.order!==undefined&&v.order!==''&&Number.isFinite(Number(v.order))?Math.trunc(Number(v.order)):null;
   category_overrides[k]={
    label:typeof v.label==='string'?v.label.trim():'',
    enabled:typeof v.enabled==='boolean'?v.enabled:true,
    order:ord
   };
  }
 }

 const nested_categories_by_material={};
 if(src.nested_categories_by_material&&typeof src.nested_categories_by_material==='object'&&!Array.isArray(src.nested_categories_by_material)){
  for(const [mat,list] of Object.entries(src.nested_categories_by_material)){
   const matKey=String(mat||'').trim();
   if(!validMatValues.has(matKey)||!Array.isArray(list))continue;
   nested_categories_by_material[matKey]=[...new Set(list.map(x=>String(x||'').trim()).filter(Boolean))];
  }
 }
 const nested_materials_by_category={};
 if(src.nested_materials_by_category&&typeof src.nested_materials_by_category==='object'&&!Array.isArray(src.nested_materials_by_category)){
  for(const [cat,list] of Object.entries(src.nested_materials_by_category)){
   if(!cat||!Array.isArray(list))continue;
   nested_materials_by_category[cat]=[...new Set(list.map(x=>String(x||'').trim()).filter(x=>validMatValues.has(x)))];
  }
 }

 return {
  hierarchy_mode:['flat','material_then_category','category_then_material'].includes(src.hierarchy_mode)?src.hierarchy_mode:'flat',
  reveal_children_on_select:typeof src.reveal_children_on_select==='boolean'?src.reveal_children_on_select:true,
  hide_empty_children:typeof src.hide_empty_children==='boolean'?src.hide_empty_children:true,
  show_counts:typeof src.show_counts==='boolean'?src.show_counts:true,
  sections,
  materials,
  category_overrides,
  nested_categories_by_material,
  nested_materials_by_category
 };
}

function syncProductMaterialOptions(selectedValue){
 const sel=$('#productMetalTypeSelect')||$('#productForm')?.elements?.metal_type;
 if(!sel)return;
 const currentVal=selectedValue!==undefined?String(selectedValue):(sel.value||'Brass');
 const list=(draftFilterSidebar?.materials?.length?draftFilterSidebar.materials:DEFAULT_FILTER_SIDEBAR.materials);
 const seen=new Set();
 const opts=[];
 for(const m of list){
  const v=String(m.value||'').trim();
  if(!v||seen.has(v.toLowerCase()))continue;
  seen.add(v.toLowerCase());
  opts.push({value:v,label:m.label&&m.label!==v?`${v} (${m.label})`:v});
 }
 if(currentVal&&!seen.has(currentVal.toLowerCase())){
  opts.push({value:currentVal,label:currentVal});
 }
 sel.innerHTML=opts.map(o=>`<option value="${escapeText(o.value)}">${escapeText(o.label)}</option>`).join('');
 const matched=[...sel.options].find(o=>o.value.toLowerCase()===currentVal.toLowerCase());
 sel.value=matched?matched.value:(sel.options[0]?.value||'');
}

function getAdminPreviewCategories(){
 const activeCats=(Array.isArray(window.adminCategories)&&window.adminCategories.length)
  ?window.adminCategories.filter(c=>c.status==='active')
  :[];
 const ovs=draftFilterSidebar.category_overrides||{};
 return activeCats.map((c,idx)=>{
  const ov=ovs[c.name]||{};
  const label=(typeof ov.label==='string'&&ov.label.trim())?ov.label.trim():c.name;
  const enabled=typeof ov.enabled==='boolean'?ov.enabled:true;
  const order=(ov.order!==null&&ov.order!==undefined&&Number.isFinite(Number(ov.order)))?Number(ov.order):Number(c.display_order??idx+1);
  return {name:c.name,displayLabel:label,enabled,order,defaultOrder:Number(c.display_order??idx+1),idx};
 }).sort((a,b)=>(a.order-b.order)||(a.idx-b.idx));
}

function getNestedCategoriesForMaterial(matValue,allCats){
 const map=draftFilterSidebar.nested_categories_by_material||{};
 if(!Array.isArray(map[matValue]))return allCats;
 const catByName=new Map(allCats.map(c=>[c.name,c]));
 return map[matValue].map(name=>catByName.get(name)).filter(Boolean);
}

function getNestedMaterialsForCategory(catName,allMats){
 const map=draftFilterSidebar.nested_materials_by_category||{};
 if(!Array.isArray(map[catName]))return allMats;
 const matByVal=new Map(allMats.map(m=>[m.value,m]));
 return map[catName].map(val=>matByVal.get(val)).filter(Boolean);
}

function countAdminPreviewProducts({category='All',material='All',inStockOnly=false}={}){
 const prods=Array.isArray(window.adminProducts)?window.adminProducts:[];
 const activeSet=new Set((Array.isArray(window.adminCategories)?window.adminCategories:[]).filter(c=>c.status==='active').map(c=>c.name));
 return prods.filter(p=>{
  if(p.status!=='published')return false;
  const catName=p.category_name||p.category||'';
  if(activeSet.size&&catName&&!activeSet.has(catName))return false;
  const matName=p.metal_type||p.material||'';
  const catMatch=category==='All'||catName===category||matName===category;
  if(!catMatch)return false;
  if(material!=='All'&&matName!==material)return false;
  if(inStockOnly&&Number(p.stock)<=0)return false;
  return true;
 }).length;
}

function renderFilterLevelPreview(){
 const box=$('#filterLevelPreview');
 if(!box)return;
 const mode=draftFilterSidebar.hierarchy_mode;
 const matSummary=(draftFilterSidebar.materials||[]).filter(m=>m.enabled).map(m=>m.label||m.value).slice(0,4).join(' / ')||'Materials';
 if(mode==='flat'){
  box.innerHTML=`<div class="filter-level-head"><span>Active level structure</span><button type="button" class="secondary-button" id="swapHierarchyLevelsBtn">Enable Material → Category</button></div><div class="filter-level-items"><span class="filter-level-box">Departments (flat)</span><span class="filter-level-arrow">+</span><span class="filter-level-box">Materials (flat)</span></div>`;
  return;
 }
 const isMatFirst=mode==='material_then_category';
 box.innerHTML=`<div class="filter-level-head"><span>Hierarchy level order</span><button type="button" class="secondary-button" id="swapHierarchyLevelsBtn">⇄ Swap Parent &amp; Child Levels</button></div><div class="filter-level-items"><span class="filter-level-box">Level 1 (Parent): ${isMatFirst?`Material (${escapeText(matSummary)})`:'Product Categories'}</span><span class="filter-level-arrow">→</span><span class="filter-level-box">Level 2 (Nested): ${isMatFirst?'Product Categories':`Material (${escapeText(matSummary)})`}</span></div>`;
}

function renderFilterNestedTreeEditor(){
 const box=$('#filterNestedTreeEditor');
 if(!box)return;
 const mode=draftFilterSidebar.hierarchy_mode;
 const cats=getAdminPreviewCategories().filter(c=>c.enabled);
 const mats=draftFilterSidebar.materials.filter(m=>m.enabled);
 if(mode==='flat'){
  box.innerHTML='<small class="admin-note" style="margin:0">Switch Hierarchy behaviour above to <strong>Material → Categories</strong> or <strong>Category → Material</strong> to define and reorder nested child filters per parent.</small>';
  return;
 }
 if(mode==='material_then_category'){
  box.innerHTML=mats.map(mat=>{
   const customList=Array.isArray(draftFilterSidebar.nested_categories_by_material[mat.value])
    ?draftFilterSidebar.nested_categories_by_material[mat.value]
    :null;
   const includedNames=customList?customList.filter(name=>cats.some(c=>c.name===name)):cats.map(c=>c.name);
   const excludedCats=cats.filter(c=>!includedNames.includes(c.name));
   const orderedCats=[...includedNames.map(name=>cats.find(c=>c.name===name)).filter(Boolean),...excludedCats];
   return `<div class="filter-nested-card">
    <div class="filter-nested-card-head">
     <strong>${escapeText(mat.label||mat.value)} <small>(Parent · ${countAdminPreviewProducts({material:mat.value})} products)</small></strong>
     ${customList?`<button type="button" class="secondary-button" data-nested-mat-reset="${escapeText(mat.value)}">Reset to auto order</button>`:'<small>Auto order</small>'}
    </div>
    <div class="filter-nested-children">
     ${orderedCats.map(c=>{
      const isIncluded=includedNames.includes(c.name);
      const pos=includedNames.indexOf(c.name);
      const cnt=countAdminPreviewProducts({category:c.name,material:mat.value});
      return `<div class="filter-nested-child-row ${isIncluded?'':'is-excluded'}">
       <label class="filter-nested-child-label"><input type="checkbox" data-nested-mat-toggle="${escapeText(mat.value)}" data-nested-cat="${escapeText(c.name)}" ${isIncluded?'checked':''}><span>${escapeText(c.displayLabel)}</span> <small>(${cnt})</small></label>
       <div class="filter-editor-controls">
        <button type="button" class="filter-move-btn" data-nested-mat-move="-1" data-nested-mat="${escapeText(mat.value)}" data-nested-cat="${escapeText(c.name)}" ${!isIncluded||pos<=0?'disabled':''} aria-label="Move ${escapeText(c.displayLabel)} up under ${escapeText(mat.label)}">↑</button>
        <button type="button" class="filter-move-btn" data-nested-mat-move="1" data-nested-mat="${escapeText(mat.value)}" data-nested-cat="${escapeText(c.name)}" ${!isIncluded||pos===-1||pos>=includedNames.length-1?'disabled':''} aria-label="Move ${escapeText(c.displayLabel)} down under ${escapeText(mat.label)}">↓</button>
       </div>
      </div>`;
     }).join('')}
    </div>
   </div>`;
  }).join('');
  return;
 }
 box.innerHTML=cats.map(cat=>{
  const customList=Array.isArray(draftFilterSidebar.nested_materials_by_category[cat.name])
   ?draftFilterSidebar.nested_materials_by_category[cat.name]
   :null;
  const includedVals=customList?customList.filter(v=>mats.some(m=>m.value===v)):mats.map(m=>m.value);
  const excludedMats=mats.filter(m=>!includedVals.includes(m.value));
  const orderedMats=[...includedVals.map(v=>mats.find(m=>m.value===v)).filter(Boolean),...excludedMats];
  return `<div class="filter-nested-card">
   <div class="filter-nested-card-head">
    <strong>${escapeText(cat.displayLabel)} <small>(Parent · ${countAdminPreviewProducts({category:cat.name})} products)</small></strong>
    ${customList?`<button type="button" class="secondary-button" data-nested-cat-reset="${escapeText(cat.name)}">Reset to auto order</button>`:'<small>Auto order</small>'}
   </div>
   <div class="filter-nested-children">
    ${orderedMats.map(m=>{
     const isIncluded=includedVals.includes(m.value);
     const pos=includedVals.indexOf(m.value);
     const cnt=countAdminPreviewProducts({category:cat.name,material:m.value});
     return `<div class="filter-nested-child-row ${isIncluded?'':'is-excluded'}">
      <label class="filter-nested-child-label"><input type="checkbox" data-nested-cat-toggle="${escapeText(cat.name)}" data-nested-mat="${escapeText(m.value)}" ${isIncluded?'checked':''}><span>${escapeText(m.label||m.value)}</span> <small>(${cnt})</small></label>
      <div class="filter-editor-controls">
       <button type="button" class="filter-move-btn" data-nested-cat-move="-1" data-nested-cat="${escapeText(cat.name)}" data-nested-mat="${escapeText(m.value)}" ${!isIncluded||pos<=0?'disabled':''} aria-label="Move ${escapeText(m.label)} up under ${escapeText(cat.displayLabel)}">↑</button>
       <button type="button" class="filter-move-btn" data-nested-cat-move="1" data-nested-cat="${escapeText(cat.name)}" data-nested-mat="${escapeText(m.value)}" ${!isIncluded||pos===-1||pos>=includedVals.length-1?'disabled':''} aria-label="Move ${escapeText(m.label)} down under ${escapeText(cat.displayLabel)}">↓</button>
      </div>
     </div>`;
    }).join('')}
   </div>
  </div>`;
 }).join('');
}

function renderFilterSectionsEditor(){
 const box=$('#filterSectionsEditor');
 if(!box)return;
 box.innerHTML=draftFilterSidebar.sections.map((sec,idx)=>{
  const meta=FILTER_SECTION_META[sec.id]||{name:sec.id,desc:''};
  const hasAll=sec.id==='categories'||sec.id==='material';
  const hasStock=sec.id==='availability';
  return `<div class="filter-editor-row ${sec.enabled?'':'is-disabled'}" data-sec-idx="${idx}">
   <div class="filter-editor-head">
    <span class="filter-editor-title">${escapeText(meta.name)} <small>${escapeText(meta.desc)}</small></span>
    <div class="filter-editor-controls">
     <button type="button" class="filter-move-btn" data-sec-move="-1" data-sec-idx="${idx}" ${idx===0?'disabled':''} aria-label="Move ${escapeText(meta.name)} up">↑</button>
     <button type="button" class="filter-move-btn" data-sec-move="1" data-sec-idx="${idx}" ${idx===draftFilterSidebar.sections.length-1?'disabled':''} aria-label="Move ${escapeText(meta.name)} down">↓</button>
     <label class="admin-switch"><input type="checkbox" data-sec-enabled="${idx}" ${sec.enabled?'checked':''}><span class="admin-switch-track"><span class="admin-switch-thumb"></span></span><span class="admin-switch-text">${sec.enabled?'Show':'Hide'}</span></label>
    </div>
   </div>
   <div class="filter-editor-fields ${(!hasAll&&!hasStock)?'single':''}">
    <label>Section heading<input type="text" maxlength="60" data-sec-title="${idx}" value="${escapeText(sec.title)}"></label>
    ${hasAll?`<label>"All" option label<input type="text" maxlength="60" data-sec-all="${idx}" value="${escapeText(sec.all_label||'')}"></label>`:''}
    ${hasStock?`<label>Checkbox label<input type="text" maxlength="60" data-sec-instock="${idx}" value="${escapeText(sec.in_stock_label||'In stock')}"></label>`:''}
   </div>
  </div>`;
 }).join('');
}

function renderFilterMaterialsEditor(){
 const box=$('#filterMaterialsEditor');
 if(!box)return;
 box.innerHTML=draftFilterSidebar.materials.map((mat,idx)=>{
  const isCore=mat.value==='Brass'||mat.value==='Copper';
  return `<div class="filter-editor-row ${mat.enabled?'':'is-disabled'}">
  <div class="filter-editor-head">
   <span class="filter-editor-title">${escapeText(mat.value)} <small>${isCore?'Core material':'Custom material'} · ${countAdminPreviewProducts({material:mat.value})} products</small></span>
   <div class="filter-editor-controls">
    <button type="button" class="filter-move-btn" data-mat-move="-1" data-mat-idx="${idx}" ${idx===0?'disabled':''} aria-label="Move ${escapeText(mat.value)} up">↑</button>
    <button type="button" class="filter-move-btn" data-mat-move="1" data-mat-idx="${idx}" ${idx===draftFilterSidebar.materials.length-1?'disabled':''} aria-label="Move ${escapeText(mat.value)} down">↓</button>
    <label class="admin-switch"><input type="checkbox" data-mat-enabled="${idx}" ${mat.enabled?'checked':''}><span class="admin-switch-track"><span class="admin-switch-thumb"></span></span><span class="admin-switch-text">${mat.enabled?'Show':'Hide'}</span></label>
    ${isCore?'':`<button type="button" class="filter-remove-btn" data-mat-remove="${idx}" aria-label="Remove ${escapeText(mat.value)}">Remove</button>`}
   </div>
  </div>
  <div class="filter-editor-fields single">
   <label>Display label in sidebar<input type="text" maxlength="60" data-mat-label="${idx}" value="${escapeText(mat.label)}"></label>
  </div>
 </div>`;
 }).join('');
}

function renderFilterCategoriesEditor(){
 const box=$('#filterCategoriesEditor');
 if(!box)return;
 const orderedCats=getAdminPreviewCategories();
 const ovs=draftFilterSidebar.category_overrides||{};
 box.innerHTML=orderedCats.length?orderedCats.map((c,idx)=>{
  const ov=ovs[c.name]||{label:'',enabled:true,order:null};
  const enabled=typeof ov.enabled==='boolean'?ov.enabled:true;
  const ordVal=ov.order!==null&&ov.order!==undefined?String(ov.order):'';
  return `<div class="filter-editor-row ${enabled?'':'is-disabled'}">
   <div class="filter-editor-head">
    <span class="filter-editor-title">${escapeText(c.name)} <small>Default order #${Number(c.defaultOrder??0)}</small></span>
    <div class="filter-editor-controls">
     <button type="button" class="filter-move-btn" data-cat-ov-move="-1" data-cat-ov-name="${escapeText(c.name)}" ${idx===0?'disabled':''} aria-label="Move ${escapeText(c.name)} up">↑</button>
     <button type="button" class="filter-move-btn" data-cat-ov-move="1" data-cat-ov-name="${escapeText(c.name)}" ${idx===orderedCats.length-1?'disabled':''} aria-label="Move ${escapeText(c.name)} down">↓</button>
     <label class="admin-switch"><input type="checkbox" data-cat-ov-enabled="${escapeText(c.name)}" ${enabled?'checked':''}><span class="admin-switch-track"><span class="admin-switch-thumb"></span></span><span class="admin-switch-text">${enabled?'Show':'Hide'}</span></label>
    </div>
   </div>
   <div class="filter-editor-fields">
    <label>Sidebar label override<input type="text" maxlength="80" data-cat-ov-label="${escapeText(c.name)}" value="${escapeText(ov.label||'')}" placeholder="Default: ${escapeText(c.name)}"></label>
    <label>Sidebar order #<input type="number" min="-999" max="9999" step="1" data-cat-ov-order="${escapeText(c.name)}" value="${escapeText(ordVal)}" placeholder="Default: ${Number(c.defaultOrder??0)}"></label>
   </div>
  </div>`;
 }).join(''):'<small class="admin-note">Add active categories in Catalogue to customise them here.</small>';
}

function renderFilterSidebarPreview(){
 const box=$('#filterSidebarPreview');
 if(!box)return;
 const cfg=draftFilterSidebar;
 const cats=getAdminPreviewCategories().filter(c=>c.enabled);
 const mats=cfg.materials.filter(m=>m.enabled);
 const catSec=cfg.sections.find(s=>s.id==='categories')||{title:'Shop by category',all_label:'All departments'};
 const matSec=cfg.sections.find(s=>s.id==='material')||{title:'Material',all_label:'All materials'};
 const showCounts=Boolean(cfg.show_counts);
 const cnt=n=>showCounts?`<span class="filter-preview-count">(${Number(n)})</span>`:'';
 const inStock=Boolean(filterPreviewState.inStockOnly);
 const curMat=filterPreviewState.material||'All';
 const curCat=filterPreviewState.category||'All';
 const matchTotal=countAdminPreviewProducts({category:curCat,material:curMat,inStockOnly:inStock});

 const renderHier=()=>{
  if(cfg.hierarchy_mode==='material_then_category'){
   const activeMat=curMat!=='All'?mats.find(m=>m.value===curMat):null;
   if(cfg.reveal_children_on_select&&activeMat){
    const mCount=countAdminPreviewProducts({material:activeMat.value,inStockOnly:inStock});
    const nestedCats=getNestedCategoriesForMaterial(activeMat.value,cats);
    const children=nestedCats.map(c=>({...c,count:countAdminPreviewProducts({category:c.name,material:activeMat.value,inStockOnly:inStock})}))
     .filter(c=>!cfg.hide_empty_children||c.count>0||c.name===curCat);
    return `<div class="filter-preview-block">
     <h4>${escapeText(matSec.title)}</h4>
     <button type="button" class="filter-preview-back" data-prev-mat="All" data-prev-reset-cat="1">‹ ${escapeText(matSec.all_label||'All materials')}</button>
     <button type="button" class="filter-preview-btn ${curCat==='All'?'active':''}" data-prev-mat="${escapeText(activeMat.value)}" data-prev-reset-cat="1"><span>${escapeText(activeMat.label)}</span>${cnt(mCount)}</button>
     <div class="filter-preview-children">
      <div class="filter-preview-child-title">${escapeText(catSec.title)}</div>
      <button type="button" class="filter-preview-btn ${curCat==='All'?'active':''}" data-prev-cat="All"><span>All ${escapeText(activeMat.label)}</span>${cnt(mCount)}</button>
      ${children.map(c=>`<button type="button" class="filter-preview-btn ${curCat===c.name?'active':''}" data-prev-cat="${escapeText(c.name)}"><span>${escapeText(c.displayLabel)}</span>${cnt(c.count)}</button>`).join('')}
     </div>
    </div>`;
   }
   return `<div class="filter-preview-block">
    <h4>${escapeText(matSec.title)}</h4>
    <button type="button" class="filter-preview-btn ${curMat==='All'&&curCat==='All'?'active':''}" data-prev-mat="All" data-prev-reset-cat="1"><span>${escapeText(matSec.all_label||'All materials')}</span>${cnt(countAdminPreviewProducts({inStockOnly:inStock}))}</button>
    ${mats.map(m=>{
     const mCount=countAdminPreviewProducts({material:m.value,inStockOnly:inStock});
     const isParentSel=curMat===m.value;
     const nestedCats=getNestedCategoriesForMaterial(m.value,cats);
     const inlineCats=!cfg.reveal_children_on_select?nestedCats.map(c=>({...c,count:countAdminPreviewProducts({category:c.name,material:m.value,inStockOnly:inStock})})).filter(c=>!cfg.hide_empty_children||c.count>0||(isParentSel&&c.name===curCat)):[];
     return `<button type="button" class="filter-preview-btn ${isParentSel&&curCat==='All'?'active':''}" data-prev-mat="${escapeText(m.value)}" data-prev-reset-cat="1"><span>${escapeText(m.label)}</span>${cnt(mCount)}</button>`+(inlineCats.length?`<div class="filter-preview-children">${inlineCats.map(c=>`<button type="button" class="filter-preview-btn ${isParentSel&&curCat===c.name?'active':''}" data-prev-combo-mat="${escapeText(m.value)}" data-prev-combo-cat="${escapeText(c.name)}"><span>${escapeText(c.displayLabel)}</span>${cnt(c.count)}</button>`).join('')}</div>`:'');
    }).join('')}
   </div>`;
  }
  if(cfg.hierarchy_mode==='category_then_material'){
   const activeCat=curCat!=='All'?cats.find(c=>c.name===curCat):null;
   if(cfg.reveal_children_on_select&&activeCat){
    const cCount=countAdminPreviewProducts({category:activeCat.name,inStockOnly:inStock});
    const nestedMats=getNestedMaterialsForCategory(activeCat.name,mats);
    const children=nestedMats.map(m=>({...m,count:countAdminPreviewProducts({category:activeCat.name,material:m.value,inStockOnly:inStock})}))
     .filter(m=>!cfg.hide_empty_children||m.count>0||m.value===curMat);
    return `<div class="filter-preview-block">
     <h4>${escapeText(catSec.title)}</h4>
     <button type="button" class="filter-preview-back" data-prev-cat="All" data-prev-reset-mat="1">‹ ${escapeText(catSec.all_label||'All departments')}</button>
     <button type="button" class="filter-preview-btn ${curMat==='All'?'active':''}" data-prev-cat="${escapeText(activeCat.name)}" data-prev-reset-mat="1"><span>${escapeText(activeCat.displayLabel)}</span>${cnt(cCount)}</button>
     <div class="filter-preview-children">
      <div class="filter-preview-child-title">${escapeText(matSec.title)}</div>
      <button type="button" class="filter-preview-btn ${curMat==='All'?'active':''}" data-prev-mat="All"><span>${escapeText(matSec.all_label||'All materials')}</span>${cnt(cCount)}</button>
      ${children.map(m=>`<button type="button" class="filter-preview-btn ${curMat===m.value?'active':''}" data-prev-mat="${escapeText(m.value)}"><span>${escapeText(m.label)}</span>${cnt(m.count)}</button>`).join('')}
     </div>
    </div>`;
   }
   return `<div class="filter-preview-block">
    <h4>${escapeText(catSec.title)}</h4>
    <button type="button" class="filter-preview-btn ${curCat==='All'&&curMat==='All'?'active':''}" data-prev-cat="All" data-prev-reset-mat="1"><span>${escapeText(catSec.all_label||'All departments')}</span>${cnt(countAdminPreviewProducts({inStockOnly:inStock}))}</button>
    ${cats.map(c=>{
     const cCount=countAdminPreviewProducts({category:c.name,inStockOnly:inStock});
     const isParentSel=curCat===c.name;
     const nestedMats=getNestedMaterialsForCategory(c.name,mats);
     const inlineMats=!cfg.reveal_children_on_select?nestedMats.map(m=>({...m,count:countAdminPreviewProducts({category:c.name,material:m.value,inStockOnly:inStock})})).filter(m=>!cfg.hide_empty_children||m.count>0||(isParentSel&&m.value===curMat)):[];
     return `<button type="button" class="filter-preview-btn ${isParentSel&&curMat==='All'?'active':''}" data-prev-cat="${escapeText(c.name)}" data-prev-reset-mat="1"><span>${escapeText(c.displayLabel)}</span>${cnt(cCount)}</button>`+(inlineMats.length?`<div class="filter-preview-children">${inlineMats.map(m=>`<button type="button" class="filter-preview-btn ${isParentSel&&curMat===m.value?'active':''}" data-prev-combo-mat="${escapeText(m.value)}" data-prev-combo-cat="${escapeText(c.name)}"><span>${escapeText(m.label)}</span>${cnt(m.count)}</button>`).join('')}</div>`:'');
    }).join('')}
   </div>`;
  }
  return '';
 };

 const isHier=cfg.hierarchy_mode!=='flat';
 let hierDone=false;
 const blocks=[];
 for(const sec of cfg.sections){
  if(sec.id==='categories'||sec.id==='material'){
   if(isHier){
    if(!hierDone){hierDone=true;blocks.push(renderHier());}
    continue;
   }
   if(!sec.enabled)continue;
   if(sec.id==='categories'){
    blocks.push(`<div class="filter-preview-block">
     <h4>${escapeText(sec.title)}</h4>
     <button type="button" class="filter-preview-btn ${curCat==='All'?'active':''}" data-prev-cat="All"><span>${escapeText(sec.all_label||'All departments')}</span>${cnt(countAdminPreviewProducts({material:curMat,inStockOnly:inStock}))}</button>
     ${cats.map(c=>`<button type="button" class="filter-preview-btn ${curCat===c.name?'active':''}" data-prev-cat="${escapeText(c.name)}"><span>${escapeText(c.displayLabel)}</span>${cnt(countAdminPreviewProducts({category:c.name,material:curMat,inStockOnly:inStock}))}</button>`).join('')}
    </div>`);
   }else{
    blocks.push(`<div class="filter-preview-block">
     <h4>${escapeText(sec.title)}</h4>
     <button type="button" class="filter-preview-btn ${curMat==='All'?'active':''}" data-prev-mat="All"><span>${escapeText(sec.all_label||'All materials')}</span>${cnt(countAdminPreviewProducts({category:curCat,inStockOnly:inStock}))}</button>
     ${mats.map(m=>`<button type="button" class="filter-preview-btn ${curMat===m.value?'active':''}" data-prev-mat="${escapeText(m.value)}"><span>${escapeText(m.label)}</span>${cnt(countAdminPreviewProducts({category:curCat,material:m.value,inStockOnly:inStock}))}</button>`).join('')}
    </div>`);
   }
  }else if(sec.id==='price'&&sec.enabled){
   blocks.push(`<div class="filter-preview-block"><h4>${escapeText(sec.title||'Price')}</h4><div class="filter-preview-mock-labels"><span>₹0</span><span>₹2,500+</span></div><div class="filter-preview-mock-range"></div></div>`);
  }else if(sec.id==='availability'&&sec.enabled){
   blocks.push(`<div class="filter-preview-block"><h4>${escapeText(sec.title||'Availability')}</h4><label class="filter-check-item"><input type="checkbox" data-prev-stock="1" ${inStock?'checked':''}> ${escapeText(sec.in_stock_label||'In stock')}</label></div>`);
  }
 }
 const summaryParts=[];
 if(curMat!=='All')summaryParts.push(curMat);
 if(curCat!=='All')summaryParts.push(curCat);
 if(inStock)summaryParts.push('In stock');
 box.innerHTML=`<div class="filter-preview-status"><span>${escapeText(summaryParts.length?summaryParts.join(' › '):'All products')}</span><strong>${matchTotal} items</strong></div>`+blocks.join('');
}

function syncFilterSidebarControls(config){
 draftFilterSidebar=normalizeFilterSidebarDraft(config);
 if($('#filterHierarchyMode'))$('#filterHierarchyMode').value=draftFilterSidebar.hierarchy_mode;
 if($('#filterRevealChildren'))$('#filterRevealChildren').checked=Boolean(draftFilterSidebar.reveal_children_on_select);
 if($('#filterHideEmptyChildren'))$('#filterHideEmptyChildren').checked=Boolean(draftFilterSidebar.hide_empty_children);
 if($('#filterShowCounts'))$('#filterShowCounts').checked=Boolean(draftFilterSidebar.show_counts);
 syncProductMaterialOptions();
 renderFilterLevelPreview();
 renderFilterNestedTreeEditor();
 renderFilterSectionsEditor();
 renderFilterMaterialsEditor();
 renderFilterCategoriesEditor();
 renderFilterSidebarPreview();
}

$('#filterHierarchyMode')?.addEventListener('change',e=>{
 draftFilterSidebar.hierarchy_mode=e.target.value;
 filterPreviewState={material:'All',category:'All',inStockOnly:filterPreviewState.inStockOnly};
 renderFilterLevelPreview();
 renderFilterNestedTreeEditor();
 renderFilterSidebarPreview();
});
$('#filterLevelPreview')?.addEventListener('click',e=>{
 if(!e.target.closest('#swapHierarchyLevelsBtn'))return;
 draftFilterSidebar.hierarchy_mode=draftFilterSidebar.hierarchy_mode==='material_then_category'?'category_then_material':'material_then_category';
 if($('#filterHierarchyMode'))$('#filterHierarchyMode').value=draftFilterSidebar.hierarchy_mode;
 filterPreviewState={material:'All',category:'All',inStockOnly:filterPreviewState.inStockOnly};
 renderFilterLevelPreview();
 renderFilterNestedTreeEditor();
 renderFilterSidebarPreview();
});
$('#filterRevealChildren')?.addEventListener('change',e=>{draftFilterSidebar.reveal_children_on_select=e.target.checked;renderFilterSidebarPreview();});
$('#filterHideEmptyChildren')?.addEventListener('change',e=>{draftFilterSidebar.hide_empty_children=e.target.checked;renderFilterSidebarPreview();});
$('#filterShowCounts')?.addEventListener('change',e=>{draftFilterSidebar.show_counts=e.target.checked;renderFilterSidebarPreview();});

$('#filterNestedTreeEditor')?.addEventListener('change',e=>{
 const matToggle=e.target.closest('[data-nested-mat-toggle]');
 if(matToggle){
  const mat=matToggle.dataset.nestedMatToggle;
  const cat=matToggle.dataset.nestedCat;
  const cats=getAdminPreviewCategories().filter(c=>c.enabled).map(c=>c.name);
  const current=Array.isArray(draftFilterSidebar.nested_categories_by_material[mat])
   ?[...draftFilterSidebar.nested_categories_by_material[mat]].filter(c=>cats.includes(c))
   :[...cats];
  if(matToggle.checked){if(!current.includes(cat))current.push(cat);}
  else{const i=current.indexOf(cat);if(i!==-1)current.splice(i,1);}
  draftFilterSidebar.nested_categories_by_material[mat]=current;
  renderFilterNestedTreeEditor();
  renderFilterSidebarPreview();
  return;
 }
 const catToggle=e.target.closest('[data-nested-cat-toggle]');
 if(catToggle){
  const cat=catToggle.dataset.nestedCatToggle;
  const mat=catToggle.dataset.nestedMat;
  const mats=draftFilterSidebar.materials.filter(m=>m.enabled).map(m=>m.value);
  const current=Array.isArray(draftFilterSidebar.nested_materials_by_category[cat])
   ?[...draftFilterSidebar.nested_materials_by_category[cat]].filter(m=>mats.includes(m))
   :[...mats];
  if(catToggle.checked){if(!current.includes(mat))current.push(mat);}
  else{const i=current.indexOf(mat);if(i!==-1)current.splice(i,1);}
  draftFilterSidebar.nested_materials_by_category[cat]=current;
  renderFilterNestedTreeEditor();
  renderFilterSidebarPreview();
 }
});
$('#filterNestedTreeEditor')?.addEventListener('click',e=>{
 const resetMat=e.target.closest('[data-nested-mat-reset]');
 if(resetMat){
  delete draftFilterSidebar.nested_categories_by_material[resetMat.dataset.nestedMatReset];
  renderFilterNestedTreeEditor();
  renderFilterSidebarPreview();
  return;
 }
 const resetCat=e.target.closest('[data-nested-cat-reset]');
 if(resetCat){
  delete draftFilterSidebar.nested_materials_by_category[resetCat.dataset.nestedCatReset];
  renderFilterNestedTreeEditor();
  renderFilterSidebarPreview();
  return;
 }
 const moveMat=e.target.closest('[data-nested-mat-move]');
 if(moveMat){
  const mat=moveMat.dataset.nestedMat;
  const cat=moveMat.dataset.nestedCat;
  const delta=Number(moveMat.dataset.nestedMatMove);
  const cats=getAdminPreviewCategories().filter(c=>c.enabled).map(c=>c.name);
  const current=Array.isArray(draftFilterSidebar.nested_categories_by_material[mat])
   ?[...draftFilterSidebar.nested_categories_by_material[mat]].filter(c=>cats.includes(c))
   :[...cats];
  const idx=current.indexOf(cat);
  const target=idx+delta;
  if(idx!==-1&&target>=0&&target<current.length){
   [current[idx],current[target]]=[current[target],current[idx]];
   draftFilterSidebar.nested_categories_by_material[mat]=current;
   renderFilterNestedTreeEditor();
   renderFilterSidebarPreview();
  }
  return;
 }
 const moveCat=e.target.closest('[data-nested-cat-move]');
 if(moveCat){
  const cat=moveCat.dataset.nestedCat;
  const mat=moveCat.dataset.nestedMat;
  const delta=Number(moveCat.dataset.nestedCatMove);
  const mats=draftFilterSidebar.materials.filter(m=>m.enabled).map(m=>m.value);
  const current=Array.isArray(draftFilterSidebar.nested_materials_by_category[cat])
   ?[...draftFilterSidebar.nested_materials_by_category[cat]].filter(m=>mats.includes(m))
   :[...mats];
  const idx=current.indexOf(mat);
  const target=idx+delta;
  if(idx!==-1&&target>=0&&target<current.length){
   [current[idx],current[target]]=[current[target],current[idx]];
   draftFilterSidebar.nested_materials_by_category[cat]=current;
   renderFilterNestedTreeEditor();
   renderFilterSidebarPreview();
  }
 }
});

$('#filterSectionsEditor')?.addEventListener('click',e=>{
 const moveBtn=e.target.closest('[data-sec-move]');
 if(!moveBtn)return;
 const idx=Number(moveBtn.dataset.secIdx);
 const delta=Number(moveBtn.dataset.secMove);
 const target=idx+delta;
 if(target<0||target>=draftFilterSidebar.sections.length)return;
 const list=draftFilterSidebar.sections;
 [list[idx],list[target]]=[list[target],list[idx]];
 renderFilterSectionsEditor();
 renderFilterSidebarPreview();
});
$('#filterSectionsEditor')?.addEventListener('change',e=>{
 const toggle=e.target.closest('[data-sec-enabled]');
 if(!toggle)return;
 const idx=Number(toggle.dataset.secEnabled);
 if(draftFilterSidebar.sections[idx]){
  draftFilterSidebar.sections[idx].enabled=toggle.checked;
  const row=toggle.closest('.filter-editor-row');
  row?.classList.toggle('is-disabled',!toggle.checked);
  const txt=row?.querySelector('.admin-switch-text');
  if(txt)txt.textContent=toggle.checked?'Show':'Hide';
  renderFilterSidebarPreview();
 }
});
$('#filterSectionsEditor')?.addEventListener('input',e=>{
 const titleInp=e.target.closest('[data-sec-title]');
 if(titleInp){const idx=Number(titleInp.dataset.secTitle);if(draftFilterSidebar.sections[idx]){draftFilterSidebar.sections[idx].title=titleInp.value;renderFilterSidebarPreview();}return;}
 const allInp=e.target.closest('[data-sec-all]');
 if(allInp){const idx=Number(allInp.dataset.secAll);if(draftFilterSidebar.sections[idx]){draftFilterSidebar.sections[idx].all_label=allInp.value;renderFilterSidebarPreview();}return;}
 const stockInp=e.target.closest('[data-sec-instock]');
 if(stockInp){const idx=Number(stockInp.dataset.secInstock);if(draftFilterSidebar.sections[idx]){draftFilterSidebar.sections[idx].in_stock_label=stockInp.value;renderFilterSidebarPreview();}}
});

$('#filterMaterialsEditor')?.addEventListener('click',async e=>{
 const removeBtn=e.target.closest('[data-mat-remove]');
 if(removeBtn){
  const idx=Number(removeBtn.dataset.matRemove);
  const target=draftFilterSidebar.materials[idx];
  if(!target||target.value==='Brass'||target.value==='Copper')return;
  const confirmed=await adminConfirm({
   title:'Remove material',
   message:`Remove “${target.value}” from the Filter Hierarchy and material selector? Existing products remain untouched.`,
   confirmLabel:'Remove material'
  });
  if(!confirmed)return;
  draftFilterSidebar.materials.splice(idx,1);
  delete draftFilterSidebar.nested_categories_by_material[target.value];
  for(const [catName,list] of Object.entries(draftFilterSidebar.nested_materials_by_category||{})){
   if(Array.isArray(list))draftFilterSidebar.nested_materials_by_category[catName]=list.filter(v=>v!==target.value);
  }
  if(filterPreviewState.material===target.value)filterPreviewState.material='All';
  await persistFilterSidebar(`Saved successfully — Removed material “${target.value}” from Filter Hierarchy & storefront.`);
  return;
 }
 const moveBtn=e.target.closest('[data-mat-move]');
 if(!moveBtn)return;
 const idx=Number(moveBtn.dataset.matIdx);
 const delta=Number(moveBtn.dataset.matMove);
 const target=idx+delta;
 if(target<0||target>=draftFilterSidebar.materials.length)return;
 const list=draftFilterSidebar.materials;
 [list[idx],list[target]]=[list[target],list[idx]];
 renderFilterMaterialsEditor();
 renderFilterNestedTreeEditor();
 renderFilterSidebarPreview();
 syncProductMaterialOptions();
});
$('#filterMaterialsEditor')?.addEventListener('change',e=>{
 const toggle=e.target.closest('[data-mat-enabled]');
 if(!toggle)return;
 const idx=Number(toggle.dataset.matEnabled);
 if(draftFilterSidebar.materials[idx]){
  draftFilterSidebar.materials[idx].enabled=toggle.checked;
  const row=toggle.closest('.filter-editor-row');
  row?.classList.toggle('is-disabled',!toggle.checked);
  const txt=row?.querySelector('.admin-switch-text');
  if(txt)txt.textContent=toggle.checked?'Show':'Hide';
  renderFilterLevelPreview();
  renderFilterNestedTreeEditor();
  renderFilterSidebarPreview();
 }
});
$('#filterMaterialsEditor')?.addEventListener('input',e=>{
 const labelInp=e.target.closest('[data-mat-label]');
 if(!labelInp)return;
 const idx=Number(labelInp.dataset.matLabel);
 if(draftFilterSidebar.materials[idx]){
  draftFilterSidebar.materials[idx].label=labelInp.value;
  renderFilterLevelPreview();
  renderFilterNestedTreeEditor();
  renderFilterSidebarPreview();
  syncProductMaterialOptions();
 }
});

$('#filterCategoriesEditor')?.addEventListener('click',e=>{
 const moveBtn=e.target.closest('[data-cat-ov-move]');
 if(!moveBtn)return;
 const catName=moveBtn.dataset.catOvName;
 const delta=Number(moveBtn.dataset.catOvMove);
 const list=getAdminPreviewCategories();
 const idx=list.findIndex(c=>c.name===catName);
 const target=idx+delta;
 if(idx===-1||target<0||target>=list.length)return;
 const reordered=[...list];
 [reordered[idx],reordered[target]]=[reordered[target],reordered[idx]];
 reordered.forEach((c,pos)=>{
  const ov=draftFilterSidebar.category_overrides[c.name]||{label:'',enabled:true,order:null};
  ov.order=pos+1;
  draftFilterSidebar.category_overrides[c.name]=ov;
 });
 renderFilterCategoriesEditor();
 renderFilterNestedTreeEditor();
 renderFilterSidebarPreview();
});
$('#filterCategoriesEditor')?.addEventListener('change',e=>{
 const toggle=e.target.closest('[data-cat-ov-enabled]');
 if(!toggle)return;
 const name=toggle.dataset.catOvEnabled;
 const ov=draftFilterSidebar.category_overrides[name]||{label:'',enabled:true,order:null};
 ov.enabled=toggle.checked;
 draftFilterSidebar.category_overrides[name]=ov;
 const row=toggle.closest('.filter-editor-row');
 row?.classList.toggle('is-disabled',!toggle.checked);
 const txt=row?.querySelector('.admin-switch-text');
 if(txt)txt.textContent=toggle.checked?'Show':'Hide';
 renderFilterNestedTreeEditor();
 renderFilterSidebarPreview();
});
$('#filterCategoriesEditor')?.addEventListener('input',e=>{
 const lblInp=e.target.closest('[data-cat-ov-label]');
 if(lblInp){
  const name=lblInp.dataset.catOvLabel;
  const ov=draftFilterSidebar.category_overrides[name]||{label:'',enabled:true,order:null};
  ov.label=lblInp.value;
  draftFilterSidebar.category_overrides[name]=ov;
  renderFilterNestedTreeEditor();
  renderFilterSidebarPreview();
  return;
 }
 const ordInp=e.target.closest('[data-cat-ov-order]');
 if(ordInp){
  const name=ordInp.dataset.catOvOrder;
  const ov=draftFilterSidebar.category_overrides[name]||{label:'',enabled:true,order:null};
  const raw=String(ordInp.value??'').trim();
  ov.order=raw!==''&&Number.isFinite(Number(raw))?Math.trunc(Number(raw)):null;
  draftFilterSidebar.category_overrides[name]=ov;
  renderFilterNestedTreeEditor();
  renderFilterSidebarPreview();
 }
});

$('#filterSidebarPreview')?.addEventListener('click',e=>{
 const combo=e.target.closest('[data-prev-combo-mat],[data-prev-combo-cat]');
 if(combo){
  filterPreviewState.material=combo.dataset.prevComboMat||'All';
  filterPreviewState.category=combo.dataset.prevComboCat||'All';
  renderFilterSidebarPreview();
  return;
 }
 const matBtn=e.target.closest('[data-prev-mat]');
 if(matBtn){
  filterPreviewState.material=matBtn.dataset.prevMat||'All';
  if(matBtn.dataset.prevResetCat==='1')filterPreviewState.category='All';
  renderFilterSidebarPreview();
  return;
 }
 const catBtn=e.target.closest('[data-prev-cat]');
 if(catBtn){
  filterPreviewState.category=catBtn.dataset.prevCat||'All';
  if(catBtn.dataset.prevResetMat==='1')filterPreviewState.material='All';
  renderFilterSidebarPreview();
 }
});
$('#filterSidebarPreview')?.addEventListener('change',e=>{
 const stock=e.target.closest('[data-prev-stock]');
 if(!stock)return;
 filterPreviewState.inStockOnly=stock.checked;
 renderFilterSidebarPreview();
});
$('#filterPreviewResetBtn')?.addEventListener('click',()=>{
 filterPreviewState={material:'All',category:'All',inStockOnly:false};
 renderFilterSidebarPreview();
});

async function persistFilterSidebar(successMessage='Saved successfully — Filter sidepanel & hierarchy are live on your storefront.'){
 showError('#filterSidebarMessage','');
 const cleaned=normalizeFilterSidebarDraft(draftFilterSidebar);
 for(const sec of cleaned.sections){
  if(!sec.title||sec.title.trim().length<2){
   showError('#filterSidebarMessage',`Section heading for "${sec.id}" must be at least 2 characters.`);
   return false;
  }
 }
 if(!cleaned.sections.some(s=>s.enabled)){
  showError('#filterSidebarMessage','Keep at least one sidebar filter section visible.');
  return false;
 }
 if(!cleaned.materials.some(m=>m.enabled)){
  showError('#filterSidebarMessage','Keep at least one material option visible.');
  return false;
 }
 for(const m of cleaned.materials){
  if(!m.value||m.value.length<2||!m.label||m.label.trim().length<2){
   showError('#filterSidebarMessage',`Material name and label for "${m.value||'material'}" must be at least 2 characters.`);
   return false;
  }
 }
 const btn=$('#saveFilterSidebarBtn');
 const addBtn=$('#addFilterMaterialBtn');
 if(btn)btn.disabled=true;
 if(addBtn)addBtn.disabled=true;
 try{
  const updated=await api('admin/store-settings',{method:'PATCH',body:JSON.stringify({filter_sidebar:cleaned})});
  window.storeSettingsData={...(window.storeSettingsData||{}),...updated};
  syncFilterSidebarControls(updated.filter_sidebar);
  showStatus('#filterSidebarMessage',successMessage);
  notifyStorefrontUpdated(['settings','categories','products']);
  adminToast('✓ Saved successfully — filter hierarchy live');
  return true;
 }catch(error){
  showError('#filterSidebarMessage',error.message);
  return false;
 }finally{
  if(btn)btn.disabled=false;
  if(addBtn)addBtn.disabled=false;
 }
}

async function handleAddFilterMaterial(){
 const input=$('#newMaterialInput');
 if(!input)return;
 const name=String(input.value||'').trim().replace(/\s+/g,' ').slice(0,60);
 showError('#filterSidebarMessage','');
 if(name.length<2){
  showError('#filterSidebarMessage','Please enter a material name of at least 2 characters.');
  input.focus();
  return;
 }
 if(draftFilterSidebar.materials.some(m=>m.value.toLowerCase()===name.toLowerCase())){
  showError('#filterSidebarMessage',`Material “${name}” already exists in your Filter Hierarchy.`);
  input.focus();
  return;
 }
 if(draftFilterSidebar.materials.length>=30){
  showError('#filterSidebarMessage','You can configure up to 30 materials.');
  return;
 }
 draftFilterSidebar.materials.push({value:name,label:name,enabled:true});
 renderFilterLevelPreview();
 renderFilterMaterialsEditor();
 renderFilterNestedTreeEditor();
 renderFilterSidebarPreview();
 syncProductMaterialOptions();
 input.value='';
 await persistFilterSidebar(`Saved successfully — Material “${name}” added to Filter Hierarchy, Product Editor, and live storefront.`);
}

$('#addFilterMaterialBtn')?.addEventListener('click',handleAddFilterMaterial);
$('#newMaterialInput')?.addEventListener('keydown',e=>{
 if(e.key==='Enter'){
  e.preventDefault();
  handleAddFilterMaterial();
 }
});

$('#saveFilterSidebarBtn')?.addEventListener('click',()=>{
 persistFilterSidebar('Saved successfully — Filter sidepanel & hierarchy are live on your storefront.');
});

$('#resetFilterSidebarBtn')?.addEventListener('click',async()=>{
 const confirmed=await adminConfirm({
  title:'Reset filter sidepanel',
  message:'Restore all filter sidebar headings, order, and default hierarchy back to store defaults?',
  confirmLabel:'Reset defaults'
 });
 if(!confirmed)return;
 showError('#filterSidebarMessage','');
 try{
  const updated=await api('admin/store-settings',{method:'PATCH',body:JSON.stringify({filter_sidebar:DEFAULT_FILTER_SIDEBAR})});
  filterPreviewState={material:'All',category:'All',inStockOnly:false};
  syncFilterSidebarControls(updated.filter_sidebar);
  showStatus('#filterSidebarMessage','Saved successfully — Restored default filter sidepanel on storefront.');
  notifyStorefrontUpdated(['settings','categories']);
  adminToast('✓ Saved successfully — filter sidepanel reset');
 }catch(error){
  showError('#filterSidebarMessage',error.message);
 }
});

function renderEnvStatusRows(envList){
 const body=$('#envStatusTableBody');
 if(!body)return;
 const rows=Array.isArray(envList)?envList:[];
 if(!rows.length){
  body.innerHTML='<tr><td colspan="3">Unable to read server environment status.</td></tr>';
  return;
 }
 body.innerHTML=rows.map(item=>{
  let cls='is-missing';
  let badgeText='Not set';
  if(item.status==='configured'||item.status==='enabled'||(item.configured&&item.status!=='short'&&item.status!=='runtime_fallback')){
   cls='is-ready';
   badgeText=item.status==='enabled'?'Enabled':'Configured';
  }else if(item.status==='default'||item.status==='runtime_fallback'||item.status==='disabled'||item.status==='local'||item.status==='short'){
   cls=item.status==='short'?'is-missing':'is-default';
   if(item.status==='runtime_fallback')badgeText='Runtime key';
   else if(item.status==='default')badgeText='Default';
   else if(item.status==='disabled')badgeText='Disabled (local)';
   else if(item.status==='short')badgeText='Short secret';
   else badgeText=String(item.status||'Active');
  }
  return `<tr><td><code class="env-key-code">${escapeText(item.key)}</code></td><td><span class="env-badge ${cls}">${escapeText(badgeText)}</span></td><td>${escapeText(item.summary||'')}</td></tr>`;
 }).join('');
}

const PAYMENT_PROVIDERS_META=[
 {id:'cod_only',label:'Cash on Delivery',desc:'Offline COD orders only · No API keys needed',requiresSecrets:false},
 {id:'razorpay',label:'Razorpay',desc:'Cards, UPI & NetBanking via Razorpay server keys',requiresSecrets:true},
 {id:'stripe',label:'Stripe',desc:'International & domestic cards via Stripe server key',requiresSecrets:true},
 {id:'cashfree',label:'Cashfree',desc:'UPI, cards & wallets via Cashfree server keys',requiresSecrets:true},
 {id:'upi_manual',label:'Direct UPI',desc:'Manual UPI VPA instructions at checkout',requiresSecrets:false}
];

const DELIVERY_PARTNERS_META=[
 {id:'manual',label:'Manual / Store Courier',desc:'Dispatch directly with your own courier & manual AWB',requiresSecrets:false},
 {id:'shiprocket',label:'Shiprocket',desc:'Automated multi-courier aggregation & tracking',requiresSecrets:true},
 {id:'delhivery',label:'Delhivery',desc:'Pan-India surface & air express logistics',requiresSecrets:true},
 {id:'bluedart',label:'Blue Dart',desc:'Priority air & insured metalware shipping',requiresSecrets:true},
 {id:'indiapost',label:'India Post / Speed Post',desc:'Nationwide postal & rural PIN coverage',requiresSecrets:false}
];

function renderPaymentProviderToggleGrid(activeId,gatewaysMap){
 const grid=$('#paymentProviderToggleGrid');
 if(!grid)return;
 const gwMap=gatewaysMap&&typeof gatewaysMap==='object'?gatewaysMap:{};
 grid.innerHTML=PAYMENT_PROVIDERS_META.map(p=>{
  const active=p.id===activeId;
  let pillCls='is-default';
  let pillText='No secrets needed';
  if(p.requiresSecrets){
   const ready=Boolean(gwMap[p.id]?.configured);
   pillCls=ready?'is-ready':'is-missing';
   pillText=ready?'Secrets ready':'Needs Secrets';
  }
  return `<button type="button" class="provider-toggle-card ${active?'is-active':''}" role="radio" aria-checked="${active?'true':'false'}" data-select-payment-provider="${escapeText(p.id)}"><span class="provider-toggle-top"><span>${escapeText(p.label)}</span><span class="env-badge ${pillCls}">${escapeText(pillText)}</span></span><span class="provider-toggle-desc">${escapeText(p.desc)}</span></button>`;
 }).join('');
}

function renderDeliveryPartnerToggleGrid(activeId,partnersMap){
 const grid=$('#deliveryPartnerToggleGrid');
 if(!grid)return;
 const dpMap=partnersMap&&typeof partnersMap==='object'?partnersMap:{};
 grid.innerHTML=DELIVERY_PARTNERS_META.map(p=>{
  const active=p.id===activeId;
  let pillCls='is-default';
  let pillText='No secrets needed';
  if(p.requiresSecrets){
   const ready=Boolean(dpMap[p.id]?.configured);
   pillCls=ready?'is-ready':'is-missing';
   pillText=ready?'Secrets ready':'Needs Secrets';
  }
  return `<button type="button" class="provider-toggle-card ${active?'is-active':''}" role="radio" aria-checked="${active?'true':'false'}" data-select-delivery-partner="${escapeText(p.id)}"><span class="provider-toggle-top"><span>${escapeText(p.label)}</span><span class="env-badge ${pillCls}">${escapeText(pillText)}</span></span><span class="provider-toggle-desc">${escapeText(p.desc)}</span></button>`;
 }).join('');
}

function renderProviderKeysGrid(selector,providersMap,activeId){
 const container=$(selector);
 if(!container)return;
 const entries=providersMap&&typeof providersMap==='object'?Object.entries(providersMap):[];
 if(!entries.length){
  container.innerHTML='';
  return;
 }
 container.innerHTML=entries.map(([id,provider])=>{
  const isSelected=activeId===id;
  const isReady=Boolean(provider?.configured);
  const badgeCls=isReady?'is-ready':'is-missing';
  const badgeLabel=isReady?'Keys ready':'Keys needed in Secrets';
  const keysHtml=(Array.isArray(provider?.keys)?provider.keys:[]).map(k=>{
   const kCls=k.configured?'is-ready':(k.optional?'is-default':'is-missing');
   const kText=k.configured?'Configured':(k.optional?'Optional':'Not set');
   return `<div class="integration-key-item"><span><code class="env-key-code">${escapeText(k.name)}</code> <button type="button" class="copy-env-btn" data-copy-env-key="${escapeText(k.name)}" title="Copy variable name">Copy</button></span><span class="env-badge ${kCls}">${kText}</span></div>`;
  }).join('');
  return `<div class="integration-provider-box ${isSelected?'is-active':''}" data-provider-id="${escapeText(id)}"><div class="integration-provider-box-head"><span>${escapeText(provider?.label||id)}${isSelected?' · Active':''}</span><span class="env-badge ${badgeCls}">${badgeLabel}</span></div><div class="integration-key-list">${keysHtml}</div></div>`;
 }).join('');
}

function populateIntegrationsForm(settings){
 if(!settings||typeof settings!=='object')return;
 if($('#intPaymentGateway'))$('#intPaymentGateway').value=settings.payment_gateway||'cod_only';
 if($('#intPaymentMode'))$('#intPaymentMode').value=settings.payment_mode==='live'?'live':'test';
 if($('#intPaymentLabel'))$('#intPaymentLabel').value=settings.payment_display_label||'Cash on Delivery (COD)';
 if($('#intUpiVpa'))$('#intUpiVpa').value=settings.upi_vpa||'';
 if($('#intCodEnabled'))$('#intCodEnabled').checked=settings.cod_enabled!==false;
 if($('#intOnlineEnabled'))$('#intOnlineEnabled').checked=Boolean(settings.online_payment_enabled);

 if($('#intDeliveryPartner'))$('#intDeliveryPartner').value=settings.delivery_partner||'manual';
 if($('#intDeliveryMode'))$('#intDeliveryMode').value=settings.delivery_mode==='live'?'live':'test';
 if($('#intFreeThreshold'))$('#intFreeThreshold').value=settings.free_shipping_threshold!==undefined?String(settings.free_shipping_threshold):'1999';
 if($('#intShippingFee'))$('#intShippingFee').value=settings.shipping_fee!==undefined?String(settings.shipping_fee):'99';
 if($('#intPickupPincode'))$('#intPickupPincode').value=settings.pickup_pincode||'';
 if($('#intEstDelivery'))$('#intEstDelivery').value=settings.estimated_delivery_text||'3–6 business days';
 if($('#intTrackingUrl'))$('#intTrackingUrl').value=settings.tracking_url_template||'';
}

function renderIntegrationsPanel(data){
 if(!data||typeof data!=='object')return;
 window.adminIntegrationsData=data;
 if(data.settings){
  populateIntegrationsForm(data.settings);
  if(window.storeSettingsData){
   window.storeSettingsData.integrations=data.settings;
  }
 }
 const serverStatus=data.server_status||{};
 const activeGw=$('#intPaymentGateway')?.value||data.settings?.payment_gateway||'cod_only';
 const activeDp=$('#intDeliveryPartner')?.value||data.settings?.delivery_partner||'manual';
 renderEnvStatusRows(serverStatus.environment);
 renderPaymentProviderToggleGrid(activeGw,serverStatus.payment_gateways);
 renderProviderKeysGrid('#paymentKeyStatusGrid',serverStatus.payment_gateways,activeGw);
 renderDeliveryPartnerToggleGrid(activeDp,serverStatus.delivery_partners);
 renderProviderKeysGrid('#deliveryKeyStatusGrid',serverStatus.delivery_partners,activeDp);
}

function selectPaymentProviderInUI(providerId){
 const sel=$('#intPaymentGateway');
 if(sel)sel.value=providerId;
 if($('#intOnlineEnabled')){
  if(providerId==='cod_only')$('#intOnlineEnabled').checked=false;
  else $('#intOnlineEnabled').checked=true;
 }
 const status=window.adminIntegrationsData?.server_status;
 renderPaymentProviderToggleGrid(providerId,status?.payment_gateways);
 if(status)renderProviderKeysGrid('#paymentKeyStatusGrid',status.payment_gateways,providerId);
}

function selectDeliveryPartnerInUI(partnerId){
 const sel=$('#intDeliveryPartner');
 if(sel)sel.value=partnerId;
 const status=window.adminIntegrationsData?.server_status;
 renderDeliveryPartnerToggleGrid(partnerId,status?.delivery_partners);
 if(status)renderProviderKeysGrid('#deliveryKeyStatusGrid',status.delivery_partners,partnerId);
}

$('#paymentProviderToggleGrid')?.addEventListener('click',e=>{
 const card=e.target.closest('[data-select-payment-provider]');
 if(!card)return;
 selectPaymentProviderInUI(card.dataset.selectPaymentProvider||'cod_only');
});

$('#deliveryPartnerToggleGrid')?.addEventListener('click',e=>{
 const card=e.target.closest('[data-select-delivery-partner]');
 if(!card)return;
 selectDeliveryPartnerInUI(card.dataset.selectDeliveryPartner||'manual');
});

$('#integrationsPanel')?.addEventListener('click',async e=>{
 const copyBtn=e.target.closest('[data-copy-env-key]');
 if(!copyBtn)return;
 const keyName=copyBtn.dataset.copyEnvKey||'';
 if(!keyName)return;
 try{
  if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(keyName);
  adminToast(`Copied ${keyName} for Settings → Secrets`);
 }catch{
  adminToast(`Variable name: ${keyName}`);
 }
});

$('#intPaymentGateway')?.addEventListener('change',()=>{
 selectPaymentProviderInUI($('#intPaymentGateway').value);
});
$('#intDeliveryPartner')?.addEventListener('change',()=>{
 selectDeliveryPartnerInUI($('#intDeliveryPartner').value);
});

$('#refreshIntegrationsStatusBtn')?.addEventListener('click',async()=>{
 const btn=$('#refreshIntegrationsStatusBtn');
 showError('#integrationsMessage','');
 if(btn)btn.disabled=true;
 try{
  const data=await api('admin/integrations');
  renderIntegrationsPanel(data);
  showStatus('#integrationsMessage','Server environment & key readiness refreshed.',false,{linkStorefront:false});
  adminToast('Server environment status refreshed');
 }catch(error){
  showError('#integrationsMessage',error.message);
 }finally{
  if(btn)btn.disabled=false;
 }
});

$('#integrationsForm')?.addEventListener('submit',async e=>{
 e.preventDefault();
 showError('#integrationsMessage','');
 const payment_gateway=$('#intPaymentGateway')?.value||'cod_only';
 const payment_mode=$('#intPaymentMode')?.value||'test';
 const payment_display_label=String($('#intPaymentLabel')?.value||'').trim();
 const upi_vpa=String($('#intUpiVpa')?.value||'').trim();
 const cod_enabled=Boolean($('#intCodEnabled')?.checked);
 const online_payment_enabled=Boolean($('#intOnlineEnabled')?.checked);

 const delivery_partner=$('#intDeliveryPartner')?.value||'manual';
 const delivery_mode=$('#intDeliveryMode')?.value||'test';
 const freeRaw=$('#intFreeThreshold')?.value;
 const shipRaw=$('#intShippingFee')?.value;
 const free_shipping_threshold=freeRaw===''?NaN:Number(freeRaw);
 const shipping_fee=shipRaw===''?NaN:Number(shipRaw);
 const pickup_pincode=String($('#intPickupPincode')?.value||'').trim();
 const estimated_delivery_text=String($('#intEstDelivery')?.value||'').trim();
 const tracking_url_template=String($('#intTrackingUrl')?.value||'').trim();

 if(payment_display_label.length<2){
  showError('#integrationsMessage','Checkout payment display label must be at least 2 characters.');
  $('#intPaymentLabel')?.focus();
  return;
 }
 if(!cod_enabled&&!online_payment_enabled){
  showError('#integrationsMessage','Enable at least one payment option (Cash on Delivery or Online Payment).');
  return;
 }
 if(upi_vpa&&!/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,64}$/.test(upi_vpa)){
  showError('#integrationsMessage','Enter a valid UPI ID (e.g. 24karat@okicici) or leave blank.');
  $('#intUpiVpa')?.focus();
  return;
 }
 if(!Number.isFinite(free_shipping_threshold)||free_shipping_threshold<0||free_shipping_threshold>1000000){
  showError('#integrationsMessage','Free delivery threshold must be between ₹0 and ₹10,00,000.');
  $('#intFreeThreshold')?.focus();
  return;
 }
 if(!Number.isFinite(shipping_fee)||shipping_fee<0||shipping_fee>100000){
  showError('#integrationsMessage','Standard shipping fee must be between ₹0 and ₹1,00,000.');
  $('#intShippingFee')?.focus();
  return;
 }
 if(pickup_pincode&&!/^\d{6}$/.test(pickup_pincode)){
  showError('#integrationsMessage','Pickup PIN code must be a 6-digit number (or left blank).');
  $('#intPickupPincode')?.focus();
  return;
 }
 if(estimated_delivery_text.length<2){
  showError('#integrationsMessage','Estimated delivery window must be at least 2 characters.');
  $('#intEstDelivery')?.focus();
  return;
 }
 if(tracking_url_template){
  try{
   const parsed=new URL(tracking_url_template);
   if(parsed.protocol!=='https:')throw new Error('https');
  }catch{
   showError('#integrationsMessage','Tracking URL prefix must start with https:// (or leave blank).');
   $('#intTrackingUrl')?.focus();
   return;
  }
 }

 const btn=$('#saveIntegrationsBtn');
 if(btn)btn.disabled=true;
 try{
  const updated=await api('admin/integrations',{
   method:'PATCH',
   body:JSON.stringify({
    payment_gateway,
    payment_mode,
    payment_display_label,
    upi_vpa,
    cod_enabled,
    online_payment_enabled,
    delivery_partner,
    delivery_mode,
    free_shipping_threshold:Math.round(free_shipping_threshold),
    shipping_fee:Math.round(shipping_fee),
    pickup_pincode,
    estimated_delivery_text,
    tracking_url_template
   })
  });
  renderIntegrationsPanel(updated);
  showStatus('#integrationsMessage','Saved successfully — payment & delivery rules are live on the storefront.');
  notifyStorefrontUpdated(['settings']);
  adminToast('✓ Saved successfully — payment & delivery settings live');
 }catch(error){
  showError('#integrationsMessage',error.message);
 }finally{
  if(btn)btn.disabled=false;
 }
});

$('#verifyIntegrationsBtn')?.addEventListener('click',async()=>{
 const btn=$('#verifyIntegrationsBtn');
 showError('#integrationsMessage','');
 if(btn)btn.disabled=true;
 try{
  const res=await api('admin/integrations/verify',{method:'POST',body:'{}'});
  const current=window.adminIntegrationsData||{};
  renderIntegrationsPanel({...current,server_status:res.server_status});
  const allReady=Boolean(res.payment?.ready&&res.delivery?.ready);
  const msg=`${res.payment?.message||''} ${res.delivery?.message||''}`.trim();
  showStatus('#integrationsMessage',msg,!allReady,{linkStorefront:false});
  adminToast(allReady?'✓ Server gateway & delivery configuration ready':'Some server keys still need configuration in Secrets',!allReady);
 }catch(error){
  showError('#integrationsMessage',error.message);
 }finally{
  if(btn)btn.disabled=false;
 }
});

/* Pre-save Website Preview Modal Controller (triggered from Add Product, Banner & Theme sections) */
(() => {
 const modal=$('#websitePreviewModal');
 const canvas=$('#websitePreviewCanvas');
 const viewport=$('#wpmViewport');
 const titleEl=$('#websitePreviewTitle');
 const subtitleEl=$('#websitePreviewSubtitle');
 const saveBtn=$('#wpmSaveLiveBtn');
 const closeBtn=$('#wpmCloseBtn');
 if(!modal||!canvas||!viewport)return;

 const ORIGIN_LABELS={
  product:{
   title:'Website preview — Add product draft',
   sub:'Shows your unsaved product alongside your live banner, categories, and store theme.',
   saveLabel:'Save product & go live →'
  },
  hero:{
   title:'Website preview — Top hero banner draft',
   sub:'Shows your unsaved hero copy, media, and auto-scroll slides in the full storefront layout.',
   saveLabel:'Save hero banner & go live →'
  },
  banner:{
   title:'Website preview — Promotional banner draft',
   sub:'Shows your unsaved promotional banner together with live products and active theme.',
   saveLabel:'Save promo banner & go live →'
  },
  theme:{
   title:'Website preview — Store theme & logo draft',
   sub:'Shows your unsaved colour palette, typography, and brand logo across the whole storefront.',
   saveLabel:'Publish theme & go live →'
  }
 };

 let wpmState={
  open:false,
  mode:'draft',
  device:'desktop',
  origin:'theme',
  category:'All',
  material:'All',
  heroSlideIndex:0,
  openerEl:null
 };

 const safePreviewMediaSrc=raw=>{
  const s=String(raw||'').trim();
  if(!s)return '';
  if(s.startsWith('blob:')||s.startsWith('/uploads/')||s.startsWith('/assets/'))return s;
  try{
   const parsed=new URL(s);
   return parsed.protocol==='https:'?parsed.toString():'';
  }catch{
   return '';
  }
 };

 const getPreviewThemeConfig=isDraft=>{
  const presets=window.storeThemePresets||{};
  const liveCfg={...(presets[publishedThemeState?.theme_preset||'heritage']||presets.heritage||{}),...(publishedThemeState?.theme_config||{})};
  if(!isDraft)return liveCfg;
  const draftCfg={...(presets[draftThemePreset||'heritage']||presets.heritage||{}),...(draftThemeConfig||liveCfg)};
  if($('#productRatioSelect')?.value)draftCfg.product_image_ratio=$('#productRatioSelect').value;
  if($('#productFitSelect')?.value)draftCfg.product_image_fit=$('#productFitSelect').value;
  if($('#heroRatioSelect')?.value)draftCfg.hero_image_ratio=$('#heroRatioSelect').value;
  if($('#bannerRatioSelect')?.value)draftCfg.banner_image_ratio=$('#bannerRatioSelect').value;
  if($('#categoryRatioSelect')?.value)draftCfg.category_image_ratio=$('#categoryRatioSelect').value;
  if($('#logoRatioSelect')?.value)draftCfg.logo_image_ratio=$('#logoRatioSelect').value;
  if($('#logoFitSelect')?.value)draftCfg.logo_image_fit=$('#logoFitSelect').value;
  if($('#storeLogoAltInput')?.value?.trim())draftCfg.logo_alt=$('#storeLogoAltInput').value.trim();
  return draftCfg;
 };

 const getDraftProductEntry=()=>{
  const form=$('#productForm');
  if(!form)return null;
  const name=form.elements.name?.value?.trim()||'';
  const sku=form.elements.sku?.value?.trim()||'';
  const priceRaw=Number(form.elements.price?.value);
  const hasFile=Boolean(productUploadPreviewUrls[0]);
  const editId=form.dataset.productId?Number(form.dataset.productId):null;
  if(!editId&&!name&&!sku&&!(Number.isFinite(priceRaw)&&priceRaw>0)&&!hasFile)return null;
  const catId=Number(form.elements.category_id?.value||0);
  const catObj=(Array.isArray(window.adminCategories)?window.adminCategories:[]).find(c=>Number(c.id)===catId);
  const sortedGallery=[...currentEditingProductImages].sort((a,b)=>(Number(a.sort_order)||0)-(Number(b.sort_order)||0));
  const imgSrc=safePreviewMediaSrc(productUploadPreviewUrls[0]||sortedGallery[0]?.image_path||'');
  const compareRaw=Number(form.elements.compare_at_price?.value);
  const price=Number.isFinite(priceRaw)&&priceRaw>0?priceRaw:0;
  const existingEdited=editId&&Array.isArray(window.adminProducts)?window.adminProducts.find(item=>Number(item.id)===editId):null;
  return {
   id:editId||'draft-product',
   name:name||'Untitled product draft',
   category_name:catObj?.name||'Uncategorized',
   material:form.elements.metal_type?.value||'Brass',
   size:form.elements.size_label?.value?.trim()||'Standard',
   price,
   compare_at_price:Number.isFinite(compareRaw)&&compareRaw>price?compareRaw:null,
   stock:Number(form.elements.stock?.value||0),
   status:form.elements.status?.value||'published',
   primary_image:imgSrc,
   alt_text:form.elements.alt_text?.value?.trim()||name||'Draft product',
   whatsapp_enabled:Boolean(form.elements.whatsapp_enabled?.checked),
   avg_rating:existingEdited&&existingEdited.avg_rating!=null?Number(existingEdited.avg_rating):null,
   review_count:existingEdited?Number(existingEdited.review_count||0):0,
   __isDraft:true,
   __isEdited:Boolean(editId)
  };
 };

 const getPreviewProducts=isDraft=>{
  const saved=Array.isArray(window.adminProducts)?window.adminProducts:[];
  const base=saved.filter(p=>p&&p.status==='published').map(p=>{
   const cat=(Array.isArray(window.adminCategories)?window.adminCategories:[]).find(c=>Number(c.id)===Number(p.category_id));
   return {
    id:p.id,
    name:p.name,
    category_name:p.category_name||cat?.name||'Collection',
    material:p.metal_type||p.material||'Brass',
    size:p.size_label||p.size||'',
    price:Number(p.price||0),
    compare_at_price:p.compare_at_price?Number(p.compare_at_price):null,
    stock:Number(p.stock||0),
    status:p.status,
    primary_image:safePreviewMediaSrc(p.primary_image||p.image||''),
    alt_text:p.image_alt||p.name,
    whatsapp_enabled:Boolean(p.whatsapp_enabled),
    avg_rating:p.avg_rating!=null?Number(p.avg_rating):null,
    review_count:Number(p.review_count||0),
    __isDraft:false
   };
  });
  if(!isDraft)return base;
  const draft=getDraftProductEntry();
  if(!draft)return base;
  if(draft.__isEdited){
   const idx=base.findIndex(item=>Number(item.id)===Number(draft.id));
   if(idx>=0){
    const copy=[...base];
    copy[idx]=draft;
    return copy;
   }
  }
  return [draft,...base];
 };

 const getPreviewHeroSnapshot=isDraft=>{
  const base=isDraft
   ?{...(publishedHeroState||{}),...(currentHeroState||{})}
   :{...(publishedHeroState&&Object.keys(publishedHeroState).length?publishedHeroState:currentHeroState)};
  const slides=Array.isArray(base.slides)?base.slides.filter(s=>s&&s.status==='active'&&s.media_path).map(s=>({
   title:s.title||base.tag_title||'THE HERITAGE EDIT',
   subtitle:s.subtitle||base.tag_subtitle||'Objects with a story',
   cta_label:s.cta_label||base.cta_label||'Explore collection',
   media_src:safePreviewMediaSrc(`${s.media_path}${s.updated_at?`?v=${encodeURIComponent(s.updated_at)}`:''}`),
   is_video:isVideoPath(s.media_path,s.media_type),
   alt:s.media_alt||s.title||base.tag_title||'Hero slide',
   is_draft:false
  })):[];

  if(isDraft){
   const pendingSlideFile=$('#heroSlideMediaInput')?.files?.[0]||null;
   const pendingSlideSrc=safePreviewMediaSrc(heroSlideUploadPreviewUrls[0]||'');
   if(pendingSlideSrc&&($('#heroSlideStatus')?.value||'active')==='active'){
    slides.unshift({
     title:$('#heroSlideTitle')?.value?.trim()||base.tag_title||'NEW HERO SLIDE DRAFT',
     subtitle:$('#heroSlideSubtitle')?.value?.trim()||base.tag_subtitle||'Previewing before saving',
     cta_label:$('#heroSlideCtaLabel')?.value?.trim()||'Shop collection',
     media_src:pendingSlideSrc,
     is_video:Boolean(pendingSlideFile&&isVideoFile(pendingSlideFile)),
     alt:$('#heroSlideMediaAlt')?.value?.trim()||pendingSlideFile?.name||'Draft slide',
     is_draft:true
    });
   }
  }

  let fallbackSrc='';
  let fallbackIsVid=false;
  if(isDraft&&localHeroPreviewUrl){
   fallbackSrc=safePreviewMediaSrc(localHeroPreviewUrl);
   fallbackIsVid=localHeroPreviewIsVideo;
  }else if(base.image_path){
   fallbackSrc=safePreviewMediaSrc(`${base.image_path}${base.updated_at?`?v=${encodeURIComponent(base.updated_at)}`:''}`);
   fallbackIsVid=isVideoPath(base.image_path,base.media_type);
  }
  return {base,slides,fallbackSrc,fallbackIsVid};
 };

 const getPreviewPromoBanners=isDraft=>{
  const saved=(Array.isArray(window.adminBanners)?window.adminBanners:[]).filter(b=>b&&b.status==='active').map(b=>({
   title:b.title||'',
   alt_text:b.alt_text||'',
   cta_label:b.cta_label||(b.target_url?'Shop collection':''),
   target_url:b.target_url||'',
   media_src:safePreviewMediaSrc(b.image_path||''),
   is_video:isVideoPath(b.image_path,b.media_type),
   is_festive:Boolean(b.is_festive),
   is_draft:false
  }));
  if(!isDraft)return saved;
  const form=$('#bannerForm');
  if(!form)return saved;
  const title=form.elements.banner_title?.value?.trim()||'';
  const altText=form.elements.banner_alt_text?.value?.trim()||'';
  const ctaLabel=form.elements.banner_cta_label?.value?.trim()||'';
  const targetUrl=form.elements.banner_target_url?.value?.trim()||'';
  const mediaSrc=safePreviewMediaSrc(localPromoBannerUrl||'');
  const status=form.elements.banner_status?.value||'active';
  if((title||altText||mediaSrc||ctaLabel||targetUrl)&&status!=='inactive'){
   return [{
    title:title||'Promotional banner draft',
    alt_text:altText||(status==='draft'?'Saved as draft (previewing before publish)':''),
    cta_label:ctaLabel||(targetUrl?'Shop collection':''),
    target_url:targetUrl,
    media_src:mediaSrc,
    is_video:localPromoBannerIsVideo,
    is_festive:$('#bannerFestiveToggle')?.dataset?.festive==='yes',
    is_draft:true
   },...saved];
  }
  return saved;
 };

 const renderWebsitePreviewModal=()=>{
  const isDraft=wpmState.mode==='draft';
  const themeCfg=getPreviewThemeConfig(isDraft);
  if(typeof window.applyStoreThemeToElement==='function'){
   window.applyStoreThemeToElement(canvas,themeCfg);
  }
  const defaultLogo=window.storeDefaultLogoPath||'/assets/aistudio/24_Karat_metals__1__c142ce5d.png';
  const savedLogo=safePreviewMediaSrc(typeof window.resolveStoreLogoSrc==='function'?window.resolveStoreLogoSrc(themeCfg,window.storeSettingsData?.updated_at):defaultLogo)||defaultLogo;
  const logoSrc=isDraft&&logoPendingObjectUrl?safePreviewMediaSrc(logoPendingObjectUrl):savedLogo;
  const logoAlt=themeCfg.logo_alt||'24 Karat Metals';

  const originMeta=ORIGIN_LABELS[wpmState.origin]||ORIGIN_LABELS.theme;
  if(titleEl)titleEl.textContent=isDraft?originMeta.title:'Website preview — Live published storefront';
  if(subtitleEl)subtitleEl.textContent=isDraft?originMeta.sub:'Currently showing what customers see live right now.';
  if(saveBtn){
   saveBtn.textContent=originMeta.saveLabel;
   saveBtn.classList.toggle('admin-hidden',!isDraft);
  }

  document.querySelectorAll('[data-wpm-mode]').forEach(btn=>{
   btn.classList.toggle('is-active',btn.dataset.wpmMode===wpmState.mode);
  });
  document.querySelectorAll('[data-wpm-device]').forEach(btn=>{
   btn.classList.toggle('is-active',btn.dataset.wpmDevice===wpmState.device);
  });
  viewport.dataset.device=wpmState.device;

  const activeCategories=(Array.isArray(window.adminCategories)?window.adminCategories:[]).filter(c=>c&&c.status==='active');
  const heroSnap=getPreviewHeroSnapshot(isDraft);
  const hasSlides=heroSnap.slides.length>0;
  if(hasSlides)wpmState.heroSlideIndex=((wpmState.heroSlideIndex%heroSnap.slides.length)+heroSnap.slides.length)%heroSnap.slides.length;
  else wpmState.heroSlideIndex=0;
  const activeSlide=hasSlides?heroSnap.slides[wpmState.heroSlideIndex]:null;

  const heroMediaSrc=activeSlide?activeSlide.media_src:heroSnap.fallbackSrc;
  const heroMediaIsVid=activeSlide?activeSlide.is_video:heroSnap.fallbackIsVid;
  const heroMediaAlt=activeSlide?activeSlide.alt:(heroSnap.base.image_alt||heroSnap.base.tag_title||'Heritage collection');
  const heroTagTitle=activeSlide?activeSlide.title:(heroSnap.base.tag_title||'THE HERITAGE EDIT');
  const heroTagSub=activeSlide?activeSlide.subtitle:(heroSnap.base.tag_subtitle||'Objects with a story');
  const heroCta=activeSlide?activeSlide.cta_label:(heroSnap.base.cta_label||'Explore collection');

  const heroMediaHtml=heroMediaSrc
   ?(heroMediaIsVid
    ?`<video src="${escapeText(heroMediaSrc)}" autoplay muted loop playsinline></video>`
    :`<img src="${escapeText(heroMediaSrc)}" alt="${escapeText(heroMediaAlt)}">`)
   :'';
  const slideNavHtml=heroSnap.slides.length>1
   ?`<button type="button" class="wpm-hero-slide-nav wpm-hero-slide-prev" data-wpm-slide="-1" aria-label="Previous slide">‹</button><button type="button" class="wpm-hero-slide-nav wpm-hero-slide-next" data-wpm-slide="1" aria-label="Next slide">›</button>`
   :'';
  const slideDotsHtml=heroSnap.slides.length>1
   ?`<div class="wpm-slide-dots">${heroSnap.slides.map((_,i)=>`<button type="button" class="${i===wpmState.heroSlideIndex?'is-active':''}" data-wpm-slide-dot="${i}" aria-label="Slide ${i+1}"></button>`).join('')}</div>`
   :'';

  const trustItems=isDraft?currentTrustStrip:(publishedTrustStrip.length===4?publishedTrustStrip:currentTrustStrip);
  const promoBanners=getPreviewPromoBanners(isDraft);
  const allProducts=getPreviewProducts(isDraft);
  const materials=Array.from(new Set(['Brass','Copper',...allProducts.map(p=>p.material).filter(Boolean)]));
  const visibleProducts=allProducts.filter(p=>(wpmState.category==='All'||p.category_name===wpmState.category)&&(wpmState.material==='All'||p.material===wpmState.material)).slice(0,12);

  const shipThreshold=Number(window.adminIntegrationsData?.free_shipping_threshold??window.storeSettingsData?.integrations?.free_shipping_threshold??1999);
  const announcementText=shipThreshold>0
   ?`Free pan-India delivery on orders ${money(shipThreshold)}+ · Handcrafted brass & copper`
   :'Free pan-India delivery on all handcrafted brass & copper orders';

  const promoHtml=promoBanners.length
   ?`<section class="wpm-section">
     <div class="wpm-sec-head"><div><span class="wpm-sec-kicker">FEATURED PROMOTIONS</span><h3>Seasonal &amp; collection banners</h3></div></div>
     <div class="wpm-promo-grid">${promoBanners.map(b=>{
      const m=b.media_src
       ?(b.is_video?`<video src="${escapeText(b.media_src)}" autoplay muted loop playsinline></video>`:`<img src="${escapeText(b.media_src)}" alt="${escapeText(b.alt_text||b.title)}">`)
       :'';
      return `<div class="wpm-promo-card">${m}<div class="wpm-promo-overlay"><strong>${escapeText(b.title)}${b.is_draft?' (Draft preview)':''}</strong>${b.alt_text?`<small>${escapeText(b.alt_text)}</small>`:''}${b.cta_label?`<span class="wpm-promo-cta">${escapeText(b.cta_label)} →</span>`:''}</div></div>`;
     }).join('')}</div>
    </section>`
   :'';

  const catHtml=activeCategories.length
   ?`<section class="wpm-section">
     <div class="wpm-sec-head"><div><span class="wpm-sec-kicker">FIND YOUR FAVOURITE</span><h3>Shop by category</h3></div></div>
     <div class="wpm-cat-grid">${activeCategories.slice(0,8).map(c=>{
      const imgSrc=safePreviewMediaSrc(c.image_path?`${c.image_path}${c.updated_at?`?v=${encodeURIComponent(c.updated_at)}`:''}`:'');
      return `<button type="button" class="wpm-cat-card ${wpmState.category===c.name?'is-active':''}" data-wpm-cat="${escapeText(c.name)}"><div class="wpm-cat-media">${imgSrc?`<img src="${escapeText(imgSrc)}" alt="${escapeText(c.image_alt||c.name)}">`:'<span>✦</span>'}</div><div class="wpm-cat-copy"><strong>${escapeText(c.name)}</strong>${c.description?`<small>${escapeText(c.description)}</small>`:''}</div></button>`;
     }).join('')}</div>
    </section>`
   :'';

  canvas.innerHTML=`
   <div class="wpm-announcement"><span>${escapeText(announcementText)}</span><span>${isDraft?'Previewing unsaved changes':'Live storefront snapshot'}</span></div>
   <header class="wpm-header">
    <div class="wpm-brand"><img class="wpm-brand-logo" src="${escapeText(logoSrc)}" alt="${escapeText(logoAlt)}"></div>
    <div class="wpm-search-pill"><span>Search products, materials, categories…</span><span>⌕</span></div>
    <div class="wpm-header-btns"><span class="wpm-header-chip">♙ Account</span><span class="wpm-header-chip wpm-header-cart">▱ Cart (0)</span></div>
   </header>
   <nav class="wpm-nav" aria-label="Preview categories">
    <button type="button" class="wpm-nav-btn ${wpmState.category==='All'?'is-active':''}" data-wpm-cat="All">All products</button>
    ${activeCategories.map(c=>`<button type="button" class="wpm-nav-btn ${wpmState.category===c.name?'is-active':''}" data-wpm-cat="${escapeText(c.name)}">${escapeText(c.name)}</button>`).join('')}
   </nav>
   <section class="wpm-hero">
    <div class="wpm-hero-copy">
     <span class="wpm-eyebrow">${escapeText(heroSnap.base.eyebrow||'THE ART OF METAL, REIMAGINED')}</span>
     <h2>${escapeText(heroSnap.base.title_line1||'Tradition in every')}<br><em>${escapeText(heroSnap.base.title_emphasis||'beautiful detail.')}</em></h2>
     <p>${escapeText(heroSnap.base.description||'Discover copper and brass treasures, crafted to bring warmth, meaning and enduring beauty into your home.')}</p>
     <div class="wpm-hero-cta-row"><span class="wpm-hero-cta">${escapeText(heroCta)} ↗</span><span class="wpm-hero-note">${escapeText(heroSnap.base.hero_note||'Thoughtfully made. Forever cherished.')}</span></div>
     <div class="wpm-hero-proof"><strong>${escapeText(heroSnap.base.proof_title||'Made for generations')}</strong><span>· ${escapeText(heroSnap.base.proof_subtitle||'Heritage craft, everyday living')}</span></div>
    </div>
    <div class="wpm-hero-art">
     ${heroMediaHtml}${slideNavHtml}
     <div class="wpm-hero-tag"><span><strong>✦ ${escapeText(heroTagTitle)}${activeSlide?.is_draft?' · DRAFT SLIDE':''}</strong><small>${escapeText(heroTagSub)}</small></span>${slideDotsHtml}</div>
    </div>
   </section>
   <section class="wpm-trust">${trustItems.map(item=>`<div class="wpm-trust-item"><span class="wpm-trust-icon">${escapeText(item.icon||'✦')}</span><span><strong>${escapeText(item.title||'')}</strong>${item.subtitle?`<small>${escapeText(item.subtitle)}</small>`:''}</span></div>`).join('')}</section>
   ${promoHtml}
   ${catHtml}
   <section class="wpm-section">
    <div class="wpm-sec-head">
     <div><span class="wpm-sec-kicker">THE 24 KARAT STORE</span><h3>${escapeText(wpmState.category==='All'?'Shop all products':wpmState.category)}${wpmState.material!=='All'?` · ${escapeText(wpmState.material)}`:''}</h3></div>
     <div class="wpm-filter-bar"><div class="wpm-filter-pills"><button type="button" class="wpm-chip ${wpmState.material==='All'?'is-active':''}" data-wpm-mat="All">All materials</button>${materials.map(m=>`<button type="button" class="wpm-chip ${wpmState.material===m?'is-active':''}" data-wpm-mat="${escapeText(m)}">${escapeText(m)}</button>`).join('')}</div></div>
    </div>
    <div class="wpm-prod-grid">${visibleProducts.length?visibleProducts.map(p=>{
     const badgeText=p.__isDraft?(p.__isEdited?'EDITED DRAFT':'UNSAVED DRAFT'):(p.stock===0?'OUT OF STOCK':'CRAFTED FOR YOU');
     const priceHtml=p.price>0?money(p.price):'₹0';
     const oldHtml=p.compare_at_price?`<del>${money(p.compare_at_price)}</del>`:'';
     const revCount=Number(p.review_count||0);
     const revAvg=revCount>0&&p.avg_rating!=null?Number(p.avg_rating):0;
     const revPct=Math.round((Math.max(0,Math.min(5,revAvg))/5)*1000)/10;
     const ratingHtml=`<div class="wpm-prod-rating"><span class="wpm-stars-visual" aria-hidden="true"><span class="wpm-stars-base">★★★★★</span><span class="wpm-stars-fill" style="width:${revPct}%">★★★★★</span></span><span>${revCount>0?`${revAvg.toFixed(1)} (${revCount})`:'No reviews'}</span></div>`;
     return `<article class="wpm-prod-card ${p.__isDraft?'is-draft-highlight':''}">
      <div class="wpm-prod-media">${p.primary_image?`<img src="${escapeText(p.primary_image)}" alt="${escapeText(p.alt_text)}">`:'<span style="font-size:28px;color:#b48742">ॐ</span>'}<span class="wpm-prod-badge ${p.__isDraft?'is-draft':''}">${escapeText(badgeText)}</span></div>
      <div class="wpm-prod-body">
       <div><span class="wpm-prod-meta">${escapeText(p.material)} · ${escapeText(p.category_name)}</span><h4>${escapeText(p.name)}</h4>${ratingHtml}</div>
       <div class="wpm-prod-foot"><span class="wpm-prod-price">${priceHtml}${oldHtml}</span><span class="wpm-prod-add">${p.status==='published'?'ADD +':'DRAFT'}</span></div>
      </div>
     </article>`;
    }).join(''):'<p class="admin-note">No matching products in this filter view.</p>'}</div>
   </section>
   <section class="wpm-story"><div><span>THE 24 KARAT PROMISE</span><strong>Objects that become part of your story.</strong></div><span class="wpm-prod-add">Find your piece ↗</span></section>
   <footer class="wpm-footer"><span>© ${new Date().getFullYear()} 24 Karat Metals. All rights reserved.</span><div class="wpm-footer-links"><span>Shop all</span><span>Categories</span><span>Track order</span><span>FAQs</span><span>Policies</span></div></footer>
  `;
 };

 const openWebsitePreview=(origin,opener)=>{
  wpmState={
   open:true,
   mode:'draft',
   device:wpmState.device||'desktop',
   origin:origin||'theme',
   category:'All',
   material:'All',
   heroSlideIndex:0,
   openerEl:opener||document.activeElement
  };
  modal.classList.remove('admin-hidden');
  document.body.style.overflow='hidden';
  renderWebsitePreviewModal();
  closeBtn?.focus();
 };

 const closeWebsitePreview=()=>{
  if(!wpmState.open)return;
  wpmState.open=false;
  modal.classList.add('admin-hidden');
  document.body.style.overflow='';
  wpmState.openerEl?.focus?.();
 };

 document.addEventListener('click',e=>{
  const trigger=e.target.closest('[data-open-website-preview]');
  if(trigger){
   e.preventDefault();
   openWebsitePreview(trigger.dataset.openWebsitePreview,trigger);
  }
 });

 modal.addEventListener('click',e=>{
  if(e.target===modal){closeWebsitePreview();return;}
  const modeBtn=e.target.closest('[data-wpm-mode]');
  if(modeBtn){wpmState.mode=modeBtn.dataset.wpmMode;renderWebsitePreviewModal();return;}
  const devBtn=e.target.closest('[data-wpm-device]');
  if(devBtn){wpmState.device=devBtn.dataset.wpmDevice;renderWebsitePreviewModal();return;}
  const catBtn=e.target.closest('[data-wpm-cat]');
  if(catBtn){wpmState.category=catBtn.dataset.wpmCat||'All';renderWebsitePreviewModal();return;}
  const matBtn=e.target.closest('[data-wpm-mat]');
  if(matBtn){wpmState.material=matBtn.dataset.wpmMat||'All';renderWebsitePreviewModal();return;}
  const slideNav=e.target.closest('[data-wpm-slide]');
  if(slideNav){wpmState.heroSlideIndex+=Number(slideNav.dataset.wpmSlide)||0;renderWebsitePreviewModal();return;}
  const slideDot=e.target.closest('[data-wpm-slide-dot]');
  if(slideDot){wpmState.heroSlideIndex=Number(slideDot.dataset.wpmSlideDot)||0;renderWebsitePreviewModal();return;}
 });

 closeBtn?.addEventListener('click',closeWebsitePreview);
 saveBtn?.addEventListener('click',()=>{
  const origin=wpmState.origin;
  closeWebsitePreview();
  if(origin==='product'){$('#saveProductButton')?.click();return;}
  if(origin==='hero'){
   if($('#heroSlideMediaInput')?.files?.length)$('#addHeroSlideButton')?.click();
   else $('#saveHeroBannerButton')?.click();
   return;
  }
  if(origin==='banner'){$('#saveBannerButton')?.click();return;}
  $('#publishTheme')?.click();
 });
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&wpmState.open)closeWebsitePreview();
 });
})();

start();
