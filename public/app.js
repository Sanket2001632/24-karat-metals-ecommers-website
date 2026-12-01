let PRODUCTS = [];
const $ = (s,root=document)=>root.querySelector(s);
const $$ = (s,root=document)=>[...root.querySelectorAll(s)];
const state={category:"All",material:"All",query:"",sort:"featured",minPrice:"",maxPrice:"",inStockOnly:false,page:1,cart:loadJSON("24km-cart",[]),wishlist:loadJSON("24km-wishlist",[]),location:localStorage.getItem("24km-location")||"",selectedProduct:null};
let liveCatalogue=false,liveCatalogueTotal=0,catalogOffset=0,searchTotal=0,catalogLoading=true;
let liveCategories=[];
let searchMatches=null,searchTimer=null,searchSequence=0;
const homeTitle=document.title;const homeDescription=document.querySelector('meta[name="description"]')?.content||'';
function loadJSON(key,fallback){try{return JSON.parse(localStorage.getItem(key))||fallback}catch{return fallback}}
function saveState(){localStorage.setItem("24km-cart",JSON.stringify(state.cart));localStorage.setItem("24km-wishlist",JSON.stringify(state.wishlist));window.dispatchEvent(new Event("24km-cart-change"))}
function money(n){return "₹"+Number(n).toLocaleString("en-IN")}
function escapeHTML(v){return String(v).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function normalizeSearch(value){return String(value||'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()}
function productMatchesQuery(product,query){const searchable=normalizeSearch([product.name,product.category,product.material,product.size,product.badge,product.desc,product.description,product.sku,...(product.colors||[])].join(' '));return normalizeSearch(query).split(/\s+/).filter(Boolean).every(term=>searchable.includes(term))}
function productArtMarkup(p,extra=""){return `<div class="product-art ${p.type} ${p.material==="Brass"?"brass-dark":""} ${extra}"><span class="symbol">${p.symbol||'✦'}</span></div>`}
function artHTML(p,extra=""){if(p.image)return `<img class="product-photo ${extra}" src="${escapeHTML(p.image)}" alt="${escapeHTML(p.image_alt||p.name)}" loading="lazy"><div class="product-photo-fallback hidden" aria-hidden="true">${productArtMarkup(p,extra)}</div>`;return productArtMarkup(p,extra)}
function filteredProducts(){const source=state.query&&searchMatches?searchMatches:PRODUCTS;let list=source.filter(p=>(state.category==="All"||p.category===state.category||p.material===state.category)&&(state.material==="All"||p.material===state.material)&&(!state.query||productMatchesQuery(p,state.query))&&(!state.minPrice||p.price>=Number(state.minPrice))&&(!state.maxPrice||p.price<=Number(state.maxPrice))&&(!state.inStockOnly||(p.stock===undefined||Number(p.stock)>0)));if(state.sort==="price-low")list.sort((a,b)=>a.price-b.price);if(state.sort==="price-high")list.sort((a,b)=>b.price-a.price);if(state.sort==="rating")list.sort((a,b)=>((b.rating||0)-(a.rating||0))||((b.reviews||0)-(a.reviews||0)));if(state.sort==="newest")list.sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0));return list}
const WHATSAPP_ICON='<svg class="wa-icon" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.26-1.38a9.87 9.87 0 0 0 4.78 1.22h.01c5.46 0 9.91-4.45 9.91-9.91A9.92 9.92 0 0 0 12.04 2Zm5.77 14.07c-.24.68-1.42 1.3-1.95 1.38-.5.08-1.13.11-1.82-.11-.42-.13-.96-.31-1.66-.61-2.92-1.26-4.82-4.2-4.97-4.39-.14-.2-1.18-1.58-1.18-3.01 0-1.43.75-2.13 1.02-2.42.27-.3.59-.37.78-.37h.56c.18 0 .42-.07.66.5.24.59.82 2.02.89 2.17.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.38-.44.51-.15.15-.3.31-.13.61.18.3.78 1.29 1.67 2.09 1.15 1.03 2.12 1.35 2.42 1.5.3.15.48.13.66-.07.18-.2.75-.88.95-1.18.2-.3.4-.25.67-.15.27.1 1.72.81 2.01.96.3.15.49.22.56.34.07.12.07.7-.17 1.38Z"/></svg>';
function buildWhatsAppUrl(p,opts={}){const digits=String(window.storeWhatsappNumber||'').replace(/[^\d]/g,'');const size=opts.size||p.size||'Standard';const color=opts.color||(Array.isArray(p.colors)&&p.colors[0])||'';const qty=opts.qty?` (Qty: ${opts.qty})`:'';const productUrl=`${location.origin}/product/${encodeURIComponent(p.id)}`;const details=[p.material,size,color].filter(Boolean).join(', ');const msg=`Hi 24 Karat Metals! I would like to customize and buy "${p.name}"${p.sku?` (SKU: ${p.sku})`:''} — ${details}, listed at ${money(p.price)}${qty}. Link: ${productUrl}`;return digits?`https://wa.me/${digits}?text=${encodeURIComponent(msg)}`:`https://wa.me/?text=${encodeURIComponent(msg)}`;}
function getCartQtyForProduct(productId){return state.cart.filter(item=>Number(item.id)===Number(productId)).reduce((sum,item)=>sum+Math.max(0,Number(item.qty)||0),0)}
function productAddButtonHTML(p,animMode=""){
 const inCartQty=getCartQtyForProduct(p.id);
 if(p.stock===0)return `<button type="button" class="add-button" data-add="${p.id}" disabled>SOLD OUT</button>`;
 if(inCartQty>0){
  const atMax=Number.isFinite(p.stock)&&inCartQty>=p.stock;
  const enterClass=animMode==="enter"?" is-entering":"";
  const bumpClass=animMode==="bump"?" is-bumping":"";
  return `<div class="add-button-stepper${enterClass}" data-cart-qty="${inCartQty}"><button type="button" class="qty-step-btn" data-card-dec="${p.id}" aria-label="Remove one ${escapeHTML(p.name)} from cart">−</button><span class="qty-step-val${bumpClass}" aria-live="polite">${inCartQty}</span><button type="button" class="qty-step-btn qty-step-plus" data-add="${p.id}" ${atMax?"disabled":""} aria-label="Add one more ${escapeHTML(p.name)}">+</button></div>`;
 }
 return `<button type="button" class="add-button" data-add="${p.id}"><span>ADD</span><span class="plus">+</span></button>`;
}
function bumpCartBadge(){
 const badge=$("#cartCount");
 if(!badge)return;
 badge.classList.remove("is-bumping");
 void badge.offsetWidth;
 badge.classList.add("is-bumping");
}
function refreshCardAddSlots(productId,animMode=""){
 const selector=productId!=null?`#productGrid [data-add-slot="${Number(productId)}"]`:"#productGrid [data-add-slot]";
 for(const slot of $$(selector)){
  const pid=Number(slot.dataset.addSlot);
  const p=PRODUCTS.find(x=>Number(x.id)===pid);
  if(!p)continue;
  const inCartQty=getCartQtyForProduct(p.id);
  const existingStepper=slot.querySelector(".add-button-stepper");
  if(animMode==="bump"&&inCartQty>0&&p.stock!==0&&existingStepper){
   existingStepper.dataset.cartQty=String(inCartQty);
   const valEl=existingStepper.querySelector(".qty-step-val");
   if(valEl){
    valEl.textContent=String(inCartQty);
    valEl.classList.remove("is-bumping");
    void valEl.offsetWidth;
    valEl.classList.add("is-bumping");
   }
   const plusBtn=existingStepper.querySelector(".qty-step-plus");
   if(plusBtn)plusBtn.disabled=Number.isFinite(p.stock)&&inCartQty>=p.stock;
  }else{
   slot.innerHTML=productAddButtonHTML(p,animMode);
  }
 }
}
function productCard(p){const badgeHTML=p.badge?`<span class="product-badge ${p.badge.includes("POPULAR")||p.badge.includes("BESTSELLER")?"green":""}">${escapeHTML(p.badge)}</span>`:"";const metaCat=[p.material,p.category].filter(Boolean).map(escapeHTML).join(" · ");const sizeHTML=p.size?`<span class="size-label">${escapeHTML(p.size)}</span>`:"";const hasReviews=Number(p.reviews||0)>0;const avgScore=hasReviews&&p.rating!=null?Number(p.rating).toFixed(1):"0.0";const ratingHTML=hasReviews?`<button type="button" class="rating rating-stars-trigger" data-detail-reviews="${p.id}" aria-label="Rated ${avgScore} out of 5 stars from ${p.reviews} ${p.reviews===1?"review":"reviews"}. View reviews">${renderStarsHTML(p.rating||0,"card-rating-stars")}<span class="rating-score">${avgScore}</span><span class="rating-count">(${p.reviews})</span></button>`:`<button type="button" class="rating new-rating rating-stars-trigger" data-detail-reviews="${p.id}" aria-label="No customer reviews yet for ${escapeHTML(p.name)}. Write a review">${renderStarsHTML(0,"card-rating-stars")}<span class="rating-zero">No reviews</span></button>`;return `<article class="product-card" data-id="${p.id}"><div class="product-image ${p.image?"has-photo":""}" style="background:${p.color}" data-detail="${p.id}" role="button" tabindex="0" aria-label="View ${escapeHTML(p.name)}">${badgeHTML}<button type="button" class="wishlist-button ${state.wishlist.includes(p.id)?"active":""}" data-wish="${p.id}" aria-label="${state.wishlist.includes(p.id)?"Remove from":"Add to"} wishlist">${state.wishlist.includes(p.id)?"♥":"♡"}</button>${artHTML(p)}</div><div class="product-info">${metaCat?`<div class="product-category">${metaCat}</div>`:""}<h3 class="product-name" data-detail="${p.id}">${escapeHTML(p.name)}</h3><div class="product-meta">${ratingHTML}${sizeHTML}</div><div class="product-price-row"><div class="price-wrap"><span class="price">${money(p.price)} ${p.oldPrice?`<del class="old-price">${money(p.oldPrice)}</del>`:""}</span><span class="price-note">${p.stock===0?"Currently unavailable":"Inclusive of all taxes"}</span></div><div class="add-slot" data-add-slot="${p.id}">${productAddButtonHTML(p)}</div></div></div></article>`}
const DEFAULT_FILTER_SIDEBAR={
 hierarchy_mode:"material_then_category",
 reveal_children_on_select:true,
 hide_empty_children:true,
 show_counts:true,
 sections:[
  {id:"categories",title:"Shop by category",enabled:true,all_label:"All departments",in_stock_label:""},
  {id:"material",title:"Material",enabled:true,all_label:"All materials",in_stock_label:""},
  {id:"price",title:"Price",enabled:true,all_label:"",in_stock_label:""},
  {id:"availability",title:"Availability",enabled:true,all_label:"",in_stock_label:"In stock"}
 ],
 materials:[
  {value:"Brass",label:"Brass",enabled:true},
  {value:"Copper",label:"Copper",enabled:true}
 ],
 category_overrides:{},
 nested_categories_by_material:{},
 nested_materials_by_category:{}
};
let liveFilterFacets=null;
const collapsedTreeBranches=new Set();
function isTreeBranchExpanded(key){return !collapsedTreeBranches.has(key);}
const STORE_DELIVERY_LABELS={manual:"Store Dispatch",shiprocket:"Shiprocket",delhivery:"Delhivery",bluedart:"Blue Dart"};
const STORE_GATEWAY_LABELS={cod_only:"Cash on Delivery (COD)",upi_manual:"Direct UPI",razorpay:"Razorpay",stripe:"Stripe",cashfree:"Cashfree Payments"};
function getStoreShippingRules(){
 const cfg=window.storeSettingsData?.integrations||{};
 const freeRaw=Number(cfg.free_shipping_threshold);
 const feeRaw=Number(cfg.shipping_fee);
 const deliveryPartner=String(cfg.delivery_partner||"manual").trim()||"manual";
 const paymentGateway=String(cfg.payment_gateway||"cod_only").trim()||"cod_only";
 return {
  freeThreshold:Number.isFinite(freeRaw)&&freeRaw>=0?Math.round(freeRaw):1999,
  shippingFee:Number.isFinite(feeRaw)&&feeRaw>=0?Math.round(feeRaw):99,
  estimatedDelivery:String(cfg.estimated_delivery_text||"3–6 business days").trim()||"3–6 business days",
  paymentLabel:String(cfg.payment_display_label||"Cash on Delivery (COD)").trim()||"Cash on Delivery (COD)",
  codEnabled:cfg.cod_enabled!==false,
  onlinePaymentEnabled:Boolean(cfg.online_payment_enabled),
  paymentGateway,
  paymentGatewayLabel:STORE_GATEWAY_LABELS[paymentGateway]||paymentGateway,
  deliveryPartner,
  deliveryPartnerLabel:STORE_DELIVERY_LABELS[deliveryPartner]||"Store Dispatch",
  upiVpa:String(cfg.upi_vpa||"").trim()
 };
}
function syncStoreSettingsData(data){
 if(!data||typeof data!=="object")return;
 window.storeSettingsData=data;
 if(typeof window.applyStoreTheme==="function")window.applyStoreTheme(data.theme_config||data.theme_preset);
 window.storeWhatsappNumber=String(data.whatsapp_number||"").replace(/[^\d]/g,"");
 syncContactLink();
 if(data.trust_strip)renderTrustStrip(data.trust_strip);
 if(typeof document!=="undefined"){
  if(Array.isArray(liveCategories)&&liveCategories.length){
   applyLiveCategories(liveCategories);
  }else{
   syncMaterialDropdownFromConfig();
  }
  if(liveCatalogue||PRODUCTS.length){
   renderSidebarFilters();
  }
  if(typeof renderCart==="function")renderCart();
  window.dispatchEvent(new CustomEvent("24km-settings-updated",{detail:data}));
 }
}
async function fetchStoreSettings(){
 try{
  const res=await fetch("/api/store-settings",{cache:"no-store",headers:{Accept:"application/json"}});
  if(!res.ok)return null;
  const json=await res.json().catch(()=>null);
  if(json?.success&&json.data){syncStoreSettingsData(json.data);return json.data;}
 }catch{}
 return null;
}
function getFilterSidebarConfig(){
 const raw=window.storeSettingsData?.filter_sidebar;
 if(!raw||typeof raw!=="object")return DEFAULT_FILTER_SIDEBAR;
 const sections=Array.isArray(raw.sections)&&raw.sections.length?raw.sections:DEFAULT_FILTER_SIDEBAR.sections;
 const materials=Array.isArray(raw.materials)&&raw.materials.length?raw.materials:DEFAULT_FILTER_SIDEBAR.materials;
 return {
  hierarchy_mode:["flat","material_then_category","category_then_material"].includes(raw.hierarchy_mode)?raw.hierarchy_mode:"flat",
  reveal_children_on_select:typeof raw.reveal_children_on_select==="boolean"?raw.reveal_children_on_select:true,
  hide_empty_children:typeof raw.hide_empty_children==="boolean"?raw.hide_empty_children:true,
  show_counts:typeof raw.show_counts==="boolean"?raw.show_counts:true,
  sections,
  materials,
  category_overrides:(raw.category_overrides&&typeof raw.category_overrides==="object")?raw.category_overrides:{},
  nested_categories_by_material:(raw.nested_categories_by_material&&typeof raw.nested_categories_by_material==="object")?raw.nested_categories_by_material:{},
  nested_materials_by_category:(raw.nested_materials_by_category&&typeof raw.nested_materials_by_category==="object")?raw.nested_materials_by_category:{}
 };
}
function getEnabledMaterials(){
 return getFilterSidebarConfig().materials.filter(m=>m&&m.enabled&&String(m.value||"").trim());
}
function findConfiguredMaterial(nameOrSlug){
 const q=String(nameOrSlug||"").trim().toLowerCase();
 if(!q||q==="all")return null;
 const qSlug=categorySlug(q);
 const list=getFilterSidebarConfig().materials||[];
 const found=list.find(m=>{
  const val=String(m?.value||"").trim();
  const lbl=String(m?.label||"").trim();
  return val.toLowerCase()===q||(lbl&&lbl.toLowerCase()===q)||(val&&categorySlug(val)===qSlug);
 });
 if(found)return found;
 if(q==="brass"||qSlug==="brass")return {value:"Brass",label:"Brass",enabled:true};
 if(q==="copper"||qSlug==="copper")return {value:"Copper",label:"Copper",enabled:true};
 return null;
}
function productMatchesCategoryFilter(p,cat){
 if(!cat||cat==="All")return true;
 return p.category===cat||p.material===cat;
}
function getSidebarCategoriesList(){
 const cfg=getFilterSidebarConfig();
 const overrides=cfg.category_overrides||{};
 const base=(Array.isArray(liveCategories)&&liveCategories.length?liveCategories.map((c,i)=>({name:c.name,order:Number(c.display_order??i)})):[]);
 return base.map((c,idx)=>{
  const ov=overrides[c.name]||{};
  return {
   name:c.name,
   displayLabel:(typeof ov.label==="string"&&ov.label.trim())?ov.label.trim():c.name,
   enabled:typeof ov.enabled==="boolean"?ov.enabled:true,
   order:Number.isFinite(Number(ov.order))&&ov.order!==null?Number(ov.order):(Number.isFinite(c.order)?c.order:idx+1),
   idx
  };
 }).filter(c=>c.enabled).sort((a,b)=>(a.order-b.order)||(a.idx-b.idx));
}
function countFacetProducts({category="All",material="All"}={}){
 const hasExtraFilters=Boolean(state.query||state.minPrice||state.maxPrice||state.inStockOnly);
 if(!hasExtraFilters&&Array.isArray(liveFilterFacets)&&liveFilterFacets.length&&liveCatalogueTotal>PRODUCTS.length){
  return liveFilterFacets.reduce((sum,row)=>{
   if(category!=="All"&&row.category!==category&&row.material!==category)return sum;
   if(material!=="All"&&row.material!==material)return sum;
   return sum+Number(row.count||0);
  },0);
 }
 const source=state.query&&searchMatches?searchMatches:PRODUCTS;
 return source.filter(p=>
  productMatchesCategoryFilter(p,category)&&
  (material==="All"||p.material===material)&&
  (!state.query||productMatchesQuery(p,state.query))&&
  (!state.minPrice||p.price>=Number(state.minPrice))&&
  (!state.maxPrice||p.price<=Number(state.maxPrice))&&
  (!state.inStockOnly||(p.stock===undefined||Number(p.stock)>0))
 ).length;
}
function syncMaterialDropdownFromConfig(){
 const cfg=getFilterSidebarConfig();
 const sel=$("#materialFilter");
 if(!sel)return;
 const matSec=cfg.sections.find(s=>s.id==="material")||{all_label:"All materials"};
 const opts=[`<option value="All">${escapeHTML(matSec.all_label||"All materials")}</option>`]
  .concat(cfg.materials.filter(m=>m.enabled).map(m=>`<option value="${escapeHTML(m.value)}">${escapeHTML(m.label||m.value)}</option>`));
 sel.innerHTML=opts.join("");
 sel.value=[...sel.options].some(o=>o.value===state.material)?state.material:"All";
}
function renderSidebarFilters(){
 const body=$("#marketplaceSidebar .filter-drawer-body");
 if(!body)return;
 const cfg=getFilterSidebarConfig();
 syncMaterialDropdownFromConfig();
 let catBlock=$(".filter-block-categories",body);
 let matBlock=$(".filter-block-material",body);
 let hierBlock=$(".filter-block-hierarchy",body);
 const priceBlock=$("#priceFilterForm",body);
 const availBlock=$(".filter-block-availability",body);
 if(!catBlock){catBlock=document.createElement("div");catBlock.className="filter-block filter-block-categories";}
 if(!matBlock){matBlock=document.createElement("div");matBlock.className="filter-block filter-block-material";}
 if(!hierBlock){hierBlock=document.createElement("div");hierBlock.className="filter-block filter-block-hierarchy hidden";}

 const catSec=cfg.sections.find(s=>s.id==="categories")||{id:"categories",title:"Shop by category",enabled:true,all_label:"All departments"};
 const matSec=cfg.sections.find(s=>s.id==="material")||{id:"material",title:"Material",enabled:true,all_label:"All materials"};
 const cats=getSidebarCategoriesList();
 const mats=cfg.materials.filter(m=>m.enabled);
 const showCounts=Boolean(cfg.show_counts);
 const countBadge=n=>showCounts?`<span class="filter-count">(${Number(n)})</span>`:"";

 const nestedCatsForMat=matVal=>{
  const custom=cfg.nested_categories_by_material?.[matVal];
  if(!Array.isArray(custom))return cats;
  const byName=new Map(cats.map(c=>[c.name,c]));
  return custom.map(n=>byName.get(n)).filter(Boolean);
 };
 const nestedMatsForCat=catName=>{
  const custom=cfg.nested_materials_by_category?.[catName];
  if(!Array.isArray(custom))return mats;
  const byVal=new Map(mats.map(m=>[m.value,m]));
  return custom.map(v=>byVal.get(v)).filter(Boolean);
 };

 const renderHierarchyMarkup=()=>{
  if(cfg.hierarchy_mode==="material_then_category"){
   const activeMat=state.material!=="All"?mats.find(m=>m.value===state.material)||{value:state.material,label:state.material}:null;
   if(cfg.reveal_children_on_select&&activeMat){
    const matCount=countFacetProducts({material:activeMat.value});
    const visibleCats=nestedCatsForMat(activeMat.value).map(c=>({...c,count:countFacetProducts({category:c.name,material:activeMat.value})}))
     .filter(c=>!cfg.hide_empty_children||c.count>0||c.name===state.category);
    const activeCatObj=state.category!=="All"?(visibleCats.find(c=>c.name===state.category)||{name:state.category,displayLabel:state.category}):null;
    const matLabel=activeMat.label||activeMat.value;
    return `<h3>${escapeHTML(matSec.title)}</h3>
     <div class="filter-hierarchy-tree" role="tree" aria-label="${escapeHTML(matSec.title)} hierarchy">
      <button type="button" class="filter-hierarchy-back" data-side-material="All" data-reset-hierarchy="1" role="treeitem"><span aria-hidden="true">‹</span> ${escapeHTML(matSec.all_label||"All materials")}</button>
      <button type="button" class="filter-hierarchy-parent ${state.category==="All"?"active":"is-ancestor"}" data-side-material="${escapeHTML(activeMat.value)}" data-clear-child-category="1" role="treeitem" aria-expanded="true" ${state.category==="All"?'aria-current="true"':""}><span>${escapeHTML(matLabel)}</span>${countBadge(matCount)}</button>
      ${activeCatObj?`<div class="filter-hierarchy-context" aria-live="polite"><span>Viewing <strong>${escapeHTML(matLabel)}</strong> › <strong>${escapeHTML(activeCatObj.displayLabel)}</strong></span><button type="button" class="filter-mini-clear" data-side-cat="All" data-preserve-material="1">All ${escapeHTML(matLabel)}</button></div>`:""}
      <div class="filter-hierarchy-children" role="group" aria-label="${escapeHTML(catSec.title)} in ${escapeHTML(matLabel)}">
       <div class="filter-hierarchy-child-title">${escapeHTML(catSec.title||"Categories")}</div>
       <button type="button" class="filter-hierarchy-child ${state.category==="All"?"active":""}" data-side-cat="All" data-preserve-material="1" role="treeitem" ${state.category==="All"?'aria-current="true"':""}><span>All ${escapeHTML(matLabel)}</span>${countBadge(matCount)}</button>
       ${visibleCats.map(c=>`<button type="button" class="filter-hierarchy-child ${state.category===c.name?"active":""}" data-side-cat="${escapeHTML(c.name)}" data-preserve-material="1" role="treeitem" aria-pressed="${state.category===c.name?"true":"false"}" ${state.category===c.name?'aria-current="true"':""}><span>${escapeHTML(c.displayLabel)}</span>${countBadge(c.count)}</button>`).join("")}
      </div>
     </div>`;
   }
   const totalAll=countFacetProducts({});
   const activeCatChip=(cfg.reveal_children_on_select&&state.category!=="All")?`<div class="filter-hierarchy-active-note"><span>Department: <strong>${escapeHTML(state.category)}</strong></span><button type="button" class="filter-mini-clear" data-side-cat="All">Show all</button></div>`:"";
   return `<h3>${escapeHTML(matSec.title)}</h3>
    ${activeCatChip}
    <div class="filter-hierarchy-tree" role="tree" aria-label="${escapeHTML(matSec.title)} hierarchy">
     <button type="button" class="filter-tree-root ${state.material==="All"&&state.category==="All"?"active":""}" data-side-material="All" data-reset-hierarchy="1" role="treeitem" aria-pressed="${state.material==="All"&&state.category==="All"?"true":"false"}" ${state.material==="All"&&state.category==="All"?'aria-current="true"':""}><span>${escapeHTML(matSec.all_label||"All materials")}</span>${countBadge(totalAll)}</button>
     ${mats.map(m=>{
      const mCount=countFacetProducts({material:m.value});
      const branchKey=`material:${m.value}`;
      const isSelectedParent=state.material===m.value;
      const expanded=!cfg.reveal_children_on_select&&(isSelectedParent||isTreeBranchExpanded(branchKey));
      const childCats=!cfg.reveal_children_on_select?nestedCatsForMat(m.value).map(c=>({...c,count:countFacetProducts({category:c.name,material:m.value})})).filter(c=>!cfg.hide_empty_children||c.count>0||(isSelectedParent&&c.name===state.category)):[];
      const toggleBtn=(!cfg.reveal_children_on_select&&childCats.length)?`<button type="button" class="filter-tree-toggle" data-tree-toggle="${escapeHTML(branchKey)}" aria-expanded="${expanded?"true":"false"}" aria-label="${expanded?"Collapse":"Expand"} ${escapeHTML(m.label||m.value)}">${expanded?"▾":"▸"}</button>`:"";
      const childHTML=(!cfg.reveal_children_on_select&&expanded&&childCats.length)?`<div class="filter-hierarchy-children filter-hierarchy-inline" role="group" aria-label="${escapeHTML(catSec.title)} in ${escapeHTML(m.label||m.value)}">${childCats.map(c=>{const isChildActive=isSelectedParent&&state.category===c.name;return `<button type="button" class="filter-hierarchy-child ${isChildActive?"active":""}" data-side-combo-material="${escapeHTML(m.value)}" data-side-combo-category="${escapeHTML(c.name)}" role="treeitem" aria-pressed="${isChildActive?"true":"false"}" ${isChildActive?'aria-current="true"':""}><span>${escapeHTML(c.displayLabel)}</span>${countBadge(c.count)}</button>`;}).join("")}</div>`:"";
      const nodeCls=cfg.reveal_children_on_select?"filter-tree-node":`filter-tree-node is-inline ${isSelectedParent&&state.category==="All"?"active":(isSelectedParent?"is-ancestor":"")}`;
      return `<div class="filter-tree-branch" role="treeitem" aria-expanded="${cfg.reveal_children_on_select?"false":(expanded?"true":"false")}"><div class="filter-tree-branch-row">${toggleBtn}<button type="button" class="${nodeCls}" data-side-material="${escapeHTML(m.value)}" ${!cfg.reveal_children_on_select?'data-clear-child-category="1"':""} ${isSelectedParent&&state.category==="All"?'aria-current="true"':""}><span>${escapeHTML(m.label||m.value)}</span>${countBadge(mCount)}</button></div>${childHTML}</div>`;
     }).join("")}
    </div>`;
  }
  if(cfg.hierarchy_mode==="category_then_material"){
   const activeCatObj=state.category!=="All"?(cats.find(c=>c.name===state.category)||{name:state.category,displayLabel:state.category}):null;
   if(cfg.reveal_children_on_select&&activeCatObj){
    const catCount=countFacetProducts({category:activeCatObj.name});
    const visibleMats=nestedMatsForCat(activeCatObj.name).map(m=>({...m,count:countFacetProducts({category:activeCatObj.name,material:m.value})}))
     .filter(m=>!cfg.hide_empty_children||m.count>0||m.value===state.material);
    const activeMatObj=state.material!=="All"?(visibleMats.find(m=>m.value===state.material)||{value:state.material,label:state.material}):null;
    return `<h3>${escapeHTML(catSec.title)}</h3>
     <div class="filter-hierarchy-tree" role="tree" aria-label="${escapeHTML(catSec.title)} hierarchy">
      <button type="button" class="filter-hierarchy-back" data-side-cat="All" data-reset-hierarchy="1" role="treeitem"><span aria-hidden="true">‹</span> ${escapeHTML(catSec.all_label||"All departments")}</button>
      <button type="button" class="filter-hierarchy-parent ${state.material==="All"?"active":"is-ancestor"}" data-side-cat="${escapeHTML(activeCatObj.name)}" data-clear-child-material="1" role="treeitem" aria-expanded="true" ${state.material==="All"?'aria-current="true"':""}><span>${escapeHTML(activeCatObj.displayLabel)}</span>${countBadge(catCount)}</button>
      ${activeMatObj?`<div class="filter-hierarchy-context" aria-live="polite"><span>Viewing <strong>${escapeHTML(activeCatObj.displayLabel)}</strong> › <strong>${escapeHTML(activeMatObj.label||activeMatObj.value)}</strong></span><button type="button" class="filter-mini-clear" data-side-material="All" data-preserve-category="1">All materials</button></div>`:""}
      <div class="filter-hierarchy-children" role="group" aria-label="${escapeHTML(matSec.title)} in ${escapeHTML(activeCatObj.displayLabel)}">
       <div class="filter-hierarchy-child-title">${escapeHTML(matSec.title||"Material")}</div>
       <button type="button" class="filter-hierarchy-child ${state.material==="All"?"active":""}" data-side-material="All" data-preserve-category="1" role="treeitem" ${state.material==="All"?'aria-current="true"':""}><span>${escapeHTML(matSec.all_label||"All materials")}</span>${countBadge(catCount)}</button>
       ${visibleMats.map(m=>`<button type="button" class="filter-hierarchy-child ${state.material===m.value?"active":""}" data-side-material="${escapeHTML(m.value)}" data-preserve-category="1" role="treeitem" aria-pressed="${state.material===m.value?"true":"false"}" ${state.material===m.value?'aria-current="true"':""}><span>${escapeHTML(m.label||m.value)}</span>${countBadge(m.count)}</button>`).join("")}
      </div>
     </div>`;
   }
   const totalAll=countFacetProducts({});
   const activeMatChip=(cfg.reveal_children_on_select&&state.material!=="All")?`<div class="filter-hierarchy-active-note"><span>Material: <strong>${escapeHTML(state.material)}</strong></span><button type="button" class="filter-mini-clear" data-side-material="All">Show all</button></div>`:"";
   return `<h3>${escapeHTML(catSec.title)}</h3>
    ${activeMatChip}
    <div class="filter-hierarchy-tree" role="tree" aria-label="${escapeHTML(catSec.title)} hierarchy">
     <button type="button" class="filter-tree-root ${state.category==="All"&&state.material==="All"?"active":""}" data-side-cat="All" data-reset-hierarchy="1" role="treeitem" aria-pressed="${state.category==="All"&&state.material==="All"?"true":"false"}" ${state.category==="All"&&state.material==="All"?'aria-current="true"':""}><span>${escapeHTML(catSec.all_label||"All departments")}</span>${countBadge(totalAll)}</button>
     ${cats.map(c=>{
      const cCount=countFacetProducts({category:c.name});
      const branchKey=`category:${c.name}`;
      const isSelectedParent=state.category===c.name;
      const expanded=!cfg.reveal_children_on_select&&(isSelectedParent||isTreeBranchExpanded(branchKey));
      const childMats=!cfg.reveal_children_on_select?nestedMatsForCat(c.name).map(m=>({...m,count:countFacetProducts({category:c.name,material:m.value})})).filter(m=>!cfg.hide_empty_children||m.count>0||(isSelectedParent&&m.value===state.material)):[];
      const toggleBtn=(!cfg.reveal_children_on_select&&childMats.length)?`<button type="button" class="filter-tree-toggle" data-tree-toggle="${escapeHTML(branchKey)}" aria-expanded="${expanded?"true":"false"}" aria-label="${expanded?"Collapse":"Expand"} ${escapeHTML(c.displayLabel)}">${expanded?"▾":"▸"}</button>`:"";
      const childHTML=(!cfg.reveal_children_on_select&&expanded&&childMats.length)?`<div class="filter-hierarchy-children filter-hierarchy-inline" role="group" aria-label="${escapeHTML(matSec.title)} in ${escapeHTML(c.displayLabel)}">${childMats.map(m=>{const isChildActive=isSelectedParent&&state.material===m.value;return `<button type="button" class="filter-hierarchy-child ${isChildActive?"active":""}" data-side-combo-category="${escapeHTML(c.name)}" data-side-combo-material="${escapeHTML(m.value)}" role="treeitem" aria-pressed="${isChildActive?"true":"false"}" ${isChildActive?'aria-current="true"':""}><span>${escapeHTML(m.label||m.value)}</span>${countBadge(m.count)}</button>`;}).join("")}</div>`:"";
      const nodeCls=cfg.reveal_children_on_select?"filter-tree-node":`filter-tree-node is-inline ${isSelectedParent&&state.material==="All"?"active":(isSelectedParent?"is-ancestor":"")}`;
      return `<div class="filter-tree-branch" role="treeitem" aria-expanded="${cfg.reveal_children_on_select?"false":(expanded?"true":"false")}"><div class="filter-tree-branch-row">${toggleBtn}<button type="button" class="${nodeCls}" data-side-cat="${escapeHTML(c.name)}" ${!cfg.reveal_children_on_select?'data-clear-child-material="1"':""} ${isSelectedParent&&state.material==="All"?'aria-current="true"':""}><span>${escapeHTML(c.displayLabel)}</span>${countBadge(cCount)}</button></div>${childHTML}</div>`;
     }).join("")}
    </div>`;
  }
  return "";
 };

 const isHierarchical=cfg.hierarchy_mode!=="flat";
 const activeEl=document.activeElement;
 let focusHint=null;
 if(activeEl&&hierBlock.contains(activeEl)){
  if(activeEl.dataset.treeToggle)focusHint=`[data-tree-toggle="${CSS.escape(activeEl.dataset.treeToggle)}"]`;
  else if(activeEl.dataset.sideComboCategory&&activeEl.dataset.sideComboMaterial)focusHint=`[data-side-combo-material="${CSS.escape(activeEl.dataset.sideComboMaterial)}"][data-side-combo-category="${CSS.escape(activeEl.dataset.sideComboCategory)}"]`;
  else if(activeEl.dataset.sideCat&&activeEl.dataset.resetHierarchy!=="1")focusHint=`[data-side-cat="${CSS.escape(activeEl.dataset.sideCat)}"]`;
  else if(activeEl.dataset.sideMaterial&&activeEl.dataset.resetHierarchy!=="1")focusHint=`[data-side-material="${CSS.escape(activeEl.dataset.sideMaterial)}"]`;
  else if(activeEl.dataset.resetHierarchy==="1")focusHint='.filter-tree-root, .filter-hierarchy-back';
 }
 let hierarchyPlaced=false;
 body.innerHTML="";
 for(const sec of cfg.sections){
  if(sec.id==="categories"||sec.id==="material"){
   if(isHierarchical){
    if(!hierarchyPlaced){
     hierarchyPlaced=true;
     hierBlock.classList.remove("hidden");
     hierBlock.innerHTML=renderHierarchyMarkup();
     body.appendChild(hierBlock);
    }
    continue;
   }
   if(sec.id==="categories"){
    catBlock.classList.toggle("hidden",!sec.enabled);
    if(sec.enabled){
     const allCount=countFacetProducts({material:state.material});
     catBlock.innerHTML=`<h3>${escapeHTML(sec.title)}</h3><button type="button" class="${state.category==="All"?"active":""}" data-category="All" aria-pressed="${state.category==="All"?"true":"false"}"><span>${escapeHTML(sec.all_label||"All departments")}</span>${countBadge(allCount)}</button>`+
      cats.map(c=>{
       const cnt=countFacetProducts({category:c.name,material:state.material});
       return `<button type="button" class="${state.category===c.name?"active":""}" data-category="${escapeHTML(c.name)}" aria-pressed="${state.category===c.name?"true":"false"}"><span>${escapeHTML(c.displayLabel)}</span>${countBadge(cnt)}</button>`;
      }).join("");
    }
    body.appendChild(catBlock);
   }else{
    matBlock.classList.toggle("hidden",!sec.enabled);
    if(sec.enabled){
     const allCount=countFacetProducts({category:state.category});
     matBlock.innerHTML=`<h3>${escapeHTML(sec.title)}</h3>
      <label class="filter-option"><input type="radio" name="sideMaterial" value="All" ${state.material==="All"?"checked":""}><span>${escapeHTML(sec.all_label||"All materials")}</span>${countBadge(allCount)}</label>`+
      mats.map(m=>{
       const cnt=countFacetProducts({category:state.category,material:m.value});
       return `<label class="filter-option"><input type="radio" name="sideMaterial" value="${escapeHTML(m.value)}" ${state.material===m.value?"checked":""}><span>${escapeHTML(m.label||m.value)}</span>${countBadge(cnt)}</label>`;
      }).join("");
    }
    body.appendChild(matBlock);
   }
  }else if(sec.id==="price"&&priceBlock){
   const h3=$("h3",priceBlock);if(h3)h3.textContent=sec.title||"Price";
   priceBlock.classList.toggle("hidden",!sec.enabled);
   body.appendChild(priceBlock);
  }else if(sec.id==="availability"&&availBlock){
   const h3=$("h3",availBlock);if(h3)h3.textContent=sec.title||"Availability";
   const lbl=$(".filter-option span",availBlock);if(lbl)lbl.textContent=sec.in_stock_label||"In stock";
   availBlock.classList.toggle("hidden",!sec.enabled);
   body.appendChild(availBlock);
  }
 }
 if(!isHierarchical){hierBlock.classList.add("hidden");}
 else if(focusHint){
  const target=hierBlock.querySelector(focusHint)||hierBlock.querySelector(".filter-hierarchy-parent, .filter-tree-root, .filter-tree-node");
  if(target&&document.activeElement!==target)target.focus({preventScroll:true});
 }
}
function syncFilterUI(resultCount){$$(".marketplace-sidebar [data-category]").forEach(b=>{const active=b.dataset.category===state.category;b.classList.toggle("active",active);b.setAttribute("aria-pressed",active?"true":"false");});const sideMatRadio=$(`input[name=sideMaterial][value="${state.material}"]`);if(sideMatRadio)sideMatRadio.checked=true;const matSel=$("#materialFilter");if(matSel&&[...matSel.options].some(o=>o.value===state.material))matSel.value=state.material;const activeCount=(state.category!=="All"?1:0)+(state.material!=="All"?1:0)+(state.minPrice||state.maxPrice?1:0)+(state.inStockOnly?1:0)+(state.query?1:0);const badge=$("#mobileFilterCount");if(badge){badge.textContent=String(activeCount);badge.classList.toggle("hidden",activeCount===0);}const clearBtn=$("#clearFilters");if(clearBtn)clearBtn.classList.toggle("has-active",activeCount>0||state.sort!=="featured");const applyMobileBtn=$("#applyMobileFilters");if(applyMobileBtn&&typeof resultCount==="number"){applyMobileBtn.textContent=`Show ${resultCount} ${resultCount===1?"item":"items"}`;}}
function getCatalogMaxPrice(){const prices=PRODUCTS.map(p=>Number(p.price)).filter(n=>Number.isFinite(n)&&n>0);const rawMax=prices.length?Math.max(...prices):5000;const maxBound=Math.max(2500,Math.ceil(rawMax/500)*500);return {maxBound,step:50};}
function syncPriceSliderFromState(){const minRange=$("#minPriceRange"),maxRange=$("#maxPriceRange"),fill=$("#priceSliderFill"),minLabel=$("#priceRangeMinLabel"),maxLabel=$("#priceRangeMaxLabel");if(!minRange||!maxRange||!fill)return;const {maxBound,step}=getCatalogMaxPrice();minRange.min="0";minRange.max=String(maxBound);minRange.step=String(step);maxRange.min="0";maxRange.max=String(maxBound);maxRange.step=String(step);let minVal=state.minPrice!==""&&Number.isFinite(Number(state.minPrice))?Math.max(0,Math.min(maxBound,Number(state.minPrice))):0;let maxVal=state.maxPrice!==""&&Number.isFinite(Number(state.maxPrice))?Math.max(0,Math.min(maxBound,Number(state.maxPrice))):maxBound;if(minVal>maxVal)minVal=maxVal;minRange.value=String(minVal);maxRange.value=String(maxVal);if(minVal>=maxBound*0.85){minRange.style.zIndex="4";maxRange.style.zIndex="3";}else{minRange.style.zIndex="3";maxRange.style.zIndex="4";}const leftPct=(minVal/maxBound)*100;const rightPct=(maxVal/maxBound)*100;fill.style.left=`${leftPct}%`;fill.style.width=`${Math.max(0,rightPct-leftPct)}%`;if(minLabel)minLabel.textContent=money(minVal);if(maxLabel){if(state.maxPrice!==""&&Number.isFinite(Number(state.maxPrice)))maxLabel.textContent=money(Number(state.maxPrice));else maxLabel.textContent=maxVal>=maxBound?`${money(maxBound)}+`:money(maxVal);}}
function openFilterDrawer(){const sidebar=$("#marketplaceSidebar"),backdrop=$("#filterDrawerBackdrop"),toggle=$("#openFiltersButton");if(!sidebar)return;sidebar.classList.add("open");backdrop?.classList.remove("hidden");toggle?.setAttribute("aria-expanded","true");document.body.classList.add("modal-open");$("#closeFiltersButton")?.focus();}
function closeFilterDrawer(){const sidebar=$("#marketplaceSidebar"),backdrop=$("#filterDrawerBackdrop"),toggle=$("#openFiltersButton");if(!sidebar)return;sidebar.classList.remove("open");backdrop?.classList.add("hidden");toggle?.setAttribute("aria-expanded","false");if(!$$(".modal").some(m=>!m.classList.contains("hidden"))&&!$("#cartDrawer")?.classList.contains("open"))document.body.classList.remove("modal-open");}
function renderProducts(){const all=filteredProducts(),size=12,total=state.query&&searchMatches?searchTotal:state.category==="All"&&state.material==="All"&&!state.minPrice&&!state.maxPrice&&!state.inStockOnly?liveCatalogueTotal:all.length,pages=Math.max(1,Math.ceil((total||all.length)/size)),page=Math.min(state.page,pages),shown=all.slice((page-1)*size,page*size),canLoadMore=state.query?Boolean(searchMatches&&searchMatches.length<searchTotal):liveCatalogue&&catalogOffset<liveCatalogueTotal;state.page=page;$("#productGrid").innerHTML=shown.map(productCard).join("");const emptyEl=$("#emptyState");const hasActiveFilters=Boolean(state.query||state.category!=="All"||state.material!=="All"||state.minPrice||state.maxPrice||state.inStockOnly);if(emptyEl){emptyEl.classList.toggle("hidden",catalogLoading||all.length>0||canLoadMore);if(!catalogLoading&&all.length===0&&!canLoadMore){const emptyTitle=emptyEl.querySelector("h3"),emptyCopy=emptyEl.querySelector("p"),clearEmptyBtn=$("#clearEmptyFilters");if(PRODUCTS.length===0&&!hasActiveFilters){if(emptyTitle)emptyTitle.textContent="No products available yet";if(emptyCopy)emptyCopy.textContent="Products added in Store Admin will appear here.";clearEmptyBtn?.classList.add("hidden");}else{if(emptyTitle)emptyTitle.textContent="No products found";if(emptyCopy)emptyCopy.textContent="Try another search or clear your filters.";clearEmptyBtn?.classList.remove("hidden");}}}const pager=$("#productPagination");if(pager){const maxPages=state.query&&searchMatches?pages:state.category==="All"&&state.material==="All"&&!state.minPrice&&!state.maxPrice&&!state.inStockOnly?pages:Math.ceil(all.length/size);const start=Math.max(1,Math.min(page-2,maxPages-4)),end=Math.min(maxPages,start+4);let buttons='';for(let n=start;n<=end;n++)buttons+=`<button type="button" data-product-page="${n}" class="${n===page?'active':''}" ${n===page?'aria-current="page"':''}>${n}</button>`;pager.innerHTML=(total>size||all.length>size||canLoadMore)?`<span>Page ${page}${total?` · ${total} products`:''}</span><div class="store-page-buttons"><button type="button" data-product-page="${page-1}" ${page===1?'disabled':''}>Previous</button>${start>1?'<span>…</span>':''}${buttons}${end<maxPages?'<span>…</span>':''}<button type="button" data-product-page="${page+1}" ${page>=maxPages&&!canLoadMore?'disabled':''}>Next</button></div>`:'';}$("#resultCount").textContent=catalogLoading?"Loading products…":(state.query?`${total||all.length} result${(total||all.length)===1?"":"s"} for “${state.query}”`:`Showing ${Math.min((page-1)*size+shown.length,total||all.length)} of ${total||all.length}${liveCatalogue?` products · ${liveCatalogueTotal} in store`:" products"}${state.category!=="All"?` in ${state.category}`:""}${state.material!=="All"?` · ${state.material}`:""}`);const cfg=getFilterSidebarConfig();const hTitle=state.query?"Search results":(cfg.hierarchy_mode==="material_then_category"&&state.material!=="All"?(state.category!=="All"?`${state.material} · ${state.category}`:`${state.material} collection`):(state.category==="All"?(state.material!=="All"?`${state.material} collection`:"Shop all products"):(state.material!=="All"?`${state.category} · ${state.material}`:state.category)));$("#productHeading").textContent=hTitle;$("#activeFilters").innerHTML=[state.material!=="All"?`<button type="button" class="filter-chip" data-clear="material">${escapeHTML(state.material)} <span>×</span></button>`:"",state.category!=="All"?`<button type="button" class="filter-chip" data-clear="category">${escapeHTML(state.category)} <span>×</span></button>`:"",state.minPrice||state.maxPrice?`<button type="button" class="filter-chip" data-clear="price">Price: ${state.minPrice||"0"}–${state.maxPrice||"any"} <span>×</span></button>`:"",state.inStockOnly?`<button type="button" class="filter-chip" data-clear="stock">In stock <span>×</span></button>`:"",state.query?`<button type="button" class="filter-chip" data-clear="query">“${escapeHTML(state.query)}” <span>×</span></button>`:""].join("");$$(".nav-category").forEach(b=>b.classList.toggle("active",b.dataset.category===state.category||(state.category==="All"&&b.dataset.category===state.material)));updateCategoryPage();renderSidebarFilters();syncFilterUI(all.length);}
function renderSearchSuggestions(query,source=searchMatches||PRODUCTS){const q=normalizeSearch(query);const matches=q?source.filter(p=>productMatchesQuery(p,q)).slice(0,6):[];$("#searchSuggestions").innerHTML=matches.map(p=>`<button type="button" class="suggestion-row" data-suggestion="${p.id}"><span class="suggestion-swatch">${escapeHTML(p.symbol||'✦')}</span><span><strong>${escapeHTML(p.name)}</strong><small>${escapeHTML(p.material)} · ${escapeHTML(p.category)}</small></span><b>${money(p.price)}</b></button>`).join("");$("#searchSuggestions").classList.toggle("hidden",matches.length===0)}
async function fetchSearchResults(query,sequence,offset=0){if(!liveCatalogue||!query)return;try{const response=await fetch(`/api/products?limit=48&offset=${offset}&q=${encodeURIComponent(query)}`,{cache:"no-store",headers:{Accept:'application/json'}});const result=await response.json();if(sequence!==searchSequence||!result.success||!Array.isArray(result.data))return;const received=result.data.map(mapLiveProduct);searchMatches=offset?[...(searchMatches||[]),...received]:received;searchTotal=Number(result.meta?.total??searchMatches.length);for(const product of received)if(!PRODUCTS.some(item=>item.id===product.id))PRODUCTS.push(product);renderProducts();renderSearchSuggestions(query,searchMatches);}catch{}}
function isPoliciesPage(){return location.pathname.replace(/\/$/,"")==="/policies";}
function isFaqsPage(){return location.pathname.replace(/\/$/,"")==="/faqs";}
function leaveAllSubPages(){document.body.classList.remove("product-page-open","cart-page-open","account-page-open","orders-page-open","checkout-page-open","track-page-open","policies-page-open","faqs-page-open","modal-open");$("#productModal")?.classList.add("hidden");$("#accountPage")?.classList.add("hidden");$("#ordersPage")?.classList.add("hidden");$("#checkoutPage")?.classList.add("hidden");$("#trackOrderPage")?.classList.add("hidden");$("#policiesPage")?.classList.add("hidden");$("#faqsPage")?.classList.add("hidden");$("#paymentSuccessModal")?.classList.add("hidden");$("#overlay")?.classList.add("hidden");$("#cartDrawer")?.classList.remove("open");}
function submitSearch(){clearTimeout(searchTimer);state.query=$("#searchInput").value.trim();state.page=1;state.selectedProduct=null;leaveAllSubPages();document.body.classList.toggle("category-page-open",state.category!=="All");const base=state.category!=="All"?`/category/${categorySlug(state.category)}`:"/";const url=new URL(base,location.origin);if(state.query)url.searchParams.set("q",state.query);if(location.pathname+location.search!==url.pathname+url.search)history.pushState({},"",url);restoreSeo();if(state.query&&liveCatalogue)fetchSearchResults(state.query,++searchSequence);$("#searchSuggestions").classList.add("hidden");renderProducts();$("#productsSection")?.scrollIntoView({behavior:"smooth"});}
function updateModalAddButton(){const btn=$("#modalAddButton");if(!btn||!state.selectedProduct)return;const p=PRODUCTS.find(x=>Number(x.id)===Number(state.selectedProduct));if(!p)return;if(p.stock===0){btn.innerHTML='Currently unavailable';btn.classList.remove('added');return;}const qty=getCartQtyForProduct(p.id);btn.classList.toggle('added',qty>0);btn.innerHTML=qty>0?`In cart (${qty}) · Add one more <span>＋</span>`:'Add to cart <span>＋</span>';}
function addToCart(id){const p=PRODUCTS.find(x=>Number(x.id)===Number(id));if(!p)return;if(p.stock===0){toast("This item is currently unavailable");return}const totalInCart=getCartQtyForProduct(p.id);if(Number.isFinite(p.stock)&&totalInCart>=p.stock){toast("You have reached the available stock");return}const defaultColor=(Array.isArray(p.colors)&&p.colors[0])||"";const item=state.cart.find(x=>Number(x.id)===Number(p.id)&&(x.size||p.size)===p.size&&(x.color||defaultColor)===defaultColor)||state.cart.find(x=>Number(x.id)===Number(p.id));if(item){item.qty=Math.max(1,Number(item.qty)||1)+1}else state.cart.push({id:p.id,qty:1,size:p.size,color:defaultColor});saveState();renderCart();refreshCardAddSlots(p.id,totalInCart===0?"enter":"bump");bumpCartBadge();toast(`${p.name} added to your cart`)}
function decrementFromCard(id){const pid=Number(id);const index=[...state.cart].reverse().findIndex(x=>Number(x.id)===pid);if(index===-1)return;const realIdx=state.cart.length-1-index;const item=state.cart[realIdx];const p=PRODUCTS.find(x=>Number(x.id)===pid);item.qty=(Number(item.qty)||1)-1;if(item.qty<=0)state.cart.splice(realIdx,1);const nextQty=getCartQtyForProduct(pid);saveState();renderCart();refreshCardAddSlots(pid,nextQty>0?"bump":"");bumpCartBadge();if(p)toast(nextQty>0?`Updated ${p.name} quantity to ${nextQty}`:`${p.name} removed from your cart`)}
function changeQty(id,delta,cartIndex){const pid=Number(id);const item=(cartIndex!==undefined&&Number.isInteger(Number(cartIndex))&&state.cart[Number(cartIndex)])?state.cart[Number(cartIndex)]:state.cart.find(x=>Number(x.id)===pid);if(!item)return;const p=PRODUCTS.find(x=>Number(x.id)===Number(item.id));const prevQty=p?getCartQtyForProduct(p.id):0;if(delta>0&&p&&Number.isFinite(p.stock)&&prevQty>=p.stock){toast("You have reached the available stock");return}item.qty=(Number(item.qty)||1)+delta;if(item.qty<=0){const idx=state.cart.indexOf(item);if(idx!==-1)state.cart.splice(idx,1);}saveState();renderCart();if(p){const nextQty=getCartQtyForProduct(p.id);refreshCardAddSlots(p.id,nextQty>0?(prevQty===0?"enter":"bump"):"");bumpCartBadge();}}
function cartTotal(){return state.cart.reduce((sum,i)=>{const p=PRODUCTS.find(p=>Number(p.id)===Number(i.id));return sum+(p?p.price*(Number(i.qty)||0):0)},0)}
function renderEmptyCartComponent(){
 const container=$("#cartEmpty");
 if(!container)return;
 const {freeThreshold,shippingFee}=getStoreShippingRules();
 const shippingCopy=(freeThreshold===0||shippingFee===0)?"all orders qualify for free delivery.":`orders ${money(freeThreshold)}+ qualify for free delivery.`;
 const deptSource=(Array.isArray(liveCategories)&&liveCategories.length?liveCategories:[]).slice(0,8);
 const deptLinks=deptSource.map(c=>`<a href="/category/${categorySlug(c.name)}" data-empty-cat="${escapeHTML(c.name)}">${escapeHTML(c.name)}</a>`).join(`<span aria-hidden="true">·</span>`);
 const deptSection=deptLinks?`<div class="empty-cart-links" aria-label="Browse by department"><span>Quick browse:</span>${deptLinks}</div>`:"";
 container.innerHTML=`<div class="empty-cart-card">
  <div class="empty-bag" aria-hidden="true">
   <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8h12l-1 12H7L6 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>
  </div>
  <h3>Your cart is empty</h3>
  <p>You haven&rsquo;t added any items yet. Explore our catalogue &mdash; ${escapeHTML(shippingCopy)}</p>
  <div class="empty-cart-actions">
   <button type="button" class="primary-button empty-cart-cta" id="continueShopping">Browse product catalogue <span aria-hidden="true">→</span></button>
  </div>
  ${deptSection}
 </div>`;
}
function navigateToProductCatalog(categoryName=""){
 if(categoryName){
  if(document.body.classList.contains("cart-page-open")){
   location.href=`/category/${categorySlug(categoryName)}`;
   return;
  }
  closeCart();
  selectCategory(categoryName);
  return;
 }
 if(document.body.classList.contains("cart-page-open")){
  location.href="/#productsSection";
  return;
 }
 closeCart();
 $("#productsSection")?.scrollIntoView({behavior:"smooth",block:"start"});
}
function renderCart(){
 if(liveCatalogue&&PRODUCTS.length>=liveCatalogueTotal){
  const validIds=new Set(PRODUCTS.map(p=>Number(p.id)));
  const cleaned=state.cart.filter(i=>validIds.has(Number(i.id))&&Number(i.qty)>0);
  if(cleaned.length!==state.cart.length){state.cart=cleaned;localStorage.setItem("24km-cart",JSON.stringify(state.cart));}
 }
 const validEntries=state.cart.map((i,idx)=>({item:i,idx,product:PRODUCTS.find(p=>Number(p.id)===Number(i.id))})).filter(entry=>entry.product&&Number(entry.item.qty)>0);
 const count=validEntries.reduce((n,entry)=>n+Math.max(0,Number(entry.item.qty)||0),0),total=cartTotal();
 $("#cartCount").textContent=count;$("#drawerCartCount").textContent=`(${count})`;
 if(count===0)renderEmptyCartComponent();
 $("#cartEmpty").classList.toggle("hidden",count>0);$("#cartFooter").classList.toggle("hidden",count===0);
 $("#cartItems").innerHTML=validEntries.map(({item:i,idx,product:p})=>`<div class="cart-item"><div class="cart-thumb ${p.image?"has-photo":""}" style="background:${p.color}">${artHTML(p)}</div><div class="cart-item-info"><strong>${escapeHTML(p.name)}</strong><small>${escapeHTML(i.size||p.size)} · ${escapeHTML(i.color||(p.colors&&p.colors[0])||"")}</small><b>${money(p.price*i.qty)}</b><button class="cart-remove-button" type="button" data-remove-cart="${idx}">Remove</button></div><div class="qty-control"><button type="button" data-qty="${p.id}" data-cart-index="${idx}" data-delta="-1" aria-label="Decrease quantity">−</button><span>${i.qty}</span><button type="button" data-qty="${p.id}" data-cart-index="${idx}" data-delta="1" aria-label="Increase quantity">+</button></div></div>`).join("");
 const rules=getStoreShippingRules();
 const {freeThreshold,shippingFee}=rules;
 const isFreeShipping=total>0&&(shippingFee===0||total>=freeThreshold);
 const left=shippingFee===0?0:Math.max(0,freeThreshold-total);
 $("#deliveryMessage").textContent=left===0?"Lovely! Your order qualifies for free delivery.":`Add ${money(left)} more for free delivery`;
 $("#deliveryProgress").style.width=`${(freeThreshold>0&&shippingFee>0)?Math.min(100,total/freeThreshold*100):100}%`;
 $("#cartSubtotal").textContent=money(total);
 const appliedFee=total>0&&!isFreeShipping?shippingFee:0;
 $("#deliveryCharge").textContent=isFreeShipping?"FREE":(total?money(appliedFee):"—");
 $("#cartTotal").textContent=money(total+appliedFee);
 $("#checkoutTotal").textContent=money(total+appliedFee);
 const logisticsNote=$("#cartLogisticsNote");
 if(logisticsNote){
  const methods=[];
  if(rules.onlinePaymentEnabled&&rules.paymentGateway!=="cod_only")methods.push(rules.paymentGatewayLabel);
  if(rules.codEnabled)methods.push("COD");
  const payText=methods.length?methods.join(" · "):rules.paymentLabel;
  logisticsNote.innerHTML=`<strong>Delivery via ${escapeHTML(rules.deliveryPartnerLabel)} (${escapeHTML(rules.estimatedDelivery)})</strong><span>Payment: ${escapeHTML(payText)}</span>`;
 }
 updateModalAddButton();
}
function openCart(){if(location.pathname.replace(/\/$/,'')!=='/cart'){location.href='/cart';return}closeModals();$("#overlay").classList.add("hidden");$("#cartDrawer").classList.add("open");document.body.classList.add("cart-page-open");}
function closeCart(){if(document.body.classList.contains('cart-page-open')){location.href='/';return;}$("#cartDrawer").classList.remove("open");if(!$$(".modal").some(m=>!m.classList.contains("hidden"))){$("#overlay").classList.add("hidden");document.body.classList.remove("modal-open")}}
function openModal(id){if(!document.body.classList.contains('cart-page-open'))closeCart();const keepProduct=document.body.classList.contains('product-page-open');$$(".modal").forEach(m=>{if(!(keepProduct&&m.id==='productModal'))m.classList.add("hidden")});$("#overlay").classList.remove("hidden");$(id).classList.remove("hidden");document.body.classList.add("modal-open")}
function closeModals(){const keepProduct=document.body.classList.contains('product-page-open');$$(".modal").forEach(m=>{if(!(keepProduct&&m.id==='productModal'))m.classList.add("hidden")});$("#overlay").classList.add("hidden");document.body.classList.remove("modal-open");if(!keepProduct&&state.selectedProduct){state.selectedProduct=null;restoreSeo();}}
function toast(msg){const el=$("#toast");el.textContent=msg;el.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),2600)}
function categorySlug(cat){return String(cat).toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")}
function setSeo(title,description,url){document.title=title;const meta=document.querySelector('meta[name="description"]');if(meta)meta.content=description;const canonical=document.querySelector('link[rel="canonical"]');if(canonical)canonical.href=url;}
function restoreSeo(){const category=state.category!=="All"?state.category:null;const material=state.material!=="All"?state.material:null;const path=category?`/category/${categorySlug(category)}`:'/';const fullUrl=new URL(path,location.origin);if(material)fullUrl.searchParams.set('material',material);const titleLabel=category&&material?`${material} · ${category}`:(category||material);setSeo(titleLabel?`${titleLabel} | 24 Karat Metals`:homeTitle,titleLabel?`Shop ${titleLabel.toLowerCase()} handcrafted metalware at 24 Karat Metals.`:homeDescription,fullUrl.toString());const json=document.querySelector('#productStructuredData');if(json)json.remove();}
function updateCategoryPage(){
 const cfg=getFilterSidebarConfig();
 const isHierActive=cfg.hierarchy_mode!=="flat"&&(state.material!=="All"||state.category!=="All");
 const active=(document.body.classList.contains('category-page-open')&&state.category!=='All')||isHierActive;
 const intro=$('#categoryPageIntro');
 if(!intro)return;
 intro.classList.toggle('hidden',!active);
 if(!active)return;
 const bc=$('.category-breadcrumb',intro);
 const hasMat=state.material!=='All',hasCat=state.category!=='All';
 const liveCatObj=hasCat?liveCategories.find(c=>c.name===state.category):null;
 if(bc){
  const parts=['<a href="/" data-crumb-home="1">Home</a>'];
  if(cfg.hierarchy_mode==='material_then_category'&&hasMat){
   if(hasCat){
    parts.push('<span>›</span>',`<button type="button" class="crumb-step" data-side-material="${escapeHTML(state.material)}" data-clear-child-category="1">${escapeHTML(state.material)}</button>`);
    parts.push('<span>›</span>',`<strong id="categoryBreadcrumbName">${escapeHTML(state.category)}</strong>`);
   }else{
    parts.push('<span>›</span>',`<strong id="categoryBreadcrumbName">${escapeHTML(state.material)}</strong>`);
   }
  }else if(cfg.hierarchy_mode==='category_then_material'&&hasCat){
   if(hasMat){
    parts.push('<span>›</span>',`<button type="button" class="crumb-step" data-side-cat="${escapeHTML(state.category)}" data-clear-child-material="1">${escapeHTML(state.category)}</button>`);
    parts.push('<span>›</span>',`<strong id="categoryBreadcrumbName">${escapeHTML(state.material)}</strong>`);
   }else{
    parts.push('<span>›</span>',`<strong id="categoryBreadcrumbName">${escapeHTML(state.category)}</strong>`);
   }
  }else{
   const label=hasCat?state.category:(hasMat?state.material:'All');
   parts.push('<span>›</span>',`<strong id="categoryBreadcrumbName">${escapeHTML(label)}</strong>`);
  }
  bc.innerHTML=parts.join('');
 }
 const titleText=(hasMat&&hasCat)?(cfg.hierarchy_mode==='material_then_category'?`${state.material} · ${state.category}`:`${state.category} · ${state.material}`):(hasCat?state.category:state.material);
 const descText=(hasMat&&hasCat)?`Explore ${state.category.toLowerCase()} in ${state.material.toLowerCase()}.`:(liveCatObj?.description||`Explore our ${titleText.toLowerCase()} collection.`);
 $('#categoryPageTitle').textContent=titleText;
 $('#categoryPageDescription').textContent=descText;
}
function syncCategoryRoute(){
 const params=new URLSearchParams(location.search);
 const pathSlug=location.pathname.match(/^\/category\/([a-z0-9-]+)\/?$/)?.[1];
 const legacySlug=params.get('category');
 const slug=pathSlug||legacySlug;
 const category=liveCategories.find(c=>c.slug===slug||categorySlug(c.name)===slug);
 const cfg=getFilterSidebarConfig();
 const slugMat=slug?findConfiguredMaterial(slug):null;
 let nextCat=category?.name||slugMat?.value||'All';
 const urlMat=params.get('material');
 const matchedUrlMat=urlMat?findConfiguredMaterial(urlMat):null;
 let nextMat=matchedUrlMat?matchedUrlMat.value:'All';
 const catAsMat=findConfiguredMaterial(nextCat);
 if(cfg.hierarchy_mode==='material_then_category'&&catAsMat&&nextMat==='All'){
  nextMat=catAsMat.value;
  nextCat='All';
 }
 state.category=nextCat;
 state.material=nextMat;
 document.body.classList.toggle('category-page-open',state.category!=='All'||(cfg.hierarchy_mode!=='flat'&&state.material!=='All'));
 restoreSeo();
 renderProducts();
}
function selectCategory(cat,opts={}){
 const drawerOpen=$("#marketplaceSidebar")?.classList.contains("open");
 const cfg=getFilterSidebarConfig();
 const matchedMat=findConfiguredMaterial(cat);
 if(cfg.hierarchy_mode==="material_then_category"&&matchedMat&&!opts.preserveMaterial){
  state.material=matchedMat.value;
  state.category="All";
  state.query='';state.sort='featured';
  if(!opts.preservePriceAndStock){state.minPrice='';state.maxPrice='';state.inStockOnly=false;$('#minPrice').value='';$('#maxPrice').value='';$('#inStockOnly').checked=false;syncPriceSliderFromState();}
  state.page=1;searchMatches=null;searchTotal=0;state.selectedProduct=null;leaveAllSubPages();
  if(drawerOpen)document.body.classList.add("modal-open");
  $('#searchInput').value='';$('#searchCategory').value=[...$('#searchCategory').options].some(o=>o.value===matchedMat.value)?matchedMat.value:'All';
  if($('#materialFilter'))$('#materialFilter').value=state.material;$('#sortSelect').value='featured';
  const url=new URL("/",location.origin);url.searchParams.set("material",state.material);
  if(location.pathname+location.search!==url.pathname+url.search)history.pushState({},'',url);
  document.body.classList.add('category-page-open');restoreSeo();renderProducts();
  if(!drawerOpen)window.scrollTo({top:0,behavior:'smooth'});
  return;
 }
 const keepMaterial=Boolean(opts.preserveMaterial);const prevMaterial=keepMaterial?state.material:'All';state.category=cat;state.material=prevMaterial;state.query='';state.sort='featured';if(!opts.preservePriceAndStock){state.minPrice='';state.maxPrice='';state.inStockOnly=false;$('#minPrice').value='';$('#maxPrice').value='';$('#inStockOnly').checked=false;syncPriceSliderFromState();}state.page=1;searchMatches=null;searchTotal=0;state.selectedProduct=null;leaveAllSubPages();if(drawerOpen)document.body.classList.add("modal-open");$('#searchInput').value='';$('#searchCategory').value=[...$('#searchCategory').options].some(o=>o.value===cat)?cat:'All';if($('#materialFilter'))$('#materialFilter').value=state.material;$('#sortSelect').value='featured';const url=new URL(cat==='All'?'/':`/category/${categorySlug(cat)}`,location.origin);if(state.material!=='All')url.searchParams.set('material',state.material);history.pushState({},'',url);document.body.classList.toggle('category-page-open',cat!=='All'||(cfg.hierarchy_mode!=='flat'&&state.material!=='All'));restoreSeo();renderProducts();if(opts.fromSidebar){if(!drawerOpen){const sec=$("#productsSection");if(sec&&sec.getBoundingClientRect().top<60)sec.scrollIntoView({behavior:'smooth',block:'start'});}}else{closeFilterDrawer();window.scrollTo({top:0,behavior:'smooth'});}
}
let pdpActiveImageIdx=0,pdpReviewDraftRating=5;
function buildProductGalleryImages(p){
 if(Array.isArray(p.images)&&p.images.length){
  return p.images.filter(img=>img&&img.image_path).map(img=>({url:img.image_path,alt:img.alt_text||p.name}));
 }
 if(p.image)return [{url:p.image,alt:p.image_alt||p.name}];
 return [];
}
const PDP_STAR_LABELS={1:"Poor",2:"Fair",3:"Good",4:"Very good",5:"Excellent"};
function renderStarsHTML(rating,extraClass=""){
 const val=Math.max(0,Math.min(5,Number(rating)||0));
 const pct=Math.round((val/5)*1000)/10;
 const cls=["pdp-rating-stars","star-rating-visual",extraClass].filter(Boolean).join(" ");
 return `<span class="${cls}" role="img" aria-label="${val>0?`${val.toFixed(1)} out of 5 stars`:"No ratings yet"}"><span class="star-rating-base" aria-hidden="true">★★★★★</span><span class="star-rating-fill" aria-hidden="true" style="width:${pct}%">★★★★★</span></span>`;
}
function formatReviewDate(ts){
 if(!ts)return "Recent";
 const d=typeof ts==="number"?new Date(ts*1000):new Date(ts);
 if(Number.isNaN(d.getTime()))return "Recent";
 return d.toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric"});
}
function renderPdpGallery(p,activeIdx=0){
 const imgs=buildProductGalleryImages(p);
 const count=imgs.length;
 const safeIdx=count?Math.max(0,Math.min(activeIdx,count-1)):0;
 const activeImg=imgs[safeIdx]||null;
 const hasMulti=count>1;
 const thumbsMarkup=hasMulti?`<div class="pdp-thumbs" role="tablist" aria-label="Product photos">${imgs.map((img,i)=>`<button type="button" class="pdp-thumb ${i===safeIdx?"active":""}" data-pdp-thumb="${i}" role="tab" aria-selected="${i===safeIdx?"true":"false"}" aria-label="View photo ${i+1} of ${count}"><img src="${escapeHTML(img.url)}" alt="${escapeHTML(img.alt)}"></button>`).join("")}</div>`:"";
 const mainVisualContent=activeImg?`<img class="product-photo" src="${escapeHTML(activeImg.url)}" alt="${escapeHTML(activeImg.alt)}"><div class="product-photo-fallback hidden" aria-hidden="true">${productArtMarkup(p)}</div>`:productArtMarkup(p);
 const navButtons=hasMulti?`<button type="button" class="pdp-nav-btn pdp-nav-prev" data-pdp-img-nav="-1" aria-label="Previous image">‹</button><button type="button" class="pdp-nav-btn pdp-nav-next" data-pdp-img-nav="1" aria-label="Next image">›</button><span class="pdp-image-counter">${safeIdx+1} / ${count}</span>`:"";
 return `<div class="pdp-gallery-layout ${hasMulti?"":"single-image"}">${thumbsMarkup}<div class="modal-product-visual pdp-main-stage ${activeImg?"has-photo":""}" style="background:${p.color}" data-pdp-active-idx="${safeIdx}">${mainVisualContent}${navButtons}</div></div>`;
}
function renderPdpRatingBadge(p){
 const count=Number(p.reviews||0);
 const avg=count>0&&p.rating!=null?Number(p.rating):0;
 return count
  ?`<a href="#pdpReviewsSection" class="pdp-rating-badge">${renderStarsHTML(avg)}<span>${avg.toFixed(1)}</span></a><a href="#pdpReviewsSection">${count} customer ${count===1?"review":"reviews"}</a><span class="pdp-rating-sep" aria-hidden="true">·</span><a href="#pdpWriteReviewSection" class="pdp-write-review-jump">Write a review</a>`
  :`<a href="#pdpReviewsSection" class="pdp-rating-badge pdp-rating-badge-empty">${renderStarsHTML(0)}<span class="new-rating">No reviews yet</span></a><span class="pdp-rating-sep" aria-hidden="true">·</span><a href="#pdpWriteReviewSection" class="pdp-write-review-jump">Write a review</a>`;
}
function renderPdpDetailsSection(p){
 const sizesText=Array.isArray(p.sizes)&&p.sizes.length?p.sizes.join(", "):(p.size||"Standard");
 const colorsText=Array.isArray(p.colors)&&p.colors.length?p.colors.join(", "):"Standard finish";
 const carePoints=p.material==="Copper"?[
  "Clean gently with lemon juice and fine salt or a mild tamarind paste to restore natural copper lustre.",
  "Hand-wash with mild soap and wipe completely dry immediately with a soft cotton cloth.",
  "Avoid abrasive scrubbers or dishwashers to preserve finish."
 ]:p.material==="Brass"?[
  "Wipe with a soft, dry cloth regularly and avoid harsh chemical cleaners.",
  "Use pitambari powder or lemon with warm water periodically to brighten brass.",
  "Dry thoroughly after washing and place on a clean level surface away from excess moisture."
 ]:[
  `Wipe your ${String(p.material||"metal").toLowerCase()} piece gently with a soft, dry cotton cloth after use.`,
  "Avoid harsh chemical polishes, bleach, or abrasive scrubbers to protect the finish.",
  "Hand-wash mildly when needed, dry completely, and store in a cool, dry place."
 ];
 return `<section class="pdp-lower-block" id="pdpDetailsSection">
  <div class="pdp-section-header"><h3>Product size, materials &amp; details</h3><span>Specifications &amp; care guide</span></div>
  <div class="pdp-details-grid">
   <div class="pdp-spec-table" role="table" aria-label="Product specifications">
    <div class="pdp-spec-row" role="row"><span>Product Size</span><strong id="pdpLowerSizeText">${escapeHTML(p.size||"Standard")}</strong></div>
    ${Array.isArray(p.sizes)&&p.sizes.length>1?`<div class="pdp-spec-row" role="row"><span>Available Sizes</span><strong>${escapeHTML(sizesText)}</strong></div>`:""}
    <div class="pdp-spec-row" role="row"><span>Material</span><strong>${escapeHTML(p.material||"—")}</strong></div>
    <div class="pdp-spec-row" role="row"><span>Department</span><strong>${escapeHTML(p.category||"—")}</strong></div>
    <div class="pdp-spec-row" role="row"><span>Finish</span><strong id="pdpLowerFinishText">${escapeHTML(colorsText)}</strong></div>
    <div class="pdp-spec-row" role="row"><span>SKU</span><strong>${escapeHTML(p.sku||"—")}</strong></div>
    <div class="pdp-spec-row" role="row"><span>Availability</span><strong>${p.stock===0?"Currently out of stock":(Number.isFinite(p.stock)?`In stock (${p.stock} ready to ship)`:"In stock")}</strong></div>
   </div>
   <div class="pdp-about-card">
    <h4>Product description</h4>
    <p>${escapeHTML(p.desc||"No description provided.")}</p>
    <h4>Material care instructions</h4>
    <ul class="pdp-care-list">${carePoints.map(pt=>`<li>${escapeHTML(pt)}</li>`).join("")}</ul>
   </div>
  </div>
 </section>`;
}
function renderPdpReviewsSection(p,selectedStars=5){
 const total=Number(p.reviews||0);
 const avg=total>0&&p.rating!=null?Number(p.rating).toFixed(1):"0.0";
 const bd=p.rating_breakdown||{5:0,4:0,3:0,2:0,1:0};
 const list=Array.isArray(p.reviews_list)?p.reviews_list:[];
 const currentUser=window.storeUser||null;
 const barRows=[5,4,3,2,1].map(star=>{
  const count=Number(bd[star]||0);
  const pct=total>0?Math.round((count/total)*100):0;
  return `<div class="pdp-star-bar-row"><span>${star} star</span><div class="pdp-star-bar-track"><div class="pdp-star-bar-fill" style="width:${pct}%"></div></div><span>${pct}%</span></div>`;
 }).join("");
 const starButtons=[1,2,3,4,5].map(n=>`<button type="button" class="pdp-star-btn ${n<=selectedStars?"active":""}" data-review-star="${n}" role="radio" aria-checked="${n===selectedStars?"true":"false"}" aria-label="Rate ${n} out of 5 stars (${PDP_STAR_LABELS[n]||""})">★</button>`).join("");
 const defaultName=currentUser?.name||"";
 const writeReviewBlock=currentUser
  ?`<form class="pdp-review-form" id="pdpReviewForm" novalidate>
     <div class="pdp-review-form-head">
      <h4>Write a review</h4>
      <span class="pdp-review-author-badge">Posting as <strong>${escapeHTML(currentUser.name)}</strong></span>
     </div>
     <div class="pdp-star-picker-row">
      <div class="pdp-star-picker" role="radiogroup" aria-label="Select star rating">${starButtons}</div>
      <span class="pdp-star-label" id="pdpStarLabel">${selectedStars} / 5 · ${PDP_STAR_LABELS[selectedStars]||""}</span>
     </div>
     <input type="hidden" id="pdpReviewRating" value="${selectedStars}">
     <label class="pdp-review-field"><span>Display name</span><input type="text" id="pdpReviewerName" required minlength="2" maxlength="80" placeholder="Your name" value="${escapeHTML(defaultName)}"></label>
     <label class="pdp-review-field"><span>Review headline <small>(optional)</small></span><input type="text" id="pdpReviewTitle" maxlength="120" placeholder="e.g. Heavy solid brass & beautiful finish"></label>
     <label class="pdp-review-field"><span>Your review</span><textarea id="pdpReviewComment" rows="3" required minlength="5" maxlength="1000" placeholder="Share details on craftsmanship, size, finish, and packaging..."></textarea><small class="pdp-review-charcount" id="pdpReviewCharCount">0 / 1000</small></label>
     <button type="submit" id="pdpReviewSubmit">Submit review</button>
     <div class="pdp-review-status" id="pdpReviewStatus" aria-live="polite"></div>
    </form>`
  :`<div class="pdp-review-auth-gate">
     <h4>Write a review</h4>
     <p>Sign in to your 24 Karat Metals account to rate and review <strong>${escapeHTML(p.name)}</strong>. Verified buyers receive a Verified Purchase badge.</p>
     <div class="pdp-review-auth-actions">
      <button type="button" class="primary-button pdp-review-signin-btn" data-pdp-open-auth="login">Sign in to write a review <span>→</span></button>
      <button type="button" class="secondary-button pdp-review-register-btn" data-pdp-open-auth="register">Create account</button>
     </div>
    </div>`;
 const listMarkup=list.length?list.map(r=>{
  const initials=escapeHTML((r.reviewer_name||"C").trim().charAt(0).toUpperCase());
  return `<article class="pdp-review-card">
   <div class="pdp-review-top">
    <div class="pdp-reviewer"><span class="pdp-reviewer-avatar" aria-hidden="true">${initials}</span><div><strong>${escapeHTML(r.reviewer_name)}</strong>${r.verified_purchase?` <span class="pdp-verified-note">· Verified Purchase</span>`:""}</div></div>
    <span class="pdp-review-date">${escapeHTML(formatReviewDate(r.created_at))}</span>
   </div>
   <div class="pdp-review-headline">${renderStarsHTML(r.rating)}${r.title?`<strong>${escapeHTML(r.title)}</strong>`:""}</div>
   <p>${escapeHTML(r.comment)}</p>
  </article>`;
 }).join(""):`<div class="pdp-empty-reviews">${total>0?`Rated ${avg} out of 5 across ${total} customer ratings. Be the first to leave a written review.`:(currentUser?`No customer reviews yet. Use the Write a review section to share your experience with ${escapeHTML(p.name)}.`:`No customer reviews yet. Sign in to be the first to review ${escapeHTML(p.name)}.`)}</div>`;
 return `<section class="pdp-lower-block">
  <div class="pdp-section-header"><h3>Customer reviews &amp; ratings</h3><span>${total?`${avg} out of 5 (${total} ${total===1?"rating":"ratings"})`:"Share your feedback"}</span></div>
  <div class="pdp-reviews-grid">
   <div class="pdp-reviews-summary">
    <div class="pdp-score-head"><span class="pdp-score-num">${avg}</span><div class="pdp-score-meta">${renderStarsHTML(total?Number(avg):0)}<strong>${total?`${avg} out of 5`:"No ratings yet"}</strong><small>${total} global ${total===1?"rating":"ratings"}</small></div></div>
    <div class="pdp-star-bars">${barRows}</div>
    <div class="pdp-write-review-card" id="pdpWriteReviewSection">${writeReviewBlock}</div>
   </div>
   <div class="pdp-reviews-list">${listMarkup}</div>
  </div>
 </section>`;
}
function refreshPdpReviewsSection(){
 const p=PRODUCTS.find(x=>Number(x.id)===Number(state.selectedProduct));
 const revWrap=$("#pdpReviewsSection");
 if(!p||!revWrap)return;
 const draftName=$("#pdpReviewerName")?.value||"";
 const draftTitle=$("#pdpReviewTitle")?.value||"";
 const draftComment=$("#pdpReviewComment")?.value||"";
 const hadFocus=$("#pdpReviewForm")?.contains(document.activeElement);
 const focusedId=hadFocus?document.activeElement?.id:"";
 revWrap.innerHTML=renderPdpReviewsSection(p,pdpReviewDraftRating);
 if(draftName&&$("#pdpReviewerName"))$("#pdpReviewerName").value=draftName;
 if(draftTitle&&$("#pdpReviewTitle"))$("#pdpReviewTitle").value=draftTitle;
 if(draftComment&&$("#pdpReviewComment")){
  $("#pdpReviewComment").value=draftComment;
  const cnt=$("#pdpReviewCharCount");if(cnt)cnt.textContent=`${draftComment.length} / 1000`;
 }
 if(focusedId){const el=document.getElementById(focusedId);if(el)el.focus();}
}
function renderPdpSimilarSection(p){
 let items=Array.isArray(p.similar_products)&&p.similar_products.length?p.similar_products.map(s=>s.desc?s:mapLiveProduct(s)):[];
 if(!items.length){
  items=PRODUCTS.filter(x=>Number(x.id)!==Number(p.id)).sort((a,b)=>{
   const aCat=a.category===p.category?0:1,bCat=b.category===p.category?0:1;
   if(aCat!==bCat)return aCat-bCat;
   const aMat=a.material===p.material?0:1,bMat=b.material===p.material?0:1;
   return aMat-bMat;
  }).slice(0,4);
 }
 if(!items.length)return "";
 return `<section class="pdp-lower-block">
  <div class="pdp-section-header"><h3>Similar products you may like</h3><span>Related ${escapeHTML(p.material.toLowerCase())} &amp; ${escapeHTML(p.category.toLowerCase())} pieces</span></div>
  <div class="pdp-similar-grid">${items.slice(0,4).map(sim=>{
   const imgUrl=sim.image||sim.primary_image||"";
   const media=imgUrl?`<img src="${escapeHTML(imgUrl)}" alt="${escapeHTML(sim.image_alt||sim.name)}" loading="lazy">`:productArtMarkup(sim);
   const simRated=Number(sim.reviews||0)>0;
   const simAvg=simRated&&sim.rating!=null?Number(sim.rating).toFixed(1):"0.0";
   return `<button type="button" class="pdp-similar-card" data-pdp-similar="${sim.id}">
    <div class="pdp-similar-media" style="background:${sim.color||"#fff"}">${media}</div>
    <div class="pdp-similar-body">
     <span class="pdp-similar-kicker">${escapeHTML(sim.material||p.material)} · ${escapeHTML(sim.category||p.category)}</span>
     <strong class="pdp-similar-title">${escapeHTML(sim.name)}</strong>
     <span class="pdp-similar-meta">${escapeHTML(sim.size||"Standard")}</span>
     <div class="pdp-similar-rating">${renderStarsHTML(simRated?Number(simAvg):0)}<span>${simRated?`${simAvg} (${sim.reviews})`:"No reviews"}</span></div>
     <div class="pdp-similar-price"><span>${money(sim.price)}</span>${sim.oldPrice?`<del>${money(sim.oldPrice)}</del>`:""}</div>
    </div>
   </button>`;
  }).join("")}</div>
 </section>`;
}
function showProduct(id,fromHistory=false,opts={}){
 const p=PRODUCTS.find(x=>Number(x.id)===Number(id));if(!p)return;state.selectedProduct=p.id;pdpActiveImageIdx=0;pdpReviewDraftRating=5;
 document.body.classList.remove("cart-page-open","account-page-open","orders-page-open");$("#accountPage")?.classList.add("hidden");$("#ordersPage")?.classList.add("hidden");$("#cartDrawer")?.classList.remove("open");
 const productPath=`/product/${encodeURIComponent(p.id)}`;if(!fromHistory&&location.pathname!==productPath)history.pushState({},'',productPath);const productUrl=`${location.origin}${productPath}`;setSeo(`${p.name} | 24 Karat Metals`,p.desc||`Shop ${p.name} in ${p.material} at 24 Karat Metals.`,productUrl);const oldData=document.querySelector('#productStructuredData');if(oldData)oldData.remove();const structured=document.createElement('script');structured.id='productStructuredData';structured.type='application/ld+json';structured.textContent=JSON.stringify({'@context':'https://schema.org','@type':'Product',name:p.name,description:p.desc,sku:p.sku,category:p.category,image:p.image?new URL(p.image,location.origin).href:undefined,offers:{'@type':'Offer',priceCurrency:'INR',price:Number(p.price).toFixed(2),availability:Number(p.stock)>0?'https://schema.org/InStock':'https://schema.org/OutOfStock',url:productUrl}}).replace(/</g,'\\u003c');document.head.appendChild(structured);
 const savings=p.oldPrice?Math.max(0,Math.round((p.oldPrice-p.price)/p.oldPrice*100)):0;
 const waAction=p.whatsappEnabled?`<a class="pdp-whatsapp-button" id="modalWhatsappButton" href="${escapeHTML(buildWhatsAppUrl(p,{size:p.size,color:p.colors[0],qty:1}))}" target="_blank" rel="noopener noreferrer" data-whatsapp="${p.id}" aria-label="Chat on WhatsApp to customize ${escapeHTML(p.name)}" title="Customize on WhatsApp">${WHATSAPP_ICON}<span>WhatsApp</span></a>`:'';
 const sizeOpts=Array.isArray(p.sizes)&&p.sizes.length?p.sizes:[p.size||"Standard"];
 const colorOpts=Array.isArray(p.colors)&&p.colors.length?p.colors:["Standard finish"];
 $("#productModalContent").innerHTML=`<div class="pdp-breadcrumb"><button type="button" data-pdp-back>‹ Back to results</button><span>›</span><button type="button" data-category="${escapeHTML(p.category)}">${escapeHTML(p.category)}</button><span>›</span><strong>${escapeHTML(p.name)}</strong></div><div class="product-modal-grid"><div class="pdp-gallery"><div id="pdpGalleryContainer">${renderPdpGallery(p,0)}</div><div class="pdp-assurance"><span>✦ Carefully packed</span><span>◇ Heritage craft</span><span>↗ Secure checkout</span></div><div class="pdp-specs pdp-left-specs"><h3>Quick specifications</h3><div><span>Material</span><strong>${escapeHTML(p.material||"—")}</strong></div><div><span>Size</span><strong id="pdpSizeText">${escapeHTML(p.size||sizeOpts[0])}</strong></div><div><span>Finish</span><strong id="pdpFinishText">${escapeHTML(colorOpts[0])}</strong></div><div><span>Department</span><strong>${escapeHTML(p.category||"—")}</strong></div><div><span>SKU</span><strong>${escapeHTML(p.sku||"—")}</strong></div></div></div><div class="modal-product-copy"><span class="section-kicker">${escapeHTML(p.material||"")} · ${escapeHTML(p.category||"")}</span><h2 id="modalProductName">${escapeHTML(p.name)}</h2><div class="pdp-rating" id="pdpRatingSummary">${renderPdpRatingBadge(p)}</div><div class="pdp-price-block"><div class="modal-price">${money(p.price)}</div>${p.oldPrice?`<div class="pdp-price-meta"><del>${money(p.oldPrice)}</del><span>Save ${money(p.oldPrice-p.price)} (${savings}%)</span></div>`:''}<small>Inclusive of all taxes</small></div><div class="pdp-delivery"><strong>⌖ Deliver to ${escapeHTML(state.location||'your location')}</strong><span>Enter your delivery location in the header to personalise availability.</span><button type="button" data-pdp-location>Update location</button></div><p class="stock-status ${p.stock===0?"out-of-stock":""}">${p.stock===0?"Currently unavailable":`In stock${Number.isFinite(p.stock)?` · ${Number(p.stock)} available`:''}`}</p><p class="pdp-description">${escapeHTML(p.desc||"")}</p><div class="pdp-variants"><label>Size <select id="modalSize">${sizeOpts.map(s=>`<option ${s===(p.size||sizeOpts[0])?"selected":""}>${escapeHTML(s)}</option>`).join("")}</select></label><label>Finish <select id="modalColor">${colorOpts.map(c=>`<option>${escapeHTML(c)}</option>`).join("")}</select></label></div><div class="pdp-purchase"><div class="pdp-purchase-top"><span>Quantity</span><select id="modalQty" aria-label="Quantity">${Array.from({length:Math.min(5,Math.max(1,Number(p.stock)||5))},(_,i)=>`<option>${i+1}</option>`).join('')}</select></div><div class="pdp-cta-row"><button type="button" class="primary-button" id="modalAddButton" ${p.stock===0?"disabled":""}>Add to cart <span>＋</span></button>${waAction}</div><button class="pdp-buy-button" id="modalWishButton" type="button">${state.wishlist.includes(p.id)?"♥ Saved to favourites":"♡ Save to favourites"}</button><small>Secure checkout · Cash on delivery available</small></div></div></div><div class="pdp-lower-sections">${renderPdpDetailsSection(p)}<div id="pdpReviewsSection">${renderPdpReviewsSection(p,pdpReviewDraftRating)}</div><div id="pdpSimilarSection">${renderPdpSimilarSection(p)}</div></div>`;
 openModal("#productModal");document.body.classList.add('product-page-open');document.body.classList.remove('modal-open');if(opts?.scrollToReviews){requestAnimationFrame(()=>{$("#pdpReviewsSection")?.scrollIntoView({behavior:"smooth",block:"start"});});}else{window.scrollTo(0,0);}updateModalAddButton();const refreshModalWhatsapp=()=>{const btn=$('#modalWhatsappButton');if(btn)btn.href=buildWhatsAppUrl(p,{size:$('#modalSize')?.value,color:$('#modalColor')?.value,qty:$('#modalQty')?.value});};$("#modalSize").addEventListener('change',e=>{$('#pdpSizeText').textContent=e.target.value;const ls=$('#pdpLowerSizeText');if(ls)ls.textContent=e.target.value;refreshModalWhatsapp();});$("#modalColor").addEventListener('change',e=>{$('#pdpFinishText').textContent=e.target.value;refreshModalWhatsapp();});$("#modalQty").addEventListener('change',refreshModalWhatsapp);$('[data-pdp-back]').addEventListener('click',()=>location.href='/');$('[data-pdp-location]').addEventListener('click',()=>$('#locationButton').click());$("#modalAddButton").addEventListener("click",()=>{if(p.stock===0){toast("This item is currently unavailable");return}const size=$("#modalSize").value,color=$("#modalColor").value,qty=Number($('#modalQty').value)||1;const prevQty=getCartQtyForProduct(p.id);if(Number.isFinite(p.stock)&&prevQty+qty>p.stock){toast("You have reached the available stock");return}const existing=state.cart.find(i=>Number(i.id)===Number(p.id)&&i.size===size&&i.color===color);if(existing){existing.qty+=qty}else state.cart.push({id:p.id,qty,size,color});saveState();renderCart();refreshCardAddSlots(p.id,prevQty===0?"enter":"bump");bumpCartBadge();toast(`${p.name} added to your cart`)});$("#modalWishButton").addEventListener("click",()=>toggleWish(p.id));
 if(liveCatalogue&&!p.detailLoaded){
  fetch(`/api/products/${encodeURIComponent(p.id)}`,{cache:"no-store",headers:{Accept:'application/json'}}).then(r=>r.json()).then(result=>{
   if(!result.success||!result.data)return;
   const hydrated=mapLiveProduct(result.data);
   p.images=hydrated.images;
   p.rating=hydrated.rating;
   p.reviews=hydrated.reviews;
   p.rating_breakdown=hydrated.rating_breakdown;
   p.reviews_list=hydrated.reviews_list;
   p.similar_products=hydrated.similar_products;
   p.detailLoaded=true;
   if(Number(state.selectedProduct)!==Number(p.id))return;
   const gal=$('#pdpGalleryContainer');if(gal)gal.innerHTML=renderPdpGallery(p,pdpActiveImageIdx);
   const rat=$('#pdpRatingSummary');if(rat)rat.innerHTML=renderPdpRatingBadge(p);
   refreshPdpReviewsSection();
   const simWrap=$('#pdpSimilarSection');if(simWrap)simWrap.innerHTML=renderPdpSimilarSection(p);
  }).catch(()=>{});
 }
}
function toggleWish(id){id=Number(id);if(state.wishlist.includes(id)){state.wishlist=state.wishlist.filter(x=>x!==id);toast("Removed from your favourites")}else{state.wishlist.push(id);toast("Saved to your favourites")}localStorage.setItem("24km-wishlist",JSON.stringify(state.wishlist));renderProducts();if(state.selectedProduct===id&&!$("#productModal").classList.contains("hidden"))$("#modalWishButton").textContent=state.wishlist.includes(id)?"♥ Saved to favourites":"♡ Save to favourites"}
function resetFilters(includeCategory=false){if(includeCategory&&state.category!=="All"){state.category="All";document.body.classList.remove("category-page-open");history.pushState({},'',new URL('/',location.origin));restoreSeo();}state.material="All";state.query="";state.sort="featured";state.minPrice="";state.maxPrice="";state.inStockOnly=false;state.page=1;searchMatches=null;searchTotal=0;++searchSequence;$("#searchInput").value="";$("#searchCategory").value=[...$("#searchCategory").options].some(o=>o.value===state.category)?state.category:"All";$("#materialFilter").value="All";$("#sortSelect").value="featured";$("#minPrice").value="";$("#maxPrice").value="";$("#inStockOnly").checked=false;const allMatRadio=$("input[name=sideMaterial][value=All]");if(allMatRadio)allMatRadio.checked=true;syncPriceSliderFromState();if(new URLSearchParams(location.search).has("q")||new URLSearchParams(location.search).has("material")){const clean=new URL(location.href);clean.searchParams.delete("q");clean.searchParams.delete("material");history.replaceState({},"",clean);}if(filteredProducts().length===0&&state.category!=="All"){selectCategory("All",{fromSidebar:true});return;}renderProducts()}
function navigateToBannerTarget(rawUrl){
 const url=String(rawUrl||"/#productsSection").trim()||"/#productsSection";
 const catMatch=url.match(/^\/category\/([a-z0-9-]+)\/?$/i);
 if(catMatch){
  const slug=catMatch[1].toLowerCase();
  const catObj=liveCategories.find(c=>c.slug===slug||categorySlug(c.name)===slug);
  const matFallback=findConfiguredMaterial(slug)?.value;
  selectCategory(catObj?.name||matFallback||"All");
  return;
 }
 const prodMatch=url.match(/^\/product\/(\d+)\/?$/);
 if(prodMatch){
  const pid=Number(prodMatch[1]);
  const existing=PRODUCTS.find(p=>Number(p.id)===pid);
  if(existing){showProduct(existing.id);}
  else{resolveProductId(pid).then(found=>{if(found)showProduct(found.id);else location.href=url;});}
  return;
 }
 if(url==="/"||url==="/#productsSection"||url==="#productsSection"){
  leaveAllSubPages();
  if(state.category!=="All"||document.body.classList.contains("category-page-open")){
   selectCategory("All",{fromSidebar:true});
  }else if(location.pathname!=="/"){
   history.pushState({},"","/#productsSection");
   restoreSeo();
  }
  $("#productsSection")?.scrollIntoView({behavior:"smooth",block:"start"});
  return;
 }
 if(url.startsWith("/?")){
  try{
   const parsed=new URL(url,location.origin);
   const q=parsed.searchParams.get("q");
   if(q!==null&&$("#searchInput")){
    $("#searchInput").value=q;
    submitSearch();
    return;
   }
   const matParam=parsed.searchParams.get("material");
   const matObj=matParam?findConfiguredMaterial(matParam):null;
   if(matObj){
    selectCategory(matObj.value);
    return;
   }
  }catch{}
 }
 if(url.startsWith("/#")){
  const hashId=url.slice(1);
  leaveAllSubPages();
  if(document.body.classList.contains("category-page-open")){selectCategory("All",{fromSidebar:true});}
  document.querySelector(hashId)?.scrollIntoView({behavior:"smooth",block:"start"});
  return;
 }
 if(url.startsWith("#")){
  document.querySelector(url)?.scrollIntoView({behavior:"smooth",block:"start"});
  return;
 }
 if(url.startsWith("/"))location.href=url;
}
let heroSlidesData=[],heroSlideIndex=0,heroAutoTimer=null,heroBaseCtaLabel="Explore collection",heroBaseCtaUrl="/#productsSection";
function stopHeroAutoScroll(){if(heroAutoTimer){clearInterval(heroAutoTimer);heroAutoTimer=null;}}
function startHeroAutoScroll(){
 stopHeroAutoScroll();
 if(heroSlidesData.length<=1)return;
 if(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches)return;
 heroAutoTimer=setInterval(()=>{
  if(document.hidden)return;
  setHeroSlide(heroSlideIndex+1);
 },5000);
}
function setHeroSlide(nextIdx){
 if(!heroSlidesData.length)return;
 heroSlideIndex=((nextIdx%heroSlidesData.length)+heroSlidesData.length)%heroSlidesData.length;
 const track=$("#heroSlidesTrack");
 if(track)track.style.transform=`translateX(-${heroSlideIndex*100}%)`;
 $$("#heroSlideDots .hero-carousel-dot").forEach((dot,i)=>{
  const active=i===heroSlideIndex;
  dot.classList.toggle("active",active);
  if(active)dot.setAttribute("aria-current","true");
  else dot.removeAttribute("aria-current");
 });
 const slide=heroSlidesData[heroSlideIndex];
 const exploreBtn=$("#exploreButton"),exploreTxt=$("#exploreButtonText");
 if(exploreBtn){
  exploreBtn.dataset.heroTarget=(slide?.target_url&&slide.target_url.trim())||heroBaseCtaUrl||"/#productsSection";
 }
 if(exploreTxt&&slide){
  exploreTxt.textContent=(slide.cta_label&&slide.cta_label.trim())||heroBaseCtaLabel||"Explore collection";
 }
 const heroArt=$("#heroArt");
 if(heroArt&&slide){
  heroArt.setAttribute("aria-label",slide.title||slide.media_alt||"Featured collection slide");
 }
 $$("#heroSlidesTrack video.hero-slide-media").forEach((vid,i)=>{
  try{
   if(i===heroSlideIndex)vid.play()?.catch(()=>{});
   else vid.pause();
  }catch{}
 });
}
function renderHeroSlidesCarousel(slides,data){
 const carousel=$("#heroCarousel"),track=$("#heroSlidesTrack"),dots=$("#heroSlideDots"),prev=$("#heroSlidePrev"),next=$("#heroSlideNext");
 const heroArt=$("#heroArt"),heroImg=$("#heroImage"),heroVid=$("#heroVideo"),defaultArt=$("#heroDefaultArt");
 if(!carousel||!track||!heroArt)return false;
 const activeSlides=Array.isArray(slides)?slides.filter(s=>s&&s.media_path):[];
 const hasFallback=Boolean(data?.image_path&&String(data.image_path).trim());
 const combined=[...activeSlides];
 if(activeSlides.length&&hasFallback&&!activeSlides.some(s=>s.media_path===data.image_path)){
  combined.unshift({
   id:"hero-primary",
   media_type:data.media_type||"image",
   media_path:data.image_path,
   media_alt:data.image_alt||data.tag_title||"Featured collection",
   title:data.tag_title||"",
   subtitle:data.tag_subtitle||"",
   cta_label:data.cta_label||"Explore collection",
   target_url:data.cta_url||"/#productsSection",
   updated_at:data.updated_at||""
  });
 }
 heroSlidesData=combined;
 heroSlideIndex=0;
 stopHeroAutoScroll();
 if(!heroSlidesData.length){
  carousel.classList.add("hidden");
  heroArt.classList.remove("has-slides");
  track.innerHTML="";
  if(dots){dots.innerHTML="";dots.classList.add("hidden");}
  prev?.classList.add("hidden");
  next?.classList.add("hidden");
  return false;
 }
 heroImg?.classList.add("hidden");
 heroImg?.removeAttribute("src");
 if(heroVid){heroVid.pause?.();heroVid.removeAttribute("src");heroVid.classList.add("hidden");}
 defaultArt?.classList.add("hidden");
 heroArt.classList.add("has-image","has-slides");
 carousel.classList.remove("hidden");
 track.innerHTML=heroSlidesData.map((s,idx)=>{
  const bust=s.updated_at?`?v=${encodeURIComponent(s.updated_at)}`:"";
  const src=escapeHTML(s.media_path+bust);
  const alt=escapeHTML(s.media_alt||s.title||data?.tag_title||"Featured collection");
  const isVid=s.media_type==="video"||/\.(mp4|webm)(\?|$)/i.test(s.media_path);
  const mediaEl=isVid
   ?`<video class="hero-slide-media hero-slide-video" src="${src}" autoplay muted loop playsinline preload="metadata" aria-label="${alt}"></video><button type="button" class="hero-slide-mute" data-hero-mute="${idx}" aria-label="Unmute video" aria-pressed="false">🔇 Unmute</button>`
   :`<img class="hero-slide-media" src="${src}" alt="${alt}">`;
  const target=escapeHTML(s.target_url||heroBaseCtaUrl||"/#productsSection");
  const ctaText=escapeHTML(s.cta_label||heroBaseCtaLabel||"Explore collection");
  const resolvedTitle=s.title||(s.subtitle?"":data?.tag_title)||"";
  const resolvedSub=s.subtitle||(s.title?"":data?.tag_subtitle)||"";
  const titleText=resolvedTitle?`<strong>${escapeHTML(resolvedTitle)}</strong>`:"";
  const subText=resolvedSub?`<small>${escapeHTML(resolvedSub)}</small>`:"";
  return `<div class="hero-carousel-slide" data-slide-index="${idx}" data-hero-target="${target}" role="group" aria-roledescription="slide" aria-label="Slide ${idx+1} of ${heroSlidesData.length}">${mediaEl}<div class="hero-slide-scrim"></div><div class="hero-slide-overlay">${(titleText||subText)?`<div class="hero-slide-copy">${titleText}${subText}</div>`:""}<button type="button" class="hero-slide-cta" data-hero-target="${target}">${ctaText} <span aria-hidden="true">↗</span></button></div></div>`;
 }).join("");
 const multi=heroSlidesData.length>1;
 prev?.classList.toggle("hidden",!multi);
 next?.classList.toggle("hidden",!multi);
 if(dots){
  dots.classList.toggle("hidden",!multi);
  dots.innerHTML=multi?heroSlidesData.map((_,i)=>`<button type="button" class="hero-carousel-dot ${i===0?"active":""}" data-hero-dot="${i}" role="tab" aria-label="Show slide ${i+1}" ${i===0?'aria-current="true"':""}></button>`).join(""):"";
 }
 setHeroSlide(0);
 startHeroAutoScroll();
 return true;
}
let categoryAutoTimer=null,categoryScrollSyncTimer=null;
function stopCategoryAutoScroll(){if(categoryAutoTimer){clearInterval(categoryAutoTimer);categoryAutoTimer=null;}}
function getCategoryCarouselMetrics(){
 const viewport=$("#categoryCarouselViewport"),track=$("#categoryCardsTrack");
 if(!viewport||!track)return null;
 const cards=[...track.querySelectorAll(".category-card")];
 if(!cards.length)return null;
 const gap=parseFloat(getComputedStyle(track).columnGap||getComputedStyle(track).gap||"16")||16;
 const cardW=cards[0].getBoundingClientRect().width||cards[0].offsetWidth||220;
 const step=Math.max(1,cardW+gap);
 const maxScroll=Math.max(0,viewport.scrollWidth-viewport.clientWidth);
 const visibleCount=Math.max(1,Math.floor((viewport.clientWidth+gap*0.5)/step));
 const pages=Math.max(1,cards.length-visibleCount+1);
 return {viewport,track,cards,step,maxScroll,visibleCount,pages};
}
function syncCategoryCarouselUI(){
 const m=getCategoryCarouselMetrics();
 const dots=$("#categoryCarouselDots"),controls=$(".category-carousel-controls");
 if(!m){
  if(controls)controls.classList.add("is-single");
  if(dots){dots.innerHTML="";dots.classList.add("hidden");}
  return;
 }
 const hasOverflow=m.maxScroll>8&&m.pages>1;
 if(controls)controls.classList.toggle("is-single",!hasOverflow);
 if(dots){
  dots.classList.toggle("hidden",!hasOverflow);
  const currentIdx=hasOverflow?Math.min(m.pages-1,Math.max(0,Math.round(m.viewport.scrollLeft/m.step))):0;
  if(dots.childElementCount!==m.pages){
   dots.innerHTML=hasOverflow?Array.from({length:m.pages},(_,i)=>`<button type="button" class="category-carousel-dot ${i===currentIdx?"active":""}" data-cat-dot="${i}" role="tab" aria-label="Show category slide ${i+1}" ${i===currentIdx?'aria-current="true"':""}></button>`).join(""):"";
  }else{
   dots.querySelectorAll(".category-carousel-dot").forEach((d,i)=>{
    const act=i===currentIdx;
    d.classList.toggle("active",act);
    if(act)d.setAttribute("aria-current","true");
    else d.removeAttribute("aria-current");
   });
  }
 }
}
function scrollCategoryBy(delta){
 const m=getCategoryCarouselMetrics();
 if(!m||m.maxScroll<=8)return;
 const currentIdx=Math.round(m.viewport.scrollLeft/m.step);
 let nextIdx=currentIdx+delta;
 if(delta>0&&m.viewport.scrollLeft>=m.maxScroll-6)nextIdx=0;
 else if(delta<0&&m.viewport.scrollLeft<=4)nextIdx=m.pages-1;
 else nextIdx=Math.max(0,Math.min(m.pages-1,nextIdx));
 const targetLeft=nextIdx>=m.pages-1?m.maxScroll:nextIdx*m.step;
 m.viewport.scrollTo({left:targetLeft,behavior:"smooth"});
}
function scrollCategoryToIndex(idx){
 const m=getCategoryCarouselMetrics();
 if(!m||m.maxScroll<=8)return;
 const clamped=Math.max(0,Math.min(m.pages-1,idx));
 const targetLeft=clamped>=m.pages-1?m.maxScroll:clamped*m.step;
 m.viewport.scrollTo({left:targetLeft,behavior:"smooth"});
}
function startCategoryAutoScroll(){
 stopCategoryAutoScroll();
 if(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches)return;
 const m=getCategoryCarouselMetrics();
 if(!m||m.maxScroll<=8)return;
 categoryAutoTimer=setInterval(()=>{
  if(document.hidden)return;
  scrollCategoryBy(1);
 },3400);
}
function refreshCategoryCarousel(){
 syncCategoryCarouselUI();
 startCategoryAutoScroll();
}
let promoBannerTimer=null;
async function fetchHeroBanner(){try{const response=await fetch("/api/hero-banner",{cache:"no-store",headers:{Accept:"application/json"}});if(!response.ok)return null;const result=await response.json();if(!result.success||!result.data)return null;return result.data;}catch{return null}}
function applyHeroBanner(data){if(!data)return;const setText=(sel,val)=>{const el=$(sel);if(el&&typeof val==="string"&&val.trim())el.textContent=val.trim();};heroBaseCtaLabel=(typeof data.cta_label==="string"&&data.cta_label.trim())?data.cta_label.trim():"Explore collection";heroBaseCtaUrl=(typeof data.cta_url==="string"&&data.cta_url.trim())?data.cta_url.trim():"/#productsSection";const exploreBtn=$("#exploreButton");if(exploreBtn)exploreBtn.dataset.heroTarget=heroBaseCtaUrl;setText("#heroEyebrowText",data.eyebrow);if($("#heroTitleLine1")&&typeof data.title_line1==="string")$("#heroTitleLine1").textContent=data.title_line1;if($("#heroTitleEmphasis")&&typeof data.title_emphasis==="string")$("#heroTitleEmphasis").textContent=data.title_emphasis;setText("#heroDescription",data.description);setText("#exploreButtonText",heroBaseCtaLabel);if($("#heroNote")&&typeof data.hero_note==="string")$("#heroNote").textContent=data.hero_note;setText("#heroProofTitle",data.proof_title);setText("#heroProofSubtitle",data.proof_subtitle);setText("#heroTagTitle",data.tag_title);setText("#heroTagSubtitle",data.tag_subtitle);const captionEl=$("#heroArtCaption");if(captionEl&&typeof data.art_caption==="string"&&data.art_caption.trim()){const parts=data.art_caption.split("·").map(s=>escapeHTML(s.trim())).filter(Boolean);captionEl.innerHTML=parts.join(" <span>·</span> ");}if(renderHeroSlidesCarousel(data.slides,data))return;const heroArt=$("#heroArt"),heroImg=$("#heroImage"),heroVid=$("#heroVideo"),defaultArt=$("#heroDefaultArt");if(heroArt&&heroImg&&defaultArt){const hasMedia=Boolean(data.image_path&&String(data.image_path).trim());if(hasMedia){const bust=data.updated_at?`?v=${encodeURIComponent(data.updated_at)}`:"";const mediaUrl=data.image_path+bust;const mediaAlt=data.image_alt||`${data.tag_title||"THE HERITAGE EDIT"} — ${data.tag_subtitle||"Objects with a story"}`;const isVid=data.media_type==="video"||/\.(mp4|webm)(\?|$)/i.test(data.image_path);if(isVid&&heroVid){heroImg.removeAttribute("src");heroImg.classList.add("hidden");heroVid.src=mediaUrl;heroVid.setAttribute("aria-label",mediaAlt);heroVid.classList.remove("hidden");heroVid.play?.().catch(()=>{});}else{if(heroVid){heroVid.pause?.();heroVid.removeAttribute("src");heroVid.classList.add("hidden");}heroImg.src=mediaUrl;heroImg.alt=mediaAlt;heroImg.classList.remove("hidden");}defaultArt.classList.add("hidden");heroArt.classList.add("has-image");heroArt.setAttribute("aria-label",mediaAlt);}else{heroImg.removeAttribute("src");heroImg.classList.add("hidden");if(heroVid){heroVid.pause?.();heroVid.removeAttribute("src");heroVid.classList.add("hidden");}defaultArt.classList.remove("hidden");heroArt.classList.remove("has-image");heroArt.setAttribute("aria-label","Decorative brass and copper vessels");}}}
async function fetchBanners(){try{const response=await fetch("/api/banners",{cache:"no-store",headers:{Accept:"application/json"}});if(!response.ok)throw new Error("banners unavailable");const result=await response.json();if(!result.success||!Array.isArray(result.data))throw new Error("banners unavailable");return result.data||[];}catch(e){console.info("Banners unavailable:",e.message);return[]}}
function renderBanners(banners){if(promoBannerTimer){clearInterval(promoBannerTimer);promoBannerTimer=null;}const now=new Date();const active=banners.filter(b=>{if(b.status!=='active')return false;if(b.is_festive){if(b.starts_at&&now<b.starts_at*1000)return false;if(b.ends_at&&now>b.ends_at*1000)return false}return true});if(active.length===0)return null;const container=document.createElement('section');container.className='store-banners section-shell';container.innerHTML=`<div class="banners-carousel">`+active.map(banner=>{const isVid=banner.media_type==='video'||/\.(mp4|webm)(\?|$)/i.test(banner.image_path||'');const mediaTag=isVid?`<video class="banner-slide-img" src="${escapeHTML(banner.image_path)}" autoplay muted loop playsinline preload="metadata" aria-label="${escapeHTML(banner.alt_text||banner.title)}"></video>`:`<img class="banner-slide-img" src="${escapeHTML(banner.image_path)}" alt="${escapeHTML(banner.alt_text||banner.title)}" loading="lazy">`;const target=banner.target_url&&String(banner.target_url).trim();const ctaBtn=target?`<button type="button" class="banner-cta" data-banner-target="${escapeHTML(target)}">${escapeHTML(banner.cta_label||'Shop collection')} <span aria-hidden="true">→</span></button>`:'';return `<div class="banner-slide ${target?'is-clickable':''}" ${target?`data-banner-target="${escapeHTML(target)}"`:''}>${mediaTag}<div class="banner-overlay"><div class="banner-caption"><h2>${escapeHTML(banner.title)}</h2><p>${escapeHTML(banner.alt_text||'')}</p>${ctaBtn}</div></div></div>`;}).join('')+`</div>`;const dots=document.createElement('div');dots.className='banner-dots';for(let i=0;i<active.length;i++){dots.innerHTML+=`<button type="button" class="banner-dot ${i===0?'active':''}" data-banner-index="${i}" aria-label="Show banner ${i+1}" ${i===0?'aria-current="true"':''}></button>`;}container.appendChild(dots);let current=0;const carousel=container.querySelector('.banners-carousel');const dotsArr=container.querySelectorAll('.banner-dot');const slides=container.querySelectorAll('.banner-slide');function showSlide(n){current=((n%active.length)+active.length)%active.length;slides.forEach((s,i)=>s.classList.toggle('active',i===current));dotsArr.forEach((d,i)=>{const activeDot=i===current;d.classList.toggle('active',activeDot);if(activeDot)d.setAttribute('aria-current','true');else d.removeAttribute('aria-current');});if(carousel&&slides[current])carousel.scrollTo({left:Math.max(0,slides[current].offsetLeft-carousel.offsetLeft),behavior:'smooth'});}dotsArr.forEach((dot,i)=>dot.addEventListener('click',()=>showSlide(i)));container.addEventListener('click',e=>{const t=e.target.closest('[data-banner-target]');if(t){e.stopPropagation();navigateToBannerTarget(t.dataset.bannerTarget);}});if(active.length>1){promoBannerTimer=setInterval(()=>{if(!document.hidden&&container.isConnected)showSlide(current+1);},8000);container.addEventListener('mouseenter',()=>{clearInterval(promoBannerTimer);promoBannerTimer=null;});container.addEventListener('mouseleave',()=>{if(!promoBannerTimer&&container.isConnected)promoBannerTimer=setInterval(()=>{if(!document.hidden&&container.isConnected)showSlide(current+1);},8000);});}return container}
function applyBannersToDom(banners){document.querySelectorAll('section.store-banners').forEach(el=>el.remove());const bannerContainer=renderBanners(Array.isArray(banners)?banners:[]);const productsSec=$('#productsSection');if(bannerContainer&&productsSec?.parentNode){productsSec.parentNode.insertBefore(bannerContainer,productsSec);}}
function renderTrustStrip(items){
 const strip=$("#trustStrip");
 if(!strip||!Array.isArray(items)||!items.length)return;
 strip.innerHTML=items.slice(0,4).map(item=>{
  const icon=escapeHTML(String(item?.icon||"✦").trim()||"✦");
  const title=escapeHTML(String(item?.title||"").trim());
  const subtitle=escapeHTML(String(item?.subtitle||"").trim());
  return `<div><span class="trust-icon">${icon}</span><span><strong>${title}</strong>${subtitle?`<small>${subtitle}</small>`:""}</span></div>`;
 }).join("");
}
function syncContactLink(){const link=$("#contactLink");if(!link)return;const digits=String(window.storeWhatsappNumber||"").replace(/[^\d]/g,"");if(digits){link.textContent="Contact on WhatsApp";link.href=`https://wa.me/${digits}?text=${encodeURIComponent("Hi 24 Karat Metals! I have a question about your products.")}`;link.target="_blank";link.rel="noopener noreferrer";}else{link.textContent="Contact details";link.href="#footerHelp";link.removeAttribute("target");link.removeAttribute("rel");}}
async function init(){$("#year").textContent=new Date().getFullYear();$("#locationText").textContent=state.location||"Your location";syncContactLink();if(window.storeSettingsData?.trust_strip)renderTrustStrip(window.storeSettingsData.trust_strip);renderProducts();syncPriceSliderFromState();renderCart();
 fetchHeroBanner().then(applyHeroBanner);
 $("#heroSlidePrev")?.addEventListener("click",e=>{e.stopPropagation();setHeroSlide(heroSlideIndex-1);startHeroAutoScroll();});
 $("#heroSlideNext")?.addEventListener("click",e=>{e.stopPropagation();setHeroSlide(heroSlideIndex+1);startHeroAutoScroll();});
 $("#heroSlideDots")?.addEventListener("click",e=>{const dot=e.target.closest("[data-hero-dot]");if(!dot)return;e.stopPropagation();setHeroSlide(Number(dot.dataset.heroDot)||0);startHeroAutoScroll();});
 $("#heroSlidesTrack")?.addEventListener("click",e=>{
  const muteBtn=e.target.closest("[data-hero-mute]");
  if(muteBtn){
   e.stopPropagation();
   const slideEl=muteBtn.closest(".hero-carousel-slide");
   const vid=slideEl?.querySelector("video");
   if(vid){
    vid.muted=!vid.muted;
    muteBtn.setAttribute("aria-pressed",vid.muted?"false":"true");
    muteBtn.textContent=vid.muted?"🔇 Unmute":"🔊 Mute";
   }
   return;
  }
  const targetEl=e.target.closest("[data-hero-target]");
  if(targetEl){e.stopPropagation();navigateToBannerTarget(targetEl.dataset.heroTarget);}
 });
 const heroSection=$(".hero");
 heroSection?.addEventListener("mouseenter",stopHeroAutoScroll);
 heroSection?.addEventListener("mouseleave",startHeroAutoScroll);
 heroSection?.addEventListener("focusin",stopHeroAutoScroll);
 heroSection?.addEventListener("focusout",e=>{if(!heroSection.contains(e.relatedTarget))startHeroAutoScroll();});
 const catSection=$("#categoriesSection"),catViewport=$("#categoryCarouselViewport");
 $("#categoryPrevBtn")?.addEventListener("click",()=>{scrollCategoryBy(-1);startCategoryAutoScroll();});
 $("#categoryNextBtn")?.addEventListener("click",()=>{scrollCategoryBy(1);startCategoryAutoScroll();});
 $("#categoryCarouselDots")?.addEventListener("click",e=>{
  const dot=e.target.closest("[data-cat-dot]");
  if(!dot)return;
  scrollCategoryToIndex(Number(dot.dataset.catDot)||0);
  startCategoryAutoScroll();
 });
 catViewport?.addEventListener("scroll",()=>{
  clearTimeout(categoryScrollSyncTimer);
  categoryScrollSyncTimer=setTimeout(syncCategoryCarouselUI,60);
 },{passive:true});
 catSection?.addEventListener("mouseenter",stopCategoryAutoScroll);
 catSection?.addEventListener("mouseleave",startCategoryAutoScroll);
 catSection?.addEventListener("touchstart",stopCategoryAutoScroll,{passive:true});
 catSection?.addEventListener("touchend",()=>setTimeout(startCategoryAutoScroll,1200),{passive:true});
 catSection?.addEventListener("focusin",stopCategoryAutoScroll);
 catSection?.addEventListener("focusout",e=>{if(!catSection.contains(e.relatedTarget))startCategoryAutoScroll();});
 window.addEventListener("resize",syncCategoryCarouselUI);
 refreshCategoryCarousel();
 document.addEventListener("visibilitychange",()=>{if(document.hidden){stopHeroAutoScroll();stopCategoryAutoScroll();}else{startHeroAutoScroll();startCategoryAutoScroll();}});
 $("#heroArt")?.addEventListener("click",e=>{
  if(e.target.closest("#heroSlidePrev,#heroSlideNext,#heroSlideDots,[data-hero-mute]"))return;
  if($("#heroArt")?.classList.contains("has-slides"))return;
  navigateToBannerTarget($("#exploreButton")?.dataset?.heroTarget||"/#productsSection");
 });
 fetchBanners().then(applyBannersToDom);
 document.addEventListener('error',e=>{if(e.target.matches?.('.product-photo')){e.target.classList.add('image-failed');e.target.closest('.product-image, .modal-product-visual, .cart-thumb')?.classList.remove('has-photo');e.target.nextElementSibling?.classList.remove('hidden')}if(e.target.matches?.('.category-photo')){e.target.classList.add('image-failed');e.target.closest('.category-visual')?.classList.remove('has-image')}},true);
 $("#searchInput").addEventListener("input",e=>{state.query=e.target.value.trim();state.page=1;searchMatches=null;searchTotal=0;const sequence=++searchSequence;clearTimeout(searchTimer);renderProducts();renderSearchSuggestions(state.query);if(state.query&&liveCatalogue)searchTimer=setTimeout(()=>fetchSearchResults(state.query,sequence),220);else if(!state.query)$("#searchSuggestions").classList.add("hidden")});
 $("#searchInput").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();submitSearch()}if(e.key==="Escape"){$("#searchInput").value="";state.query="";searchMatches=null;++searchSequence;renderProducts();$("#searchSuggestions").classList.add("hidden")}});
 $("#searchSubmit").addEventListener("click",submitSearch);$("#searchCategory").addEventListener("change",e=>selectCategory(e.target.value));
 document.addEventListener("click",e=>{if(!e.target.closest(".search-wrap"))$("#searchSuggestions").classList.add("hidden");const crumbHome=e.target.closest("[data-crumb-home]");if(crumbHome){e.preventDefault();resetFilters(true);return;}const treeToggle=e.target.closest("[data-tree-toggle]");if(treeToggle){const key=treeToggle.dataset.treeToggle;if(key){if(collapsedTreeBranches.has(key))collapsedTreeBranches.delete(key);else collapsedTreeBranches.add(key);renderSidebarFilters();}return;}const add=e.target.closest("[data-add]"),cardDec=e.target.closest("[data-card-dec]"),wish=e.target.closest("[data-wish]"),wa=e.target.closest("[data-whatsapp]"),detailReviews=e.target.closest("[data-detail-reviews]"),detail=e.target.closest("[data-detail]"),cat=e.target.closest("[data-category]"),comboBtn=e.target.closest("[data-side-combo-material],[data-side-combo-category]"),sideMatBtn=e.target.closest("[data-side-material]"),sideCatBtn=e.target.closest("[data-side-cat]"),qty=e.target.closest("[data-qty]"),removeCart=e.target.closest("[data-remove-cart]"),clear=e.target.closest("[data-clear]"),suggestion=e.target.closest("[data-suggestion]");if(wa){e.stopPropagation();return;}if(cardDec){e.stopPropagation();decrementFromCard(cardDec.dataset.cardDec);return;}if(add){e.stopPropagation();addToCart(add.dataset.add);return;}if(wish){e.stopPropagation();toggleWish(wish.dataset.wish);return;}if(suggestion){const p=PRODUCTS.find(p=>p.id===Number(suggestion.dataset.suggestion));if(p){$("#searchInput").value=p.name;state.query=p.name;leaveAllSubPages();renderProducts();$("#searchSuggestions").classList.add("hidden");showProduct(p.id);}return;}if(comboBtn){state.material=comboBtn.dataset.sideComboMaterial||"All";if(state.material!=="All")collapsedTreeBranches.delete(`material:${state.material}`);if(comboBtn.dataset.sideComboCategory)collapsedTreeBranches.delete(`category:${comboBtn.dataset.sideComboCategory}`);selectCategory(comboBtn.dataset.sideComboCategory||"All",{fromSidebar:true,preserveMaterial:true,preservePriceAndStock:true});return;}if(sideMatBtn){const nextMat=sideMatBtn.dataset.sideMaterial||"All";const resetHier=sideMatBtn.dataset.resetHierarchy==="1"||sideMatBtn.dataset.clearChildCategory==="1";const keepCat=sideMatBtn.dataset.preserveCategory==="1";state.material=nextMat;if(nextMat!=="All")collapsedTreeBranches.delete(`material:${nextMat}`);if(resetHier){state.category="All";}else if(!keepCat&&state.category!=="All"){if(nextMat!=="All"&&countFacetProducts({category:state.category,material:nextMat})===0)state.category="All";}state.page=1;const matSel=$("#materialFilter");if(matSel&&[...matSel.options].some(o=>o.value===state.material))matSel.value=state.material;const r=$(`input[name=sideMaterial][value="${state.material}"]`);if(r)r.checked=true;const url=new URL(state.category==="All"?"/":`/category/${categorySlug(state.category)}`,location.origin);if(state.material!=="All")url.searchParams.set("material",state.material);if(state.query)url.searchParams.set("q",state.query);if(location.pathname+location.search!==url.pathname+url.search)history.pushState({},"",url);const cfg=getFilterSidebarConfig();document.body.classList.toggle("category-page-open",state.category!=="All"||(cfg.hierarchy_mode!=="flat"&&state.material!=="All"));restoreSeo();renderProducts();return;}if(sideCatBtn){const nextCat=sideCatBtn.dataset.sideCat||"All";const resetHier=sideCatBtn.dataset.resetHierarchy==="1"||sideCatBtn.dataset.clearChildMaterial==="1";const keepMat=!resetHier&&sideCatBtn.dataset.preserveMaterial==="1";if(nextCat!=="All")collapsedTreeBranches.delete(`category:${nextCat}`);selectCategory(nextCat,{fromSidebar:true,preserveMaterial:keepMat,preservePriceAndStock:true});return;}if(cat){selectCategory(cat.dataset.category,{fromSidebar:Boolean(cat.closest(".marketplace-sidebar"))});return;}if(qty){changeQty(qty.dataset.qty,Number(qty.dataset.delta),qty.dataset.cartIndex);return;}if(removeCart){const index=Number(removeCart.dataset.removeCart);if(Number.isInteger(index)&&state.cart[index]){const [removed]=state.cart.splice(index,1);saveState();renderCart();refreshCardAddSlots(removed.id,getCartQtyForProduct(removed.id)>0?"bump":"");bumpCartBadge();const product=PRODUCTS.find(item=>Number(item.id)===Number(removed.id));toast(`${product?.name||"Item"} removed from your cart`);}return;}if(clear){if(clear.dataset.clear==="category"){const cfg=getFilterSidebarConfig();selectCategory("All",{fromSidebar:true,preserveMaterial:cfg.hierarchy_mode!=="flat",preservePriceAndStock:true});return;}if(clear.dataset.clear==="material"){state.material="All";if($("#materialFilter"))$("#materialFilter").value="All";const allRadio=$("input[name=sideMaterial][value=All]");if(allRadio)allRadio.checked=true;const u=new URL(location.href);if(u.searchParams.has("material")){u.searchParams.delete("material");history.replaceState({},"",u);}}if(clear.dataset.clear==="price"){state.minPrice="";state.maxPrice="";$("#minPrice").value="";$("#maxPrice").value="";syncPriceSliderFromState();}if(clear.dataset.clear==="stock"){state.inStockOnly=false;$("#inStockOnly").checked=false}if(clear.dataset.clear==="query"){state.query="";searchMatches=null;searchTotal=0;++searchSequence;$("#searchInput").value=""}state.page=1;renderProducts();return;}if(detailReviews){e.stopPropagation();showProduct(detailReviews.dataset.detailReviews,false,{scrollToReviews:true});return;}if(detail){showProduct(detail.dataset.detail);}});
 $("#productModalContent")?.addEventListener("click",async e=>{
  const authBtn=e.target.closest("[data-pdp-open-auth]");
  if(authBtn){
   const mode=authBtn.dataset.pdpOpenAuth==="register"?"register":"login";
   if(typeof window.openStoreAuthModal==="function")window.openStoreAuthModal(mode,{reviewPending:true});
   else $("#accountButton")?.click();
   return;
  }
  const thumb=e.target.closest("[data-pdp-thumb]");
  if(thumb){
   const p=PRODUCTS.find(x=>Number(x.id)===Number(state.selectedProduct));if(!p)return;
   pdpActiveImageIdx=Number(thumb.dataset.pdpThumb)||0;
   const gal=$("#pdpGalleryContainer");if(gal)gal.innerHTML=renderPdpGallery(p,pdpActiveImageIdx);
   return;
  }
  const navBtn=e.target.closest("[data-pdp-img-nav]");
  if(navBtn){
   const p=PRODUCTS.find(x=>Number(x.id)===Number(state.selectedProduct));if(!p)return;
   const imgs=buildProductGalleryImages(p);if(imgs.length<=1)return;
   pdpActiveImageIdx=(pdpActiveImageIdx+Number(navBtn.dataset.pdpImgNav)+imgs.length)%imgs.length;
   const gal=$("#pdpGalleryContainer");if(gal)gal.innerHTML=renderPdpGallery(p,pdpActiveImageIdx);
   return;
  }
  const starBtn=e.target.closest("[data-review-star]");
  if(starBtn){
   pdpReviewDraftRating=Math.max(1,Math.min(5,Number(starBtn.dataset.reviewStar)||5));
   const ratingInput=$("#pdpReviewRating");if(ratingInput)ratingInput.value=String(pdpReviewDraftRating);
   $$(".pdp-star-btn",$("#productModalContent")).forEach(btn=>{
    const val=Number(btn.dataset.reviewStar)||0;
    btn.classList.toggle("active",val<=pdpReviewDraftRating);
    btn.setAttribute("aria-checked",val===pdpReviewDraftRating?"true":"false");
   });
   const lbl=$("#pdpStarLabel");if(lbl)lbl.textContent=`${pdpReviewDraftRating} / 5 · ${PDP_STAR_LABELS[pdpReviewDraftRating]||""}`;
   return;
  }
  const simCard=e.target.closest("[data-pdp-similar]");
  if(simCard){
   const simId=Number(simCard.dataset.pdpSimilar);
   let target=PRODUCTS.find(x=>Number(x.id)===simId);
   if(!target){target=await resolveProductId(simId);}
   if(target)showProduct(target.id);
   return;
  }
 });
 $("#productModalContent")?.addEventListener("mouseover",e=>{
  const starBtn=e.target.closest("[data-review-star]");
  if(!starBtn)return;
  const hoverVal=Math.max(1,Math.min(5,Number(starBtn.dataset.reviewStar)||5));
  $$(".pdp-star-btn",$("#productModalContent")).forEach(btn=>{
   btn.classList.toggle("is-hovered",Number(btn.dataset.reviewStar)<=hoverVal);
  });
 });
 $("#productModalContent")?.addEventListener("mouseout",e=>{
  const picker=e.target.closest(".pdp-star-picker");
  if(!picker)return;
  if(e.relatedTarget&&picker.contains(e.relatedTarget))return;
  $$(".pdp-star-btn",picker).forEach(btn=>btn.classList.remove("is-hovered"));
 });
 $("#productModalContent")?.addEventListener("keydown",e=>{
  const starBtn=e.target.closest("[data-review-star]");
  if(!starBtn)return;
  if(["ArrowRight","ArrowUp","ArrowLeft","ArrowDown"].includes(e.key)){
   e.preventDefault();
   const cur=Math.max(1,Math.min(5,Number(starBtn.dataset.reviewStar)||5));
   const next=(e.key==="ArrowRight"||e.key==="ArrowUp")?Math.min(5,cur+1):Math.max(1,cur-1);
   const nextBtn=starBtn.closest(".pdp-star-picker")?.querySelector(`[data-review-star="${next}"]`);
   if(nextBtn){nextBtn.click();nextBtn.focus();}
  }
 });
 $("#productModalContent")?.addEventListener("input",e=>{
  if(e.target.matches("#pdpReviewComment")){
   const cnt=$("#pdpReviewCharCount");
   if(cnt)cnt.textContent=`${e.target.value.length} / 1000`;
  }
 });
 $("#productModalContent")?.addEventListener("submit",async e=>{
  if(!e.target.matches("#pdpReviewForm"))return;
  e.preventDefault();
  const p=PRODUCTS.find(x=>Number(x.id)===Number(state.selectedProduct));if(!p)return;
  const statusEl=$("#pdpReviewStatus");
  const submitBtn=$("#pdpReviewSubmit");
  if(!window.storeUser){
   if(statusEl){statusEl.classList.add("error");statusEl.textContent="Please sign in to write a review.";}
   if(typeof window.openStoreAuthModal==="function")window.openStoreAuthModal("login",{reviewPending:true});
   return;
  }
  const reviewer_name=$("#pdpReviewerName")?.value.trim()||window.storeUser.name||"";
  const rating=Math.max(1,Math.min(5,Number($("#pdpReviewRating")?.value)||pdpReviewDraftRating||5));
  const title=$("#pdpReviewTitle")?.value.trim()||"";
  const comment=$("#pdpReviewComment")?.value.trim()||"";
  if(reviewer_name.length<2){if(statusEl){statusEl.classList.add("error");statusEl.textContent="Please enter your name (at least 2 characters).";}return;}
  if(comment.length<5){if(statusEl){statusEl.classList.add("error");statusEl.textContent="Please write a slightly longer review (at least 5 characters).";}return;}
  if(!liveCatalogue){
   const newRev={id:Date.now(),reviewer_name,rating,title,comment,verified_purchase:false,created_at:Math.floor(Date.now()/1000)};
   p.reviews_list=[newRev,...(Array.isArray(p.reviews_list)?p.reviews_list:[])];
   p.reviews=Number(p.reviews||0)+1;
   p.rating=Number((((Number(p.rating||rating)*(p.reviews-1))+rating)/p.reviews).toFixed(1));
   p.rating_breakdown={5:0,4:0,3:0,2:0,1:0,...(p.rating_breakdown||{})};
   p.rating_breakdown[rating]=Number(p.rating_breakdown[rating]||0)+1;
   pdpReviewDraftRating=5;
   const revWrap=$("#pdpReviewsSection");if(revWrap)revWrap.innerHTML=renderPdpReviewsSection(p,5);
   const rat=$("#pdpRatingSummary");if(rat)rat.innerHTML=renderPdpRatingBadge(p);
   renderProducts();
   toast("Review added");
   return;
  }
  if(submitBtn)submitBtn.disabled=true;
  if(statusEl){statusEl.classList.remove("error");statusEl.textContent="Publishing review…";}
  try{
   const sid=sessionStorage.getItem("24km-sid")||"";
   const csrfRes=await fetch("/api/csrf",{credentials:"same-origin",headers:{Accept:"application/json",...(sid?{"X-Session-Token":sid}:{})}});
   const csrfJson=await csrfRes.json().catch(()=>({}));
   const token=csrfJson?.data?.token||"";
   const nextSid=csrfJson?.data?.sessionToken||sid;
   if(csrfJson?.data?.sessionToken)sessionStorage.setItem("24km-sid",csrfJson.data.sessionToken);
   const res=await fetch(`/api/products/${encodeURIComponent(p.id)}/reviews`,{
    method:"POST",
    credentials:"same-origin",
    headers:{"Content-Type":"application/json",Accept:"application/json","X-CSRF-Token":token,...(nextSid?{"X-Session-Token":nextSid}:{})},
    body:JSON.stringify({reviewer_name,rating,title,comment})
   });
   const result=await res.json().catch(()=>({}));
   if(res.status===401){
    if(submitBtn)submitBtn.disabled=false;
    if(statusEl){statusEl.classList.add("error");statusEl.textContent="Please sign in to publish your review.";}
    if(typeof window.openStoreAuthModal==="function")window.openStoreAuthModal("login",{reviewPending:true});
    return;
   }
   if(!res.ok||!result.success){
    throw new Error(result?.error?.message||"Could not publish review. Please try again.");
   }
   p.rating=result.data.rating;
   p.reviews=result.data.reviews;
   p.rating_breakdown=result.data.rating_breakdown;
   p.reviews_list=result.data.reviews_list;
   p.detailLoaded=true;
   pdpReviewDraftRating=5;
   const revWrap=$("#pdpReviewsSection");if(revWrap)revWrap.innerHTML=renderPdpReviewsSection(p,5);
   const rat=$("#pdpRatingSummary");if(rat)rat.innerHTML=renderPdpRatingBadge(p);
   const simWrap=$("#pdpSimilarSection");if(simWrap)simWrap.innerHTML=renderPdpSimilarSection(p);
   const st=$("#pdpReviewStatus");if(st){st.classList.remove("error");st.textContent="Thank you! Your review has been published.";}
   renderProducts();
   toast("Review published");
  }catch(err){
   if(submitBtn)submitBtn.disabled=false;
   if(statusEl){statusEl.classList.add("error");statusEl.textContent=err?.message||"Could not publish review.";}
  }
 });
 window.addEventListener("24km-auth-changed",()=>{
  if(state.selectedProduct&&document.body.classList.contains("product-page-open")){
   refreshPdpReviewsSection();
  }
 });
 window.addEventListener("24km-settings",e=>{syncContactLink();renderTrustStrip(e?.detail?.trust_strip||window.storeSettingsData?.trust_strip);renderProducts();if(isPoliciesPage())renderPoliciesPage();if(isFaqsPage())renderFaqsPage();if(state.selectedProduct){const p=PRODUCTS.find(x=>Number(x.id)===Number(state.selectedProduct));const btn=$("#modalWhatsappButton");if(p&&btn)btn.href=buildWhatsAppUrl(p,{size:$("#modalSize")?.value,color:$("#modalColor")?.value,qty:$("#modalQty")?.value});}});
 window.addEventListener("24km-settings-updated",()=>{if(isPoliciesPage())renderPoliciesPage();if(isFaqsPage())renderFaqsPage();});
 window.addEventListener("pageshow",()=>{state.cart=loadJSON("24km-cart",[]);renderCart();refreshCardAddSlots();});
 document.addEventListener("keydown",e=>{const img=e.target.closest?.(".product-image[data-detail]");if(img&&(e.key==="Enter"||e.key===" ")&&!e.target.closest("button")){e.preventDefault();showProduct(img.dataset.detail);}});
 const minPriceRange=$("#minPriceRange"),maxPriceRange=$("#maxPriceRange");
 minPriceRange?.addEventListener("input",()=>{const {maxBound}=getCatalogMaxPrice();let minVal=Number(minPriceRange.value)||0;let maxVal=Number(maxPriceRange?.value);if(!Number.isFinite(maxVal))maxVal=maxBound;if(minVal>maxVal){minVal=maxVal;minPriceRange.value=String(minVal);}state.minPrice=minVal>0?String(minVal):"";$("#minPrice").value=state.minPrice;state.page=1;syncPriceSliderFromState();renderProducts();});
 maxPriceRange?.addEventListener("input",()=>{const {maxBound}=getCatalogMaxPrice();let maxVal=Number(maxPriceRange.value);if(!Number.isFinite(maxVal))maxVal=maxBound;let minVal=Number(minPriceRange?.value)||0;if(maxVal<minVal){maxVal=minVal;maxPriceRange.value=String(maxVal);}state.maxPrice=maxVal<maxBound?String(maxVal):"";$("#maxPrice").value=state.maxPrice;state.page=1;syncPriceSliderFromState();renderProducts();});
 $("#materialFilter").addEventListener("change",e=>{state.material=e.target.value;const r=$(`input[name=sideMaterial][value="${state.material}"]`);if(r)r.checked=true;state.page=1;renderProducts()});
 $("#marketplaceSidebar")?.addEventListener("change",e=>{const r=e.target.closest?.('input[name="sideMaterial"]');if(!r)return;state.material=r.value;$("#materialFilter").value=r.value;state.page=1;renderProducts();});
 $("#priceFilterForm").addEventListener("submit",e=>{e.preventDefault();let minVal=$("#minPrice").value.trim(),maxVal=$("#maxPrice").value.trim();if(minVal!==""&&Number(minVal)<0)minVal="0";if(maxVal!==""&&Number(maxVal)<0)maxVal="0";if(minVal!==""&&maxVal!==""&&Number(minVal)>Number(maxVal)){[minVal,maxVal]=[maxVal,minVal];} $("#minPrice").value=minVal;$("#maxPrice").value=maxVal;state.minPrice=minVal;state.maxPrice=maxVal;state.page=1;syncPriceSliderFromState();renderProducts()});$("#inStockOnly").addEventListener("change",e=>{state.inStockOnly=e.target.checked;state.page=1;renderProducts()});$("#sortSelect").addEventListener("change",e=>{state.sort=e.target.value;state.page=1;renderProducts()});$("#openFiltersButton")?.addEventListener("click",openFilterDrawer);$("#closeFiltersButton")?.addEventListener("click",closeFilterDrawer);$("#filterDrawerBackdrop")?.addEventListener("click",closeFilterDrawer);$("#applyMobileFilters")?.addEventListener("click",()=>{closeFilterDrawer();$("#productsSection")?.scrollIntoView({behavior:"smooth",block:"start"});});async function goToProductPage(target){const size=12;target=Math.max(1,Number(target)||1);const requested=(target-1)*size+1;try{while(liveCatalogue&&filteredProducts().length<requested){if(state.query&&searchMatches&&searchMatches.length<searchTotal){const before=searchMatches.length;await fetchSearchResults(state.query,searchSequence,before);if(searchMatches.length===before)break;}else if(!state.query&&catalogOffset<liveCatalogueTotal){const response=await fetch(`/api/products?limit=48&offset=${catalogOffset}`,{cache:"no-store",headers:{Accept:"application/json"}}),data=await response.json();if(!data.success||!data.data?.length)break;for(const product of data.data.map(mapLiveProduct))if(!PRODUCTS.some(item=>item.id===product.id))PRODUCTS.push(product);catalogOffset+=data.data.length;liveCatalogueTotal=Number(data.meta?.total??liveCatalogueTotal);}else break;}state.page=target;renderProducts();$("#productsSection").scrollIntoView({behavior:"smooth",block:"start"});}catch{toast("Could not load that product page. Please try again.")}}document.addEventListener("click",e=>{const button=e.target.closest("[data-product-page]");if(button&&!button.disabled)goToProductPage(button.dataset.productPage)});$("#clearFilters").addEventListener("click",()=>resetFilters(true));$("#clearEmptyFilters").addEventListener("click",()=>resetFilters(false));$("#viewAllCategories").addEventListener("click",()=>selectCategory("All"));$("#exploreButton").addEventListener("click",()=>navigateToBannerTarget($("#exploreButton")?.dataset?.heroTarget||heroBaseCtaUrl||"/#productsSection"));$("#storyShopButton").addEventListener("click",()=>navigateToProductCatalog());
 $("#openCartButton").addEventListener("click",openCart);$("#closeCartButton").addEventListener("click",closeCart);$("#cartEmpty")?.addEventListener("click",e=>{const cta=e.target.closest("#continueShopping,.empty-cart-cta");if(cta){navigateToProductCatalog();return;}const catLink=e.target.closest("[data-empty-cat]");if(catLink){e.preventDefault();navigateToProductCatalog(catLink.dataset.emptyCat);}});$("#overlay").addEventListener("click",()=>{if(!document.body.classList.contains("cart-page-open"))closeCart();closeModals()});
 $("#locationButton").addEventListener("click",()=>{openModal("#locationModal");$("#locationInput").value=state.location});$("#closeLocationModal").addEventListener("click",closeModals);$("#locationForm").addEventListener("submit",e=>{e.preventDefault();state.location=$("#locationInput").value.trim();localStorage.setItem("24km-location",state.location);$("#locationText").textContent=state.location||"Your location";const pdpLoc=$(".pdp-delivery strong");if(pdpLoc)pdpLoc.textContent=`⌖ Deliver to ${state.location||'your location'}`;closeModals();toast("Delivery location saved")});
 $("#accountButton").addEventListener("click",()=>openModal("#accountModal"));$("#closeAccountModal").addEventListener("click",closeModals);$("#accountContinue").addEventListener("click",closeModals);$("#closeProductModal").addEventListener("click",()=>location.href='/');$("#closeCheckoutModal").addEventListener("click",closeModals);
 $("#checkoutButton").addEventListener("click",()=>{if(!state.cart.length){toast("Your cart is empty");return}$("#checkoutTotal").textContent=$("#cartTotal").textContent;openModal("#checkoutModal")});
 $("#checkoutForm").addEventListener("submit",e=>{e.preventDefault();if(!e.target.reportValidity())return;const name=$("#customerName").value.trim().split(/\s+/)[0];const order="24KM"+Math.random().toString(36).slice(2,8).toUpperCase();closeModals();state.cart=[];saveState();renderCart();refreshCardAddSlots();e.target.reset();openModal("#accountModal");$("#accountModal").innerHTML=`<button type="button" class="modal-close icon-button" id="closeSuccessModal" aria-label="Close">×</button><span class="section-kicker">ORDER PREVIEW COMPLETE</span><h2>Thank you, ${escapeHTML(name)}!</h2><p>Your demo order <strong>${order}</strong> has been created in this browser preview. No payment was taken and no real order was sent to a store.</p><div class="account-perks"><div>✦ <span><strong>Order total: ${escapeHTML($("#checkoutTotal").textContent)}</strong><small>Demo confirmation only</small></span></div></div><button type="button" class="primary-button full-button" id="successContinue">Back to shopping <span>→</span></button>`;$("#closeSuccessModal").addEventListener("click",()=>{closeModals();location.reload()});$("#successContinue").addEventListener("click",()=>{closeModals();location.reload()})});
 $("#contactLink").addEventListener("click",e=>{if(String(window.storeWhatsappNumber||"").replace(/[^\d]/g,""))return;e.preventDefault();toast("WhatsApp contact number can be set in Store Admin → Store theme.")});
 document.addEventListener("keydown",e=>{if(e.key==="Escape"){if($("#marketplaceSidebar")?.classList.contains("open")){closeFilterDrawer();return;}if(document.body.classList.contains('product-page-open')&&!document.body.classList.contains('modal-open'))location.href='/';else{closeCart();closeModals()}}if(document.body.classList.contains('product-page-open')&&(e.key==="ArrowLeft"||e.key==="ArrowRight")&&!e.target.matches?.("input,textarea,select")){const p=PRODUCTS.find(x=>Number(x.id)===Number(state.selectedProduct));const imgs=p?buildProductGalleryImages(p):[];if(imgs.length>1){e.preventDefault();pdpActiveImageIdx=(pdpActiveImageIdx+(e.key==="ArrowRight"?1:-1)+imgs.length)%imgs.length;const gal=$("#pdpGalleryContainer");if(gal)gal.innerHTML=renderPdpGallery(p,pdpActiveImageIdx);}}if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==="k"){e.preventDefault();$("#searchInput").focus()}});
}
let faqSelectedCategory="All",faqSearchQuery="";
const faqOpenIndices=new Set([0]);
function renderPoliciesPage(){
 const host=$("#policiesPage");
 if(!host)return;
 const rules=getStoreShippingRules();
 const shippingSummary=(rules.freeThreshold===0||rules.shippingFee===0)
  ?"All orders across India qualify for complimentary standard shipping."
  :`Orders of ${money(rules.freeThreshold)} and above ship free across India; orders below ${money(rules.freeThreshold)} carry a flat delivery fee of ${money(rules.shippingFee)}.`;
 const waDigits=String(window.storeWhatsappNumber||"").replace(/[^\d]/g,"");
 const waHelpMarkup=waDigits
  ?`<a class="secondary-button" href="https://wa.me/${escapeHTML(waDigits)}?text=${encodeURIComponent("Hi 24 Karat Metals, I have a question regarding store policies.")}" target="_blank" rel="noopener noreferrer">Chat on WhatsApp ↗</a>`
  :`<span class="policy-muted-note">WhatsApp support can be reached once configured by the store team.</span>`;
 host.innerHTML=`
  <div class="info-page-header">
   <div>
    <div class="category-breadcrumb"><a href="/" data-crumb-home="1">Home</a><span>›</span><strong>Store policies</strong></div>
    <span class="section-kicker">STORE POLICIES &amp; GUARANTEES</span>
    <h1>Shipping, Returns, Privacy &amp; Terms</h1>
    <p>Transparent policies for every brass idol, copper vessel, and heritage artifact crafted and shipped by 24 Karat Metals.</p>
   </div>
   <div class="info-header-actions">
    <a class="secondary-button" href="/faqs" data-spa-info="/faqs">Read FAQs</a>
    <a class="secondary-button" href="/track-order">Track order ↗</a>
   </div>
  </div>
  <nav class="policy-anchor-nav" aria-label="Jump to policy section">
   <a href="/policies#policyShipping" data-policy-jump="policyShipping">Shipping &amp; Delivery</a>
   <a href="/policies#policyReturns" data-policy-jump="policyReturns">Returns &amp; Cancellations</a>
   <a href="/policies#policyCare" data-policy-jump="policyCare">Authenticity &amp; Care</a>
   <a href="/policies#policyPrivacy" data-policy-jump="policyPrivacy">Privacy &amp; Security</a>
   <a href="/policies#policyTerms" data-policy-jump="policyTerms">Terms of Use</a>
  </nav>
  <div class="policy-grid">
   <article class="policy-card" id="policyShipping">
    <div class="policy-card-head"><span class="policy-kicker">01 · DISPATCH &amp; COURIER</span><h2>Shipping &amp; Delivery Policy</h2></div>
    <p>${escapeHTML(shippingSummary)}</p>
    <ul>
     <li><strong>Dispatch &amp; delivery timeline:</strong> Most ready-to-ship pieces are carefully cushioned and dispatched within 24–48 hours, with estimated delivery in <strong>${escapeHTML(rules.estimatedDelivery)}</strong> via <strong>${escapeHTML(rules.deliveryPartnerLabel)}</strong>.</li>
     <li><strong>Protective packaging:</strong> Heavy solid-brass idols and hammered copper vessels are double-wrapped in protective cushioning and tamper-evident cartons.</li>
     <li><strong>Live tracking:</strong> Follow real-time courier updates anytime on the <a href="/track-order">Track Order</a> page or from your <a href="/account/orders">Order History</a>.</li>
    </ul>
   </article>
   <article class="policy-card" id="policyReturns">
    <div class="policy-card-head"><span class="policy-kicker">02 · CANCELLATIONS &amp; REPLACEMENTS</span><h2>Cancellation, Return &amp; Refund Policy</h2></div>
    <ul>
     <li><strong>Pre-dispatch cancellation:</strong> Orders can be cancelled directly from <a href="/account/orders">Your Orders</a> anytime before shipment handoff. Reserved inventory is restored immediately.</li>
     <li><strong>Transit damage or wrong item:</strong> If an item arrives damaged or differs from what you ordered, notify us within <strong>7 days of delivery</strong> with unboxing photos and your order number. We arrange a prompt replacement or full refund at no extra shipping cost.</li>
     <li><strong>Refund processing:</strong> Verified refunds are credited to your original payment method within 5–7 business days.</li>
     <li><strong>Custom-finished pieces:</strong> Made-to-order engraved or custom-finish items ordered via WhatsApp are non-returnable unless damaged in transit.</li>
    </ul>
   </article>
   <article class="policy-card" id="policyCare">
    <div class="policy-card-head"><span class="policy-kicker">03 · METAL PURITY &amp; HANDCRAFT</span><h2>Authenticity &amp; Metal Care Guarantee</h2></div>
    <ul>
     <li><strong>Genuine brass &amp; pure copper:</strong> Every product listing clearly states its base metal, dimensions, and artisan finish before checkout.</li>
     <li><strong>Artisan uniqueness:</strong> Minor handcrafted variations in weight, chasing marks, or patina reflect authentic artisanal casting and are not defects.</li>
     <li><strong>Care guidance:</strong> Wipe regularly with a soft dry cotton cloth, avoid harsh chemical detergents or dishwashers, and brighten copper with lemon-salt or brass with mild pitambari when needed.</li>
    </ul>
   </article>
   <article class="policy-card" id="policyPrivacy">
    <div class="policy-card-head"><span class="policy-kicker">04 · CUSTOMER DATA PROTECTION</span><h2>Privacy &amp; Payment Security</h2></div>
    <ul>
     <li><strong>What we collect:</strong> Only details needed to fulfil orders and support your account — your name, email, Indian mobile number, delivery address, and order history.</li>
     <li><strong>Payment handling:</strong> Active checkout methods currently include <strong>${escapeHTML(rules.paymentLabel)}</strong>. Card, UPI, and NetBanking credentials are processed securely through encrypted payment gateways and never stored in plain text on store servers.</li>
     <li><strong>Zero third-party data sale:</strong> We never sell or rent customer phone numbers, addresses, or email data.</li>
    </ul>
   </article>
   <article class="policy-card policy-card-wide" id="policyTerms">
    <div class="policy-card-head"><span class="policy-kicker">05 · TERMS &amp; CUSTOMER SUPPORT</span><h2>Terms of Service &amp; Grievance Support</h2></div>
    <p>All listed prices are in Indian Rupees (INR) and inclusive of applicable taxes unless stated otherwise. By placing an order, you confirm that your delivery PIN code and contact mobile number are accurate so our courier partner can complete delivery smoothly.</p>
    <div class="policy-support-bar">
     <div><strong>Need help with an order or bulk temple/gifting inquiry?</strong><small>Have your order number (e.g. 24KM-...) ready for fastest resolution.</small></div>
     <div class="policy-support-actions">${waHelpMarkup}<a class="secondary-button" href="/faqs" data-spa-info="/faqs">Browse FAQs</a></div>
    </div>
   </article>
  </div>
 `;
}
function getFaqsDataset(){
 const rules=getStoreShippingRules();
 const shipLine=(rules.freeThreshold===0||rules.shippingFee===0)
  ?"All orders currently enjoy complimentary standard shipping across India."
  :`Orders of ${money(rules.freeThreshold)} and above ship free. Orders below ${money(rules.freeThreshold)} have a flat delivery charge of ${money(rules.shippingFee)}.`;
 const payMethods=[];
 if(rules.onlinePaymentEnabled&&rules.paymentGateway!=="cod_only")payMethods.push(rules.paymentGatewayLabel);
 if(rules.codEnabled)payMethods.push("Cash on Delivery (COD)");
 const paySummary=payMethods.length?payMethods.join(" and "):rules.paymentLabel;
 return [
  {cat:"Orders & Shipping",q:"How long will delivery take and which courier delivers my order?",a:`Orders are typically packed within 24–48 hours and delivered within ${rules.estimatedDelivery} via ${rules.deliveryPartnerLabel}. Once dispatched, you receive tracking details immediately.`},
  {cat:"Orders & Shipping",q:"How much does shipping cost?",a:`${shipLine} Any applicable delivery fee is shown clearly in your cart and checkout summary before placing the order.`},
  {cat:"Orders & Shipping",q:"How can I track my order status in real time?",a:"Visit our Track Order page from the footer and enter your order number along with your email address, or sign in to My Account → Your Orders to see step-by-step shipment milestones."},
  {cat:"Payments & Returns",q:"Which payment methods are accepted at checkout?",a:`We currently support ${paySummary}. All prices shown on the store are inclusive of taxes.`},
  {cat:"Payments & Returns",q:"Can I cancel my order after placing it?",a:"Yes. If your order has not yet been shipped, you can cancel it directly inside My Account → Your Orders. Inventory is released immediately and prepaid refunds are initiated to your original payment source."},
  {cat:"Payments & Returns",q:"What should I do if an idol or vessel arrives damaged in transit?",a:"Please contact us within 7 days of delivery with clear unboxing photos and your order number. We will arrange a free replacement or full refund once verified."},
  {cat:"Brass & Copper Care",q:"How do I clean and maintain brass idols and lamps?",a:"Dust gently with a dry soft cloth for daily upkeep. To restore natural golden shine periodically, use traditional pitambari powder or mild lemon juice rinsed with warm water, then wipe completely dry immediately."},
  {cat:"Brass & Copper Care",q:"Why does pure copper darken or develop spots over time, and how do I clean it?",a:"Pure copper naturally oxidizes when exposed to air and moisture—this patina confirms genuine metal. Rub lightly with lemon and fine salt or tamarind paste, rinse thoroughly, and dry with a soft cotton towel. Never place copper or brass pieces in a dishwasher."},
  {cat:"Custom & Gifting",q:"Can I request custom engraving, patina finishes, or festive gift bulk orders?",a:"Yes! On customizable product pages you will see a direct WhatsApp customization button pre-filled with the product name, SKU, size, and finish so you can discuss customization or bulk festive gifting directly with us."}
 ];
}
function renderFaqsPage(){
 const host=$("#faqsPage");
 if(!host)return;
 const items=getFaqsDataset();
 const categories=["All","Orders & Shipping","Payments & Returns","Brass & Copper Care","Custom & Gifting"];
 const q=normalizeSearch(faqSearchQuery);
 const filtered=items.map((item,idx)=>({...item,idx})).filter(item=>(faqSelectedCategory==="All"||item.cat===faqSelectedCategory)&&(!q||normalizeSearch(`${item.cat} ${item.q} ${item.a}`).includes(q)));
 const tabsHtml=categories.map(cat=>`<button type="button" class="faq-tab ${faqSelectedCategory===cat?"is-active":""}" data-faq-cat="${escapeHTML(cat)}">${escapeHTML(cat)}</button>`).join("");
 const listHtml=filtered.length
  ?filtered.map(item=>{
   const isOpen=faqOpenIndices.has(item.idx);
   return `<div class="faq-item ${isOpen?"is-open":""}">
    <button type="button" class="faq-trigger" data-faq-toggle="${item.idx}" aria-expanded="${isOpen?"true":"false"}">
     <span class="faq-trigger-copy"><small>${escapeHTML(item.cat)}</small><strong>${escapeHTML(item.q)}</strong></span>
     <span class="faq-chevron" aria-hidden="true">${isOpen?"−":"+"}</span>
    </button>
    <div class="faq-panel ${isOpen?"":"hidden"}"><p>${escapeHTML(item.a)}</p></div>
   </div>`;
  }).join("")
  :`<div class="faq-empty"><strong>No matching questions found</strong><p>Try clearing your search or view our full store policies.</p><button type="button" class="secondary-button" id="faqResetSearchBtn">Show all FAQs</button></div>`;
 host.innerHTML=`
  <div class="info-page-header">
   <div>
    <div class="category-breadcrumb"><a href="/" data-crumb-home="1">Home</a><span>›</span><strong>FAQs</strong></div>
    <span class="section-kicker">CUSTOMER HELP CENTRE</span>
    <h1>Frequently Asked Questions</h1>
    <p>Quick answers about shipping, brass &amp; copper maintenance, payments, cancellations, and custom festive orders.</p>
   </div>
   <div class="info-header-actions">
    <a class="secondary-button" href="/policies" data-spa-info="/policies">Store Policies</a>
    <a class="secondary-button" href="/track-order">Track order ↗</a>
   </div>
  </div>
  <div class="faq-controls">
   <label class="faq-search-label"><span class="sr-only">Search FAQs</span><input type="search" id="faqSearchInput" class="faq-search-input" placeholder="Search questions (e.g. brass care, shipping, refund, WhatsApp)…" value="${escapeHTML(faqSearchQuery)}"></label>
   <div class="faq-tabs" role="tablist" aria-label="FAQ categories">${tabsHtml}</div>
  </div>
  <div class="faq-list">${listHtml}</div>
 `;
}
function openInfoRoute(routePath,{pushHistory=true,anchorId=""}={}){
 const clean=routePath==="/faqs"?"/faqs":"/policies";
 leaveAllSubPages();
 if(clean==="/policies"){
  document.body.classList.add("policies-page-open");
  $("#policiesPage")?.classList.remove("hidden");
  renderPoliciesPage();
  setSeo("Store Policies & Guarantees | 24 Karat Metals","Shipping, cancellation, returns, metal care, privacy policy, and terms of use for 24 Karat Metals.",`${location.origin}/policies`);
 }else{
  document.body.classList.add("faqs-page-open");
  $("#faqsPage")?.classList.remove("hidden");
  renderFaqsPage();
  setSeo("Frequently Asked Questions | 24 Karat Metals","Answers on shipping, brass and copper care, custom orders, payments, and returns at 24 Karat Metals.",`${location.origin}/faqs`);
 }
 if(pushHistory&&location.pathname.replace(/\/$/,"")!==clean){
  history.pushState({},"",anchorId?`${clean}#${anchorId}`:clean);
 }
 if(anchorId){
  requestAnimationFrame(()=>document.getElementById(anchorId)?.scrollIntoView({behavior:"smooth",block:"start"}));
 }else{
  window.scrollTo({top:0,behavior:"smooth"});
 }
}
init();
if(isPoliciesPage()){openInfoRoute("/policies",{pushHistory:false,anchorId:location.hash.slice(1)});}
if(isFaqsPage()){openInfoRoute("/faqs",{pushHistory:false});}
document.addEventListener("click",e=>{
 const infoLink=e.target.closest('a[href="/policies"],a[href="/faqs"],a[data-spa-info],a[data-policy-jump]');
 if(infoLink&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){
  e.preventDefault();
  const jumpId=infoLink.dataset.policyJump||"";
  const href=infoLink.getAttribute("href")||"/policies";
  openInfoRoute(href.startsWith("/faqs")?"/faqs":"/policies",{pushHistory:true,anchorId:jumpId});
  return;
 }
 const homeAnchor=e.target.closest('a[href="/#productsSection"],a[href="/#categoriesSection"]');
 if(homeAnchor&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&(isPoliciesPage()||isFaqsPage())){
  e.preventDefault();
  const targetId=homeAnchor.getAttribute("href").slice(1);
  leaveAllSubPages();
  history.pushState({},"",`/${targetId}`);
  restoreSeo();
  document.querySelector(targetId)?.scrollIntoView({behavior:"smooth",block:"start"});
  return;
 }
 const faqTab=e.target.closest("[data-faq-cat]");
 if(faqTab){faqSelectedCategory=faqTab.dataset.faqCat||"All";renderFaqsPage();return;}
 const faqToggle=e.target.closest("[data-faq-toggle]");
 if(faqToggle){
  const idx=Number(faqToggle.dataset.faqToggle);
  if(faqOpenIndices.has(idx))faqOpenIndices.delete(idx);else faqOpenIndices.add(idx);
  renderFaqsPage();
  return;
 }
 if(e.target.closest("#faqResetSearchBtn")){faqSelectedCategory="All";faqSearchQuery="";renderFaqsPage();}
});
document.addEventListener("input",e=>{
 if(e.target?.id==="faqSearchInput"){
  const pos=e.target.selectionStart;
  faqSearchQuery=e.target.value||"";
  renderFaqsPage();
  const next=$("#faqSearchInput");
  if(next){next.focus();if(typeof pos==="number")next.setSelectionRange(pos,pos);}
 }
});
if(location.pathname.replace(/\/$/,'')==='/cart'){document.body.classList.add('cart-page-open');$('#cartDrawer').classList.add('open');$('#cartDrawer').setAttribute('role','region');$('#cartDrawer').removeAttribute('aria-modal');$('#cartDrawer').setAttribute('aria-label','Your shopping cart');document.title='Your cart | 24 Karat Metals';const canonical=$('link[rel="canonical"]');if(canonical)canonical.href=`${location.origin}/cart`;}
function mapLiveProduct(p){const lname=String(p.name||"").toLowerCase();const type=lname.includes("idol")||lname.includes("ganesha")||lname.includes("krishna")||lname.includes("lakshmi")?"idol":lname.includes("diya")?"lamp":lname.includes("plate")?"plate":lname.includes("bowl")||lname.includes("urli")?"bowl":"vessel";const mat=String(p.material||"").trim();const color=mat==="Copper"?"#eadfd0":(mat==="Brass"?"#eee3cf":"#e9e5dc");const finish=mat?`${mat} finish`:"Standard finish";return {...p,id:Number(p.id),size:p.size||"",oldPrice:p.oldPrice?Number(p.oldPrice):null,price:Number(p.price),stock:Number(p.stock),whatsappEnabled:Boolean(p.whatsapp_enabled),rating:p.rating!=null?Number(p.rating):null,reviews:Number(p.reviews||0),images:Array.isArray(p.images)?p.images:null,rating_breakdown:p.rating_breakdown||null,reviews_list:Array.isArray(p.reviews_list)?p.reviews_list:[],similar_products:Array.isArray(p.similar_products)?p.similar_products:null,badge:p.badge?String(p.badge):"",type,symbol:type==="idol"?"ॐ":type==="lamp"?"✦":"✧",color,desc:p.description||"",sizes:p.size?[p.size]:[],colors:[finish]}}
function renderCategoryCards(categories){
 const section=$("#categoriesSection");
 const wrap=$("#categoryCardsTrack")||$("#categoriesSection .category-cards");
 if(!wrap||!Array.isArray(categories))return;
 if(!categories.length){
  wrap.innerHTML='';
  section?.classList.add('hidden');
  renderSidebarFilters();
  requestAnimationFrame(refreshCategoryCarousel);
  return;
 }
 section?.classList.remove('hidden');
 wrap.innerHTML=categories.map(c=>{
  const hasImg=Boolean(c.image_path&&String(c.image_path).trim());
  const bust=c.updated_at?`?v=${encodeURIComponent(c.updated_at)}`:'';
  const imgMarkup=hasImg?`<img class="category-photo" src="${escapeHTML(c.image_path+bust)}" alt="${escapeHTML(c.image_alt||c.name)}">`:'';
  const subtitle=c.description||'';
  return `<button type="button" class="category-card cat-custom" data-category="${escapeHTML(c.name)}"><span class="category-visual custom-visual ${hasImg?'has-image':''}">${imgMarkup}<span class="mini-default">✦</span></span><span class="category-card-copy"><strong>${escapeHTML(c.name)}</strong>${subtitle?`<small>${escapeHTML(subtitle)}</small>`:''}<b>Explore <span>↗</span></b></span></button>`;
 }).join("");
  renderSidebarFilters();
  requestAnimationFrame(refreshCategoryCarousel);
}
function applyLiveCategories(categories){
 if(!Array.isArray(categories))return;
 liveCategories=categories;
 const enabledMats=getEnabledMaterials();
 const catNames=new Set(categories.map(c=>String(c.name||"").trim().toLowerCase()));
 if(liveCatalogue&&state.category!=="All"){
  const stillExists=catNames.has(String(state.category).trim().toLowerCase())||Boolean(findConfiguredMaterial(state.category));
  if(!stillExists){
   state.category="All";
   state.page=1;
   document.body.classList.remove("category-page-open");
   if(location.pathname.startsWith("/category/")){
    const u=new URL("/",location.origin);
    if(state.material!=="All")u.searchParams.set("material",state.material);
    if(state.query)u.searchParams.set("q",state.query);
    history.replaceState({},"",u);
   }
   restoreSeo();
  }
 }
 const extraMats=enabledMats.filter(m=>!catNames.has(String(m.value||"").trim().toLowerCase()));
 const nav=$(".category-nav");
 if(nav){
  const allActive=state.category==="All"&&state.material==="All";
  nav.innerHTML=`<button type="button" class="nav-category ${allActive?"active":""}" data-category="All">All products</button>`+
   categories.map(c=>`<button type="button" class="nav-category ${state.category===c.name?"active":""}" data-category="${escapeHTML(c.name)}">${escapeHTML(c.name)}</button>`).join("")+
   extraMats.map(m=>{
    const isAct=state.category===m.value||(state.category==="All"&&state.material===m.value);
    return `<button type="button" class="nav-category ${isAct?"active":""}" data-category="${escapeHTML(m.value)}">${escapeHTML(m.label||m.value)}</button>`;
   }).join("");
 }
 const searchCategory=$("#searchCategory");
 if(searchCategory){
  searchCategory.innerHTML='<option value="All">All</option>'+
   categories.map(c=>`<option value="${escapeHTML(c.name)}">${escapeHTML(c.name)}</option>`).join('')+
   extraMats.map(m=>`<option value="${escapeHTML(m.value)}">${escapeHTML(m.label||m.value)}</option>`).join('');
  const selectedVal=[...searchCategory.options].some(o=>o.value===state.category)?state.category:([...searchCategory.options].some(o=>o.value===state.material)?state.material:'All');
  searchCategory.value=selectedVal;
 }
 renderCategoryCards(categories);
 if(!state.cart.length)renderEmptyCartComponent();
}
async function loadLiveCatalog(){
 catalogLoading=true;
 try{
  const [prodRes,facetsRes,catRes]=await Promise.all([
   fetch("/api/products?limit=48",{cache:"no-store",headers:{Accept:"application/json"}}),
   fetch("/api/filter-facets",{cache:"no-store",headers:{Accept:"application/json"}}).catch(()=>null),
   fetch("/api/categories",{cache:"no-store",headers:{Accept:"application/json"}}).catch(()=>null),
   fetchStoreSettings()
  ]);
  if(!prodRes.ok)throw new Error("catalogue unavailable");
  const result=await prodRes.json();if(!result.success||!Array.isArray(result.data))throw new Error("catalogue unavailable");
  if(facetsRes&&facetsRes.ok){
   const fJson=await facetsRes.json().catch(()=>null);
   if(fJson?.success&&Array.isArray(fJson.data))liveFilterFacets=fJson.data;
  }
  liveCatalogue=true;liveCatalogueTotal=Number(result.meta?.total??result.data.length);PRODUCTS=result.data.map(mapLiveProduct);catalogOffset=result.data.length;
  if(catRes&&catRes.ok){
   const categories=await catRes.json().catch(()=>null);
   if(categories?.success){
    applyLiveCategories(categories.data);
   }
  }
 }catch(error){
  console.info("Failed to load live catalogue:",error?.message||error);
  PRODUCTS=[];liveCatalogue=false;liveCatalogueTotal=0;
 }finally{
  catalogLoading=false;
  renderProducts();syncPriceSliderFromState();renderCart();
 }
 const initialQuery=new URLSearchParams(location.search).get('q')?.trim()||'';
 if(initialQuery){state.query=initialQuery;$("#searchInput").value=initialQuery;if(liveCatalogue)fetchSearchResults(initialQuery,++searchSequence);}
 const initParams=new URLSearchParams(location.search);
 if(location.pathname.startsWith('/category/')||initParams.has('category')||initParams.has('material'))syncCategoryRoute();
 else if(initialQuery)renderProducts();
 await syncProductRoute();
}
async function resolveProductId(id){let product=PRODUCTS.find(p=>p.id===Number(id));if(!product&&liveCatalogue){try{const response=await fetch(`/api/products/${encodeURIComponent(id)}`,{cache:"no-store",headers:{Accept:'application/json'}});const result=await response.json();if(response.ok&&result.success){product=mapLiveProduct(result.data);PRODUCTS.push(product);renderProducts();}}catch{}}return product;}
async function syncProductRoute(){const match=location.pathname.match(/^\/product\/(\d+)\/?$/);const legacy=new URLSearchParams(location.search).get('product');const id=match?.[1];if(id){const product=await resolveProductId(id);if(product)showProduct(product.id,true);else{$('#productModal').classList.add('hidden');document.body.classList.remove('product-page-open');toast('This product could not be found.')}}else if(legacy){let product=PRODUCTS.find(p=>p.slug===legacy||String(p.id)===legacy);if(!product&&/^\d+$/.test(legacy))product=await resolveProductId(legacy);if(product)showProduct(product.id,true);}}
let liveRefreshInFlight=false,lastLiveRefreshAt=0,queuedLiveScopes=null;
async function refreshLiveStorefront(scopes=['all'],{force=false}={}){
 const scopeList=Array.isArray(scopes)?scopes:[scopes||'all'];
 const all=scopeList.includes('all');
 const now=Date.now();
 if(liveRefreshInFlight){
  if(force){queuedLiveScopes=new Set([...(queuedLiveScopes||[]),...scopeList]);}
  return;
 }
 if(!force&&now-lastLiveRefreshAt<700)return;
 liveRefreshInFlight=true;
 lastLiveRefreshAt=now;
 try{
  const tasks=[];
  if(all||scopeList.includes('settings')){
   tasks.push(fetchStoreSettings());
  }
  if(all||scopeList.includes('hero')){
   tasks.push(fetchHeroBanner().then(data=>{if(data)applyHeroBanner(data);}));
  }
  if(all||scopeList.includes('banners')){
   tasks.push(fetchBanners().then(applyBannersToDom));
  }
  if(all||scopeList.includes('products')||scopeList.includes('categories')){
   const fetchLimit=Math.max(48,catalogOffset||48);
   tasks.push((async()=>{
    const [prodRes,facetsRes,catRes]=await Promise.all([
     fetch(`/api/products?limit=${fetchLimit}`,{cache:"no-store",headers:{Accept:"application/json"}}).catch(()=>null),
     fetch("/api/filter-facets",{cache:"no-store",headers:{Accept:"application/json"}}).catch(()=>null),
     fetch("/api/categories",{cache:"no-store",headers:{Accept:"application/json"}}).catch(()=>null)
    ]);
    if(facetsRes&&facetsRes.ok){
     const fJson=await facetsRes.json().catch(()=>null);
     if(fJson?.success&&Array.isArray(fJson.data))liveFilterFacets=fJson.data;
    }
    if(catRes&&catRes.ok){
     const categories=await catRes.json().catch(()=>null);
     if(categories?.success)applyLiveCategories(categories.data);
    }
    if(prodRes&&prodRes.ok){
     const result=await prodRes.json().catch(()=>null);
     if(result?.success&&Array.isArray(result.data)){
      liveCatalogue=true;
      liveCatalogueTotal=Number(result.meta?.total??result.data.length);
      PRODUCTS=result.data.map(mapLiveProduct);
      catalogOffset=result.data.length;
     }
    }
    if(state.query&&liveCatalogue){
     await fetchSearchResults(state.query,++searchSequence);
    }
    renderProducts();
    syncPriceSliderFromState();
    renderCart();
    if(state.selectedProduct&&document.body.classList.contains('product-page-open')){
     const activeId=state.selectedProduct;
     const reviewFocused=$('#pdpReviewForm')?.contains(document.activeElement);
     if(!reviewFocused){
      try{
       const detailRes=await fetch(`/api/products/${encodeURIComponent(activeId)}`,{cache:"no-store",headers:{Accept:"application/json"}});
       const detailJson=await detailRes.json().catch(()=>null);
       if(detailRes.ok&&detailJson?.success&&detailJson.data){
        const updated=mapLiveProduct(detailJson.data);
        updated.detailLoaded=true;
        const idx=PRODUCTS.findIndex(item=>Number(item.id)===Number(activeId));
        if(idx>=0)PRODUCTS[idx]=updated;else PRODUCTS.push(updated);
        showProduct(activeId,true);
       }
      }catch{}
     }
    }
   })());
  }
  await Promise.all(tasks);
 }finally{
  liveRefreshInFlight=false;
  if(queuedLiveScopes&&queuedLiveScopes.size){
   const next=[...queuedLiveScopes];
   queuedLiveScopes=null;
   refreshLiveStorefront(next,{force:true});
  }
 }
}
try{
 if(typeof BroadcastChannel==='function'){
  const syncChannel=new BroadcastChannel('24km-storefront-sync');
  syncChannel.addEventListener('message',e=>{
   refreshLiveStorefront(e?.data?.scopes||['all'],{force:true});
  });
 }
}catch{}
window.addEventListener('storage',e=>{
 if(e.key==='24km-store-sync-ts'&&e.newValue){
  try{
   const parsed=JSON.parse(e.newValue);
   refreshLiveStorefront(parsed?.scopes||['all'],{force:true});
  }catch{
   refreshLiveStorefront(['all'],{force:true});
  }
 }
});
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden)refreshLiveStorefront(['all']);
});
window.addEventListener('focus',()=>{
 refreshLiveStorefront(['all']);
});
window.addEventListener('pageshow',e=>{
 if(e.persisted)refreshLiveStorefront(['all'],{force:true});
});
loadLiveCatalog();
window.addEventListener('popstate',async()=>{if(isPoliciesPage()){openInfoRoute('/policies',{pushHistory:false});return;}if(isFaqsPage()){openInfoRoute('/faqs',{pushHistory:false});return;}leaveAllSubPages();if(location.pathname.startsWith('/product/')){await syncProductRoute();return;}closeModals();state.selectedProduct=null;state.query=new URLSearchParams(location.search).get('q')?.trim()||'';$("#searchInput").value=state.query;searchMatches=null;searchTotal=0;if(state.query&&liveCatalogue)fetchSearchResults(state.query,++searchSequence);syncCategoryRoute();});
