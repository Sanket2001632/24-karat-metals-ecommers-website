(() => {
  const one=s=>document.querySelector(s);
  const isOrdersPage=()=>location.pathname.replace(/\/$/,'')==='/account/orders';
  const isAccountPage=()=>location.pathname.replace(/\/$/,'')==='/account'||isOrdersPage();
  const isCheckoutPage=()=>location.pathname.replace(/\/$/,'')==='/checkout';
  const isTrackOrderPage=()=>location.pathname.replace(/\/$/,'')==='/track-order';
  let authModalMode=false;
  const authContainer=()=>one(authModalMode?'#authContent':isOrdersPage()?'#ordersPageContent':isAccountPage()?'#accountPageContent':'#authContent');
  if(isAccountPage()){document.body.classList.add('account-page-open');if(isOrdersPage())document.body.classList.add('orders-page-open');document.title=`${isOrdersPage()?'Your orders':'My account'} | 24 Karat Metals`;const canonical=one('link[rel="canonical"]');if(canonical)canonical.href=`${location.origin}${isOrdersPage()?'/account/orders':'/account'}`;}
  if(isCheckoutPage()){document.body.classList.add('checkout-page-open');one('#checkoutPage')?.classList.remove('hidden');document.title='Checkout & Payment | 24 Karat Metals';const canonical=one('link[rel="canonical"]');if(canonical)canonical.href=`${location.origin}/checkout`;}
  if(isTrackOrderPage()){document.body.classList.add('track-page-open');one('#trackOrderPage')?.classList.remove('hidden');document.title='Track Your Order | 24 Karat Metals';const canonical=one('link[rel="canonical"]');if(canonical)canonical.href=`${location.origin}/track-order`;}
  let csrfToken='';let sessionToken='';try{sessionToken=sessionStorage.getItem('24km-sid')||'';}catch{}let accountEmail='';let authView='login';window.storeUser=null;
  const saveSessionToken=t=>{sessionToken=t||'';try{if(sessionToken)sessionStorage.setItem('24km-sid',sessionToken);else sessionStorage.removeItem('24km-sid');}catch{}};
  const message=(text)=>typeof toast==='function'?toast(text):void 0;
  const DELIVERY_PARTNER_LABELS={manual:'Store Dispatch',shiprocket:'Shiprocket',delhivery:'Delhivery',bluedart:'Blue Dart',indiapost:'India Post'};
  const PAYMENT_GATEWAY_LABELS={cod_only:'Cash on Delivery (COD)',upi_manual:'Direct UPI',razorpay:'Razorpay',stripe:'Stripe',cashfree:'Cashfree Payments'};
  const SHIPMENT_STATUS_LABELS={pending:'Order Placed',confirmed:'Order Confirmed',processing:'Preparing Dispatch',label_created:'Label Created',picked_up:'Picked Up',in_transit:'In Transit',out_for_delivery:'Out for Delivery',delivered:'Delivered',cancelled:'Cancelled'};
  const safeHttpsUrl=raw=>{try{const u=new URL(String(raw||'').trim());return u.protocol==='https:'?u.toString():'';}catch{return '';}};
  let latestPaymentConfig=null;
  const resolveLogisticsSnapshot=()=>{
    const cfg=window.storeSettingsData?.integrations||{};
    const pay=latestPaymentConfig||{};
    const activeProvider=String(pay.active_provider||cfg.payment_gateway||'cod_only').trim()||'cod_only';
    const codEnabled=pay.cod_enabled!==undefined?Boolean(pay.cod_enabled):(cfg.cod_enabled!==false);
    const onlineEnabled=pay.online_payment_enabled!==undefined?Boolean(pay.online_payment_enabled):Boolean(cfg.online_payment_enabled);
    const upiVpa=String(pay.upi_vpa||cfg.upi_vpa||'').trim();
    const deliveryPartner=String(cfg.delivery_partner||'manual').trim()||'manual';
    return {
      activeProvider,
      mode:String(pay.mode||cfg.payment_mode||'sandbox'),
      codEnabled,
      onlineEnabled,
      upiVpa,
      gatewayReady:pay.gateway_ready!==undefined?Boolean(pay.gateway_ready):true,
      displayLabel:String(pay.payment_display_label||cfg.payment_display_label||'Cash on Delivery (COD)').trim(),
      deliveryPartner,
      deliveryLabel:DELIVERY_PARTNER_LABELS[deliveryPartner]||'Store Dispatch',
      estimatedDelivery:String(cfg.estimated_delivery_text||'3–6 business days').trim()||'3–6 business days',
    };
  };
  const syncPlaceOrderButton=()=>{
    const sel=one('#paymentMethod'),btn=one('#placeOrderButton'),sub=one('#checkoutSubtitle');
    if(!sel||!btn)return;
    const val=sel.value||'cod';
    const snap=resolveLogisticsSnapshot();
    if(val==='cod'){
      btn.innerHTML='Place COD order <span>→</span>';
      if(sub)sub.textContent='Pay via cash or UPI on delivery when your parcel arrives.';
    }else{
      const gLabel=PAYMENT_GATEWAY_LABELS[val]||val;
      btn.innerHTML=`Place order (${escapeHTML(gLabel)}) <span>→</span>`;
      if(sub)sub.textContent=`Selected gateway: ${gLabel} (${snap.mode==='live'?'Live':'Test mode'}). Your order is recorded immediately.`;
    }
  };
  const renderCheckoutLogisticsUI=()=>{
    const cards=one('#checkoutPaymentCards'),sel=one('#paymentMethod'),banner=one('#checkoutDeliveryBanner');
    if(!cards||!sel)return;
    const snap=resolveLogisticsSnapshot();
    const choices=[];
    if(snap.onlineEnabled&&snap.activeProvider!=='cod_only'){
      const gLabel=PAYMENT_GATEWAY_LABELS[snap.activeProvider]||snap.activeProvider;
      const metaParts=[snap.mode==='live'?'Live Gateway':'Test / Sandbox'];
      if(snap.activeProvider!=='upi_manual')metaParts.push(snap.gatewayReady?'Server credentials ready':'Pending server keys');
      choices.push({
        value:snap.activeProvider,
        title:gLabel,
        badge:snap.activeProvider==='upi_manual'?'UPI':'Online',
        meta:metaParts.join(' · '),
        extra:snap.activeProvider==='upi_manual'&&snap.upiVpa?`Merchant UPI ID: <strong>${escapeHTML(snap.upiVpa)}</strong>`:''
      });
    }
    if(snap.codEnabled||choices.length===0){
      choices.push({
        value:'cod',
        title:'Cash on Delivery (COD)',
        badge:'Pay later',
        meta:'Pay when your parcel arrives at your doorstep.',
        extra:''
      });
    }
    const prev=sel.value;
    sel.innerHTML=choices.map(c=>`<option value="${escapeHTML(c.value)}">${escapeHTML(c.title)}</option>`).join('');
    sel.value=choices.some(c=>c.value===prev)?prev:choices[0].value;
    cards.innerHTML=choices.map(c=>`<button type="button" class="checkout-payment-card ${sel.value===c.value?'is-active':''}" data-payment-choice="${escapeHTML(c.value)}" role="radio" aria-checked="${sel.value===c.value?'true':'false'}"><div class="checkout-payment-card-head"><span class="checkout-payment-card-title">${escapeHTML(c.title)}</span><span class="checkout-payment-card-badge">${escapeHTML(c.badge)}</span></div><span class="checkout-payment-card-meta">${escapeHTML(c.meta)}</span>${c.extra?`<div class="checkout-upi-note">${c.extra}</div>`:''}</button>`).join('');
    if(banner){
      banner.innerHTML=`<span>Courier partner: <strong>${escapeHTML(snap.deliveryLabel)}</strong></span><span>Est. delivery: ${escapeHTML(snap.estimatedDelivery)}</span>`;
    }
    syncPlaceOrderButton();
  };
  const syncPaymentConfig=async()=>{
    try{
      const cfg=await request('payments/config');
      if(cfg&&typeof cfg==='object')latestPaymentConfig=cfg;
    }catch{}
    renderCheckoutLogisticsUI();
    if(isCheckoutPage())renderCheckoutPage();
  };
  let razorpayScriptPromise=null;
  const loadRazorpayScript=()=>{
    if(window.Razorpay)return Promise.resolve(true);
    if(razorpayScriptPromise)return razorpayScriptPromise;
    razorpayScriptPromise=new Promise(resolve=>{
      const existing=document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
      if(existing){
        existing.addEventListener('load',()=>resolve(Boolean(window.Razorpay)),{once:true});
        existing.addEventListener('error',()=>resolve(false),{once:true});
        return;
      }
      const s=document.createElement('script');
      s.src='https://checkout.razorpay.com/v1/checkout.js';
      s.async=true;
      s.onload=()=>resolve(Boolean(window.Razorpay));
      s.onerror=()=>resolve(false);
      document.head.appendChild(s);
    });
    return razorpayScriptPromise;
  };
  let checkoutSelectedMethod='',checkoutSubMethod='upi',checkoutUpiApp='gpay',checkoutSheetOpen=false,checkoutSelectedAddressId=null,checkoutReceiptOrder=null,checkoutReceiptPayment=null,checkoutReceiptItems=[],checkoutBannerMsg='',checkoutBannerError=false,checkoutBusy=false,checkoutAddressesLoaded=false;
  const shownSuccessOrderIds=new Set();
  let activeWebhookWatcher=null;
  const stopPaymentWebhookWatcher=()=>{
    if(!activeWebhookWatcher)return;
    try{activeWebhookWatcher.sse?.close();}catch{}
    if(activeWebhookWatcher.timer)clearInterval(activeWebhookWatcher.timer);
    if(activeWebhookWatcher.timeout)clearTimeout(activeWebhookWatcher.timeout);
    activeWebhookWatcher=null;
  };
  const buildTrackPageUrl=(orderNumber,email='')=>{
    const u=new URL('/track-order',location.origin);
    if(orderNumber)u.searchParams.set('order',String(orderNumber).trim());
    if(email)u.searchParams.set('email',String(email).trim());
    return `${u.pathname}${u.search}`;
  };
  const closePaymentSuccessModal=()=>{
    const modal=one('#paymentSuccessModal');
    if(modal){modal.classList.add('hidden');modal.classList.remove('is-visible');}
    if(typeof closeModals==='function')closeModals();
    else{one('#overlay')?.classList.add('hidden');document.body.classList.remove('modal-open');}
  };
  const openPaymentSuccessModal=({order,payment=null,items=[],source='webhook'}={})=>{
    const modal=one('#paymentSuccessModal');
    if(!modal||!order)return;
    const oid=Number(order.id||0);
    const alreadyShown=oid>0&&shownSuccessOrderIds.has(oid);
    if(alreadyShown){
      const badgeEl=modal.querySelector('#paymentSuccessSourceKicker');
      if(badgeEl&&source==='webhook'){
        badgeEl.textContent='PAYMENT CONFIRMED · GATEWAY WEBHOOK VERIFIED';
      }
      return;
    }
    if(oid>0)shownSuccessOrderIds.add(oid);

    const customerEmail=String(order.customer_email||window.storeUser?.email||'').trim();
    const trackUrl=buildTrackPageUrl(order.order_number,customerEmail);
    const courierLabel=DELIVERY_PARTNER_LABELS[order.delivery_partner]||order.delivery_partner||'Store Dispatch';
    const gwLabel=PAYMENT_GATEWAY_LABELS[order.payment_gateway]||PAYMENT_GATEWAY_LABELS[order.payment_method]||'Razorpay';
    const methodDetail=String(payment?.method_detail||'').trim();
    const payDisplay=methodDetail?`${gwLabel} (${methodDetail.toUpperCase()})`:gwLabel;
    const payTxId=String(payment?.gateway_payment_id||payment?.payment_id||'').trim();
    const listItems=Array.isArray(items)&&items.length?items:checkoutReceiptItems;

    let addr={};
    try{addr=order.address||(order.address_json?JSON.parse(order.address_json):{});}catch{}
    const destText=[addr.recipient||order.recipient,addr.city,addr.state,addr.postal_code].filter(Boolean).join(', ');

    const itemsHTML=listItems.length
      ?`<div class="ps-items-box">
          <div class="ps-items-head"><span>Order Summary</span><span>${listItems.reduce((n,i)=>n+Math.max(1,Number(i.quantity)||1),0)} item(s)</span></div>
          <div class="ps-items-list">${listItems.map(it=>`<div class="ps-item-row">
            <div><strong>${escapeHTML(it.product_name||it.name||'Product')}</strong><small>${it.variant_label?`${escapeHTML(it.variant_label)} · `:''}Qty ${Math.max(1,Number(it.quantity)||1)}</small></div>
            <span>₹${Number(it.line_total||((Number(it.unit_price)||0)*(Number(it.quantity)||1))).toLocaleString('en-IN')}</span>
          </div>`).join('')}</div>
        </div>`
      :'';

    modal.innerHTML=`<button type="button" class="modal-close icon-button" id="closePaymentSuccessModal" aria-label="Close payment confirmation">×</button>
      <div class="ps-hero">
        <div class="ps-check-stage" aria-hidden="true">
          <span class="ps-ring-outer"></span>
          <span class="ps-ring-inner"></span>
          <svg class="ps-check-svg" viewBox="0 0 52 52">
            <circle class="ps-check-circle" cx="26" cy="26" r="24" fill="none"/>
            <path class="ps-check-path" fill="none" d="M15 27.2l7.2 7.2L37.4 18.8"/>
          </svg>
        </div>
        <span class="section-kicker" id="paymentSuccessSourceKicker">${source==='webhook'?'PAYMENT CONFIRMED · GATEWAY WEBHOOK VERIFIED':'PAYMENT CONFIRMED'}</span>
        <h2 id="paymentSuccessTitle">Payment Successful</h2>
        <p class="ps-lead">Thank you${order.recipient?`, ${escapeHTML(String(order.recipient).split(/\s+/)[0])}`:''}! Your payment of <strong>₹${Number(order.total||0).toLocaleString('en-IN')}</strong> has been verified and your order is now confirmed.${customerEmail?` Confirmation &amp; order tracking details have been sent to <strong>${escapeHTML(customerEmail)}</strong>.`:''}</p>
      </div>
      <div class="ps-body">
        <div class="ps-meta-grid">
          <div><small>Order ID</small><strong>${escapeHTML(order.order_number)}</strong></div>
          <div><small>Amount Paid</small><strong>₹${Number(order.total||0).toLocaleString('en-IN')}</strong></div>
          <div><small>Payment Method</small><strong>${escapeHTML(payDisplay)}</strong></div>
          <div><small>Delivery Partner</small><strong>${escapeHTML(courierLabel)}</strong></div>
          ${payTxId?`<div><small>Transaction ID</small><strong>${escapeHTML(payTxId)}</strong></div>`:''}
          ${destText?`<div><small>Shipping Destination</small><strong>${escapeHTML(destText)}</strong></div>`:''}
        </div>
        ${itemsHTML}
        <div class="ps-actions">
          <a class="primary-button ps-track-cta" id="psTrackOrderLink" href="${escapeHTML(trackUrl)}">Track Live Delivery Status <span>→</span></a>
          <a class="secondary-button" href="/account/orders">View All Orders</a>
        </div>
      </div>`;

    if(typeof openModal==='function')openModal('#paymentSuccessModal');
    else{one('#overlay')?.classList.remove('hidden');modal.classList.remove('hidden');document.body.classList.add('modal-open');}
    modal.classList.remove('is-visible');
    void modal.offsetWidth;
    modal.classList.add('is-visible');
    one('#psTrackOrderLink')?.focus();
  };
  const startPaymentWebhookWatcher=(orderId,{onConfirmed,onFailed}={})=>{
    stopPaymentWebhookWatcher();
    const oid=Number(orderId);
    if(!oid||!window.storeUser)return;

    const handleSnapshot=(snap,sourceHint='webhook')=>{
      if(!snap||!snap.order)return;
      if(snap.order.payment_status==='paid'){
        const isWebhook=Boolean(snap.webhook_confirmed)||sourceHint==='webhook';
        stopPaymentWebhookWatcher();
        if(onConfirmed)onConfirmed(snap,isWebhook?'webhook':'client');
        return true;
      }
      if(snap.order.payment_status==='failed'&&snap.event_type==='payment.failed'){
        if(onFailed)onFailed(snap.reason||'Payment declined by gateway.');
      }
      return false;
    };

    let sse=null;
    if(typeof window.EventSource==='function'){
      try{
        sse=new EventSource(`/api/payments/orders/${oid}/events`);
        sse.addEventListener('payment_status',evt=>{
          try{
            const data=JSON.parse(evt.data);
            handleSnapshot(data,data.source||'webhook');
          }catch{}
        });
      }catch{sse=null;}
    }

    const pollOnce=async()=>{
      try{
        const snap=await request(`payments/orders/${oid}/status`);
        handleSnapshot(snap,snap.webhook_confirmed?'webhook':'client');
      }catch{}
    };

    const timer=setInterval(pollOnce,1500);
    const timeout=setTimeout(stopPaymentWebhookWatcher,15*60*1000);
    activeWebhookWatcher={orderId:oid,sse,timer,timeout};
  };
  const PAYMENT_SVGS={
    gpay:`<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="1" y="1" width="30" height="30" rx="8" fill="#ffffff" stroke="#e0e5e1"/><path d="M23.2 16.3c0-.6-.05-1.1-.15-1.6H16v3.1h4.1a3.5 3.5 0 0 1-1.5 2.3v1.9h2.4c1.4-1.3 2.2-3.2 2.2-5.7z" fill="#4285F4"/><path d="M16 23.6c2 0 3.7-.7 5-1.8l-2.4-1.9c-.7.5-1.5.7-2.6.7-2 0-3.7-1.3-4.3-3.2H9.2v2a7.5 7.5 0 0 0 6.8 4.2z" fill="#34A853"/><path d="M11.7 17.4a4.5 4.5 0 0 1 0-2.8v-2H9.2a7.5 7.5 0 0 0 0 6.8l2.5-2z" fill="#FBBC05"/><path d="M16 11.4c1.1 0 2.1.4 2.9 1.1l2.1-2.1A7.3 7.3 0 0 0 16 8.4a7.5 7.5 0 0 0-6.8 4.2l2.5 2c.6-1.9 2.3-3.2 4.3-3.2z" fill="#EA4335"/></svg>`,
    phonepe:`<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="1" y="1" width="30" height="30" rx="8" fill="#5F259F"/><path d="M19.8 11.2c-.5-.6-1.3-.9-2.4-.9h-5.3v1.9h1.6v8.9h2.2v-3.5h1.5c1.1 0 1.9-.3 2.5-.9.6-.6.9-1.5.9-2.8 0-1.2-.3-2.1-1-2.7zm-2 4.7h-1.9v-3.8h1.9c.7 0 1.2.2 1.5.5.3.3.4.8.4 1.4 0 .6-.1 1.1-.4 1.4-.3.3-.8.5-1.5.5z" fill="#ffffff"/><circle cx="22.4" cy="10.1" r="1.4" fill="#d9b7ff"/></svg>`,
    paytm:`<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="1" y="1" width="30" height="30" rx="8" fill="#ffffff" stroke="#d8e6f3"/><rect x="3.5" y="9" width="25" height="6.5" rx="2" fill="#002970"/><rect x="3.5" y="16.8" width="25" height="6.2" rx="2" fill="#00BAF2"/><text x="16" y="13.9" text-anchor="middle" font-family="sans-serif" font-size="4.9" font-weight="800" fill="#ffffff">PAY</text><text x="16" y="21.4" text-anchor="middle" font-family="sans-serif" font-size="4.8" font-weight="800" fill="#ffffff">TM</text></svg>`,
    bhim:`<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="1" y="1" width="30" height="30" rx="8" fill="#ffffff" stroke="#e0e5e1"/><polygon points="10,7 17,16 10,25 13.8,25 20.8,16 13.8,7" fill="#F37920"/><polygon points="15.2,7 22.2,16 15.2,25 18.8,25 25.8,16 18.8,7" fill="#098744"/></svg>`,
    card:`<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="2" y="6" width="28" height="20" rx="4" fill="#eff4f0" stroke="#173d35" stroke-width="1.6"/><rect x="2" y="11" width="28" height="4" fill="#173d35"/><rect x="6" y="18.5" width="7" height="3" rx="1" fill="#bd8b43"/><circle cx="22.5" cy="20" r="2.2" fill="#ea4335"/><circle cx="25" cy="20" r="2.2" fill="#fbbc05" fill-opacity=".85"/></svg>`,
    netbanking:`<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 5L4 11h24L16 5z" fill="#173d35"/><rect x="7" y="13" width="3" height="10" rx="1" fill="#3a6358"/><rect x="14.5" y="13" width="3" height="10" rx="1" fill="#3a6358"/><rect x="22" y="13" width="3" height="10" rx="1" fill="#3a6358"/><rect x="4" y="24" width="24" height="3" rx="1" fill="#bd8b43"/></svg>`,
    wallet:`<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="8" width="26" height="17" rx="4" fill="#f2efe7" stroke="#173d35" stroke-width="1.6"/><path d="M19 14h10v5H19a2.5 2.5 0 0 1 0-5z" fill="#173d35"/><circle cx="20.5" cy="16.5" r="1.2" fill="#e8d3a7"/></svg>`,
    cod:`<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="3" y="7" width="26" height="18" rx="4" fill="#eef6f1" stroke="#1b563c" stroke-width="1.6"/><text x="16" y="20.5" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="700" fill="#173d35">₹</text></svg>`
  };
  const UPI_APPS=[
    {id:'gpay',label:'Google Pay',short:'GPay',desc:'Instant UPI'},
    {id:'phonepe',label:'PhonePe',short:'PhonePe',desc:'UPI & Wallet'},
    {id:'paytm',label:'Paytm',short:'Paytm',desc:'UPI App'},
    {id:'bhim',label:'BHIM UPI',short:'BHIM / QR',desc:'Any UPI ID'}
  ];
  const SUBMETHOD_OPTIONS=[
    {id:'upi',label:'UPI / QR Code',desc:'GPay, PhonePe, Paytm, BHIM'},
    {id:'card',label:'Credit / Debit Card',desc:'Visa, Mastercard, RuPay'},
    {id:'netbanking',label:'Netbanking',desc:'HDFC, ICICI, SBI, Axis & more'},
    {id:'wallet',label:'Wallets & Pay Later',desc:'Paytm, Amazon Pay, Simpl'}
  ];
  const computeCheckoutTotals=()=>{
    const items=(state.cart||[]).map(i=>{
      const p=typeof PRODUCTS!=='undefined'?PRODUCTS.find(x=>Number(x.id)===Number(i.id)):null;
      const qty=Math.max(1,Number(i.qty)||1);
      const price=p?Number(p.price):0;
      return {item:i,product:p,qty,price,lineTotal:price*qty};
    }).filter(x=>x.product&&x.qty>0);
    const subtotal=items.reduce((s,x)=>s+x.lineTotal,0);
    const rules=typeof getStoreShippingRules==='function'?getStoreShippingRules():{freeThreshold:1999,shippingFee:99};
    const isFree=subtotal>0&&(rules.shippingFee===0||subtotal>=rules.freeThreshold);
    const shipping=subtotal>0&&!isFree?rules.shippingFee:0;
    return {items,subtotal,shipping,total:subtotal+shipping,isFree};
  };
  const launchRazorpayForOrder=async(order,{preferredMethod='',onSuccess,onCancelOrFail,onWebhookPaid}={})=>{
    const oid=Number(order?.id);
    if(!oid)return;
    startPaymentWebhookWatcher(oid,{
      onConfirmed:(snap,source)=>{
        if(onWebhookPaid)onWebhookPaid(snap,source);
        openPaymentSuccessModal({
          order:snap.order,
          payment:snap.payment,
          items:snap.items,
          source
        });
      }
    });
    try{
      const [rzpOrder,sdkReady]=await Promise.all([
        request('payments/razorpay/create-order',{method:'POST',body:JSON.stringify({order_id:oid,preferred_method:preferredMethod})}),
        loadRazorpayScript()
      ]);
      if(!sdkReady||typeof window.Razorpay!=='function'){
        const err=new Error('Razorpay Checkout script could not load. Check your connection and retry payment.');
        if(onCancelOrFail)onCancelOrFail(err.message);else message(err.message);
        return;
      }
      const themePrimary=getComputedStyle(document.documentElement).getPropertyValue('--primary-color').trim()||'#173d35';
      const rzp=new window.Razorpay({
        key:rzpOrder.key_id,
        amount:rzpOrder.amount,
        currency:rzpOrder.currency||'INR',
        name:'24 Karat Metals',
        description:`Order ${rzpOrder.order_number}`,
        order_id:rzpOrder.razorpay_order_id,
        prefill:{
          name:rzpOrder.customer?.name||'',
          email:rzpOrder.customer?.email||'',
          contact:rzpOrder.customer?.contact||'',
          ...(preferredMethod?{method:preferredMethod}:{})
        },
        notes:{
          order_number:rzpOrder.order_number,
          preferred_method:preferredMethod||'standard'
        },
        theme:{color:themePrimary},
        handler:async(response)=>{
          try{
            const verified=await request('payments/razorpay/verify',{
              method:'POST',
              body:JSON.stringify({
                order_id:oid,
                razorpay_order_id:response.razorpay_order_id,
                razorpay_payment_id:response.razorpay_payment_id,
                razorpay_signature:response.razorpay_signature,
                method_detail:preferredMethod||''
              })
            });
            message(`Payment confirmed (${verified.payment_id})!`);
            if(onSuccess)onSuccess(verified);
            const snap=await request(`payments/orders/${oid}/status`).catch(()=>null);
            openPaymentSuccessModal({
              order:snap?.order||verified.order||order,
              payment:snap?.payment||{gateway_payment_id:verified.payment_id,method_detail:preferredMethod||''},
              items:snap?.items||[],
              source:snap?.webhook_confirmed?'webhook':'client'
            });
          }catch(verifyErr){
            const msg=verifyErr.message||'Could not verify payment signature.';
            if(onCancelOrFail)onCancelOrFail(msg);else message(msg);
          }
        },
        modal:{
          ondismiss:()=>{
            if(onCancelOrFail)onCancelOrFail('Payment window was closed before completion. You can retry payment anytime below.');
          }
        }
      });
      rzp.on('payment.failed',async(failEvt)=>{
        const desc=failEvt?.error?.description||'Payment declined by bank or gateway.';
        try{await request('payments/razorpay/failed',{method:'POST',body:JSON.stringify({order_id:oid,reason:desc})});}catch{}
        if(onCancelOrFail)onCancelOrFail(desc);else message(desc);
      });
      rzp.open();
    }catch(err){
      const msg=err.message||'Could not initiate Razorpay checkout.';
      if(onCancelOrFail)onCancelOrFail(msg);else message(msg);
    }
  };
  function renderCheckoutPage(){
    const host=one('#checkoutPage');
    if(!host||!isCheckoutPage())return;
    const snap=resolveLogisticsSnapshot();
    const {items,subtotal,shipping,total}=computeCheckoutTotals();
    const activeStep=checkoutReceiptOrder?3:2;
    const stepsHTML=`<div class="checkout-steps-bar" aria-label="Checkout progress">
      <a class="checkout-step-item is-done" href="/cart"><b>01</b><span>Bag</span></a>
      <span class="checkout-step-sep" aria-hidden="true">/</span>
      <span class="checkout-step-item ${activeStep===3?'is-done':'is-active'}"><b>02</b><span>Shipping &amp; Payment</span></span>
      <span class="checkout-step-sep" aria-hidden="true">/</span>
      <span class="checkout-step-item ${activeStep===3?'is-active':''}"><b>03</b><span>Confirmation</span></span>
    </div>`;
    const headerHTML=`<div class="checkout-page-header">
      <div>
        <div class="category-breadcrumb"><a href="/">Home</a><span>›</span><a href="/cart">Your cart</a><span>›</span><strong>Checkout &amp; Payment</strong></div>
        <h1>Secure Checkout</h1>
        <p class="checkout-meta-line">${snap.onlineEnabled&&snap.activeProvider!=='cod_only'?`<span>${escapeHTML(PAYMENT_GATEWAY_LABELS[snap.activeProvider]||snap.activeProvider)} (${snap.mode==='live'?'Live':'Test Mode'})</span><span aria-hidden="true">·</span><span>${escapeHTML(snap.deliveryLabel)}</span><span aria-hidden="true">·</span><span>256-bit SSL</span>`:`<span>Verified checkout via ${escapeHTML(snap.deliveryLabel)}</span>`}</p>
      </div>
      ${stepsHTML}
    </div>`;

    if(checkoutReceiptOrder){
      closeCheckoutPaymentSheet(true);
      const o=checkoutReceiptOrder;
      const isPaid=o.payment_status==='paid';
      const isCodOrder=o.payment_gateway==='cod_only'||o.payment_method==='cod';
      const gwLabel=PAYMENT_GATEWAY_LABELS[o.payment_gateway]||PAYMENT_GATEWAY_LABELS[o.payment_method]||'Razorpay';
      const courierLabel=DELIVERY_PARTNER_LABELS[o.delivery_partner]||o.delivery_partner||'Store Dispatch';
      const payId=checkoutReceiptPayment?.gateway_payment_id||checkoutReceiptPayment?.payment_id||'';
      const customerEmail=String(o.customer_email||window.storeUser?.email||'').trim();
      const trackHref=buildTrackPageUrl(o.order_number,customerEmail);
      let addr={};try{addr=o.address||(o.address_json?JSON.parse(o.address_json):{});}catch{}
      if(!isPaid&&!isCodOrder&&o.fulfilment_status!=='cancelled'&&!activeWebhookWatcher){
        startPaymentWebhookWatcher(o.id,{
          onConfirmed:(snapData,source)=>{
            checkoutBusy=false;
            checkoutReceiptOrder=snapData.order||checkoutReceiptOrder;
            checkoutReceiptPayment=snapData.payment||checkoutReceiptPayment;
            checkoutBannerMsg='';checkoutBannerError=false;
            renderCheckoutPage();
            openPaymentSuccessModal({order:snapData.order,payment:snapData.payment,items:snapData.items,source});
          }
        });
      }
      host.innerHTML=`${headerHTML}<div class="checkout-receipt-card">
        <div class="checkout-receipt-head">
          <div class="checkout-receipt-icon ${!isPaid&&!isCodOrder?'is-pending':''}" aria-hidden="true">${isPaid||isCodOrder?'✓':'!'}</div>
          <div>
            <span class="section-kicker">${isPaid?'PAYMENT VERIFIED':isCodOrder?'ORDER CONFIRMED':'AWAITING PAYMENT'}</span>
            <h2 style="margin:2px 0 4px">${isPaid?'Thank you! Your payment was received.':isCodOrder?'Order placed successfully (Cash on Delivery).':'Your order is reserved — complete payment to confirm.'}</h2>
            <p style="margin:0;color:#5f6860;font-size:13px">${isPaid?(customerEmail?`Order confirmation &amp; tracking details have been emailed to <strong>${escapeHTML(customerEmail)}</strong>.`:'We have emailed your order confirmation, payment receipt, and tracking details.'):isCodOrder?(customerEmail?`Confirmation &amp; tracking details have been emailed to <strong>${escapeHTML(customerEmail)}</strong>. Pay cash or UPI upon delivery.`:'Pay cash or UPI upon delivery when your parcel arrives.'):escapeHTML(checkoutBannerMsg||'Waiting for gateway confirmation or click below to launch Razorpay.')}</p>
          </div>
        </div>
        ${checkoutBannerMsg&&!isPaid&&!isCodOrder?`<div class="checkout-status-banner ${checkoutBannerError?'is-error':''}" role="alert">${escapeHTML(checkoutBannerMsg)}</div>`:''}
        <div class="checkout-receipt-grid">
          <div><small>Order Number</small><strong>${escapeHTML(o.order_number)}</strong></div>
          <div><small>Order Total</small><strong>₹${Number(o.total).toLocaleString('en-IN')}</strong></div>
          <div><small>Payment Gateway</small><strong>${escapeHTML(gwLabel)} (${escapeHTML(o.payment_status)})</strong></div>
          <div><small>Delivery Partner</small><strong>${escapeHTML(courierLabel)}</strong></div>
          ${payId?`<div><small>Razorpay Payment ID</small><strong>${escapeHTML(payId)}</strong></div>`:''}
          ${addr.city?`<div><small>Delivering To</small><strong>${escapeHTML(addr.recipient||o.recipient)}, ${escapeHTML(addr.city)} ${escapeHTML(addr.postal_code||'')}</strong></div>`:''}
        </div>
        <div class="checkout-receipt-actions">
          ${(!isPaid&&!isCodOrder&&o.fulfilment_status!=='cancelled')?`<button type="button" class="primary-button" id="retryReceiptPaymentBtn" ${checkoutBusy?'disabled':''}>${checkoutBusy?'Launching Razorpay…':`Pay ₹${Number(o.total).toLocaleString('en-IN')} with Razorpay →`}</button>`:''}
          <a class="primary-button" href="${escapeHTML(trackHref)}" style="text-decoration:none">Track Shipment Live <span>→</span></a>
          <a class="secondary-button" href="/account/orders" style="text-decoration:none">Your Orders</a>
          <a class="secondary-button" href="/" style="text-decoration:none">Continue Shopping</a>
        </div>
      </div>`;
      return;
    }

    if(!items.length){
      closeCheckoutPaymentSheet(true);
      host.innerHTML=`${headerHTML}<div class="checkout-receipt-card" style="text-align:center;justify-items:center">
        <span class="section-kicker">EMPTY CART</span>
        <h2 style="margin:0">Your bag is empty</h2>
        <p style="margin:0;color:#5f6860;max-width:420px">Add products to your cart before proceeding to checkout and payment.</p>
        <div class="checkout-receipt-actions"><a class="primary-button" href="/" style="text-decoration:none">Browse Catalogue <span>→</span></a></div>
      </div>`;
      return;
    }

    const isRzpActive=snap.onlineEnabled&&snap.activeProvider==='razorpay';
    if(!checkoutSelectedMethod){
      checkoutSelectedMethod=isRzpActive?'razorpay_upi':(snap.onlineEnabled&&snap.activeProvider!=='cod_only'?snap.activeProvider:'cod');
      if(checkoutSelectedMethod==='razorpay_upi')checkoutSubMethod='upi';
    }else if(checkoutSelectedMethod!=='cod'&&(!snap.onlineEnabled||snap.activeProvider==='cod_only')){
      checkoutSelectedMethod='cod';
    }else if(checkoutSelectedMethod==='cod'&&!snap.codEnabled&&snap.onlineEnabled&&snap.activeProvider!=='cod_only'){
      checkoutSelectedMethod=isRzpActive?'razorpay_upi':snap.activeProvider;
      if(checkoutSelectedMethod==='razorpay_upi')checkoutSubMethod='upi';
    }else if(isRzpActive&&checkoutSelectedMethod==='razorpay'){
      checkoutSelectedMethod=checkoutSubMethod==='upi'?'razorpay_upi':'razorpay_other';
    }

    const activeUpiAppObj=UPI_APPS.find(u=>u.id===checkoutUpiApp)||UPI_APPS[0];
    const activeSubObj=SUBMETHOD_OPTIONS.find(s=>s.id===checkoutSubMethod)||SUBMETHOD_OPTIONS[1];
    const activeMethodMeta=(()=>{
      if(checkoutSelectedMethod==='cod'){
        return {icon:PAYMENT_SVGS.cod,title:'Cash on Delivery (COD)',subtitle:`Pay via cash or UPI to ${snap.deliveryLabel} at doorstep`,short:'Cash on Delivery'};
      }
      if(checkoutSelectedMethod==='razorpay_upi'){
        return {icon:PAYMENT_SVGS[activeUpiAppObj.id]||PAYMENT_SVGS.bhim,title:`Razorpay UPI · ${activeUpiAppObj.label}`,subtitle:'GPay, PhonePe, Paytm, BHIM or any UPI QR',short:`UPI · ${activeUpiAppObj.short}`};
      }
      if(checkoutSelectedMethod==='razorpay_other'){
        return {icon:PAYMENT_SVGS[activeSubObj.id]||PAYMENT_SVGS.card,title:`Razorpay · ${activeSubObj.label}`,subtitle:activeSubObj.desc,short:activeSubObj.label};
      }
      const gLabel=PAYMENT_GATEWAY_LABELS[checkoutSelectedMethod]||checkoutSelectedMethod;
      return {icon:PAYMENT_SVGS.card,title:gLabel,subtitle:'Online verified checkout',short:gLabel};
    })();

    const summaryItemsHTML=items.map(({item,product,qty,lineTotal})=>{
      const img=product.image?`<img src="${escapeHTML(product.image)}" alt="${escapeHTML(product.name)}">`:`<span aria-hidden="true">${escapeHTML(product.symbol||'✦')}</span>`;
      return `<div class="checkout-summary-item">
        <div class="checkout-summary-thumb" style="background:${escapeHTML(product.color||'#f4efe4')}">${img}</div>
        <div class="checkout-summary-copy">
          <strong>${escapeHTML(product.name)}</strong>
          <small>${escapeHTML(item.size||product.size)} · Qty ${qty}</small>
        </div>
        <strong>₹${lineTotal.toLocaleString('en-IN')}</strong>
      </div>`;
    }).join('');

    const resolvedGatewayLabel=checkoutSelectedMethod==='razorpay_upi'
      ?`Razorpay UPI (${activeUpiAppObj.short})`
      :checkoutSelectedMethod==='razorpay_other'
        ?`Razorpay (${activeSubObj.label})`
        :(PAYMENT_GATEWAY_LABELS[checkoutSelectedMethod]||checkoutSelectedMethod);

    const payBtnLabel=checkoutSelectedMethod==='cod'
      ?`Place Cash on Delivery Order (₹${total.toLocaleString('en-IN')}) →`
      :`Pay ₹${total.toLocaleString('en-IN')} securely via ${resolvedGatewayLabel} →`;

    const stickyBtnLabel=checkoutBusy
      ?'Processing…'
      :(!window.storeUser?'Sign in to Pay →':(checkoutSelectedMethod==='cod'?'Place COD Order →':'Pay Now →'));

    const summaryColHTML=`<aside class="checkout-summary-card" aria-label="Order summary">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
        <h2>Order Summary (${items.reduce((n,x)=>n+x.qty,0)})</h2>
        <a class="text-link" href="/cart" style="font-size:12px">Edit bag</a>
      </div>
      <div class="checkout-summary-items">${summaryItemsHTML}</div>
      <div class="checkout-summary-totals">
        <div class="checkout-summary-row"><span>Bag subtotal</span><strong>₹${subtotal.toLocaleString('en-IN')}</strong></div>
        <div class="checkout-summary-row"><span>Delivery (${escapeHTML(snap.deliveryLabel)})</span><strong>${shipping===0?'FREE':`₹${shipping.toLocaleString('en-IN')}`}</strong></div>
        <div class="checkout-summary-row"><span>Convenience fee</span><strong>₹0</strong></div>
        <div class="checkout-summary-grand"><span>Total Payable</span><strong>₹${total.toLocaleString('en-IN')}</strong></div>
      </div>
      ${window.storeUser?`<button type="submit" form="checkoutPageForm" class="primary-button checkout-pay-cta" id="checkoutPaySubmitBtn" ${checkoutBusy?'disabled':''}>${checkoutBusy?'Connecting to payment gateway…':escapeHTML(payBtnLabel)}</button>`:`<button type="button" class="primary-button checkout-pay-cta" id="checkoutSignInCta">Sign in to Complete Payment →</button>`}
      <div class="checkout-accepted-strip" aria-label="Accepted payment methods">
        <span class="checkout-upi-icon" title="Google Pay">${PAYMENT_SVGS.gpay}</span>
        <span class="checkout-upi-icon" title="PhonePe">${PAYMENT_SVGS.phonepe}</span>
        <span class="checkout-upi-icon" title="Paytm">${PAYMENT_SVGS.paytm}</span>
        <span class="checkout-upi-icon" title="BHIM UPI">${PAYMENT_SVGS.bhim}</span>
        <span class="checkout-upi-icon" title="Credit and Debit Cards">${PAYMENT_SVGS.card}</span>
        <span class="checkout-upi-icon" title="Cash on Delivery">${PAYMENT_SVGS.cod}</span>
      </div>
      <small style="color:#626e66;font-size:11px;text-align:center;display:block">256-bit SSL encrypted · Est. delivery ${escapeHTML(snap.estimatedDelivery)}</small>
    </aside>`;

    const stickyMobileBarHTML=`<div class="checkout-mobile-sticky-bar" role="region" aria-label="Mobile payment action">
      <div class="checkout-sticky-meta">
        <strong class="checkout-sticky-total">₹${total.toLocaleString('en-IN')}</strong>
        <button type="button" class="checkout-sticky-method" id="openSheetStickyTrigger" aria-label="Change payment method">
          <span class="checkout-upi-icon">${activeMethodMeta.icon}</span>
          <span>${escapeHTML(activeMethodMeta.short)} ▾</span>
        </button>
      </div>
      <button type="button" class="primary-button checkout-sticky-pay-btn" id="mobileStickyPayBtn" ${checkoutBusy?'disabled':''}>${escapeHTML(stickyBtnLabel)}</button>
    </div>`;

    if(!window.storeUser){
      closeCheckoutPaymentSheet(true);
      host.innerHTML=`${headerHTML}<div class="checkout-layout">
        <div class="checkout-main-col">
          <div class="checkout-card">
            <div class="checkout-card-head">
              <div><span class="section-kicker">STEP 1 · ACCOUNT</span><h2>Sign in or create an account</h2></div>
              <span class="checkout-card-meta">Protected Session</span>
            </div>
            <p style="margin:0 0 14px;color:#525e56;font-size:13px">Sign in to choose your saved shipping address, pay securely with ${escapeHTML(snap.onlineEnabled&&snap.activeProvider!=='cod_only'?(PAYMENT_GATEWAY_LABELS[snap.activeProvider]||snap.activeProvider):'Cash on Delivery')}, and track your parcel in real time.</p>
            <div style="display:flex;gap:10px;flex-wrap:wrap">
              <button type="button" class="primary-button" id="checkoutOpenLoginBtn">Sign in / Continue <span>→</span></button>
              <button type="button" class="secondary-button" id="checkoutOpenRegisterBtn">Create new account</button>
            </div>
          </div>
        </div>
        ${summaryColHTML}
      </div>${stickyMobileBarHTML}`;
      return;
    }

    const addrs=Array.isArray(window.savedAddresses)?window.savedAddresses:[];
    const defaultAddr=addrs.find(a=>Number(a.id)===Number(checkoutSelectedAddressId))||addrs.find(a=>a.is_default)||addrs[0]||null;
    const savedValues={
      recipient:one('#cpName')?.value??(defaultAddr?.recipient||window.storeUser.name||''),
      phone:one('#cpPhone')?.value??(defaultAddr?.phone||window.storeUser.phone||''),
      line1:one('#cpAddress')?.value??(defaultAddr?(defaultAddr.line1+(defaultAddr.line2?`, ${defaultAddr.line2}`:'')):''),
      city:one('#cpCity')?.value??(defaultAddr?.city||window.storeUser.city||''),
      state:one('#cpState')?.value??(defaultAddr?.state||''),
      postal:one('#cpPostal')?.value??(defaultAddr?.postal_code||'')
    };

    const addressChipsHTML=addrs.length?`<div class="checkout-address-chips" aria-label="Saved addresses">${addrs.map(a=>`<button type="button" class="checkout-address-chip ${Number(defaultAddr?.id)===Number(a.id)?'is-active':''}" data-checkout-addr="${a.id}"><strong>${escapeHTML(a.recipient)}${a.is_default?' · Default':''}</strong><span>${escapeHTML(a.line1)}, ${escapeHTML(a.city)} ${escapeHTML(a.postal_code)}</span></button>`).join('')}</div>`:'';

    const buildPaymentOptionsMarkup=(radioName)=>`${buildOnlineCardsMarkup(snap,radioName)}${buildCodCardMarkup(snap,radioName)}`;

    const mobilePaymentCardBody=`<div class="checkout-mobile-pay-box">
      <button type="button" class="checkout-mobile-selected-row" id="openPaymentSheetBtn" aria-haspopup="dialog" aria-expanded="${checkoutSheetOpen?'true':'false'}">
        <div class="checkout-mobile-selected-left">
          <span class="checkout-gw-icon-box"><span class="checkout-upi-icon">${activeMethodMeta.icon}</span></span>
          <div>
            <strong>${escapeHTML(activeMethodMeta.title)}</strong>
            <small>${escapeHTML(activeMethodMeta.subtitle)}</small>
          </div>
        </div>
        <span class="checkout-mobile-change-btn">Change ▾</span>
      </button>
      ${isRzpActive?`<div class="checkout-mobile-upi-quick">
        <small>Instant pay with your favourite UPI app</small>
        <div class="checkout-upi-apps-grid">${UPI_APPS.map(app=>`<button type="button" class="checkout-upi-app-btn ${(checkoutSelectedMethod==='razorpay_upi'&&checkoutUpiApp===app.id)?'is-active':''}" data-upi-app="${app.id}"><span class="checkout-upi-icon">${PAYMENT_SVGS[app.id]}</span><strong>${escapeHTML(app.short)}</strong><span>${escapeHTML(app.desc)}</span></button>`).join('')}</div>
      </div>`:''}
      <button type="button" class="checkout-mobile-sheet-trigger" id="mobileOpenAllMethodsBtn">View all payment options (UPI, Cards, Netbanking, COD) ▾</button>
    </div>`;

    host.innerHTML=`${headerHTML}<div class="checkout-layout">
      <div class="checkout-main-col">
        ${checkoutBannerMsg?`<div class="checkout-status-banner ${checkoutBannerError?'is-error':''}" role="alert">${escapeHTML(checkoutBannerMsg)}</div>`:''}
        <div class="checkout-card">
          <div class="checkout-card-head">
            <div><span class="section-kicker">01 · SHIPPING DETAILS</span><h2>Delivery Address</h2></div>
            <span class="checkout-card-meta">${escapeHTML(window.storeUser.email)}</span>
          </div>
          ${addressChipsHTML}
          <form id="checkoutPageForm" class="checkout-fields-grid">
            <label>Recipient full name<input id="cpName" value="${escapeHTML(savedValues.recipient)}" required minlength="2" placeholder="Full name"></label>
            <label>Mobile number (for courier updates)<input id="cpPhone" value="${escapeHTML(savedValues.phone)}" required inputmode="numeric" pattern="[6-9][0-9]{9}" maxlength="10" placeholder="10-digit Indian mobile"></label>
            <label class="is-full">Street address, building, landmark<textarea id="cpAddress" required minlength="5" rows="2" placeholder="House / flat no., street, area">${escapeHTML(savedValues.line1)}</textarea></label>
            <label>City / Town<input id="cpCity" value="${escapeHTML(savedValues.city)}" required maxlength="100"></label>
            <label>State<input id="cpState" value="${escapeHTML(savedValues.state)}" required maxlength="100"></label>
            <label class="is-full">PIN code<input id="cpPostal" value="${escapeHTML(savedValues.postal)}" required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" placeholder="6-digit PIN code"></label>
          </form>
          <div class="checkout-delivery-banner" style="margin-top:14px">
            <span>Courier: <strong>${escapeHTML(snap.deliveryLabel)}</strong></span>
            <span>Estimated Delivery: <strong>${escapeHTML(snap.estimatedDelivery)}</strong></span>
          </div>
        </div>
        <div class="checkout-card">
          <div class="checkout-card-head">
            <div><span class="section-kicker">02 · PAYMENT GATEWAY</span><h2>Choose Payment Option</h2></div>
            <span class="checkout-card-meta">${snap.mode==='live'?'Live Gateway':'Razorpay Test Mode'} · Verified</span>
          </div>
          <div class="checkout-desktop-gw-list checkout-gateway-options">${buildPaymentOptionsMarkup('checkoutGatewayMethod')}</div>
          ${mobilePaymentCardBody}
          <div class="checkout-trust-footer">
            <span>Encrypted by Razorpay</span>
            <span>Instant UPI &amp; Card Confirmation</span>
            <span>Insured Transit via ${escapeHTML(snap.deliveryLabel)}</span>
          </div>
        </div>
      </div>
      ${summaryColHTML}
    </div>${stickyMobileBarHTML}`;
    syncPaymentBottomSheetContent(snap,total);
  }

  function buildOnlineCardsMarkup(snap,radioName){
    const onlineActive=snap.onlineEnabled&&snap.activeProvider!=='cod_only';
    if(!onlineActive)return '';
    const gwName=PAYMENT_GATEWAY_LABELS[snap.activeProvider]||snap.activeProvider;
    const otherSubOptions=SUBMETHOD_OPTIONS.filter(opt=>opt.id!=='upi');
    if(snap.activeProvider==='razorpay'){
      return `<div class="checkout-gw-option ${checkoutSelectedMethod==='razorpay_upi'?'is-active':''}">
        <label class="checkout-gw-top">
          <div class="checkout-gw-radio-wrap">
            <input type="radio" name="${radioName}" value="razorpay_upi" ${checkoutSelectedMethod==='razorpay_upi'?'checked':''}>
            <span class="checkout-gw-icon-box"><span class="checkout-upi-icon">${PAYMENT_SVGS.bhim}</span></span>
            <div>
              <div class="checkout-gw-title">
                <span>Razorpay UPI</span>
                <span class="checkout-gw-note">${snap.mode==='live'?'· Instant UPI':'· Test Mode'}</span>
              </div>
              <div class="checkout-gw-desc">Pay directly via Google Pay, PhonePe, Paytm, BHIM or any UPI QR.</div>
            </div>
          </div>
        </label>
        <div class="checkout-gw-submethods">
          <small>Select your UPI app for faster checkout:</small>
          <div class="checkout-upi-apps-grid">${UPI_APPS.map(app=>`<button type="button" class="checkout-upi-app-btn ${(checkoutSelectedMethod==='razorpay_upi'&&checkoutUpiApp===app.id)?'is-active':''}" data-upi-app="${app.id}"><span class="checkout-upi-icon">${PAYMENT_SVGS[app.id]}</span><strong>${escapeHTML(app.short)}</strong><span>${escapeHTML(app.desc)}</span></button>`).join('')}</div>
        </div>
      </div>
      <div class="checkout-gw-option ${checkoutSelectedMethod==='razorpay_other'?'is-active':''}">
        <label class="checkout-gw-top">
          <div class="checkout-gw-radio-wrap">
            <input type="radio" name="${radioName}" value="razorpay_other" ${checkoutSelectedMethod==='razorpay_other'?'checked':''}>
            <span class="checkout-gw-icon-box"><span class="checkout-upi-icon">${PAYMENT_SVGS.card}</span></span>
            <div>
              <div class="checkout-gw-title">
                <span>Razorpay Cards, Netbanking &amp; Wallets</span>
                <span class="checkout-gw-note">${snap.mode==='live'?'· Live Secure':'· Test Mode'}</span>
              </div>
              <div class="checkout-gw-desc">Visa, Mastercard, RuPay debit/credit cards, major Indian banks &amp; wallets.</div>
            </div>
          </div>
          <div class="checkout-rail-icons">
            <span class="checkout-rail-icon-chip"><span class="checkout-upi-icon" style="width:16px;height:16px">${PAYMENT_SVGS.card}</span>Cards</span>
            <span class="checkout-rail-icon-chip"><span class="checkout-upi-icon" style="width:16px;height:16px">${PAYMENT_SVGS.netbanking}</span>Banks</span>
          </div>
        </label>
        ${checkoutSelectedMethod==='razorpay_other'?`<div class="checkout-gw-submethods">
          <small>Select preferred payment rail in Razorpay:</small>
          <div class="checkout-submethod-grid">${otherSubOptions.map(opt=>`<button type="button" class="checkout-submethod-btn ${checkoutSubMethod===opt.id?'is-active':''}" data-rzp-submethod="${opt.id}"><span class="checkout-upi-icon" style="width:24px;height:24px">${PAYMENT_SVGS[opt.id]||PAYMENT_SVGS.card}</span><div><strong>${escapeHTML(opt.label)}</strong><span>${escapeHTML(opt.desc)}</span></div></button>`).join('')}</div>
        </div>`:''}
      </div>`;
    }
    return `<div class="checkout-gw-option ${checkoutSelectedMethod===snap.activeProvider?'is-active':''}">
      <label class="checkout-gw-top">
        <div class="checkout-gw-radio-wrap">
          <input type="radio" name="${radioName}" value="${escapeHTML(snap.activeProvider)}" ${checkoutSelectedMethod===snap.activeProvider?'checked':''}>
          <span class="checkout-gw-icon-box"><span class="checkout-upi-icon">${PAYMENT_SVGS.card}</span></span>
          <div>
            <div class="checkout-gw-title">
              <span>Pay Online via ${escapeHTML(gwName)}</span>
              <span class="checkout-gw-note">${snap.mode==='live'?'· Live Secure':'· Test Mode'}</span>
            </div>
            <div class="checkout-gw-desc">Instant online checkout verification.</div>
          </div>
        </div>
      </label>
      ${checkoutSelectedMethod===snap.activeProvider&&snap.activeProvider==='upi_manual'&&snap.upiVpa?`<div class="checkout-upi-note" style="margin-top:10px">Merchant UPI ID: <strong>${escapeHTML(snap.upiVpa)}</strong></div>`:''}
    </div>`;
  }

  function buildCodCardMarkup(snap,radioName){
    const onlineActive=snap.onlineEnabled&&snap.activeProvider!=='cod_only';
    if(!snap.codEnabled&&onlineActive)return '';
    return `<div class="checkout-gw-option ${checkoutSelectedMethod==='cod'?'is-active':''}">
      <label class="checkout-gw-top">
        <div class="checkout-gw-radio-wrap">
          <input type="radio" name="${radioName}" value="cod" ${checkoutSelectedMethod==='cod'?'checked':''}>
          <span class="checkout-gw-icon-box"><span class="checkout-upi-icon">${PAYMENT_SVGS.cod}</span></span>
          <div>
            <div class="checkout-gw-title">
              <span>Cash on Delivery (COD)</span>
              <span class="checkout-gw-note">· Pay at Doorstep</span>
            </div>
            <div class="checkout-gw-desc">Pay via cash or UPI to the ${escapeHTML(snap.deliveryLabel)} courier when delivered.</div>
          </div>
        </div>
      </label>
    </div>`;
  }

  function ensureCheckoutBottomSheetDOM(){
    if(one('#checkoutPaymentSheet'))return;
    const wrap=document.createElement('div');
    wrap.id='checkoutSheetContainer';
    wrap.innerHTML=`<div id="checkoutSheetBackdrop" class="checkout-sheet-backdrop" aria-hidden="true"></div>
      <section id="checkoutPaymentSheet" class="checkout-bottom-sheet" role="dialog" aria-modal="true" aria-labelledby="checkoutSheetTitle" aria-hidden="true">
        <div class="checkout-sheet-handle" aria-hidden="true"></div>
        <div class="checkout-sheet-head">
          <div>
            <h3 id="checkoutSheetTitle">Choose Payment Method</h3>
            <p id="checkoutSheetSubtitle">Select UPI, Cards, Netbanking or Cash on Delivery</p>
          </div>
          <button type="button" class="checkout-sheet-close" id="closePaymentSheetBtn" aria-label="Close payment methods">×</button>
        </div>
        <div class="checkout-sheet-body" id="checkoutSheetBody"></div>
        <div class="checkout-sheet-foot">
          <button type="button" class="primary-button checkout-sheet-confirm" id="confirmPaymentSheetBtn">Confirm Payment Method →</button>
        </div>
      </section>`;
    document.body.appendChild(wrap);
  }

  function syncPaymentBottomSheetContent(snap,total){
    if(!isCheckoutPage())return;
    ensureCheckoutBottomSheetDOM();
    const body=one('#checkoutSheetBody');
    const sub=one('#checkoutSheetSubtitle');
    const confirmBtn=one('#confirmPaymentSheetBtn');
    if(body){
      body.innerHTML=`${buildOnlineCardsMarkup(snap,'checkoutSheetGatewayMethod')}${buildCodCardMarkup(snap,'checkoutSheetGatewayMethod')}`;
    }
    if(sub){
      sub.textContent=snap.onlineEnabled&&snap.activeProvider==='razorpay'
        ?`Razorpay (${snap.mode==='live'?'Live':'Test Mode'}) & Cash on Delivery`
        :'Choose how you would like to pay';
    }
    if(confirmBtn){
      confirmBtn.textContent=`Confirm & Continue · ₹${Number(total||0).toLocaleString('en-IN')} →`;
    }
  }

  function openCheckoutPaymentSheet(){
    const snap=resolveLogisticsSnapshot();
    const {total}=computeCheckoutTotals();
    syncPaymentBottomSheetContent(snap,total);
    checkoutSheetOpen=true;
    document.body.classList.add('checkout-sheet-open');
    const bd=one('#checkoutSheetBackdrop'),sh=one('#checkoutPaymentSheet');
    if(bd){bd.classList.add('is-open');bd.setAttribute('aria-hidden','false');}
    if(sh){sh.classList.add('is-open');sh.setAttribute('aria-hidden','false');}
    one('#closePaymentSheetBtn')?.focus();
  }

  function closeCheckoutPaymentSheet(silent=false){
    checkoutSheetOpen=false;
    document.body.classList.remove('checkout-sheet-open');
    const bd=one('#checkoutSheetBackdrop'),sh=one('#checkoutPaymentSheet');
    if(bd){bd.classList.remove('is-open');bd.setAttribute('aria-hidden','true');}
    if(sh){sh.classList.remove('is-open');sh.setAttribute('aria-hidden','true');}
    if(!silent)one('#openPaymentSheetBtn')?.focus();
  }
  const loadSavedAddressesForCheckout=async()=>{
    if(!window.storeUser||checkoutAddressesLoaded)return;
    checkoutAddressesLoaded=true;
    try{
      const rows=await request('me/addresses');
      window.savedAddresses=Array.isArray(rows)?rows:[];
      if(isCheckoutPage())renderCheckoutPage();
    }catch{}
  };
  const resumeCheckout=()=>{
    if(window.reviewAuthPending&&window.storeUser){
      window.reviewAuthPending=false;
      authModalMode=false;
      closeModals();
      return;
    }
    if(isCheckoutPage()){
      window.checkoutPending=false;
      authModalMode=false;
      closeModals();
      loadSavedAddressesForCheckout();
      syncPaymentConfig();
      return;
    }
    if(!window.checkoutPending||!window.storeUser)return;
    window.checkoutPending=false;authModalMode=false;closeModals();
    location.href='/checkout';
  };
  const request=async(path,options={})=>{
    const headers={'Content-Type':'application/json',...(options.headers||{})};if(sessionToken)headers['X-Session-Token']=sessionToken;if(options.method&&options.method!=='GET')headers['X-CSRF-Token']=csrfToken;
    const response=await fetch('/api/'+path,{credentials:'same-origin',...options,headers});const raw=await response.text();let body=null;try{body=raw?JSON.parse(raw):null;}catch{}
    if(!body||typeof body!=='object'){const ct=response.headers.get('content-type')||'unknown';throw new Error(`Unexpected server response (HTTP ${response.status}, ${ct}).`);}
    if(!response.ok||!body.success)throw new Error(body.error?.message||'The request failed.');return body.data;
  };
  const CART_UID_KEY='24km-cart-uid';
  const variantText=item=>`${item.size||''}${item.color?` · ${item.color}`:''}`.trim();
  const putCartPayload=()=>JSON.stringify({items:state.cart.map(i=>({product_id:Number(i.id),quantity:Number(i.qty),variant:variantText(i)}))});
  let cartSyncTimer;let cartSyncBusy=false;let cartSyncPending=false;
  const saveCartToServer=async()=>{
    if(!window.storeUser)return;
    if(cartSyncBusy){cartSyncPending=true;return;}
    cartSyncBusy=true;cartSyncPending=false;
    try{
      await request('me/cart',{method:'PUT',body:putCartPayload()});
    }catch{
      console.warn('Could not save the latest cart changes.');
    }finally{
      cartSyncBusy=false;
      if(cartSyncPending){cartSyncPending=false;saveCartToServer();}
    }
  };
  async function syncCart(){
    if(!window.storeUser)return;
    if(cartSyncBusy){cartSyncPending=true;return;}
    cartSyncBusy=true;cartSyncPending=false;
    try{
      const saved=await request('me/cart');
      const serverItems=saved.map(row=>{
        const parts=String(row.variant||'').split(' · ');
        return {id:Number(row.product_id),qty:Math.max(1,Number(row.quantity)||1),size:parts[0]||row.size||'',color:parts[1]||''};
      });
      const syncedUid=localStorage.getItem(CART_UID_KEY)||'';
      const currentUid=String(window.storeUser.id||'');
      if(syncedUid===currentUid){
        state.cart=serverItems;
      }else{
        const merged=new Map();
        for(const item of serverItems){
          merged.set(`${item.id}|${variantText(item)}`,item);
        }
        for(const item of state.cart){
          const key=`${Number(item.id)}|${variantText(item)}`;
          const present=merged.get(key);
          const cap=Number.isFinite(Number(item.stock))&&Number(item.stock)>0?Number(item.stock):99;
          if(present)present.qty=Math.min(cap,present.qty+Math.max(1,Number(item.qty)||1));
          else merged.set(key,{id:Number(item.id),qty:Math.max(1,Number(item.qty)||1),size:item.size||'',color:item.color||''});
        }
        state.cart=[...merged.values()].filter(i=>Number(i.qty)>0);
        localStorage.setItem(CART_UID_KEY,currentUid);
        await request('me/cart',{method:'PUT',body:putCartPayload()});
      }
      localStorage.setItem('24km-cart',JSON.stringify(state.cart));
      if(typeof renderCart==='function')renderCart();
      if(typeof renderProducts==='function')renderProducts();
    }catch(error){
      console.warn('Could not synchronize the signed-in cart.');
    }finally{
      cartSyncBusy=false;
      if(cartSyncPending){cartSyncPending=false;saveCartToServer();}
    }
  }
  const isStoreAdmin=user=>Boolean(user&&['admin','super_admin'].includes(String(user.role||'').toLowerCase()));
  const syncAdminFooterButton=user=>{
    const links=one('.footer-links');
    if(!links)return;
    links.querySelectorAll('#footerAdminLink, a[href="/admin.html"]').forEach(el=>el.remove());
    if(isStoreAdmin(user)){
      const btn=document.createElement('a');
      btn.id='footerAdminLink';
      btn.className='footer-admin-button';
      btn.href='/admin.html';
      btn.innerHTML='Admin Panel <span aria-hidden="true">↗</span>';
      links.appendChild(btn);
    }
  };
  const setUser=user=>{
    const previous=window.storeUser;
    window.storeUser=user||null;
    syncAdminFooterButton(window.storeUser);
    const label=one('#accountButton span:last-child');
    if(label)label.textContent=user?(user.name.split(' ')[0]||'Account'):'Account';
    if(user){
      syncCart();
      if(isCheckoutPage()){loadSavedAddressesForCheckout();renderCheckoutPage();}
    }else if(previous){
      checkoutAddressesLoaded=false;
      customerOrders=[];selectedCustomerOrderDetail=null;
      resetAccountDashboardState();
      orderFilterStatus='all';orderFilterDateRange='all';orderFilterFrom='';orderFilterTo='';
      state.cart=[];
      localStorage.setItem('24km-cart','[]');
      localStorage.removeItem(CART_UID_KEY);
      if(typeof renderCart==='function')renderCart();
      if(typeof renderProducts==='function')renderProducts();
      if(isCheckoutPage())renderCheckoutPage();
    }else if(isCheckoutPage()){
      renderCheckoutPage();
    }
    try{window.dispatchEvent(new CustomEvent('24km-auth-changed',{detail:{user:window.storeUser}}));}catch{}
  };
  window.addEventListener('24km-cart-change',()=>{
    clearTimeout(cartSyncTimer);
    cartSyncTimer=setTimeout(()=>{
      if(window.storeUser){
        localStorage.setItem(CART_UID_KEY,String(window.storeUser.id||''));
        saveCartToServer();
      }
    },180);
  });
  const openAccount=()=>{authModalMode=true;if(one('#accountContinue'))one('#accountContinue').classList.toggle('hidden',!!window.storeUser);renderAuth(window.storeUser?'signed':'login');openModal('#accountModal');};
  window.openStoreAuthModal=(view='login',opts={})=>{
    authModalMode=true;
    window.checkoutPending=Boolean(opts?.checkoutPending);
    window.reviewAuthPending=Boolean(opts?.reviewPending);
    if(one('#accountModalTitle'))one('#accountModalTitle').textContent=opts?.reviewPending?'Sign in to write a review.':'Your account.';
    if(one('#accountContinue'))one('#accountContinue').classList.toggle('hidden',!!window.storeUser);
    renderAuth(window.storeUser?'signed':(view==='register'?'register':'login'));
    openModal('#accountModal');
  };
  const maxDobDate=()=>new Date().toISOString().slice(0,10);
  function renderAuth(view,error=''){
    authView=view;
    const box=authContainer();if(!box)return;
    box.classList.toggle('account-auth-card',isAccountPage()&&!authModalMode&&view!=='signed');
    if(view==='signed'){const userDob=escapeHTML(window.storeUser.dob||'');const userCity=escapeHTML(window.storeUser.city||'');const userOpt=Number(window.storeUser.marketing_opt_in??1)===1?'checked':'';if(!authModalMode&&isOrdersPage()){one('#ordersPage').classList.remove('hidden');one('#accountContinue').classList.add('hidden');box.innerHTML=`<section class="account-card orders-list-card"><div class="account-card-heading"><div><span class="section-kicker">RECENT ACTIVITY</span><h2>All orders &amp; shipment tracking</h2></div><div style="display:flex;gap:8px;flex-wrap:wrap"><a class="secondary-button" href="/track-order">Live Carrier Lookup ↗</a><button class="secondary-button" id="myOrdersButton" type="button">Refresh orders</button></div></div><div class="order-tracking-lookup"><form id="trackOrderLookupForm" class="order-tracking-lookup-form"><input name="order_number" placeholder="Track by order number (e.g. 24KM-...)" maxlength="60" required aria-label="Order number"><button class="secondary-button" type="submit">Track order</button></form><div id="orderLookupResult" class="order-tracking-lookup-result hidden" role="status"></div></div><div class="orders-filter-bar" id="ordersFilterBar" role="region" aria-label="Filter order history"><div class="orders-filter-controls"><label class="orders-filter-field"><span>Order status</span><select id="orderStatusFilter" name="status" aria-label="Filter by order status"><option value="all">All statuses</option><option value="pending">Pending</option><option value="confirmed">Confirmed</option><option value="processing">Processing</option><option value="shipped">Shipped</option><option value="delivered">Delivered</option><option value="cancelled">Cancelled</option></select></label><label class="orders-filter-field"><span>Date range</span><select id="orderDateRangeFilter" name="date_range" aria-label="Filter by date range"><option value="all">All time</option><option value="last_30_days">Last 30 days</option><option value="last_3_months">Last 3 months</option><option value="last_6_months">Last 6 months</option><option value="this_year">This year (${new Date().getFullYear()})</option><option value="custom">Custom range</option></select></label><div class="orders-custom-dates hidden" id="orderCustomDateFields"><label class="orders-filter-field"><span>From date</span><input type="date" id="orderDateFrom" name="date_from" max="${maxDobDate()}" aria-label="From date"></label><label class="orders-filter-field"><span>To date</span><input type="date" id="orderDateTo" name="date_to" max="${maxDobDate()}" aria-label="To date"></label></div></div><div class="orders-filter-meta"><span id="ordersFilterCount" class="orders-filter-count" aria-live="polite">Loading orders…</span><button type="button" class="text-link orders-filter-reset hidden" id="resetOrderFiltersBtn">Reset filters</button></div></div><div id="myOrdersList"></div></section>`;syncOrderFilterControls();loadOrders();return;}    if(!authModalMode&&isAccountPage()){one('#accountPage').classList.remove('hidden');one('#accountContinue').classList.add('hidden');const memberMeta=[window.storeUser.email,window.storeUser.phone?`+91 ${window.storeUser.phone}`:'',window.storeUser.city||''].filter(Boolean).map(escapeHTML).join(' · ');box.innerHTML=`<div class="account-dashboard"><aside class="account-menu"><strong>Account menu</strong><a href="#accountDashboardOverview">Dashboard overview</a><a href="#accountPendingOrders">Pending orders</a><a href="#accountRecentActivity">Recent activity</a><a href="#accountAddresses">Saved addresses</a><a href="#accountProfile">Profile details</a><a href="/account/orders">All orders &amp; filters</a><a href="/track-order">Live carrier tracking</a><button class="secondary-button" id="signOutButton" type="button">Sign out</button></aside><div class="account-main"><div class="account-welcome"><span class="account-avatar">${escapeHTML((window.storeUser.name||'A').slice(0,1).toUpperCase())}</span><div class="account-welcome-copy"><small>Signed in customer</small><strong>${escapeHTML(window.storeUser.name)}</strong><span>${memberMeta}</span></div><div class="account-welcome-actions"><button class="secondary-button" id="refreshAccountDashboardBtn" type="button">Refresh</button><a class="secondary-button" href="/account/orders">All orders →</a></div></div><section class="account-card account-dashboard-overview" id="accountDashboardOverview"><div id="accountOverviewHost"></div></section><section class="account-card" id="accountAddresses"><div class="account-card-heading"><div><span class="section-kicker">DELIVERY INFORMATION</span><h2>Saved delivery addresses</h2><p>Select a saved destination for checkout, set your default, or add a new address.</p></div><button class="secondary-button" id="myAddressesButton" type="button">+ Add new address</button></div><div id="myAddressesList"></div></section><section class="account-card" id="accountProfile"><div class="account-card-heading"><div><span class="section-kicker">PERSONAL INFORMATION</span><h2>Profile details</h2></div></div><form id="profileForm" class="auth-form account-profile-form"><label>Full name<input name="name" value="${escapeHTML(window.storeUser.name)}" required minlength="2" maxlength="120" autocomplete="name"></label><label>Mobile number<input name="phone" value="${escapeHTML(window.storeUser.phone||'')}" required inputmode="numeric" pattern="[6-9][0-9]{9}" maxlength="10" autocomplete="tel"></label><label>Date of birth (for birthday specials)<input name="dob" type="date" max="${maxDobDate()}" value="${userDob}" autocomplete="bday"></label><label>City / Town<input name="city" maxlength="100" value="${userCity}" placeholder="e.g. Pune" autocomplete="address-level2"></label><label class="auth-check account-profile-full"><input type="checkbox" name="marketing_opt_in" value="1" ${userOpt}><span>Receive promotional emails, festive offers &amp; birthday specials</span></label><button class="primary-button" type="submit">Save profile <span>→</span></button><small id="profileMessage" role="status"></small></form></section></div></div>`;void loadAccountDashboard();return;}box.innerHTML=`<p>You are signed in as <strong>${escapeHTML(window.storeUser.name)}</strong> (${escapeHTML(window.storeUser.email)}).</p><form id="profileForm" class="auth-form"><label>Full name<input name="name" value="${escapeHTML(window.storeUser.name)}" required minlength="2" maxlength="120" autocomplete="name"></label><label>Mobile number<input name="phone" value="${escapeHTML(window.storeUser.phone||'')}" required inputmode="numeric" pattern="[6-9][0-9]{9}" maxlength="10" autocomplete="tel"></label><label>Date of birth<input name="dob" type="date" max="${maxDobDate()}" value="${userDob}" autocomplete="bday"></label><label>City / Town<input name="city" maxlength="100" value="${userCity}" placeholder="e.g. Pune" autocomplete="address-level2"></label><label class="auth-check"><input type="checkbox" name="marketing_opt_in" value="1" ${userOpt}><span>Send me promotional emails &amp; birthday offers</span></label><button class="secondary-button" type="submit">Save profile</button><small id="profileMessage" role="status"></small></form><button class="secondary-button" id="myOrdersButton" type="button">My orders &amp; tracking</button><div id="myOrdersList"></div><button class="secondary-button" id="myAddressesButton" type="button">Saved addresses</button><div id="myAddressesList"></div><button class="secondary-button" id="signOutButton" type="button">Sign out</button>`;return;}
    if(!authModalMode&&isOrdersPage())one('#ordersPage').classList.remove('hidden');else if(!authModalMode&&isAccountPage())one('#accountPage').classList.remove('hidden');
    if(view==='register'){box.innerHTML=`<form id="authForm" class="auth-form"><label>Full name<input name="name" required minlength="2" autocomplete="name"></label><label>Email address<input name="email" type="email" required autocomplete="email"></label><label>Indian mobile number<input name="phone" required inputmode="numeric" pattern="[6-9][0-9]{9}" maxlength="10" autocomplete="tel"></label><label>Date of birth (DOB)<input name="dob" type="date" max="${maxDobDate()}" required autocomplete="bday"></label><label>City / Town <small>(optional)</small><input name="city" maxlength="100" placeholder="e.g. Pune" autocomplete="address-level2"></label><label>Password <small>(at least 10 characters)</small><input name="password" type="password" minlength="10" required autocomplete="new-password"></label><label class="auth-check"><input type="checkbox" name="marketing_opt_in" value="1" checked><span>Send me festive offers, new arrivals &amp; birthday specials by email</span></label><button class="primary-button full-button" type="submit">Create account <span>→</span></button></form><p class="auth-error">${escapeHTML(error)}</p><p><button class="text-link" data-auth-view="login" type="button">Already registered? Sign in</button></p>`;return;}
    if(view==='verify'){box.innerHTML=`<p>Enter the six-digit verification code sent to <strong>${escapeHTML(accountEmail)}</strong>. In local development, view test messages in the <a href="/api/dev/outbox" target="_blank" rel="noopener">local mail outbox</a>.</p><form id="authForm" class="auth-form"><label>Verification code<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="one-time-code"></label><button class="primary-button full-button" type="submit">Verify email <span>→</span></button></form><p class="auth-error">${escapeHTML(error)}</p><button class="text-link" id="resendOtp" type="button">Resend code</button>`;return;}
    if(view==='password-forgot'){box.innerHTML=`<p>Enter the email address on your account. If it exists, we will send a reset code.</p><form id="authForm" class="auth-form"><label>Email address<input name="email" type="email" required autocomplete="email"></label><button class="primary-button full-button" type="submit">Send reset code <span>→</span></button></form><p class="auth-error">${escapeHTML(error)}</p><button class="text-link" data-auth-view="login" type="button">Back to sign in</button>`;return;}
    if(view==='password-reset'){box.innerHTML=`<p>Enter the reset code sent to <strong>${escapeHTML(accountEmail)}</strong> and choose a new password.</p><form id="authForm" class="auth-form"><label>Reset code<input name="code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label><label>New password<input name="password" type="password" minlength="10" required autocomplete="new-password"></label><button class="primary-button full-button" type="submit">Update password <span>→</span></button></form><p class="auth-error">${escapeHTML(error)}</p>`;return;}
    box.innerHTML=`<form id="authForm" class="auth-form"><label>Email address<input name="email" type="email" required autocomplete="username"></label><label>Password<input name="password" type="password" required autocomplete="current-password"></label><button class="primary-button full-button" type="submit">Sign in <span>→</span></button></form><p class="auth-error">${escapeHTML(error)}</p><p><button class="text-link" data-auth-view="register" type="button">Create an account</button> · <button class="text-link" data-auth-view="password-forgot" type="button">Forgot password?</button></p>`;
  }
  const ORDER_STATUS_LABELS={pending:'Pending',confirmed:'Confirmed',processing:'Processing',shipped:'Shipped',delivered:'Delivered',cancelled:'Cancelled'};
  const ORDER_PIPELINE=['pending','confirmed','processing','shipped','delivered'];
  const normalizeOrderStatus=s=>{const v=String(s||'pending').toLowerCase();return ORDER_STATUS_LABELS[v]?v:'pending';};
  const orderStatusBadgeHTML=s=>{const slug=normalizeOrderStatus(s);return `<span class="order-status-pill status-${slug}">${escapeHTML(ORDER_STATUS_LABELS[slug])}</span>`;};
  const formatOrderDate=ts=>{if(!ts)return '';const d=new Date(String(ts).includes('T')?ts:String(ts).replace(' ','T')+'Z');return Number.isNaN(d.getTime())?'':d.toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});};
  const formatTrackTimestamp=ts=>{if(!ts)return '';const d=new Date(String(ts).includes('T')?ts:String(ts).replace(' ','T')+'Z');return Number.isNaN(d.getTime())?String(ts):d.toLocaleString('en-IN',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});};
  let trackPageOrderInput='',trackPageEmailInput='',trackPageLoading=false,trackPageError='',trackPageResult=null;
  const TRACK_STAGE_STEPS=[
    {id:'pending',label:'Order Placed'},
    {id:'confirmed',label:'Confirmed'},
    {id:'picked_up',label:'Picked Up'},
    {id:'in_transit',label:'In Transit'},
    {id:'out_for_delivery',label:'Out for Delivery'},
    {id:'delivered',label:'Delivered'}
  ];
  const resolveTrackStageIndex=statusKey=>{
    const s=String(statusKey||'pending').toLowerCase();
    if(s==='pending')return 0;
    if(s==='confirmed'||s==='processing'||s==='label_created')return 1;
    if(s==='picked_up')return 2;
    if(s==='in_transit')return 3;
    if(s==='out_for_delivery')return 4;
    if(s==='delivered')return 5;
    return 0;
  };
  async function performPublicOrderTrack(orderId,email){
    const cleanOrder=String(orderId||'').trim();
    const cleanEmail=String(email||'').trim().toLowerCase();
    trackPageOrderInput=cleanOrder;
    trackPageEmailInput=cleanEmail;
    if(!cleanOrder||!cleanEmail){
      trackPageError='Enter both your Order ID and email address to view live delivery updates.';
      renderTrackOrderPage();
      return;
    }
    trackPageLoading=true;
    trackPageError='';
    renderTrackOrderPage();
    try{
      const data=await request('orders/track',{
        method:'POST',
        body:JSON.stringify({order_id:cleanOrder,email:cleanEmail})
      });
      trackPageResult=data;
      trackPageError='';
      const nextUrl=buildTrackPageUrl(data.order?.order_number||cleanOrder,cleanEmail);
      if(location.pathname+location.search!==nextUrl)history.replaceState({},'',nextUrl);
    }catch(err){
      trackPageResult=null;
      trackPageError=err.message||'Could not find a matching order.';
    }finally{
      trackPageLoading=false;
      renderTrackOrderPage();
    }
  }
  const NOTIFY_EVENT_OPTIONS=[
    {key:'out_for_delivery',label:'Out for Delivery'},
    {key:'in_transit',label:'In Transit'},
    {key:'picked_up',label:'Picked Up'},
    {key:'delivered',label:'Delivered'}
  ];
  let notifyUiState={savingScope:'',statusScope:'',statusMsg:'',statusError:false};
  function renderNotifyMePanel({scope,subscription,orderStatus,orderId=0,orderNumber='',email=''}){
    const s=subscription||{enabled:false,notify_email:true,notify_sms:false,has_phone:false,masked_phone:'',phone:'',events:['out_for_delivery']};
    const isCancelled=normalizeOrderStatus(orderStatus)==='cancelled';
    const enabled=Boolean(s.enabled)&&!isCancelled;
    const notifyEmail=s.notify_email!==false;
    const notifySms=Boolean(s.notify_sms);
    const events=Array.isArray(s.events)&&s.events.length?s.events:['out_for_delivery'];
    const saving=notifyUiState.savingScope===scope;
    const hasFeedback=notifyUiState.statusScope===scope&&notifyUiState.statusMsg;
    const maskedHint=s.masked_phone?`Using saved number (${s.masked_phone}) — or enter another`:'Enter 10-digit mobile number';
    const phoneInputVal=scope==='account'&&s.phone?s.phone:'';
    return `<div class="notify-me-card ${enabled?'is-enabled':''}" data-notify-panel="${escapeHTML(scope)}" data-order-id="${Number(orderId||0)}" data-order-number="${escapeHTML(orderNumber)}" data-order-email="${escapeHTML(email)}">
      <div class="notify-me-head">
        <div class="notify-me-copy">
          <div class="notify-me-title-row">
            <strong>Notify Me</strong>
            <span class="notify-me-tag">${enabled?'Alerts active':'Real-time alerts'}</span>
          </div>
          <p>${isCancelled?'Delivery alerts are paused because this order was cancelled.':'Receive automated Email or SMS updates when your parcel hits key milestones like Out for Delivery.'}</p>
        </div>
        <button type="button" role="switch" aria-checked="${enabled?'true':'false'}" class="notify-switch ${enabled?'is-on':''}" data-notify-toggle="${escapeHTML(scope)}" ${isCancelled||saving?'disabled':''}>
          <span class="notify-switch-track" aria-hidden="true"><span class="notify-switch-thumb"></span></span>
          <span class="notify-switch-text">${saving?'Saving…':enabled?'Alerts On':'Alerts Off'}</span>
        </button>
      </div>
      ${isCancelled?'':`<div class="notify-me-controls ${enabled?'':'is-muted'}">
        <div class="notify-me-group">
          <span class="notify-me-label">Notify me for</span>
          <div class="notify-check-grid">
            ${NOTIFY_EVENT_OPTIONS.map(opt=>`<label class="notify-check-chip"><input type="checkbox" data-notify-event="${escapeHTML(opt.key)}" ${events.includes(opt.key)?'checked':''}><span>${escapeHTML(opt.label)}</span></label>`).join('')}
          </div>
        </div>
        <div class="notify-me-group">
          <span class="notify-me-label">Notification channels</span>
          <div class="notify-channels-row">
            <label class="notify-check-chip"><input type="checkbox" data-notify-channel="email" ${notifyEmail?'checked':''}><span>Email${email?` (${escapeHTML(email)})`:''}</span></label>
            <label class="notify-check-chip"><input type="checkbox" data-notify-channel="sms" ${notifySms?'checked':''}><span>SMS${s.masked_phone&&!phoneInputVal?` (${escapeHTML(s.masked_phone)})`:''}</span></label>
          </div>
          <div class="notify-sms-phone-row ${notifySms?'':'hidden'}" data-notify-sms-wrap>
            <input type="tel" inputmode="numeric" maxlength="13" autocomplete="tel-national" data-notify-phone value="${escapeHTML(phoneInputVal)}" placeholder="${escapeHTML(maskedHint)}" aria-label="Mobile number for SMS alerts">
            <button type="button" class="secondary-button notify-save-btn" data-notify-save="${escapeHTML(scope)}" ${saving?'disabled':''}>${saving?'Saving…':'Save Preferences'}</button>
          </div>
          ${!notifySms&&enabled?`<div class="notify-inline-save-row"><button type="button" class="secondary-button notify-save-btn" data-notify-save="${escapeHTML(scope)}" ${saving?'disabled':''}>${saving?'Saving…':'Update Preferences'}</button></div>`:''}
        </div>
        ${hasFeedback?`<div class="notify-feedback ${notifyUiState.statusError?'is-error':'is-success'}" role="status">${escapeHTML(notifyUiState.statusMsg)}</div>`:''}
      </div>`}
    </div>`;
  }
  async function saveNotifyMePanel(panel,overrideEnabled){
    if(!panel)return;
    const scope=panel.dataset.notifyPanel||'track';
    const orderId=Number(panel.dataset.orderId||0);
    const orderNumber=panel.dataset.orderNumber||'';
    const email=panel.dataset.orderEmail||'';
    const currentSwitch=panel.querySelector('[data-notify-toggle]');
    const nextEnabled=overrideEnabled!==undefined?Boolean(overrideEnabled):(currentSwitch?.getAttribute('aria-checked')==='true');
    const selectedEvents=Array.from(panel.querySelectorAll('[data-notify-event]:checked')).map(el=>el.dataset.notifyEvent).filter(Boolean);
    const emailBox=panel.querySelector('[data-notify-channel="email"]');
    const smsBox=panel.querySelector('[data-notify-channel="sms"]');
    const phoneEl=panel.querySelector('[data-notify-phone]');
    const notifyEmail=emailBox?emailBox.checked:true;
    const notifySms=smsBox?smsBox.checked:false;
    const phone=(phoneEl?.value||'').trim();

    notifyUiState={savingScope:scope,statusScope:'',statusMsg:'',statusError:false};
    if(scope==='track')renderTrackOrderPage();else renderSelectedCustomerOrderDetail();

    try{
      let data;
      const payload={
        enabled:nextEnabled,
        notify_email:notifyEmail,
        notify_sms:notifySms,
        events:selectedEvents.length?selectedEvents:['out_for_delivery'],
        ...(phone?{phone}:{})
      };
      if(scope==='track'){
        data=await request('orders/track/notify',{
          method:'PUT',
          body:JSON.stringify({order_id:orderNumber,email,...payload})
        });
      }else{
        data=await request(`me/orders/${orderId}/notify`,{
          method:'PUT',
          body:JSON.stringify(payload)
        });
      }
      const sub=data?.notification_subscription;
      if(scope==='track'&&trackPageResult){
        trackPageResult={...trackPageResult,notification_subscription:sub};
      }
      if(scope==='account'&&selectedCustomerOrderDetail&&Number(selectedCustomerOrderDetail.id)===orderId){
        selectedCustomerOrderDetail={...selectedCustomerOrderDetail,notification_subscription:sub};
      }
      const enabledNow=Boolean(sub?.enabled);
      const channels=[sub?.notify_email?'Email':'',sub?.notify_sms?'SMS':''].filter(Boolean).join(' & ');
      const msgText=enabledNow
        ?`Subscribed! We will notify you via ${channels||'Email'} for ${(sub?.events||['out_for_delivery']).map(k=>SHIPMENT_STATUS_LABELS[k]||k).join(', ')}.`
        :'Delivery milestone alerts turned off for this order.';
      notifyUiState={savingScope:'',statusScope:scope,statusMsg:msgText,statusError:false};
      if(scope==='track')renderTrackOrderPage();else renderSelectedCustomerOrderDetail();
      message(enabledNow?'Notify Me alerts enabled.':'Notify Me alerts turned off.');
    }catch(err){
      notifyUiState={savingScope:'',statusScope:scope,statusMsg:err.message||'Could not update notification preferences.',statusError:true};
      if(scope==='track')renderTrackOrderPage();else renderSelectedCustomerOrderDetail();
    }
  }
  function renderTrackOrderPage(){
    const host=one('#trackOrderPage');
    if(!host||!isTrackOrderPage())return;
    const params=new URLSearchParams(location.search);
    if(!trackPageOrderInput&&params.get('order'))trackPageOrderInput=params.get('order').trim();
    if(!trackPageEmailInput){
      trackPageEmailInput=(params.get('email')||window.storeUser?.email||'').trim();
    }

    const r=trackPageResult;
    let resultHTML='';
    if(r&&r.order&&r.tracking){
      const o=r.order;
      const t=r.tracking;
      const items=Array.isArray(r.items)?r.items:[];
      const isCancelled=t.normalized_status==='cancelled'||o.fulfilment_status==='cancelled';
      const activeIdx=resolveTrackStageIndex(t.normalized_status);
      const externalUrl=safeHttpsUrl(t.external_tracking_url||o.tracking_url);
      const dest=[o.destination?.city,o.destination?.state,o.destination?.country].filter(Boolean).join(', ');
      const stepperHTML=isCancelled
        ?`<div class="order-status-tracker is-cancelled" role="status"><span class="order-tracker-cancel-dot" aria-hidden="true">×</span><div><strong>Order Cancelled</strong><small>This order has been cancelled and is no longer scheduled for delivery.</small></div></div>`
        :`<div class="track-stepper" aria-label="Delivery milestones">${TRACK_STAGE_STEPS.map((st,idx)=>`<div class="track-step ${idx<activeIdx?'is-done':''} ${idx===activeIdx?'is-current':''}">
            <span class="track-step-node" aria-hidden="true">${idx<activeIdx?'✓':idx+1}</span>
            <span class="track-step-label">${escapeHTML(st.label)}</span>
          </div>`).join('')}</div>`;
      const events=Array.isArray(t.events)?t.events:[];
      const timelineHTML=events.length
        ?`<ol class="track-timeline">${events.map((ev,idx)=>`<li class="track-event ${idx===0?'is-latest':''}">
            <span class="track-event-dot" aria-hidden="true"></span>
            <div class="track-event-body">
              <div class="track-event-top">
                <strong>${escapeHTML(ev.title)}</strong>
                <time>${escapeHTML(formatTrackTimestamp(ev.timestamp))}</time>
              </div>
              <div class="track-event-meta">${[ev.location,ev.detail].filter(Boolean).map(v=>escapeHTML(v)).join(' · ')}</div>
            </div>
          </li>`).join('')}</ol>`
        :'<p class="track-empty-timeline">Shipment milestones will appear here once dispatched.</p>';

      const itemsHTML=items.length
        ?`<div class="track-items-list">${items.map(it=>`<div class="track-item-row">
            <div><strong>${escapeHTML(it.product_name)}</strong><small>${escapeHTML(it.sku||'')}${it.variant_label?` · ${escapeHTML(it.variant_label)}`:''} · Qty ${Number(it.quantity)}</small></div>
            <span>₹${Number(it.line_total).toLocaleString('en-IN')}</span>
          </div>`).join('')}</div>`
        :'';

      resultHTML=`<div class="track-result-shell">
        <div class="track-status-card">
          <div class="track-status-head">
            <div>
              <div class="track-meta-line">
                <span>Order ${escapeHTML(o.order_number)}</span>
                <span aria-hidden="true">·</span>
                <span>${escapeHTML(t.provider_label)}</span>
                <span aria-hidden="true">·</span>
                <span>${t.live?'Live Carrier API':'Store Fulfilment Sync'}</span>
              </div>
              <h2>${escapeHTML(t.status_label)}</h2>
              <p class="track-carrier-note">${escapeHTML(t.carrier_message)}</p>
            </div>
            <div class="track-head-actions">
              <button type="button" class="secondary-button" id="refreshLiveTrackBtn" ${trackPageLoading?'disabled':''}>${trackPageLoading?'Refreshing…':'Refresh Live Status ↻'}</button>
              ${t.awb?`<button type="button" class="copy-awb-btn" data-copy-awb="${escapeHTML(t.awb)}">Copy AWB: ${escapeHTML(t.awb)}</button>`:''}
              ${externalUrl?`<a class="shipment-track-btn" href="${escapeHTML(externalUrl)}" target="_blank" rel="noopener noreferrer">Courier Portal ↗</a>`:''}
            </div>
          </div>
          ${stepperHTML}
          <div class="track-kpi-strip">
            <div><small>Current Location</small><strong>${escapeHTML(t.current_location||'Fulfilment Hub')}</strong></div>
            <div><small>Estimated Delivery</small><strong>${escapeHTML(t.estimated_delivery||'3–6 business days')}</strong></div>
            <div><small>AWB / Tracking ID</small><strong>${escapeHTML(t.awb||'Pending dispatch')}</strong></div>
            <div><small>Last Synced</small><strong>${escapeHTML(formatTrackTimestamp(t.last_synced_at))}</strong></div>
          </div>
          ${renderNotifyMePanel({scope:'track',subscription:r.notification_subscription,orderStatus:o.fulfilment_status,orderNumber:o.order_number,email:trackPageEmailInput})}
        </div>
        <div class="track-detail-grid">
          <section class="track-card">
            <div class="track-card-head">
              <h3>Carrier Scan Timeline</h3>
              <span>${events.length} update${events.length===1?'':'s'}</span>
            </div>
            ${timelineHTML}
          </section>
          <aside class="track-card">
            <div class="track-card-head">
              <h3>Order Summary</h3>
              <span>₹${Number(o.total).toLocaleString('en-IN')}</span>
            </div>
            ${itemsHTML}
            <div class="track-summary-meta">
              <div><span>Placed On</span><strong>${escapeHTML(formatOrderDate(o.created_at))}</strong></div>
              <div><span>Payment</span><strong>${escapeHTML(PAYMENT_GATEWAY_LABELS[o.payment_gateway]||o.payment_method||'COD')} (${escapeHTML(o.payment_status)})</strong></div>
              ${dest?`<div><span>Destination</span><strong>${escapeHTML(dest)}</strong></div>`:''}
              <div><span>Order Total</span><strong>₹${Number(o.total).toLocaleString('en-IN')}</strong></div>
            </div>
          </aside>
        </div>
      </div>`;
    }

    host.innerHTML=`<div class="track-page-header">
        <div>
          <div class="category-breadcrumb"><a href="/">Home</a><span>›</span><strong>Track Order</strong></div>
          <h1>Track Your Shipment</h1>
          <p>Enter your Order ID and the email address used at checkout to fetch real-time delivery updates from our courier partners.</p>
        </div>
        <a class="text-link" href="/account/orders">Signed-in order history <span>↗</span></a>
      </div>
      <section class="track-lookup-card">
        <form id="trackPageForm" class="track-form">
          <label>
            <span>Order ID</span>
            <input id="trackOrderIdInput" name="order_id" required maxlength="64" value="${escapeHTML(trackPageOrderInput)}" placeholder="e.g. 24KM-ABC123 or #104">
          </label>
          <label>
            <span>Email Address</span>
            <input id="trackEmailInput" name="email" type="email" required maxlength="190" value="${escapeHTML(trackPageEmailInput)}" placeholder="you@example.com">
          </label>
          <button type="submit" class="primary-button track-submit-btn" ${trackPageLoading?'disabled':''}>${trackPageLoading?'Checking Courier API…':'Track Order →'}</button>
        </form>
        ${trackPageError?`<div class="checkout-status-banner is-error" role="alert">${escapeHTML(trackPageError)}</div>`:''}
      </section>
      ${resultHTML}`;
  }
  let customerOrders=[],customerOrdersPage=1,selectedCustomerOrderDetail=null,pendingCancelOrderId=null;
  const expandedMilestoneOrders=new Set();
  const resolveOrderShipmentMilestones=order=>{
    const o=order||{};
    const fulfilment=normalizeOrderStatus(o.fulfilment_status);
    const shipment=String(o.shipment_status||'').toLowerCase().trim();
    const courierLabel=DELIVERY_PARTNER_LABELS[o.delivery_partner]||o.delivery_partner||'Store Dispatch';
    const awb=String(o.tracking_number||'').trim();
    const ts=o.milestone_timestamps||{};
    const isCancelled=fulfilment==='cancelled';

    if(isCancelled){
      const steps=[
        {
          key:'placed',
          label:'Order Placed',
          state:'done',
          timestamp:ts.placed||o.created_at||'',
          description:`Order ${o.order_number||''} was recorded.`
        },
        {
          key:'cancelled',
          label:'Order Cancelled',
          state:'cancelled',
          timestamp:ts.cancelled||o.updated_at||'',
          description:'Order cancelled and any reserved items were released.'
        }
      ];
      return {
        isCancelled:true,
        isDelivered:false,
        activeIndex:1,
        progressPct:100,
        currentStepLabel:'Cancelled',
        currentDescription:'This order was cancelled and is no longer scheduled for delivery.',
        courierLabel,
        awb,
        steps
      };
    }

    let activeIndex=0;
    if(fulfilment==='delivered'||shipment==='delivered')activeIndex=5;
    else if(shipment==='out_for_delivery')activeIndex=4;
    else if(fulfilment==='shipped'||shipment==='in_transit')activeIndex=3;
    else if(shipment==='picked_up')activeIndex=2;
    else if(fulfilment==='confirmed'||fulfilment==='processing'||shipment==='label_created')activeIndex=1;

    const defs=[
      {
        key:'placed',
        label:'Order Placed',
        timestamp:ts.placed||o.created_at||'',
        description:o.payment_status==='paid'
          ?`Order ${o.order_number||''} placed & payment confirmed.`
          :`Order ${o.order_number||''} received and awaiting confirmation.`
      },
      {
        key:'processing',
        label:shipment==='label_created'?'Label Created':'Confirmed & Packed',
        timestamp:ts.label_created||ts.processing||ts.confirmed||(activeIndex===1?o.updated_at||'':''),
        description:shipment==='label_created'
          ?`Shipping label generated for handover to ${courierLabel}.`
          :fulfilment==='processing'
            ?'Artisans carefully packing and inspecting your items.'
            :'Order confirmed and queued for dispatch.'
      },
      {
        key:'picked_up',
        label:'Picked Up',
        timestamp:ts.picked_up||(activeIndex===2?o.updated_at||'':''),
        description:awb
          ?`Collected by ${courierLabel} under AWB ${awb}.`
          :`Parcel handed over to ${courierLabel}.`
      },
      {
        key:'in_transit',
        label:'In Transit',
        timestamp:ts.in_transit||ts.shipped||(activeIndex===3?o.updated_at||'':''),
        description:awb
          ?`In transit with ${courierLabel} · Tracking ID ${awb}.`
          :`Moving across ${courierLabel} transit hubs.`
      },
      {
        key:'out_for_delivery',
        label:'Out for Delivery',
        timestamp:ts.out_for_delivery||(activeIndex===4?o.updated_at||'':''),
        description:`${courierLabel} delivery executive is on the way to your address.`
      },
      {
        key:'delivered',
        label:'Delivered',
        timestamp:ts.delivered||(activeIndex===5?o.updated_at||'':''),
        description:`Delivered safely via ${courierLabel}.`
      }
    ];

    const isDelivered=activeIndex===5;
    const steps=defs.map((def,idx)=>{
      let state='upcoming';
      if(isDelivered||idx<activeIndex)state='done';
      else if(idx===activeIndex)state='current';
      return {...def,index:idx,state};
    });
    const currentStep=steps[activeIndex]||steps[0];
    const progressPct=Math.round((activeIndex/(defs.length-1))*100);
    return {
      isCancelled:false,
      isDelivered,
      activeIndex,
      progressPct,
      currentStepLabel:currentStep.label,
      currentDescription:currentStep.description,
      courierLabel,
      awb,
      steps
    };
  };
  const renderShipmentMilestoneTracker=(order,options={})=>{
    const variant=options.variant==='detailed'?'detailed':'history';
    const expanded=variant==='detailed'||Boolean(options.expanded);
    const data=resolveOrderShipmentMilestones(order);
    const oid=Number(order?.id||0);
    if(data.isCancelled){
      const cancelTs=data.steps[1]?.timestamp?formatTrackTimestamp(data.steps[1].timestamp):'';
      return `<div class="shipment-milestone-tracker is-cancelled is-${variant}" data-milestone-widget data-order-id="${oid}" role="region" aria-label="Shipment milestones">
        <div class="smt-cancelled-row">
          <span class="order-tracker-cancel-dot" aria-hidden="true">×</span>
          <div>
            <strong>Order Cancelled${cancelTs?` · ${escapeHTML(cancelTs)}`:''}</strong>
            <small>${escapeHTML(data.currentDescription)}</small>
          </div>
        </div>
      </div>`;
    }
    const stepSummaryText=data.isDelivered
      ?'All 6 milestones completed · Delivered'
      :`Step ${data.activeIndex+1} of ${data.steps.length} · ${data.currentStepLabel}`;
    const stepperHTML=`<ol class="smt-stepper" aria-label="Step-by-step shipment milestones" style="--smt-progress:${data.progressPct}%">
      ${data.steps.map((st,idx)=>{
        const tsText=st.timestamp?formatOrderDate(st.timestamp):'';
        const isCurrent=st.state==='current';
        return `<li class="smt-step is-${st.state}" ${isCurrent?'aria-current="step"':''}>
          <span class="smt-node" aria-hidden="true">${st.state==='done'?'✓':idx+1}</span>
          <span class="smt-step-label">${escapeHTML(st.label)}</span>
          ${tsText?`<time class="smt-step-time">${escapeHTML(tsText)}</time>`:'<span class="smt-step-time is-pending">—</span>'}
        </li>`;
      }).join('')}
    </ol>`;
    const detailsListHTML=expanded
      ?`<ol class="smt-detail-list" aria-label="Detailed shipment milestone history">
          ${data.steps.map(st=>{
            const tsFormatted=st.timestamp?formatTrackTimestamp(st.timestamp):'';
            const badge=st.state==='done'?'Completed':st.state==='current'?'In Progress':'Upcoming';
            return `<li class="smt-detail-item is-${st.state}">
              <span class="smt-detail-marker" aria-hidden="true">${st.state==='done'?'✓':st.state==='current'?'●':'○'}</span>
              <div class="smt-detail-copy">
                <div class="smt-detail-top">
                  <strong>${escapeHTML(st.label)}</strong>
                  <span class="smt-detail-state">${badge}${tsFormatted?` · ${escapeHTML(tsFormatted)}`:''}</span>
                </div>
                <p>${escapeHTML(st.description)}</p>
              </div>
            </li>`;
          }).join('')}
        </ol>`
      :'';
    return `<div class="shipment-milestone-tracker is-${variant} ${data.isDelivered?'is-complete':''}" data-milestone-widget data-order-id="${oid}" role="region" aria-label="Shipment milestones for order ${escapeHTML(order?.order_number||'')}">
      <div class="smt-head">
        <div class="smt-head-copy">
          <span class="smt-progress-label">${escapeHTML(stepSummaryText)}</span>
          <small class="smt-current-desc">${escapeHTML(data.currentDescription)}</small>
        </div>
        ${variant==='history'&&oid>0
          ?`<button type="button" class="smt-toggle-btn" data-toggle-milestones="${oid}" aria-expanded="${expanded?'true':'false'}">${expanded?'Hide steps ▴':'Step details ▾'}</button>`
          :''}
      </div>
      ${stepperHTML}
      ${detailsListHTML}
    </div>`;
  };
  window.ShipmentMilestoneTracker={resolve:resolveOrderShipmentMilestones,render:renderShipmentMilestoneTracker};
  const renderOrderStatusTracker=(status,orderObj=null)=>{
    if(orderObj)return renderShipmentMilestoneTracker(orderObj,{variant:'detailed',expanded:true});
    return renderShipmentMilestoneTracker({fulfilment_status:status},{variant:'detailed',expanded:true});
  };
  let orderFilterStatus='all',orderFilterDateRange='all',orderFilterFrom='',orderFilterTo='';
  const ORDER_DATE_RANGE_LABELS={all:'All time',last_30_days:'Last 30 days',last_3_months:'Last 3 months',last_6_months:'Last 6 months',this_year:`This year (${new Date().getFullYear()})`,custom:'Custom range'};
  const parseOrderTimestamp=ts=>{
    if(!ts)return null;
    const raw=String(ts).trim();
    const d=new Date(raw.includes('T')?raw:raw.replace(' ','T')+'Z');
    return Number.isNaN(d.getTime())?null:d;
  };
  const getFilteredCustomerOrders=()=>{
    const now=new Date();
    let cutoffStart=null;
    let cutoffEnd=null;
    if(orderFilterDateRange==='last_30_days'){
      cutoffStart=new Date(now.getTime()-30*86_400_000);
    }else if(orderFilterDateRange==='last_3_months'){
      cutoffStart=new Date(now.getFullYear(),now.getMonth()-3,now.getDate());
    }else if(orderFilterDateRange==='last_6_months'){
      cutoffStart=new Date(now.getFullYear(),now.getMonth()-6,now.getDate());
    }else if(orderFilterDateRange==='this_year'){
      cutoffStart=new Date(now.getFullYear(),0,1,0,0,0,0);
    }else if(orderFilterDateRange==='custom'){
      let fromStr=orderFilterFrom;
      let toStr=orderFilterTo;
      if(fromStr&&toStr&&fromStr>toStr){const tmp=fromStr;fromStr=toStr;toStr=tmp;}
      if(fromStr){
        const d=new Date(`${fromStr}T00:00:00`);
        if(!Number.isNaN(d.getTime()))cutoffStart=d;
      }
      if(toStr){
        const d=new Date(`${toStr}T23:59:59.999`);
        if(!Number.isNaN(d.getTime()))cutoffEnd=d;
      }
    }
    return customerOrders.filter(o=>{
      if(orderFilterStatus!=='all'&&normalizeOrderStatus(o.fulfilment_status)!==orderFilterStatus)return false;
      if(cutoffStart||cutoffEnd){
        const dt=parseOrderTimestamp(o.created_at);
        if(!dt)return false;
        if(cutoffStart&&dt<cutoffStart)return false;
        if(cutoffEnd&&dt>cutoffEnd)return false;
      }
      return true;
    });
  };
  function syncOrderFilterControls(){
    const statusEl=one('#orderStatusFilter');
    const rangeEl=one('#orderDateRangeFilter');
    const fromEl=one('#orderDateFrom');
    const toEl=one('#orderDateTo');
    const customWrap=one('#orderCustomDateFields');
    const resetBtn=one('#resetOrderFiltersBtn');
    if(statusEl)statusEl.value=orderFilterStatus;
    if(rangeEl)rangeEl.value=orderFilterDateRange;
    if(fromEl)fromEl.value=orderFilterFrom;
    if(toEl)toEl.value=orderFilterTo;
    if(customWrap)customWrap.classList.toggle('hidden',orderFilterDateRange!=='custom');
    const hasFilter=orderFilterStatus!=='all'||orderFilterDateRange!=='all';
    if(resetBtn)resetBtn.classList.toggle('hidden',!hasFilter);
  }
  function resetOrderFilters(){
    orderFilterStatus='all';
    orderFilterDateRange='all';
    orderFilterFrom='';
    orderFilterTo='';
    customerOrdersPage=1;
    syncOrderFilterControls();
    renderCustomerOrders();
  }
  const orderReviewDraftRatings=new Map();
  const orderReviewDraftComments=new Map();
  const STAR_RATING_LABELS={1:'1 / 5 · Poor',2:'2 / 5 · Fair',3:'3 / 5 · Good',4:'4 / 5 · Very Good',5:'5 / 5 · Excellent'};
  const renderReviewStarsHTML=rating=>{
    const val=Math.max(0,Math.min(5,Number(rating)||0));
    return `<span class="order-review-stars" aria-label="${val} out of 5 stars">${[1,2,3,4,5].map(n=>`<span class="${n<=val?'is-filled':'is-empty'}" aria-hidden="true">${n<=val?'★':'☆'}</span>`).join('')}</span>`;
  };
  const renderOrderItemReviewSlot=(order,item)=>{
    if(!item||!item.product_id)return '';
    const status=normalizeOrderStatus(order.fulfilment_status);
    if(status!=='delivered'){
      if(status==='cancelled')return '';
      return `<div class="order-item-review-slot order-review-locked-note">Product rating &amp; review opens once this order is marked <strong>Delivered</strong>.</div>`;
    }
    if(item.review){
      const rev=item.review;
      const revDate=formatOrderDate(rev.created_at);
      return `<div class="order-item-review-slot order-item-review-done">
        <div class="order-review-done-head">
          <div class="order-review-done-rating">
            ${renderReviewStarsHTML(rev.rating)}
            <strong>${Number(rev.rating)} / 5</strong>
            ${rev.verified_purchase?'<span class="order-review-verified-pill">✓ Verified Purchase</span>':''}
          </div>
          ${revDate?`<small>${escapeHTML(revDate)}</small>`:''}
        </div>
        ${rev.title?`<h5 class="order-review-done-title">${escapeHTML(rev.title)}</h5>`:''}
        <p class="order-review-done-comment">${escapeHTML(rev.comment)}</p>
      </div>`;
    }
    const draftKey=`${Number(order.id)}:${Number(item.product_id)}`;
    const selectedRating=Number(orderReviewDraftRatings.get(draftKey)||0);
    const draft=orderReviewDraftComments.get(draftKey)||{title:'',comment:''};
    const commentLen=String(draft.comment||'').trim().length;
    return `<div class="order-item-review-slot">
      <form class="order-item-review-form" data-order-review-form data-order-id="${Number(order.id)}" data-product-id="${Number(item.product_id)}" data-draft-key="${escapeHTML(draftKey)}" novalidate>
        <div class="order-review-form-head">
          <strong>Rate &amp; review this item</strong>
          <span class="order-review-verified-pill">Verified Purchase</span>
        </div>
        <div class="order-star-field">
          <div class="order-star-picker" role="radiogroup" aria-label="Star rating for ${escapeHTML(item.product_name)}" data-star-picker>
            ${[1,2,3,4,5].map(n=>`<button type="button" class="order-star-btn${selectedRating>=n?' is-selected':''}" data-order-review-star="${n}" data-draft-key="${escapeHTML(draftKey)}" role="radio" aria-checked="${selectedRating===n?'true':'false'}" aria-label="${n} star${n>1?'s':''}">★</button>`).join('')}
          </div>
          <span class="order-star-caption" data-star-caption>${selectedRating?escapeHTML(STAR_RATING_LABELS[selectedRating]||`${selectedRating} / 5`):'Select a rating (1–5 stars)'}</span>
          <input type="hidden" name="rating" value="${selectedRating||''}">
        </div>
        <input class="order-review-title-input" type="text" name="title" maxlength="120" placeholder="Headline (optional, e.g. Solid finish &amp; fast delivery)" value="${escapeHTML(draft.title||'')}" data-review-draft-key="${escapeHTML(draftKey)}">
        <textarea class="order-review-textarea" name="comment" rows="3" minlength="5" maxlength="1000" required placeholder="Share your thoughts on quality, finish, sizing, or packaging..." data-review-draft-key="${escapeHTML(draftKey)}">${escapeHTML(draft.comment||'')}</textarea>
        <div class="order-review-form-footer">
          <small class="order-review-charcount" data-review-charcount>${commentLen} / 1000 characters (min 5)</small>
          <button type="submit" class="order-review-submit-btn">Submit Review →</button>
        </div>
        <p class="order-review-feedback hidden" data-review-feedback aria-live="polite"></p>
      </form>
    </div>`;
  };
  function renderSelectedCustomerOrderDetail(){
    const box=one('#customerOrderDetail');if(!box)return;
    const order=selectedCustomerOrderDetail;
    if(!order){box.innerHTML='';return;}
    const isProcessing=normalizeOrderStatus(order.fulfilment_status)==='processing';
    const courierLabel=DELIVERY_PARTNER_LABELS[order.delivery_partner]||order.delivery_partner||'Store Dispatch';
    const gatewayLabel=PAYMENT_GATEWAY_LABELS[order.payment_gateway]||PAYMENT_GATEWAY_LABELS[order.payment_method]||order.payment_method||'Cash on Delivery';
    const shipLabel=SHIPMENT_STATUS_LABELS[order.shipment_status]||(order.fulfilment_status==='delivered'?'Delivered':order.fulfilment_status==='shipped'?'In transit':'Preparing dispatch');
    const awb=String(order.tracking_number||'').trim();
    const trackHref=safeHttpsUrl(order.tracking_url);
    const liveTrackPageUrl=buildTrackPageUrl(order.order_number,window.storeUser?.email||'');
    const payTx=String(order.payment?.gateway_payment_id||'').trim();
    const canPayOnline=order.payment_gateway==='razorpay'&&order.payment_status!=='paid'&&order.fulfilment_status!=='cancelled';
    const trackingCard=`<div class="shipment-tracking-card">
      <div class="shipment-tracking-head">
        <h4>Shipment &amp; Payment Tracking</h4>
        <span class="order-courier-pill">${escapeHTML(courierLabel)} · ${escapeHTML(shipLabel)}</span>
      </div>
      <div class="shipment-tracking-meta">
        <div><small>Payment Gateway</small><strong>${escapeHTML(gatewayLabel)} (${escapeHTML(order.payment_status)})${payTx?` · ${escapeHTML(payTx)}`:''}</strong></div>
        <div><small>Delivery Partner</small><strong>${escapeHTML(courierLabel)}</strong></div>
        <div><small>Tracking / AWB</small><strong>${awb?escapeHTML(awb):'Assigned once dispatched'}</strong></div>
      </div>
      <div class="shipment-track-actions">${canPayOnline?`<button type="button" class="order-pay-now-btn" data-pay-order="${order.id}">Pay Now via Razorpay →</button>`:''}<a class="shipment-track-btn" href="${escapeHTML(liveTrackPageUrl)}">Live Tracking Timeline →</a>${awb?`<button type="button" class="copy-awb-btn" data-copy-awb="${escapeHTML(awb)}">Copy tracking number</button>`:''}${trackHref?`<a class="copy-awb-btn" href="${escapeHTML(trackHref)}" target="_blank" rel="noopener noreferrer">Courier Portal ↗</a>`:''}</div>
      ${renderNotifyMePanel({scope:'account',subscription:order.notification_subscription,orderStatus:order.fulfilment_status,orderId:order.id,orderNumber:order.order_number,email:window.storeUser?.email||''})}
    </div>`;
    box.innerHTML=`<section class="customer-order-detail"><div class="customer-order-detail-heading"><div><span class="section-kicker">ORDER ${escapeHTML(order.order_number)}</span><h3>Items &amp; shipment milestones</h3></div><div class="customer-order-detail-status">${orderStatusBadgeHTML(order.fulfilment_status)}<span class="order-payment-note">${escapeHTML(order.payment_status)}</span>${isProcessing?`<button class="cancel-order-btn" data-cancel-order="${order.id}" type="button">Cancel Order</button>`:''}</div></div>${renderShipmentMilestoneTracker(order,{variant:'detailed',expanded:true})}${trackingCard}<div class="customer-order-items">${order.items.map(i=>{const image=i.image?`<img src="${escapeHTML(i.image)}" alt="${escapeHTML(i.product_name)}" loading="lazy">`:'<span class="customer-order-image-placeholder" aria-hidden="true">✦</span>';const target=i.product_id?`href="/product/${encodeURIComponent(i.product_id)}"`:'aria-disabled="true"';return `<article class="customer-order-item"><a class="customer-order-product-image" ${target}>${image}</a><div class="customer-order-product-copy"><a class="customer-order-product-name" ${target}>${escapeHTML(i.product_name)}</a><span>${escapeHTML(i.sku)}${i.variant_label?` · ${escapeHTML(i.variant_label)}`:''}</span><small>Quantity: ${Number(i.quantity)}</small></div><strong>₹${Number(i.line_total).toLocaleString('en-IN')}</strong>${renderOrderItemReviewSlot(order,i)}</article>`}).join('')}</div><div class="customer-order-detail-footer"><p>Delivering to ${escapeHTML(order.address?.line1||'')}, ${escapeHTML(order.address?.city||'')}, ${escapeHTML(order.address?.state||'')} ${escapeHTML(order.address?.postal_code||'')}</p><strong>Order total: ₹${Number(order.total).toLocaleString('en-IN')}</strong></div></section>`;
  }
  const accountDashboardState={
    loading:false,
    error:'',
    orders:[],
    addresses:[],
    activityTab:'all',
    selectedPendingOrderId:0,
    pendingItemsOrderId:0,
    pendingDetailOrder:null,
    pendingDetailLoading:false,
    addressFormOpen:false,
    addressBusyId:0,
    addressFeedback:'',
    addressError:''
  };
  function resetAccountDashboardState(){
    accountDashboardState.loading=false;
    accountDashboardState.error='';
    accountDashboardState.orders=[];
    accountDashboardState.addresses=[];
    accountDashboardState.activityTab='all';
    accountDashboardState.selectedPendingOrderId=0;
    accountDashboardState.pendingItemsOrderId=0;
    accountDashboardState.pendingDetailOrder=null;
    accountDashboardState.pendingDetailLoading=false;
    accountDashboardState.addressFormOpen=false;
    accountDashboardState.addressBusyId=0;
    accountDashboardState.addressFeedback='';
    accountDashboardState.addressError='';
  }
  const isOrderPendingOrActive=order=>{
    if(!order)return false;
    const status=normalizeOrderStatus(order.fulfilment_status);
    if(status==='cancelled')return false;
    if(status!=='delivered')return true;
    return order.payment_gateway==='razorpay'&&order.payment_status!=='paid';
  };
  const buildAccountActivityFeed=(orders,addresses)=>{
    const events=[];
    (orders||[]).forEach(o=>{
      const status=normalizeOrderStatus(o.fulfilment_status);
      const tsMap=o.milestone_timestamps||{};
      const sortDt=parseOrderTimestamp(o.updated_at||o.created_at);
      const sortMs=sortDt?sortDt.getTime():Number(o.id||0);
      const createdLabel=formatTrackTimestamp(o.created_at)||formatOrderDate(o.created_at);
      const courierLabel=DELIVERY_PARTNER_LABELS[o.delivery_partner]||o.delivery_partner||'Store Dispatch';
      const isPending=isOrderPendingOrActive(o);
      const gwLabel=PAYMENT_GATEWAY_LABELS[o.payment_gateway]||PAYMENT_GATEWAY_LABELS[o.payment_method]||o.payment_method||'COD';
      let title=`Order ${o.order_number} placed`;
      if(status==='delivered')title=`Order ${o.order_number} delivered`;
      else if(status==='cancelled')title=`Order ${o.order_number} cancelled`;
      else if(status==='shipped')title=`Order ${o.order_number} in transit`;
      else if(status==='processing')title=`Order ${o.order_number} is being prepared`;
      else if(status==='confirmed')title=`Order ${o.order_number} confirmed`;
      const shipDesc=SHIPMENT_STATUS_LABELS[o.shipment_status]||'';
      const detailParts=[
        `${gwLabel} (${o.payment_status||'pending'})`,
        shipDesc||courierLabel
      ];
      if(o.tracking_number)detailParts.push(`AWB ${o.tracking_number}`);
      const latestEventTs=tsMap[status]||tsMap.shipped||tsMap.confirmed||o.updated_at||o.created_at;
      events.push({
        id:`order-${o.id}`,
        kind:isPending?'pending':'order',
        sortMs,
        title,
        detail:detailParts.filter(Boolean).join(' · '),
        timeLabel:formatTrackTimestamp(latestEventTs)||createdLabel,
        badgeHTML:orderStatusBadgeHTML(o.fulfilment_status),
        amountText:`₹${Number(o.total||0).toLocaleString('en-IN')}`,
        href:buildTrackPageUrl(o.order_number,window.storeUser?.email||''),
        actionLabel:'Track ↗',
        orderId:Number(o.id)
      });
    });
    (addresses||[]).forEach((a,idx)=>{
      events.push({
        id:`address-${a.id}`,
        kind:'address',
        sortMs:1000-idx,
        title:`Saved address · ${a.recipient||'Recipient'}`,
        detail:`${a.line1||''}${a.line2?`, ${a.line2}`:''}, ${a.city||''}, ${a.state||''} ${a.postal_code||''}`,
        timeLabel:a.is_default?'Default destination':'Saved destination',
        badgeHTML:a.is_default?'<span class="account-pill is-default">Default</span>':'<span class="account-pill">Address</span>',
        amountText:'',
        addressId:Number(a.id),
        actionLabel:'Deliver here'
      });
    });
    return events.sort((a,b)=>b.sortMs-a.sortMs);
  };
  function renderAccountDashboardOverview(){
    const host=one('#accountOverviewHost');
    if(!host)return;
    const {loading,error,orders,addresses,activityTab,selectedPendingOrderId,pendingItemsOrderId,pendingDetailOrder,pendingDetailLoading}=accountDashboardState;
    const toggleBtn=one('#myAddressesButton');
    if(toggleBtn){
      toggleBtn.textContent=accountDashboardState.addressFormOpen?'Close address form':'+ Add new address';
    }
    if(loading&&!orders.length&&!addresses.length){
      host.innerHTML=`<div class="account-overview-loading" role="status">
        <div class="account-kpi-grid is-loading">
          <div class="account-kpi-cell"><span>Total orders</span><strong>—</strong><small>Loading summary</small></div>
          <div class="account-kpi-cell"><span>Pending orders</span><strong>—</strong><small>Checking pipeline</small></div>
          <div class="account-kpi-cell"><span>Total spend</span><strong>—</strong><small>Calculating</small></div>
          <div class="account-kpi-cell"><span>Saved addresses</span><strong>—</strong><small>Loading destinations</small></div>
        </div>
      </div>`;
      return;
    }
    if(error){
      host.innerHTML=`<div class="account-overview-error" role="alert">
        <div>
          <strong>Unable to load account summary</strong>
          <p>${escapeHTML(error)}</p>
        </div>
        <button type="button" class="secondary-button" id="retryAccountDashboardBtn">Try again</button>
      </div>`;
      return;
    }

    const pendingOrders=orders.filter(isOrderPendingOrActive);
    const deliveredOrders=orders.filter(o=>normalizeOrderStatus(o.fulfilment_status)==='delivered');
    const nonCancelledOrders=orders.filter(o=>normalizeOrderStatus(o.fulfilment_status)!=='cancelled');
    const totalSpend=nonCancelledOrders.reduce((sum,o)=>sum+Number(o.total||0),0);
    const unpaidOnlineCount=pendingOrders.filter(o=>o.payment_gateway==='razorpay'&&o.payment_status!=='paid').length;
    const defaultAddress=addresses.find(a=>Number(a.is_default)===1)||addresses[0]||null;

    if(pendingOrders.length){
      const hasSelected=pendingOrders.some(o=>Number(o.id)===Number(selectedPendingOrderId));
      if(!hasSelected)accountDashboardState.selectedPendingOrderId=Number(pendingOrders[0].id);
    }else{
      accountDashboardState.selectedPendingOrderId=0;
    }
    const activePending=pendingOrders.find(o=>Number(o.id)===Number(accountDashboardState.selectedPendingOrderId))||null;

    const kpiHTML=`<div class="account-kpi-header">
      <div>
        <span class="section-kicker">ACCOUNT DASHBOARD</span>
        <h2>Activity &amp; order summary</h2>
      </div>
      <span class="account-kpi-caption">Live overview across your orders and saved delivery book</span>
    </div>
    <div class="account-kpi-grid" role="region" aria-label="Account summary metrics">
      <button type="button" class="account-kpi-cell" data-kpi-jump="orders">
        <span>Total orders</span>
        <strong>${orders.length}</strong>
        <small>${deliveredOrders.length} delivered · ${nonCancelledOrders.length} active or completed</small>
      </button>
      <button type="button" class="account-kpi-cell ${pendingOrders.length?'is-highlighted':''}" data-kpi-jump="pending">
        <span>Pending &amp; active</span>
        <strong>${pendingOrders.length}</strong>
        <small>${unpaidOnlineCount?`${unpaidOnlineCount} awaiting payment`:pendingOrders.length?'In active fulfilment':'All orders fulfilled'}</small>
      </button>
      <button type="button" class="account-kpi-cell" data-kpi-jump="history">
        <span>Total spend</span>
        <strong>₹${totalSpend.toLocaleString('en-IN')}</strong>
        <small>${nonCancelledOrders.length?`Across ${nonCancelledOrders.length} order${nonCancelledOrders.length===1?'':'s'}`:'No completed spend yet'}</small>
      </button>
      <button type="button" class="account-kpi-cell" data-kpi-jump="addresses">
        <span>Saved addresses</span>
        <strong>${addresses.length}</strong>
        <small>${defaultAddress?`Default: ${escapeHTML(defaultAddress.city||'Saved')}`:'Add a delivery address'}</small>
      </button>
    </div>`;

    let pendingSpotlightHTML='';
    if(activePending){
      const statusSlug=normalizeOrderStatus(activePending.fulfilment_status);
      const isProcessing=statusSlug==='processing';
      const courierLabel=DELIVERY_PARTNER_LABELS[activePending.delivery_partner]||activePending.delivery_partner||'Store Dispatch';
      const gatewayLabel=PAYMENT_GATEWAY_LABELS[activePending.payment_gateway]||PAYMENT_GATEWAY_LABELS[activePending.payment_method]||activePending.payment_method||'Cash on Delivery';
      const awb=String(activePending.tracking_number||'').trim();
      const canPayOnline=activePending.payment_gateway==='razorpay'&&activePending.payment_status!=='paid'&&statusSlug!=='cancelled';
      const liveTrackUrl=buildTrackPageUrl(activePending.order_number,window.storeUser?.email||'');
      const isMilestoneExpanded=expandedMilestoneOrders.has(Number(activePending.id));
      const isItemsShown=Number(pendingItemsOrderId)===Number(activePending.id);
      const selectorTabs=pendingOrders.length>1
        ?`<div class="account-pending-tabs" role="tablist" aria-label="Select pending order">
            ${pendingOrders.map(po=>`<button type="button" role="tab" aria-selected="${Number(po.id)===Number(activePending.id)?'true':'false'}" class="account-pending-tab ${Number(po.id)===Number(activePending.id)?'is-active':''}" data-select-pending-order="${po.id}">
              <span>${escapeHTML(po.order_number)}</span>
              <small>${escapeHTML(ORDER_STATUS_LABELS[normalizeOrderStatus(po.fulfilment_status)]||'Pending')} · ₹${Number(po.total||0).toLocaleString('en-IN')}</small>
            </button>`).join('')}
          </div>`
        :'';
      let itemsDrawerHTML='';
      if(isItemsShown){
        if(pendingDetailLoading){
          itemsDrawerHTML='<div class="account-pending-items-drawer">Loading items and delivery summary…</div>';
        }else if(pendingDetailOrder&&Number(pendingDetailOrder.id)===Number(activePending.id)){
          const items=Array.isArray(pendingDetailOrder.items)?pendingDetailOrder.items:[];
          itemsDrawerHTML=`<div class="account-pending-items-drawer">
            <div class="account-pending-items-list">
              ${items.map(it=>`<div class="account-pending-item-row">
                <div>
                  <strong>${escapeHTML(it.product_name||'Item')}</strong>
                  <small>Qty ${Number(it.quantity||1)}${it.variant_label?` · ${escapeHTML(it.variant_label)}`:''}</small>
                </div>
                <span>₹${Number(it.line_total||0).toLocaleString('en-IN')}</span>
              </div>`).join('')||'<p>No item breakdown found.</p>'}
            </div>
            ${pendingDetailOrder.address?`<div class="account-pending-ship-dest"><small>Delivering to</small><span>${escapeHTML(pendingDetailOrder.address.recipient||'')}, ${escapeHTML(pendingDetailOrder.address.line1||'')}, ${escapeHTML(pendingDetailOrder.address.city||'')} ${escapeHTML(pendingDetailOrder.address.postal_code||'')}</span></div>`:''}
          </div>`;
        }
      }
      pendingSpotlightHTML=`<div class="account-section-block" id="accountPendingOrders">
        <div class="account-block-head">
          <div>
            <h3>Pending &amp; active orders</h3>
            <p>${pendingOrders.length===1?'1 order currently in progress or awaiting action.':`${pendingOrders.length} orders currently in progress — select one to inspect milestones.`}</p>
          </div>
          <a class="text-link" href="/account/orders">Manage in full history →</a>
        </div>
        ${selectorTabs}
        <div class="account-pending-card">
          <div class="account-pending-top">
            <div class="account-pending-id">
              <div class="account-pending-title">
                <strong>${escapeHTML(activePending.order_number)}</strong>
                ${orderStatusBadgeHTML(activePending.fulfilment_status)}
                ${canPayOnline?'<span class="account-action-tag">Payment due</span>':''}
              </div>
              <small>Placed ${escapeHTML(formatOrderDate(activePending.created_at)||'recently')} · ${escapeHTML(gatewayLabel)} (${escapeHTML(activePending.payment_status||'pending')}) · ${escapeHTML(courierLabel)}${awb?` · AWB ${escapeHTML(awb)}`:''}</small>
            </div>
            <div class="account-pending-total">
              <span>Order total</span>
              <strong>₹${Number(activePending.total||0).toLocaleString('en-IN')}</strong>
            </div>
          </div>
          ${renderShipmentMilestoneTracker(activePending,{variant:'history',expanded:isMilestoneExpanded})}
          <div class="account-pending-actions">
            ${canPayOnline?`<button type="button" class="order-pay-now-btn" data-pay-order="${activePending.id}">Pay Now via Razorpay →</button>`:''}
            <a class="shipment-track-btn" href="${escapeHTML(liveTrackUrl)}">Live Tracking Timeline →</a>
            <button type="button" class="copy-awb-btn" data-toggle-pending-items="${activePending.id}">${isItemsShown?'Hide order items':'View order items'}</button>
            ${awb?`<button type="button" class="copy-awb-btn" data-copy-awb="${escapeHTML(awb)}">Copy AWB</button>`:''}
            ${isProcessing?`<button type="button" class="cancel-order-btn" data-cancel-order="${activePending.id}">Cancel Order</button>`:''}
          </div>
          ${itemsDrawerHTML}
        </div>
      </div>`;
    }else{
      const latestCompleted=orders[0]||null;
      pendingSpotlightHTML=`<div class="account-section-block" id="accountPendingOrders">
        <div class="account-block-head">
          <div>
            <h3>Pending &amp; active orders</h3>
            <p>Track shipments awaiting dispatch, transit updates, or payment confirmation.</p>
          </div>
          <a class="text-link" href="/account/orders">Order history →</a>
        </div>
        <div class="account-empty-panel">
          <div>
            <strong>No pending orders right now</strong>
            <p>${latestCompleted?`Your latest order ${escapeHTML(latestCompleted.order_number)} is currently marked ${escapeHTML(ORDER_STATUS_LABELS[normalizeOrderStatus(latestCompleted.fulfilment_status)]||latestCompleted.fulfilment_status)}.`:'Once you place an order, its live status, payment action, and shipment milestones will appear here.'}</p>
          </div>
          <div class="account-empty-actions">
            <a class="secondary-button" href="/">Browse catalog</a>
            ${orders.length?'<a class="secondary-button" href="/account/orders">View past orders</a>':''}
          </div>
        </div>
      </div>`;
    }

    const allEvents=buildAccountActivityFeed(orders,addresses);
    const filteredEvents=allEvents.filter(ev=>{
      if(activityTab==='all')return true;
      if(activityTab==='orders')return ev.kind==='order'||ev.kind==='pending';
      if(activityTab==='pending')return ev.kind==='pending';
      if(activityTab==='addresses')return ev.kind==='address';
      return true;
    }).slice(0,7);

    const activityHTML=`<div class="account-section-block" id="accountRecentActivity">
      <div class="account-block-head">
        <div>
          <h3>Recent activity</h3>
          <p>Chronological feed of your orders, shipment progress, and delivery book updates.</p>
        </div>
        <div class="account-activity-tabs" role="tablist" aria-label="Filter recent activity">
          <button type="button" role="tab" aria-selected="${activityTab==='all'?'true':'false'}" class="account-filter-tab ${activityTab==='all'?'is-active':''}" data-activity-tab="all">All (${allEvents.length})</button>
          <button type="button" role="tab" aria-selected="${activityTab==='orders'?'true':'false'}" class="account-filter-tab ${activityTab==='orders'?'is-active':''}" data-activity-tab="orders">Orders (${orders.length})</button>
          <button type="button" role="tab" aria-selected="${activityTab==='pending'?'true':'false'}" class="account-filter-tab ${activityTab==='pending'?'is-active':''}" data-activity-tab="pending">Pending (${pendingOrders.length})</button>
          <button type="button" role="tab" aria-selected="${activityTab==='addresses'?'true':'false'}" class="account-filter-tab ${activityTab==='addresses'?'is-active':''}" data-activity-tab="addresses">Addresses (${addresses.length})</button>
        </div>
      </div>
      ${filteredEvents.length
        ?`<ul class="account-activity-list">
            ${filteredEvents.map(ev=>`<li class="account-activity-row">
              <div class="account-activity-main">
                <div class="account-activity-top">
                  <strong>${escapeHTML(ev.title)}</strong>
                  ${ev.badgeHTML}
                </div>
                <p>${escapeHTML(ev.detail)}</p>
                <small>${escapeHTML(ev.timeLabel)}</small>
              </div>
              <div class="account-activity-side">
                ${ev.amountText?`<span class="account-activity-amount">${escapeHTML(ev.amountText)}</span>`:''}
                ${ev.href
                  ?`<a class="text-link" href="${escapeHTML(ev.href)}">${escapeHTML(ev.actionLabel)}</a>`
                  :ev.addressId
                    ?`<button type="button" class="text-link" data-use-address="${ev.addressId}">${escapeHTML(ev.actionLabel)}</button>`
                    :''}
              </div>
            </li>`).join('')}
          </ul>`
        :`<div class="account-empty-inline">No ${activityTab==='all'?'recent activity':`${escapeHTML(activityTab)} activity`} recorded yet.</div>`}
    </div>`;

    host.innerHTML=`${kpiHTML}${pendingSpotlightHTML}${activityHTML}`;
  }
  function renderAccountSavedAddresses(){
    const list=one('#myAddressesList');
    if(!list||authModalMode||!isAccountPage())return;
    const {loading,addresses,addressFormOpen,addressBusyId,addressFeedback,addressError}=accountDashboardState;
    const toggleBtn=one('#myAddressesButton');
    if(toggleBtn){
      toggleBtn.textContent=addressFormOpen?'Close address form':'+ Add new address';
    }
    const feedbackHTML=addressError
      ?`<div class="account-inline-alert is-error" role="alert">${escapeHTML(addressError)}</div>`
      :addressFeedback
        ?`<div class="account-inline-alert is-success" role="status">${escapeHTML(addressFeedback)}</div>`
        :'';
    const formHTML=addressFormOpen
      ?`<div class="account-address-form-wrap">
          <div class="account-address-form-head">
            <strong>New delivery address</strong>
            <span>All deliveries include verified doorstep PIN coverage checks.</span>
          </div>
          <form id="addressForm" class="auth-form account-address-form">
            <label>Recipient name<input name="recipient" required minlength="2" maxlength="120" placeholder="Full name" autocomplete="name"></label>
            <label>Mobile number<input name="phone" inputmode="numeric" pattern="[6-9][0-9]{9}" maxlength="10" required placeholder="10-digit Indian mobile" autocomplete="tel"></label>
            <label class="is-full">Street address / Building<input name="line1" required minlength="5" maxlength="200" placeholder="House / Flat no., Building, Street" autocomplete="address-line1"></label>
            <label class="is-full">Landmark / Area <small>(optional)</small><input name="line2" maxlength="160" placeholder="Apartment floor, nearby landmark" autocomplete="address-line2"></label>
            <label>City<input name="city" required maxlength="100" placeholder="e.g. Pune" autocomplete="address-level2"></label>
            <label>State<input name="state" required maxlength="100" placeholder="e.g. Maharashtra" autocomplete="address-level1"></label>
            <label>PIN code<input name="postal_code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required placeholder="6-digit PIN" autocomplete="postal-code"></label>
            <label class="auth-check account-address-default-check"><input type="checkbox" name="is_default" value="1" ${addresses.length===0?'checked':''}><span>Set as my default delivery address</span></label>
            <div class="account-address-form-actions">
              <button class="primary-button" type="submit">Save delivery address <span>→</span></button>
              <button class="secondary-button" type="button" data-close-address-form>Cancel</button>
            </div>
          </form>
        </div>`
      :'';

    let bodyHTML='';
    if(loading&&!addresses.length){
      bodyHTML='<p class="account-latest-loading">Loading saved delivery addresses…</p>';
    }else if(!addresses.length){
      bodyHTML=`<div class="account-empty-panel">
        <div>
          <strong>No saved delivery addresses yet</strong>
          <p>Save your home or office address once for faster one-tap checkout across orders.</p>
        </div>
        ${addressFormOpen?'':'<button type="button" class="secondary-button" data-open-address-form>Add your first address</button>'}
      </div>`;
    }else{
      bodyHTML=`<div class="account-address-grid">
        ${addresses.map(a=>{
          const isDefault=Number(a.is_default)===1;
          const isBusy=Number(addressBusyId)===Number(a.id);
          return `<article class="account-address-card ${isDefault?'is-default':''}" data-address-card="${a.id}">
            <div class="account-address-card-head">
              <div>
                <strong>${escapeHTML(a.recipient||'Recipient')}</strong>
                <small>+91 ${escapeHTML(a.phone||'')}</small>
              </div>
              ${isDefault?'<span class="account-pill is-default">Default</span>':''}
            </div>
            <p class="account-address-lines">
              ${escapeHTML(a.line1||'')}${a.line2?`<br>${escapeHTML(a.line2)}`:''}<br>
              ${escapeHTML(a.city||'')}, ${escapeHTML(a.state||'')} — <b>${escapeHTML(a.postal_code||'')}</b>
            </p>
            <div class="account-address-actions">
              <button type="button" class="secondary-button account-addr-use-btn" data-use-address="${a.id}" ${isBusy?'disabled':''}>Use for checkout</button>
              ${isDefault?'':`<button type="button" class="text-link" data-default-address="${a.id}" ${isBusy?'disabled':''}>Set default</button>`}
              <button type="button" class="text-link account-addr-remove-btn" data-remove-address="${a.id}" ${isBusy?'disabled':''}>Remove</button>
            </div>
          </article>`;
        }).join('')}
      </div>`;
    }
    list.innerHTML=`${feedbackHTML}${formHTML}${bodyHTML}`;
  }
  async function loadAccountDashboard(opts={}){
    if(!window.storeUser||authModalMode||!isAccountPage())return;
    accountDashboardState.loading=true;
    accountDashboardState.error='';
    if(!opts.preserveFeedback){
      accountDashboardState.addressFeedback='';
      accountDashboardState.addressError='';
    }
    renderAccountDashboardOverview();
    renderAccountSavedAddresses();
    try{
      const [ordersRes,addressesRes]=await Promise.all([
        request('me/orders'),
        request('me/addresses')
      ]);
      const orders=Array.isArray(ordersRes)?ordersRes:[];
      const addresses=Array.isArray(addressesRes)?addressesRes:[];
      accountDashboardState.orders=orders;
      accountDashboardState.addresses=addresses;
      customerOrders=orders;
      window.savedAddresses=addresses;
      accountDashboardState.loading=false;
      accountDashboardState.error='';
    }catch(err){
      accountDashboardState.loading=false;
      accountDashboardState.error=err.message||'Could not load your account activity.';
    }
    renderAccountDashboardOverview();
    renderAccountSavedAddresses();
  }
  function loadAccountLatestOrderPreview(){
    return loadAccountDashboard();
  }
  function renderCustomerOrders(){
    const out=one('#myOrdersList');if(!out)return;
    syncOrderFilterControls();
    const filteredOrders=getFilteredCustomerOrders();
    const hasActiveFilter=orderFilterStatus!=='all'||orderFilterDateRange!=='all';
    const countEl=one('#ordersFilterCount');
    if(countEl){
      const totalN=customerOrders.length;
      const shownN=filteredOrders.length;
      const parts=[];
      if(hasActiveFilter){
        parts.push(`Showing ${shownN} of ${totalN} order${totalN===1?'':'s'}`);
        if(orderFilterStatus!=='all')parts.push(`Status: ${ORDER_STATUS_LABELS[orderFilterStatus]||orderFilterStatus}`);
        if(orderFilterDateRange!=='all')parts.push(ORDER_DATE_RANGE_LABELS[orderFilterDateRange]||orderFilterDateRange);
      }else{
        parts.push(`${totalN} order${totalN===1?'':'s'}`);
      }
      countEl.textContent=parts.join(' · ');
    }
    const size=10,pages=Math.max(1,Math.ceil(filteredOrders.length/size));
    customerOrdersPage=Math.min(customerOrdersPage,pages);
    const rows=filteredOrders.slice((customerOrdersPage-1)*size,customerOrdersPage*size);
    const pager=pages>1?`<nav class="store-pagination customer-orders-pagination" aria-label="Order pages"><span>Page ${customerOrdersPage} of ${pages}</span><div class="store-page-buttons"><button type="button" data-customer-order-page="${customerOrdersPage-1}" ${customerOrdersPage===1?'disabled':''}>Previous</button>${Array.from({length:pages},(_,i)=>i+1).filter(n=>Math.abs(n-customerOrdersPage)<=2).map(n=>`<button type="button" data-customer-order-page="${n}" class="${n===customerOrdersPage?'active':''}">${n}</button>`).join('')}<button type="button" data-customer-order-page="${customerOrdersPage+1}" ${customerOrdersPage===pages?'disabled':''}>Next</button></div></nav>`:'';
    const emptyMarkup=customerOrders.length&&hasActiveFilter
      ?`<div class="orders-filter-empty"><p>No orders match your selected status or date range.</p><button type="button" class="secondary-button" data-reset-order-filters>Clear filters</button></div>`
      :'<p>You have no orders yet.</p>';
    out.innerHTML=(filteredOrders.length?rows.map(o=>{
      const statusSlug=normalizeOrderStatus(o.fulfilment_status);
      const isProcessing=statusSlug==='processing';
      const dateStr=formatOrderDate(o.created_at);
      const courierLabel=DELIVERY_PARTNER_LABELS[o.delivery_partner]||o.delivery_partner||'Store Dispatch';
      const gwLabel=PAYMENT_GATEWAY_LABELS[o.payment_gateway]||PAYMENT_GATEWAY_LABELS[o.payment_method]||o.payment_method||'COD';
      const awb=String(o.tracking_number||'').trim();
      const trackHref=safeHttpsUrl(o.tracking_url);
      const canPayOnline=o.payment_gateway==='razorpay'&&o.payment_status!=='paid'&&statusSlug!=='cancelled';
      const isExpanded=expandedMilestoneOrders.has(Number(o.id));
      return `<article class="order-history-card" data-order-card="${o.id}"><div class="order-summary-row" data-order-id="${o.id}"><div class="order-row-id"><strong>${escapeHTML(o.order_number)}</strong>${dateStr?`<small>${escapeHTML(dateStr)}</small>`:''}<div class="order-row-tracking"><span class="order-courier-pill">${escapeHTML(courierLabel)}</span>${awb?`<small>AWB: ${escapeHTML(awb)}</small>`:''}${trackHref?`<a class="text-link" href="${escapeHTML(trackHref)}" target="_blank" rel="noopener noreferrer">Track ↗</a>`:''}</div></div><div class="order-row-status">${orderStatusBadgeHTML(o.fulfilment_status)}<span class="order-payment-note">${escapeHTML(gwLabel)} · ${escapeHTML(o.payment_status)}</span></div><b>₹${Number(o.total).toLocaleString('en-IN')}</b><div class="order-row-actions">${canPayOnline?`<button class="order-pay-now-btn" data-pay-order="${o.id}" type="button">Pay Now</button>`:''}<button class="text-link" data-customer-order="${o.id}" type="button">View &amp; track</button>${isProcessing?`<button class="cancel-order-btn" data-cancel-order="${o.id}" type="button">Cancel Order</button>`:''}</div></div>${renderShipmentMilestoneTracker(o,{variant:'history',expanded:isExpanded})}</article>`;
    }).join(''):emptyMarkup)+pager+'<div id="customerOrderDetail"></div>';
    if(selectedCustomerOrderDetail&&filteredOrders.some(o=>Number(o.id)===Number(selectedCustomerOrderDetail.id))){
      const latest=filteredOrders.find(o=>Number(o.id)===Number(selectedCustomerOrderDetail.id));
      if(latest)selectedCustomerOrderDetail={...selectedCustomerOrderDetail,fulfilment_status:latest.fulfilment_status,payment_status:latest.payment_status,delivery_partner:latest.delivery_partner,tracking_number:latest.tracking_number,tracking_url:latest.tracking_url,shipment_status:latest.shipment_status,milestone_timestamps:latest.milestone_timestamps||selectedCustomerOrderDetail.milestone_timestamps};
      renderSelectedCustomerOrderDetail();
    }
  }
  async function loadOrders(){const out=one('#myOrdersList');if(!out)return;out.textContent='Loading orders…';try{customerOrders=await request('me/orders');customerOrdersPage=1;renderCustomerOrders()}catch(err){out.textContent=err.message;const c=one('#ordersFilterCount');if(c)c.textContent='Could not load orders';}}
  function openCancelOrderModal(orderId){
    const oid=Number(orderId);
    const order=customerOrders.find(o=>Number(o.id)===oid)||(selectedCustomerOrderDetail&&Number(selectedCustomerOrderDetail.id)===oid?selectedCustomerOrderDetail:null);
    if(!order||normalizeOrderStatus(order.fulfilment_status)!=='processing'){message('Only orders currently in Processing status can be cancelled.');return;}
    pendingCancelOrderId=oid;
    const summary=one('#cancelOrderSummary');
    if(summary){
      summary.innerHTML=`<div><span>Order number</span><strong>${escapeHTML(order.order_number)}</strong></div><div><span>Current status</span>${orderStatusBadgeHTML(order.fulfilment_status)}</div><div><span>Order total</span><strong>₹${Number(order.total).toLocaleString('en-IN')}</strong></div>`;
    }
    const errEl=one('#cancelOrderError');if(errEl)errEl.textContent='';
    const confirmBtn=one('#confirmCancelOrderButton');if(confirmBtn){confirmBtn.disabled=false;confirmBtn.textContent='Yes, cancel order';}
    if(typeof openModal==='function')openModal('#cancelOrderModal');
    else{one('#overlay')?.classList.remove('hidden');one('#cancelOrderModal')?.classList.remove('hidden');document.body.classList.add('modal-open');}
    one('#keepOrderButton')?.focus();
  }
  function closeCancelOrderModal(){
    pendingCancelOrderId=null;
    const errEl=one('#cancelOrderError');if(errEl)errEl.textContent='';
    if(typeof closeModals==='function')closeModals();
    else{one('#cancelOrderModal')?.classList.add('hidden');one('#overlay')?.classList.add('hidden');document.body.classList.remove('modal-open');}
  }
  document.addEventListener('click',async e=>{
    const payCard=e.target.closest('[data-payment-choice]');
    if(payCard){
      const val=payCard.dataset.paymentChoice||'cod';
      const sel=one('#paymentMethod');if(sel)sel.value=val;
      one('#checkoutPaymentCards')?.querySelectorAll('[data-payment-choice]').forEach(btn=>{
        const active=btn===payCard;
        btn.classList.toggle('is-active',active);
        btn.setAttribute('aria-checked',active?'true':'false');
      });
      syncPlaceOrderButton();
      return;
    }
    const copyAwb=e.target.closest('[data-copy-awb]');
    if(copyAwb){
      const code=copyAwb.dataset.copyAwb||'';
      try{if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(code);message(`Tracking number ${code} copied.`);}catch{message(`Tracking number: ${code}`);}
      return;
    }
    const toggleMilestonesBtn=e.target.closest('[data-toggle-milestones]');
    if(toggleMilestonesBtn){
      const oid=Number(toggleMilestonesBtn.dataset.toggleMilestones||0);
      if(oid>0){
        if(expandedMilestoneOrders.has(oid))expandedMilestoneOrders.delete(oid);
        else expandedMilestoneOrders.add(oid);
        const widget=toggleMilestonesBtn.closest('[data-milestone-widget]');
        const parentHost=widget?.parentElement;
        const orderObj=customerOrders.find(o=>Number(o.id)===oid)||accountDashboardState.orders.find(o=>Number(o.id)===oid)||(selectedCustomerOrderDetail&&Number(selectedCustomerOrderDetail.id)===oid?selectedCustomerOrderDetail:null);
        if(parentHost?.closest('#accountOverviewHost')&&orderObj&&widget){
          widget.outerHTML=renderShipmentMilestoneTracker(orderObj,{variant:'history',expanded:expandedMilestoneOrders.has(oid)});
        }else if(orderObj&&widget){
          widget.outerHTML=renderShipmentMilestoneTracker(orderObj,{variant:'history',expanded:expandedMilestoneOrders.has(oid)});
        }else{
          renderCustomerOrders();
        }
      }
      return;
    }
    const orderPage=e.target.closest('[data-customer-order-page]');if(orderPage&&!orderPage.disabled){customerOrdersPage=Number(orderPage.dataset.customerOrderPage);renderCustomerOrders();return;}
    if(e.target.closest('#resetOrderFiltersBtn')||e.target.closest('[data-reset-order-filters]')){resetOrderFilters();return;}
    if(e.target.closest('#closeCancelOrderModal')||e.target.closest('#keepOrderButton')){closeCancelOrderModal();return;}
    if(e.target.closest('#confirmCancelOrderButton')){
      const oid=pendingCancelOrderId;if(!oid)return;
      const btn=one('#confirmCancelOrderButton'),errEl=one('#cancelOrderError');
      if(btn){btn.disabled=true;btn.textContent='Cancelling…';}
      if(errEl)errEl.textContent='';
      try{
        const res=await request(`me/orders/${oid}/cancel`,{method:'POST',body:'{}'});
        const updated=res?.order;
        customerOrders=customerOrders.map(o=>Number(o.id)===oid?{...o,...(updated||{}),fulfilment_status:'cancelled'}:o);
        accountDashboardState.orders=accountDashboardState.orders.map(o=>Number(o.id)===oid?{...o,...(updated||{}),fulfilment_status:'cancelled'}:o);
        if(selectedCustomerOrderDetail&&Number(selectedCustomerOrderDetail.id)===oid){
          selectedCustomerOrderDetail={...selectedCustomerOrderDetail,...(updated||{}),fulfilment_status:'cancelled'};
        }
        closeCancelOrderModal();
        if(!authModalMode&&isAccountPage())await loadAccountDashboard();
        else renderCustomerOrders();
        message(`Order ${updated?.order_number||''} has been cancelled.`);
      }catch(err){
        if(errEl)errEl.textContent=err.message||'Could not cancel this order.';
        if(btn){btn.disabled=false;btn.textContent='Yes, cancel order';}
      }
      return;
    }
    const cancelTrigger=e.target.closest('[data-cancel-order]');if(cancelTrigger){openCancelOrderModal(cancelTrigger.dataset.cancelOrder);return;}
    if(e.target.closest('#closeAccountModal')){authModalMode=false;window.checkoutPending=false;window.reviewAuthPending=false;}
    if(e.target.closest('#accountContinue')){authModalMode=false;window.checkoutPending=false;window.reviewAuthPending=false;if(typeof closeModals==='function')closeModals();if(document.body.classList.contains('cart-page-open')&&!state.cart.length){location.href='/';}return;}
    if(e.target.closest('#overlay')){authModalMode=false;window.checkoutPending=false;window.reviewAuthPending=false;pendingCancelOrderId=null;}
    if(e.target.closest('#accountButton')){e.preventDefault();e.stopImmediatePropagation();location.href='/account';return;}
    if(e.target.closest('#checkoutOpenLoginBtn')||e.target.closest('#checkoutSignInCta')){authModalMode=true;window.checkoutPending=true;window.reviewAuthPending=false;renderAuth('login');openModal('#accountModal');return;}
    if(e.target.closest('#checkoutOpenRegisterBtn')){authModalMode=true;window.checkoutPending=true;window.reviewAuthPending=false;renderAuth('register');openModal('#accountModal');return;}
    const addrChip=e.target.closest('[data-checkout-addr]');
    if(addrChip){
      const id=Number(addrChip.dataset.checkoutAddr);
      const a=window.savedAddresses?.find(x=>Number(x.id)===id);
      if(a){
        checkoutSelectedAddressId=id;
        if(one('#cpName'))one('#cpName').value=a.recipient||'';
        if(one('#cpPhone'))one('#cpPhone').value=a.phone||'';
        if(one('#cpAddress'))one('#cpAddress').value=(a.line1||'')+(a.line2?`, ${a.line2}`:'');
        if(one('#cpCity'))one('#cpCity').value=a.city||'';
        if(one('#cpState'))one('#cpState').value=a.state||'';
        if(one('#cpPostal'))one('#cpPostal').value=a.postal_code||'';
        renderCheckoutPage();
      }
      return;
    }
    const upiAppBtn=e.target.closest('[data-upi-app]');
    if(upiAppBtn){
      checkoutUpiApp=upiAppBtn.dataset.upiApp||'gpay';
      checkoutSelectedMethod='razorpay_upi';
      checkoutSubMethod='upi';
      renderCheckoutPage();
      return;
    }
    const subMethodBtn=e.target.closest('[data-rzp-submethod]');
    if(subMethodBtn){checkoutSubMethod=subMethodBtn.dataset.rzpSubmethod||'card';checkoutSelectedMethod='razorpay_other';renderCheckoutPage();return;}
    if(e.target.closest('#openPaymentSheetBtn')||e.target.closest('#openSheetStickyTrigger')||e.target.closest('#mobileOpenAllMethodsBtn')){
      openCheckoutPaymentSheet();
      return;
    }
    if(e.target.closest('#closePaymentSheetBtn')||e.target.closest('#checkoutSheetBackdrop')||e.target.closest('#confirmPaymentSheetBtn')){
      closeCheckoutPaymentSheet();
      return;
    }
    if(e.target.closest('#mobileStickyPayBtn')){
      if(!window.storeUser){
        authModalMode=true;window.checkoutPending=true;renderAuth('login');openModal('#accountModal');
        return;
      }
      const form=one('#checkoutPageForm');
      if(form){
        if(typeof form.requestSubmit==='function')form.requestSubmit();
        else if(form.reportValidity())form.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
      }
      return;
    }
    if(e.target.closest('#closePaymentSuccessModal')){closePaymentSuccessModal();return;}
    const notifyToggleBtn=e.target.closest('[data-notify-toggle]');
    if(notifyToggleBtn){
      const panel=notifyToggleBtn.closest('[data-notify-panel]');
      const isCurrentlyOn=notifyToggleBtn.getAttribute('aria-checked')==='true';
      await saveNotifyMePanel(panel,!isCurrentlyOn);
      return;
    }
    const notifySaveBtn=e.target.closest('[data-notify-save]');
    if(notifySaveBtn){
      const panel=notifySaveBtn.closest('[data-notify-panel]');
      await saveNotifyMePanel(panel,true);
      return;
    }
    if(e.target.closest('#refreshLiveTrackBtn')&&trackPageOrderInput&&trackPageEmailInput){
      performPublicOrderTrack(trackPageOrderInput,trackPageEmailInput);
      return;
    }
    if(e.target.closest('#retryReceiptPaymentBtn')&&checkoutReceiptOrder){
      checkoutBusy=true;checkoutBannerMsg='';checkoutBannerError=false;renderCheckoutPage();
      await launchRazorpayForOrder(checkoutReceiptOrder,{
        preferredMethod:checkoutSubMethod,
        onWebhookPaid:(snapData)=>{
          checkoutBusy=false;
          checkoutReceiptOrder=snapData.order||checkoutReceiptOrder;
          checkoutReceiptPayment=snapData.payment||checkoutReceiptPayment;
          checkoutBannerMsg='';checkoutBannerError=false;
          renderCheckoutPage();
        },
        onSuccess:(verified)=>{
          checkoutBusy=false;
          checkoutReceiptOrder=verified.order||checkoutReceiptOrder;
          checkoutReceiptPayment={gateway_payment_id:verified.payment_id};
          checkoutBannerMsg='';checkoutBannerError=false;
          renderCheckoutPage();
        },
        onCancelOrFail:(errText)=>{
          checkoutBusy=false;
          checkoutBannerMsg=errText;checkoutBannerError=true;
          renderCheckoutPage();
        }
      });
      return;
    }
    const payOrderBtn=e.target.closest('[data-pay-order]');
    if(payOrderBtn){
      const oid=Number(payOrderBtn.dataset.payOrder);
      const ord=customerOrders.find(o=>Number(o.id)===oid)||accountDashboardState.orders.find(o=>Number(o.id)===oid)||(selectedCustomerOrderDetail&&Number(selectedCustomerOrderDetail.id)===oid?selectedCustomerOrderDetail:null);
      if(ord){
        payOrderBtn.disabled=true;
        await launchRazorpayForOrder(ord,{
          onWebhookPaid:async()=>{
            payOrderBtn.disabled=false;
            if(!authModalMode&&isAccountPage())await loadAccountDashboard();
            else await loadOrders();
          },
          onSuccess:async()=>{
            payOrderBtn.disabled=false;
            if(!authModalMode&&isAccountPage())await loadAccountDashboard();
            else await loadOrders();
            if(selectedCustomerOrderDetail&&Number(selectedCustomerOrderDetail.id)===oid){
              try{const {order}=await request(`me/orders/${oid}`);selectedCustomerOrderDetail=order;renderSelectedCustomerOrderDetail();}catch{}
            }
          },
          onCancelOrFail:(msgText)=>{payOrderBtn.disabled=false;message(msgText);}
        });
      }
      return;
    }
    if(e.target.closest('#refreshAccountDashboardBtn')||e.target.closest('#retryAccountDashboardBtn')){await loadAccountDashboard();return;}
    const kpiJump=e.target.closest('[data-kpi-jump]');
    if(kpiJump){
      const target=kpiJump.dataset.kpiJump;
      if(target==='orders'){
        accountDashboardState.activityTab='orders';
        renderAccountDashboardOverview();
        one('#accountRecentActivity')?.scrollIntoView({behavior:'smooth',block:'start'});
      }else if(target==='pending'){
        accountDashboardState.activityTab='pending';
        renderAccountDashboardOverview();
        one('#accountPendingOrders')?.scrollIntoView({behavior:'smooth',block:'start'});
      }else if(target==='history'){
        location.href='/account/orders';
      }else if(target==='addresses'){
        one('#accountAddresses')?.scrollIntoView({behavior:'smooth',block:'start'});
      }
      return;
    }
    const selectPendingBtn=e.target.closest('[data-select-pending-order]');
    if(selectPendingBtn){
      const oid=Number(selectPendingBtn.dataset.selectPendingOrder||0);
      if(oid>0){
        accountDashboardState.selectedPendingOrderId=oid;
        accountDashboardState.pendingItemsOrderId=0;
        accountDashboardState.pendingDetailOrder=null;
        renderAccountDashboardOverview();
      }
      return;
    }
    const togglePendingItemsBtn=e.target.closest('[data-toggle-pending-items]');
    if(togglePendingItemsBtn){
      const oid=Number(togglePendingItemsBtn.dataset.togglePendingItems||0);
      if(oid>0){
        if(Number(accountDashboardState.pendingItemsOrderId)===oid){
          accountDashboardState.pendingItemsOrderId=0;
          renderAccountDashboardOverview();
        }else{
          accountDashboardState.pendingItemsOrderId=oid;
          if(!accountDashboardState.pendingDetailOrder||Number(accountDashboardState.pendingDetailOrder.id)!==oid){
            accountDashboardState.pendingDetailLoading=true;
            renderAccountDashboardOverview();
            try{
              const detail=await request(`me/orders/${oid}`);
              accountDashboardState.pendingDetailOrder=detail.order||null;
            }catch(err){
              message(err.message||'Could not load order items.');
              accountDashboardState.pendingItemsOrderId=0;
            }finally{
              accountDashboardState.pendingDetailLoading=false;
            }
          }
          renderAccountDashboardOverview();
        }
      }
      return;
    }
    const activityTabBtn=e.target.closest('[data-activity-tab]');
    if(activityTabBtn){
      accountDashboardState.activityTab=activityTabBtn.dataset.activityTab||'all';
      renderAccountDashboardOverview();
      return;
    }
    if(e.target.closest('[data-open-address-form]')){
      accountDashboardState.addressFormOpen=true;
      accountDashboardState.addressFeedback='';
      accountDashboardState.addressError='';
      renderAccountSavedAddresses();
      one('#addressForm input[name="recipient"]')?.focus();
      return;
    }
    if(e.target.closest('[data-close-address-form]')){
      accountDashboardState.addressFormOpen=false;
      renderAccountSavedAddresses();
      return;
    }
    if(e.target.closest('#checkoutButton')){e.preventDefault();e.stopImmediatePropagation();if(!state.cart.length)return message('Your cart is empty.');location.href='/checkout';return;}
    const switcher=e.target.closest('[data-auth-view]');if(switcher){renderAuth(switcher.dataset.authView);return;}
    if(e.target.closest('#resendOtp')){try{await request('auth/otp/resend',{method:'POST',body:JSON.stringify({email:accountEmail})});renderAuth('verify','A new code has been sent.');}catch(err){renderAuth('verify',err.message)}return;}
    if(e.target.closest('#signOutButton')){try{await request('auth/logout',{method:'POST',body:'{}'});saveSessionToken('');try{localStorage.removeItem('24km-admin-sid');sessionStorage.removeItem('24km-admin-sid');}catch{}const c=await request('csrf');csrfToken=c.token;if(c.sessionToken)saveSessionToken(c.sessionToken);setUser(null);renderAuth('login');message('You have signed out.');}catch(err){message(err.message)}}
    if(e.target.closest('#myOrdersButton')){loadOrders();}
    const customerOrder=e.target.closest('[data-customer-order]');if(customerOrder){const box=one('#customerOrderDetail');box.textContent='Loading order…';try{const {order}=await request(`me/orders/${customerOrder.dataset.customerOrder}`);selectedCustomerOrderDetail=order;renderSelectedCustomerOrderDetail();}catch(err){box.textContent=err.message}}
    if(e.target.closest('#myAddressesButton')){
      if(!authModalMode&&isAccountPage()){
        accountDashboardState.addressFormOpen=!accountDashboardState.addressFormOpen;
        accountDashboardState.addressFeedback='';
        accountDashboardState.addressError='';
        renderAccountSavedAddresses();
        if(accountDashboardState.addressFormOpen)one('#addressForm input[name="recipient"]')?.focus();
        return;
      }
      const out=one('#myAddressesList');out.innerHTML=`<form id="addressForm" class="auth-form"><label>Recipient<input name="recipient" required></label><label>Phone<input name="phone" inputmode="numeric" pattern="[6-9][0-9]{9}" maxlength="10" required></label><label>Street address<input name="line1" required minlength="5"></label><label>City<input name="city" required></label><label>State<input name="state" required></label><label>PIN code<input name="postal_code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label><label><input type="checkbox" name="is_default" value="1"> Set as default</label><button class="primary-button" type="submit">Save address</button></form><div id="savedAddressRows">Loading…</div>`;try{const rows=await request('me/addresses');one('#savedAddressRows').innerHTML=rows.map(a=>`<div class="order-summary-row"><strong>${escapeHTML(a.recipient)}</strong><span>${escapeHTML(a.line1)}, ${escapeHTML(a.city)} ${escapeHTML(a.postal_code)}${a.is_default?' · Default':''}</span><button class="text-link" data-use-address="${a.id}" type="button">Use</button><button class="text-link" data-remove-address="${a.id}" type="button">Remove</button></div>`).join('')||'<p>No saved addresses yet.</p>';window.savedAddresses=rows;}catch(err){one('#savedAddressRows').textContent=err.message}
    }
    const reviewStarBtn=e.target.closest('[data-order-review-star]');
    if(reviewStarBtn){
      const ratingVal=Math.max(1,Math.min(5,Number(reviewStarBtn.dataset.orderReviewStar||0)));
      const form=reviewStarBtn.closest('[data-order-review-form]');
      const draftKey=reviewStarBtn.dataset.draftKey||form?.dataset.draftKey||'';
      if(draftKey)orderReviewDraftRatings.set(draftKey,ratingVal);
      if(form){
        const hiddenInput=form.querySelector('input[name="rating"]');
        if(hiddenInput)hiddenInput.value=String(ratingVal);
        form.querySelectorAll('[data-order-review-star]').forEach(btn=>{
          const n=Number(btn.dataset.orderReviewStar||0);
          btn.classList.toggle('is-selected',n<=ratingVal);
          btn.setAttribute('aria-checked',n===ratingVal?'true':'false');
        });
        const cap=form.querySelector('[data-star-caption]');
        if(cap)cap.textContent=STAR_RATING_LABELS[ratingVal]||`${ratingVal} / 5`;
        const fb=form.querySelector('[data-review-feedback]');
        if(fb&&fb.classList.contains('is-error')){fb.classList.add('hidden');fb.textContent='';}
      }
      return;
    }
    const defaultAddress=e.target.closest('[data-default-address]');
    if(defaultAddress){
      const addrId=Number(defaultAddress.dataset.defaultAddress||0);
      if(addrId>0){
        accountDashboardState.addressBusyId=addrId;
        accountDashboardState.addressError='';
        renderAccountSavedAddresses();
        try{
          await request(`me/addresses/${addrId}/default`,{method:'PATCH',body:'{}'});
          accountDashboardState.addressFeedback='Default delivery address updated.';
          accountDashboardState.addressBusyId=0;
          await loadAccountDashboard({preserveFeedback:true});
        }catch(err){
          accountDashboardState.addressBusyId=0;
          accountDashboardState.addressError=err.message||'Could not set default address.';
          renderAccountSavedAddresses();
        }
      }
      return;
    }
    const useAddress=e.target.closest('[data-use-address]');if(useAddress){const a=window.savedAddresses?.find(x=>Number(x.id)===Number(useAddress.dataset.useAddress));if(a){checkoutSelectedAddressId=Number(a.id);if(state.cart.length){location.href='/checkout';}else message('Address selected. Add an item before checkout.');}}
    const removeAddress=e.target.closest('[data-remove-address]');if(removeAddress){const addrId=Number(removeAddress.dataset.removeAddress||0);try{if(!authModalMode&&isAccountPage()){accountDashboardState.addressBusyId=addrId;renderAccountSavedAddresses();}await request(`me/addresses/${addrId}`,{method:'DELETE'});if(!authModalMode&&isAccountPage()){accountDashboardState.addressBusyId=0;accountDashboardState.addressFeedback='Delivery address removed.';await loadAccountDashboard({preserveFeedback:true});}else{one('#myAddressesButton').click();}}catch(err){accountDashboardState.addressBusyId=0;if(!authModalMode&&isAccountPage()){accountDashboardState.addressError=err.message||'Could not remove address.';renderAccountSavedAddresses();}else message(err.message);}}
  },true);
  document.addEventListener('mouseover',e=>{
    const starBtn=e.target.closest?.('[data-order-review-star]');
    if(!starBtn)return;
    const hoverVal=Number(starBtn.dataset.orderReviewStar||0);
    const picker=starBtn.closest('[data-star-picker]');
    if(!picker)return;
    picker.querySelectorAll('[data-order-review-star]').forEach(btn=>{
      btn.classList.toggle('is-hovered',Number(btn.dataset.orderReviewStar||0)<=hoverVal);
    });
  });
  document.addEventListener('mouseout',e=>{
    const picker=e.target.closest?.('[data-star-picker]');
    if(!picker)return;
    if(e.relatedTarget&&picker.contains(e.relatedTarget))return;
    picker.querySelectorAll('[data-order-review-star]').forEach(btn=>btn.classList.remove('is-hovered'));
  });
  document.addEventListener('input',e=>{
    const reviewField=e.target.closest?.('[data-review-draft-key]');
    if(reviewField){
      const key=reviewField.dataset.reviewDraftKey||'';
      const form=reviewField.closest('[data-order-review-form]');
      if(key&&form){
        const titleVal=form.querySelector('input[name="title"]')?.value||'';
        const commentVal=form.querySelector('textarea[name="comment"]')?.value||'';
        orderReviewDraftComments.set(key,{title:titleVal,comment:commentVal});
        const countEl=form.querySelector('[data-review-charcount]');
        if(countEl)countEl.textContent=`${commentVal.trim().length} / 1000 characters (min 5)`;
        const fb=form.querySelector('[data-review-feedback]');
        if(fb&&fb.classList.contains('is-error')){fb.classList.add('hidden');fb.textContent='';}
      }
    }
  });
  document.addEventListener('change',e=>{
    if(e.target?.name==='checkoutGatewayMethod'||e.target?.name==='checkoutSheetGatewayMethod'){
      checkoutSelectedMethod=e.target.value||'cod';
      if(checkoutSelectedMethod==='razorpay_upi')checkoutSubMethod='upi';
      else if(checkoutSelectedMethod==='razorpay_other'&&checkoutSubMethod==='upi')checkoutSubMethod='card';
      renderCheckoutPage();
      return;
    }
    if(e.target?.id==='orderStatusFilter'){
      orderFilterStatus=e.target.value||'all';
      customerOrdersPage=1;
      renderCustomerOrders();
      return;
    }
    if(e.target?.id==='orderDateRangeFilter'){
      orderFilterDateRange=e.target.value||'all';
      customerOrdersPage=1;
      renderCustomerOrders();
      return;
    }
    if(e.target?.id==='orderDateFrom'||e.target?.id==='orderDateTo'){
      orderFilterFrom=one('#orderDateFrom')?.value||'';
      orderFilterTo=one('#orderDateTo')?.value||'';
      if(orderFilterFrom&&orderFilterTo&&orderFilterFrom>orderFilterTo){
        const tmp=orderFilterFrom;orderFilterFrom=orderFilterTo;orderFilterTo=tmp;
      }
      orderFilterDateRange='custom';
      customerOrdersPage=1;
      renderCustomerOrders();
      return;
    }
    const notifyPanel=e.target?.closest?.('[data-notify-panel]');
    if(notifyPanel&&(e.target.matches('[data-notify-channel]')||e.target.matches('[data-notify-event]'))){
      if(e.target.matches('[data-notify-channel="sms"]')){
        const smsWrap=notifyPanel.querySelector('[data-notify-sms-wrap]');
        if(smsWrap)smsWrap.classList.toggle('hidden',!e.target.checked);
      }
      const isEnabled=notifyPanel.querySelector('[data-notify-toggle]')?.getAttribute('aria-checked')==='true';
      if(isEnabled&&!e.target.matches('[data-notify-channel="sms"]:checked')){
        void saveNotifyMePanel(notifyPanel,true);
      }
    }
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'){authModalMode=false;window.checkoutPending=false;window.reviewAuthPending=false;pendingCancelOrderId=null;if(checkoutSheetOpen)closeCheckoutPaymentSheet();if(!one('#paymentSuccessModal')?.classList.contains('hidden'))closePaymentSuccessModal();}
    const starBtn=e.target.closest?.('[data-order-review-star]');
    if(starBtn&&(e.key==='ArrowRight'||e.key==='ArrowUp'||e.key==='ArrowLeft'||e.key==='ArrowDown')){
      e.preventDefault();
      const picker=starBtn.closest('[data-star-picker]');
      const current=Number(starBtn.dataset.orderReviewStar||1);
      const next=e.key==='ArrowRight'||e.key==='ArrowUp'?Math.min(5,current+1):Math.max(1,current-1);
      const targetBtn=picker?.querySelector(`[data-order-review-star="${next}"]`);
      if(targetBtn){targetBtn.click();targetBtn.focus();}
    }
  },true);
  document.addEventListener('submit',async e=>{
    if(e.target?.matches?.('[data-order-review-form]')){
      e.preventDefault();e.stopImmediatePropagation();
      const form=e.target;
      const orderId=Number(form.dataset.orderId||0);
      const productId=Number(form.dataset.productId||0);
      const draftKey=form.dataset.draftKey||`${orderId}:${productId}`;
      const rating=Number(form.querySelector('input[name="rating"]')?.value||0);
      const title=String(form.querySelector('input[name="title"]')?.value||'').trim();
      const comment=String(form.querySelector('textarea[name="comment"]')?.value||'').trim();
      const fb=form.querySelector('[data-review-feedback]');
      const submitBtn=form.querySelector('.order-review-submit-btn');
      const showFormError=msg=>{
        if(fb){fb.textContent=msg;fb.className='order-review-feedback is-error';}
      };
      if(!Number.isInteger(rating)||rating<1||rating>5){
        showFormError('Please select a star rating from 1 to 5.');
        return;
      }
      if(comment.length<5){
        showFormError('Please write at least 5 characters in your review comment.');
        form.querySelector('textarea[name="comment"]')?.focus();
        return;
      }
      if(fb){fb.textContent='';fb.className='order-review-feedback hidden';}
      if(submitBtn){submitBtn.disabled=true;submitBtn.textContent='Submitting…';}
      try{
        const res=await request(`me/orders/${orderId}/reviews`,{
          method:'POST',
          body:JSON.stringify({product_id:productId,rating,title,comment})
        });
        orderReviewDraftRatings.delete(draftKey);
        orderReviewDraftComments.delete(draftKey);
        if(selectedCustomerOrderDetail&&Number(selectedCustomerOrderDetail.id)===orderId){
          selectedCustomerOrderDetail={
            ...selectedCustomerOrderDetail,
            items:(selectedCustomerOrderDetail.items||[]).map(it=>
              Number(it.product_id)===productId?{...it,review:res.review}:it
            )
          };
          renderSelectedCustomerOrderDetail();
        }
        if(typeof state!=='undefined'&&Array.isArray(state.products)){
          const p=state.products.find(x=>Number(x.id)===productId);
          if(p){
            if(res.product_rating!==undefined)p.rating=res.product_rating;
            if(res.product_reviews_count!==undefined)p.reviews=res.product_reviews_count;
            if(typeof renderProducts==='function')renderProducts();
          }
        }
        message('Thank you! Your verified review has been published.');
      }catch(err){
        showFormError(err.message||'Could not submit your review. Please try again.');
        if(submitBtn){submitBtn.disabled=false;submitBtn.textContent='Submit Review →';}
      }
      return;
    }
    if(e.target.id==='profileForm'){e.preventDefault();e.stopImmediatePropagation();const data=Object.fromEntries(new FormData(e.target));const optBox=e.target.querySelector('[name="marketing_opt_in"]');if(optBox)data.marketing_opt_in=optBox.checked;try{const result=await request('me',{method:'PATCH',body:JSON.stringify(data)});setUser(result.user);renderAuth('signed');one('#profileMessage').textContent='Profile saved.';}catch(err){one('#profileMessage').textContent=err.message;}return;}
    if(e.target.id==='addressForm'){e.preventDefault();e.stopImmediatePropagation();const data=Object.fromEntries(new FormData(e.target));data.is_default=!!data.is_default;try{await request('me/addresses',{method:'POST',body:JSON.stringify({address:data})});if(!authModalMode&&isAccountPage()){accountDashboardState.addressFormOpen=false;accountDashboardState.addressError='';accountDashboardState.addressFeedback='Delivery address saved.';await loadAccountDashboard({preserveFeedback:true});}else{one('#myAddressesButton').click();}message('Address saved.');}catch(err){if(!authModalMode&&isAccountPage()){accountDashboardState.addressError=err.message||'Could not save delivery address.';renderAccountSavedAddresses();}else message(err.message);}return;}
    if(e.target.id==='authForm'){
      e.preventDefault();e.stopImmediatePropagation();const form=e.target,data=Object.fromEntries(new FormData(form));
      const optBox=form.querySelector('[name="marketing_opt_in"]');if(optBox)data.marketing_opt_in=optBox.checked;
      try{
        if(!csrfToken){const c=await request('csrf');csrfToken=c.token;if(c.sessionToken)saveSessionToken(c.sessionToken);}
        if(authView==='password-forgot'){accountEmail=data.email.toLowerCase();await request('auth/password/forgot',{method:'POST',body:JSON.stringify({email:accountEmail})});renderAuth('password-reset','If the account exists, check your email for the reset code.');return;}
        if(form.querySelector('[name="code"]')&&form.querySelector('[name="password"]')){await request('auth/password/reset',{method:'POST',body:JSON.stringify({email:accountEmail,code:data.code,password:data.password})});renderAuth('login','Password updated. Sign in with your new password.');return;}
        if(authContainer().querySelector('[name="code"]')){const result=await request('auth/verify-email',{method:'POST',body:JSON.stringify({email:accountEmail,code:data.code})});if(result.sessionToken)saveSessionToken(result.sessionToken);if(result.csrfToken)csrfToken=result.csrfToken;setUser(result.user);renderAuth('signed');message('Email verified.');resumeCheckout();return;}
        if(form.querySelector('[name="name"]')){accountEmail=data.email.toLowerCase();const result=await request('auth/register',{method:'POST',body:JSON.stringify(data)});if(result.verification_required){renderAuth('verify','Check the verification code in your email.');return;}if(result.sessionToken)saveSessionToken(result.sessionToken);if(result.csrfToken)csrfToken=result.csrfToken;setUser(result.user);renderAuth('signed');message('Account created. Email verification is skipped in local testing.');resumeCheckout();return;}
        const result=await request('auth/login',{method:'POST',body:JSON.stringify(data)});if(result.sessionToken)saveSessionToken(result.sessionToken);if(result.csrfToken)csrfToken=result.csrfToken;setUser(result.user);renderAuth('signed');message('Welcome back.');resumeCheckout();
      }catch(err){renderAuth(authView,err.message)}
      return;
    }
    if(e.target.id==='trackPageForm'){
      e.preventDefault();e.stopImmediatePropagation();
      const orderVal=one('#trackOrderIdInput')?.value||'';
      const emailVal=one('#trackEmailInput')?.value||'';
      await performPublicOrderTrack(orderVal,emailVal);
      return;
    }
    if(e.target.id==='trackOrderLookupForm'){
      e.preventDefault();e.stopImmediatePropagation();
      const input=e.target.querySelector('[name="order_number"]');
      const code=String(input?.value||'').trim().toUpperCase();
      const out=one('#orderLookupResult');
      if(!code||!out)return;
      out.classList.remove('hidden','is-error');
      out.textContent='Checking live courier status…';
      try{
        const {order,tracking}=await request(`me/orders/track/${encodeURIComponent(code)}?live=1`);
        const courier=DELIVERY_PARTNER_LABELS[order.delivery_partner]||order.delivery_partner||'Store Dispatch';
        const shipLabel=tracking?.status_label||SHIPMENT_STATUS_LABELS[order.shipment_status]||(ORDER_STATUS_LABELS[order.fulfilment_status]||'Processing');
        const awb=String(order.tracking_number||'').trim();
        const trackPageHref=buildTrackPageUrl(order.order_number,window.storeUser?.email||'');
        const trackHref=safeHttpsUrl(tracking?.external_tracking_url||order.tracking_url);
        out.innerHTML=`<div><strong>${escapeHTML(order.order_number)}</strong> · ${orderStatusBadgeHTML(order.fulfilment_status)} <span class="order-courier-pill">${escapeHTML(courier)} · ${escapeHTML(shipLabel)}</span></div><div>${awb?`Tracking / AWB: <strong>${escapeHTML(awb)}</strong>`:'Tracking number will appear once dispatched.'} <a class="shipment-track-btn" href="${escapeHTML(trackPageHref)}">Full Tracking Timeline →</a> ${trackHref?`<a class="copy-awb-btn" href="${escapeHTML(trackHref)}" target="_blank" rel="noopener noreferrer">Courier Portal ↗</a>`:''}</div>`;
        const match=customerOrders.find(x=>Number(x.id)===Number(order.id));
        if(match){
          try{const detail=await request(`me/orders/${order.id}`);selectedCustomerOrderDetail=detail.order;renderSelectedCustomerOrderDetail();}catch{}
        }
      }catch(err){
        out.classList.add('is-error');
        out.textContent=err.message||'No order found with that number under your account.';
      }
      return;
    }
    if(e.target.id==='checkoutPageForm'){
      e.preventDefault();e.stopImmediatePropagation();
      const form=e.target;if(!form.reportValidity())return;
      if(!window.storeUser){openAccount();message('Sign in to complete checkout.');return;}
      closeCheckoutPaymentSheet(true);
      checkoutBusy=true;checkoutBannerMsg='';checkoutBannerError=false;
      const itemSnap=computeCheckoutTotals().items.map(({item,product,qty,price,lineTotal})=>({
        product_name:product.name,
        variant_label:`${item.size||''}${item.color?` · ${item.color}`:''}`.trim(),
        unit_price:price,
        quantity:qty,
        line_total:lineTotal
      }));
      const addrPayload={
        recipient:one('#cpName').value.trim(),
        phone:one('#cpPhone').value.replace(/\D/g,''),
        line1:one('#cpAddress').value.trim(),
        city:one('#cpCity').value.trim(),
        state:one('#cpState').value.trim(),
        postal_code:one('#cpPostal').value.trim(),
        country:'India'
      };
      renderCheckoutPage();
      try{
        let key=localStorage.getItem('24km-order-key');
        if(!key){key=(crypto.randomUUID?crypto.randomUUID():`${Date.now()}-${Math.random()}`).replace(/[^A-Za-z0-9_-]/g,'');localStorage.setItem('24km-order-key',key);}
        const resolvedPaymentMethod=(checkoutSelectedMethod==='razorpay_upi'||checkoutSelectedMethod==='razorpay_other')?'razorpay':(checkoutSelectedMethod||'cod');
        const result=await request('orders',{
          method:'POST',
          body:JSON.stringify({
            idempotency_key:key,
            payment_method:resolvedPaymentMethod,
            items:state.cart.map(i=>({product_id:Number(i.id),quantity:Number(i.qty),variant:`${i.size||''}${i.color?` · ${i.color}`:''}`.trim()})),
            address:addrPayload
          })
        });
        localStorage.removeItem('24km-order-key');
        state.cart=[];saveState();renderCart();renderProducts();
        checkoutReceiptItems=itemSnap;
        checkoutReceiptOrder={...result.order,customer_email:window.storeUser?.email||''};
        if(result.order.payment_gateway==='razorpay'){
          renderCheckoutPage();
          await launchRazorpayForOrder(checkoutReceiptOrder,{
            preferredMethod:checkoutSubMethod,
            onWebhookPaid:(snapData)=>{
              checkoutBusy=false;
              checkoutReceiptOrder=snapData.order||checkoutReceiptOrder;
              checkoutReceiptPayment=snapData.payment||checkoutReceiptPayment;
              checkoutBannerMsg='';checkoutBannerError=false;
              renderCheckoutPage();
            },
            onSuccess:(verified)=>{
              checkoutBusy=false;
              checkoutReceiptOrder={...(verified.order||checkoutReceiptOrder),customer_email:window.storeUser?.email||''};
              checkoutReceiptPayment={gateway_payment_id:verified.payment_id,method_detail:checkoutSubMethod};
              checkoutBannerMsg='';checkoutBannerError=false;
              renderCheckoutPage();
            },
            onCancelOrFail:(errText)=>{
              checkoutBusy=false;
              checkoutBannerMsg=errText;checkoutBannerError=true;
              renderCheckoutPage();
            }
          });
        }else{
          checkoutBusy=false;
          renderCheckoutPage();
        }
      }catch(err){
        checkoutBusy=false;
        checkoutBannerMsg=err.message||'Could not place order. Please review your details.';
        checkoutBannerError=true;
        renderCheckoutPage();
      }
      return;
    }
    if(e.target.id==='checkoutForm'){
      e.preventDefault();e.stopImmediatePropagation();const form=e.target;if(!form.reportValidity())return;if(!window.storeUser){openAccount();message('Sign in to place your order.');return;}
      const button=form.querySelector('[type="submit"]');button.disabled=true;
      const selectedPayment=one('#paymentMethod')?.value||'cod';
      try{
        let key=localStorage.getItem('24km-order-key');if(!key){key=(crypto.randomUUID?crypto.randomUUID():`${Date.now()}-${Math.random()}`).replace(/[^A-Za-z0-9_-]/g,'');localStorage.setItem('24km-order-key',key);}
        const result=await request('orders',{method:'POST',body:JSON.stringify({idempotency_key:key,payment_method:selectedPayment,items:state.cart.map(i=>({product_id:Number(i.id),quantity:Number(i.qty),variant:`${i.size||''}${i.color?` · ${i.color}`:''}`.trim()})),address:{recipient:one('#customerName').value.trim(),phone:one('#customerPhone').value.replace(/\D/g,''),line1:one('#customerAddress').value.trim(),city:one('#customerCity').value.trim(),state:one('#customerState').value.trim(),postal_code:one('#customerPostal').value.trim(),country:'India'}})});
        localStorage.removeItem('24km-order-key');state.cart=[];saveState();renderCart();renderProducts();closeModals();form.reset();
        if(result.order.payment_gateway==='razorpay'){
          await launchRazorpayForOrder(result.order,{
            onWebhookPaid:()=>{message('Payment confirmed!');},
            onSuccess:(verified)=>{
              one('#accountModalTitle').textContent='Payment confirmed.';authModalMode=true;renderAuth('signed');
              one('#authContent').insertAdjacentHTML('afterbegin',`<p>Your order <strong>${escapeHTML(result.order.order_number)}</strong> is paid via Razorpay (<strong>${escapeHTML(verified.payment_id)}</strong>). Total: <strong>₹${Number(result.order.total).toLocaleString('en-IN')}</strong>.</p>`);
            },
            onCancelOrFail:(msgText)=>{
              message(msgText);
              location.href='/account/orders';
            }
          });
        }else{
          one('#accountModalTitle').textContent='Order received.';authModalMode=true;renderAuth('signed');
          const gwName=PAYMENT_GATEWAY_LABELS[result.order.payment_gateway]||PAYMENT_GATEWAY_LABELS[result.order.payment_method]||'Cash on Delivery';
          const courierName=DELIVERY_PARTNER_LABELS[result.order.delivery_partner]||'Store Dispatch';
          one('#authContent').insertAdjacentHTML('afterbegin',`<p>Your order <strong>${escapeHTML(result.order.order_number)}</strong> was placed. Total: <strong>₹${Number(result.order.total).toLocaleString('en-IN')}</strong>. Payment: <strong>${escapeHTML(gwName)}</strong> · Courier: <strong>${escapeHTML(courierName)}</strong>.</p>`);one('#accountContinue').classList.remove('hidden');openModal('#accountModal');
        }
      }catch(err){message(err.message)}finally{button.disabled=false;}
    }
  },true);
  window.addEventListener('24km-settings-updated',()=>{renderCheckoutLogisticsUI();if(isCheckoutPage())renderCheckoutPage();});
  (async()=>{try{syncPaymentConfig();const c=await request('csrf');csrfToken=c.token;if(c.sessionToken)saveSessionToken(c.sessionToken);const result=await request('me');setUser(result.user);if(result.user&&isCheckoutPage())loadSavedAddressesForCheckout();if(isAccountPage())renderAuth(result.user?'signed':'login');if(isCheckoutPage())renderCheckoutPage();if(isTrackOrderPage()){const p=new URLSearchParams(location.search);const qOrder=(p.get('order')||'').trim();const qEmail=(p.get('email')||result.user?.email||'').trim();renderTrackOrderPage();if(qOrder&&qEmail)await performPublicOrderTrack(qOrder,qEmail);}}catch{setUser(null);if(isAccountPage())renderAuth('login');if(isCheckoutPage())renderCheckoutPage();if(isTrackOrderPage()){const p=new URLSearchParams(location.search);const qOrder=(p.get('order')||'').trim();const qEmail=(p.get('email')||'').trim();renderTrackOrderPage();if(qOrder&&qEmail)await performPublicOrderTrack(qOrder,qEmail);}}})();
})();
