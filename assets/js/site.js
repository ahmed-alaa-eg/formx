(function(){
  // mobile menu
  var btn=document.querySelector('.menu-btn'),nav=document.querySelector('.nav');
  if(btn&&nav){btn.addEventListener('click',function(){
    var open=nav.classList.toggle('open');
    btn.setAttribute('aria-expanded',open?'true':'false');
  });}

  // video modal
  var modal=document.getElementById('player');
  if(modal){
    var vid=modal.querySelector('video'),cap=modal.querySelector('.modal-title'),lastFocus=null;
    function open(src,title){
      lastFocus=document.activeElement;
      vid.src=src;vid.load();cap.textContent=title||'';
      modal.classList.add('on');document.body.classList.add('locked');
      var p=vid.play();if(p&&p.catch)p.catch(function(){});
      modal.querySelector('.modal-close').focus();
    }
    function close(){
      modal.classList.remove('on');document.body.classList.remove('locked');
      vid.pause();vid.removeAttribute('src');vid.load();
      if(lastFocus)lastFocus.focus();
    }
    document.addEventListener('click',function(e){
      var t=e.target.closest('[data-video]');
      if(t){e.preventDefault();open(t.getAttribute('data-video'),t.getAttribute('data-title'));}
    });
    modal.addEventListener('click',function(e){
      if(e.target===modal||e.target.closest('.modal-close'))close();
    });
    document.addEventListener('keydown',function(e){
      if(e.key==='Escape'&&modal.classList.contains('on'))close();
    });
  }

  // library filter
  var filters=document.querySelectorAll('.filter');
  if(filters.length){
    filters.forEach(function(f){
      f.addEventListener('click',function(){
        var g=f.getAttribute('data-group');
        filters.forEach(function(x){x.setAttribute('aria-pressed',x===f?'true':'false');});
        document.querySelectorAll('[data-group-of]').forEach(function(card){
          var show=(g==='all'||card.getAttribute('data-group-of')===g);
          card.style.display=show?'':'none';
        });
      });
    });
  }
})();
