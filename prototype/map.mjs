// The same movement and order controls stay usable without WebGL or the 3D dependency.
export function chart(view, pos) {
  const canvas = document.createElement('canvas');
  view.replaceChildren(canvas);
  const c = canvas.getContext('2d');
  let inland,
    title,
    last = '';
  const top = () => (innerHeight <= 540 ? 132 : 192);
  const scaleX = () => innerWidth / 21;
  const scaleZ = () => Math.max(6, (innerHeight - top() - (innerHeight <= 540 ? 45 : 84)) / 15);
  function screen(p) {
    return { x: innerWidth * 0.5 + p.x * scaleX(), y: top() + (p.z + 6) * scaleZ() };
  }
  return {
    set(s, land, cover) {
      inland = land;
      title = cover;
      last = '';
    },
    screen,
    point(x, y) {
      return { x: (x - innerWidth * 0.5) / scaleX(), z: (y - top()) / scaleZ() - 6 };
    },
    draw() {
      const key = [innerWidth, innerHeight, pos.x, pos.z].join();
      if (key === last) return;
      last = key;
      const w = (canvas.width = innerWidth),
        h = (canvas.height = innerHeight);
      c.fillStyle = '#68715c';
      c.fillRect(0, 0, w, h);
      const shore = (x) => h * (inland ? 0.85 : 0.5) - x * 0.2 + 27 * Math.sin(x / 165);
      for (let i = -12; i <= 12; i++) {
        c.beginPath();
        c.moveTo(0, h);
        for (let x = 0; x < w + 5; x += 4) c.lineTo(x, shore(x) + i * 16);
        c.lineTo(w, h);
        if (i === 0) {
          c.fillStyle = '#39616a';
          c.fill();
        }
        c.strokeStyle = '#eee2b537';
        c.stroke();
      }
      for (let i = 0; i < Math.max(w, h); i += 46) {
        c.fillStyle = '#12282335';
        c.fillRect(i, 0, 1, h);
        c.fillRect(0, i, w, 1);
      }
      c.setLineDash([6, 6]);
      c.strokeStyle = '#d3cdac';
      c.lineWidth = 2;
      c.beginPath();
      const route = inland
        ? [
            [0, 5],
            [-6, 1],
            [-5, -5],
            [6, -5],
            [6, 5],
          ]
        : [
            [0, 6],
            [-5, 1],
            [5, -4],
          ];
      for (const [x, z] of route) {
        const p = screen({ x, z });
        c.lineTo(p.x, p.y);
      }
      c.stroke();
      c.setLineDash([]);
      if (!title) {
        const p = screen(pos);
        c.beginPath();
        c.arc(p.x, p.y + 10, 7, 0, 2 * Math.PI);
        c.fillStyle = '#f9ca75';
        c.fill();
        c.stroke();
      }
    },
  };
}
