(() => {
  const guide = document.querySelector('#cinema');
  const video = guide.querySelector('video');
  let opener = document.querySelector('.watch');
  const toggle = document.querySelector('#motion');
  const art = document.querySelector('.art');
  const preference = matchMedia('(prefers-reduced-motion: reduce)');
  let moving = !preference.matches;
  let scroll;
  let visible = true;
  let frame = 0;
  let elapsed = 0;
  let last = 0;
  let pointerX = 0;
  let pointerY = 0;
  let draw;

  function animate(now) {
    frame = 0;
    if (!moving || !visible || document.hidden || guide.open || !draw) return;
    elapsed += Math.min((now - last) / 1000, 0.05);
    last = now;
    draw(elapsed);
    frame = requestAnimationFrame(animate);
  }

  function refresh() {
    cancelAnimationFrame(frame);
    last = performance.now();
    animate(last);
    if (guide.open || !moving || document.hidden) scroll?.stop();
    else scroll?.start();
  }

  function setMotion(enabled) {
    moving = enabled;
    toggle.textContent = moving ? 'Pause motion' : 'Resume motion';
    scroll?.destroy();
    scroll = moving && window.Lenis ? new Lenis({autoRaf:true, anchors:true}) : null;
    refresh();
  }

  for (const link of document.querySelectorAll('.watch, .film-play')) link.addEventListener('click', event => {
    if (!guide.showModal) return;
    event.preventDefault();
    opener = link;
    guide.showModal();
    refresh();
    video.currentTime = 0;
    video.play().catch(() => {}); // Native controls remain available.
  });
  guide.querySelector('#close').addEventListener('click', () => guide.close());
  guide.addEventListener('click', event => { if (event.target === guide) guide.close(); });
  guide.addEventListener('close', () => { video.pause(); opener.focus(); refresh(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) video.pause();
    refresh();
  });

  // A continuous loop of elliptical ribs echoes a winding terminal cable.
  if (window.THREE) {
    try {
      const renderer = new THREE.WebGLRenderer({alpha:true,antialias:true});
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(33, 1, 0.1, 50);
      const knot = new THREE.Group();
      scene.add(knot);
      const positions = [], colors = [];
      const lilac = new THREE.Color('#fb8846'), green = new THREE.Color('#55d9f4');
      const color = new THREE.Color();
      const tau = Math.PI * 2;
      for (let rib = 0; rib < 168; rib++) {
        const angle = tau * rib / 168;
        const twist = angle * 1.5;
        color.copy(lilac).lerp(green, (1 + Math.cos(angle - 1.1)) / 2);
        for (let side = 0; side < 36; side++) {
          for (const point of [side, side + 1]) {
            const a = tau * point / 36;
            const x = .64 * Math.cos(a), y = .29 * Math.sin(a);
            const r = 1.13 + x * Math.cos(twist) - y * Math.sin(twist);
            positions.push(r * Math.cos(angle), r * Math.sin(angle), x * Math.sin(twist) + y * Math.cos(twist) + .25 * Math.sin(angle * 2));
            colors.push(color.r, color.g, color.b);
          }
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
      geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
      knot.add(new THREE.LineSegments(geometry,new THREE.LineBasicMaterial({vertexColors:true})));
      draw = t => {
        knot.rotation.set(.58 + .19 * Math.sin(t * .32) + pointerY, .36 + t * .14 + pointerX, -.55 + .09 * Math.cos(t * .28));
        renderer.render(scene,camera);
      };
      function resize() {
        const {width,height} = art.getBoundingClientRect();
        if (!width || !height) return;
        const pixelRatio = Math.min(devicePixelRatio, 1.75);
        if (renderer.getPixelRatio() !== pixelRatio) renderer.setPixelRatio(pixelRatio);
        camera.aspect = width / Math.max(height,1);
        camera.position.z = 6.65 / Math.min(1,camera.aspect);
        camera.updateProjectionMatrix();
        renderer.setSize(width,height,false);
        draw(elapsed);
      }
      art.append(renderer.domElement);
      resize();
      art.querySelector('.fallback').hidden = true;
      new ResizeObserver(resize).observe(art);
      window.addEventListener('resize', resize);
      new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; refresh(); }).observe(art);
      document.querySelector('.hero').addEventListener('pointermove', event => {
        if (!moving) return;
        const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
        pointerX = ((event.clientX - left) / width - .5) * .22;
        pointerY = ((event.clientY - top) / height - .5) * .16;
      });
      document.querySelector('.hero').addEventListener('pointerleave', () => { pointerX = 0; pointerY = 0; });
    } catch { /* Keep the CSS illustration on devices without WebGL. */ }
  }
  setMotion(moving);
  toggle.hidden = false;
  toggle.addEventListener('click', () => setMotion(!moving));
  preference.addEventListener('change', event => setMotion(!event.matches));
  if (window.gsap && moving) {
    gsap.from('.intro > *', {y:18,opacity:0,duration:.65,stagger:.08,ease:'power3.out'});
  }
})();
