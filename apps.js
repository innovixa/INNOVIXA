(async function(){
  const grid=document.getElementById("apps-grid");
  if(!grid)return;
  const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const safe=value=>{try{const u=new URL(value,location.href);return ["https:","http:"].includes(u.protocol)?esc(u.href):"#"}catch{return "#"}};
  try{
    const response=await fetch("apps.json",{cache:"no-store"});
    if(!response.ok)throw new Error("Could not load apps");
    const apps=await response.json();
    if(!Array.isArray(apps)||!apps.length){grid.innerHTML='<div class="apps-empty">The INNOVIXA app library is being prepared. Check back soon.</div>';return;}
    grid.innerHTML=apps.map(app=>'<article class="app-card"><div class="app-symbol">'+esc(app.icon||"✧")+'</div><h3>'+esc(app.name||"INNOVIXA app")+'</h3><p>'+esc(app.description||"")+'</p>'+(app.url?'<a class="button primary" href="'+safe(app.url)+'" target="_blank" rel="noopener noreferrer">Open app ↗</a>':"")+'</article>').join("");
  }catch(error){console.error(error);grid.innerHTML='<div class="apps-empty">Apps could not be loaded right now.</div>';}
})();