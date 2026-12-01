(() => {
  const presets={
    heritage:{forest:'#173d35',forest2:'#214d43',gold:'#bd8b43',goldLight:'#e8d3a7',cream:'#f8f6f0',paper:'#fffefa',ink:'#242820'},
    indigo:{forest:'#263654',forest2:'#344b70',gold:'#bd9554',goldLight:'#ead8b4',cream:'#f4f5f8',paper:'#fffefe',ink:'#222936'},
    terracotta:{forest:'#713f32',forest2:'#8a5140',gold:'#bc8750',goldLight:'#ead0ae',cream:'#faf4ed',paper:'#fffdfa',ink:'#302721'}
  };
  window.storeThemePresets=presets;
  window.applyStoreTheme=(name)=>{const p=presets[name];if(!p)return false;const root=document.documentElement;for(const [key,value] of Object.entries(p)){const variable=key==='goldLight'?'--gold-light':`--${key}`;root.style.setProperty(variable,value);}return true;};
  fetch('/api/store-settings',{headers:{Accept:'application/json'}}).then(r=>r.json()).then(r=>{if(r.success)window.applyStoreTheme(r.data.theme_preset)}).catch(()=>{});
})();
