/* QUALEXA Digital Gateway — motion and navigation controller */
(function(){
  const root=document.querySelector('#landingView .qx-gateway');
  if(!root || root.dataset.motionReady==='true')return;
  root.dataset.motionReady='true';
  const stage=root.querySelector('.qx-gateway-stage');
  const enter=root.querySelector('[data-gateway-enter]');
  const cards=[...root.querySelectorAll('[data-gateway-module]')];
  const reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let opening=false, pointerFrame=0;

  // Gentle pointer parallax: subtle enough to preserve readability and avoid motion sickness.
  if(stage && !reduceMotion && window.matchMedia('(pointer:fine)').matches){
    stage.addEventListener('pointermove',event=>{
      const rect=stage.getBoundingClientRect();
      const x=((event.clientX-rect.left)/rect.width-.5)*2;
      const y=((event.clientY-rect.top)/rect.height-.5)*2;
      if(pointerFrame)cancelAnimationFrame(pointerFrame);
      pointerFrame=requestAnimationFrame(()=>{
        root.style.setProperty('--qx-pointer-x',x.toFixed(3));
        root.style.setProperty('--qx-pointer-y',y.toFixed(3));
      });
    },{passive:true});
    stage.addEventListener('pointerleave',()=>{
      root.style.setProperty('--qx-pointer-x','0');
      root.style.setProperty('--qx-pointer-y','0');
    },{passive:true});
  }

  // Staggered entrance once the landing view becomes visible.
  cards.forEach((card,index)=>{
    card.style.setProperty('--qx-card-order',index);
    if(!reduceMotion){
      card.animate(
        [{opacity:0,transform:'translateY(22px) scale(.97)',filter:'blur(4px)'},
         {opacity:1,transform:'translateY(0) scale(1)',filter:'blur(0)'}],
        {duration:680,delay:180+index*115,easing:'cubic-bezier(.2,.75,.2,1)',fill:'both'}
      );
    }
  });

  enter?.addEventListener('click',()=>{
    if(opening)return;
    opening=true;
    enter.setAttribute('aria-busy','true');
    root.classList.add('is-opening');
    const wait=reduceMotion?0:1150;
    window.setTimeout(()=>{
      const login=document.querySelector('#landingView [data-open-login]');
      if(login)login.click();
      else root.classList.remove('is-opening');
      window.setTimeout(()=>{
        root.classList.remove('is-opening');
        enter.removeAttribute('aria-busy');
        opening=false;
      },350);
    },wait);
  });

  cards.forEach(card=>{
    card.addEventListener('click',()=>{
      if(opening)return;
      cards.forEach(item=>item.classList.toggle('is-selected',item===card));
      root.classList.add('is-selected');
      const target=card.getAttribute('data-gateway-module');
      const trigger=document.querySelector('#landingView [data-open-solution-overview="'+target+'"]');
      // Let the selected glass panel glow briefly before opening the real module overview.
      window.setTimeout(()=>{
        if(trigger)trigger.click();
        else document.getElementById(target==='academy'?'academy':'solutions')?.scrollIntoView({behavior:reduceMotion?'auto':'smooth',block:'start'});
        window.setTimeout(()=>{
          root.classList.remove('is-selected');
          card.classList.remove('is-selected');
        },450);
      },reduceMotion?0:180);
    });
  });

  const visibleTheme=root.querySelector('[data-gateway-theme]');
  visibleTheme?.addEventListener('click',()=>{
    document.getElementById('landingThemeToggle')?.click();
  });
})();