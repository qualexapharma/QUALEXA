/* QUALEXA Digital Gateway: connect the entrance and every real solution to existing app flows. */
(function(){
  const root=document.querySelector('#landingView .qx-gateway');
  if(!root)return;
  const enter=root.querySelector('[data-gateway-enter]');
  let opening=false;
  enter?.addEventListener('click',()=>{
    if(opening)return;
    opening=true;
    root.classList.add('is-opening');
    window.setTimeout(()=>{
      const login=document.querySelector('#landingView [data-open-login]');
      if(login)login.click();
      root.classList.remove('is-opening');
      opening=false;
    },650);
  });
  root.querySelectorAll('[data-gateway-module]').forEach(button=>{
    button.addEventListener('click',()=>{
      const target=button.getAttribute('data-gateway-module');
      const trigger=document.querySelector('#landingView [data-open-solution-overview="'+target+'"]');
      if(trigger){trigger.click();return;}
      const section=document.getElementById(target==='academy'?'academy':'solutions');
      section?.scrollIntoView({behavior:'smooth',block:'start'});
    });
  });
  const visibleTheme=root.querySelector('[data-gateway-theme]');
  visibleTheme?.addEventListener('click',()=>{
    document.getElementById('landingThemeToggle')?.click();
  });
})();