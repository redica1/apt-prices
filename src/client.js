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
