// 그래프에서 가장 가까운 거래를 보여준다. 스크립트가 없어도 같은 값이 거래 표에 있다.
for (const chart of document.querySelectorAll('.chart')) {
  const tip = chart.querySelector('.tip');
  for (const svg of chart.querySelectorAll('svg')) {
    const points = JSON.parse(svg.dataset.points);
    const pick = svg.querySelector('.pick');
    const show = (e) => {
      const box = svg.getBoundingClientRect();
      const scale = svg.viewBox.baseVal.width / box.width;
      const px = (e.clientX - box.left) * scale;
      const py = (e.clientY - box.top) * scale;
      const [x, y, text] = points.reduce((a, b) => (Math.hypot(b[0] - px, b[1] - py) < Math.hypot(a[0] - px, a[1] - py) ? b : a));
      pick.setAttribute('cx', x);
      pick.setAttribute('cy', y);
      pick.removeAttribute('hidden');
      tip.textContent = text;
      tip.hidden = false;
      const half = tip.offsetWidth / 2;
      tip.style.left = `${Math.min(Math.max(x / scale, half), box.width - half)}px`;
      tip.style.top = `${y / scale}px`;
    };
    svg.addEventListener('pointermove', show);
    svg.addEventListener('pointerdown', show);
    svg.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'touch') return;
      pick.setAttribute('hidden', '');
      tip.hidden = true;
    });
  }
}

for (const slider of document.querySelectorAll('.slider')) {
  const track = slider.querySelector('.track');
  const buttons = slider.querySelectorAll('[data-move]');
  const update = () => {
    buttons[0].disabled = track.scrollLeft < 5;
    buttons[1].disabled = track.scrollLeft + track.clientWidth > track.scrollWidth - 5;
  };
  for (const button of buttons) {
    button.addEventListener('click', () => {
      const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const step = track.children[0].offsetWidth + 14;
      track.scrollBy({ left: step * button.dataset.move, behavior: calm ? 'auto' : 'smooth' });
    });
  }
  track.addEventListener('scroll', update, { passive: true });
  new ResizeObserver(update).observe(track);
}

// 쇼츠는 눌렀을 때만 유튜브 재생기를 불러온다.
for (const link of document.querySelectorAll('[data-youtube]')) {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    const frame = document.createElement('iframe');
    frame.src = `https://www.youtube-nocookie.com/embed/${link.dataset.youtube}?autoplay=1&playsinline=1`;
    frame.title = link.textContent;
    frame.allow = 'autoplay; encrypted-media; picture-in-picture';
    frame.allowFullscreen = true;
    const box = document.createElement('div');
    box.className = 'short';
    box.append(frame);
    link.replaceWith(box);
  });
}
