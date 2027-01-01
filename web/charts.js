/* 清账 · QingLedger — Bespoke Interactive SVG Charts (Zero 3rd-party bloat) */
(function (global) {
  function renderDonut(container, items, total, selectedId, hideAmounts, onSelect) {
    const size = 210;
    const cx = size / 2;
    const cy = size / 2;
    const r = 74;
    const strokeW = 24;
    const C = 2 * Math.PI * r;

    const active = selectedId ? items.find(it => it.id === selectedId) : null;
    const centerLabel = active ? active.name : '总计';
    const centerVal = active ? active.amount : total;
    const centerPct = active && total > 0
      ? `${((active.amount / total) * 100).toFixed(1)}%`
      : `${items.length} 个分类`;

    if (!items.length || total <= 0) {
      container.innerHTML = `
        <div class="donut-wrap">
          <div class="donut-svg-box">
            <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
              <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--bg-subtle)" stroke-width="${strokeW}"/>
            </svg>
            <div class="donut-center">
              <div class="donut-center-label">暂无数据</div>
              <div class="donut-center-val num">¥0.00</div>
            </div>
          </div>
        </div>`;
      return;
    }

    let offset = 0;
    const gap = items.length > 1 ? 4 : 0;
    const arcs = items.map(item => {
      const frac = item.amount / total;
      const segLen = Math.max(frac * C - gap, 2);
      const isSelected = selectedId === item.id;
      const dimmed = selectedId && !isSelected;
      const dashArray = `${segLen.toFixed(2)} ${(C - segLen).toFixed(2)}`;
      const dashOffset = (-offset).toFixed(2);
      offset += frac * C;

      return `
        <circle
          cx="${cx}" cy="${cy}" r="${isSelected ? r + 3 : r}"
          fill="none"
          stroke="${item.color}"
          stroke-width="${isSelected ? strokeW + 4 : strokeW}"
          stroke-dasharray="${dashArray}"
          stroke-dashoffset="${dashOffset}"
          stroke-linecap="butt"
          opacity="${dimmed ? 0.34 : 1}"
          style="cursor:pointer; transition: all 240ms cubic-bezier(0.32, 0.72, 0, 1);"
          data-slice-id="${item.id}"
        />`;
    }).join('');

    const legend = items.slice(0, 8).map(item => {
      const pct = ((item.amount / total) * 100).toFixed(0);
      const isSel = selectedId === item.id;
      return `
        <button class="legend-chip tap ${isSel ? 'selected' : ''}" data-slice-id="${item.id}">
          <span class="legend-dot" style="background:${item.color}"></span>
          <span>${item.name}</span>
          <span class="num" style="color:var(--text-tertiary)">${pct}%</span>
        </button>`;
    }).join('');

    container.innerHTML = `
      <div class="donut-wrap">
        <div class="donut-svg-box">
          <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="transform: rotate(-90deg);">
            <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="var(--bg-subtle)" stroke-width="${strokeW}"/>
            ${arcs}
          </svg>
          <div class="donut-center">
            <div class="donut-center-label">${centerLabel}</div>
            <div class="donut-center-val num">¥${LedgerStore.formatMoney(centerVal, hideAmounts)}</div>
            <div class="donut-center-pct num">${centerPct}</div>
          </div>
        </div>
        <div class="donut-legend">${legend}</div>
      </div>`;

    container.querySelectorAll('[data-slice-id]').forEach(el => {
      el.addEventListener('click', () => {
        const id = el.getAttribute('data-slice-id');
        onSelect(selectedId === id ? null : id);
      });
    });
  }

  function renderTrendBars(container, tooltipEl, points, selectedIdx, accentColor, hideAmounts, onSelect) {
    const W = 340;
    const H = 160;
    const padTop = 18;
    const padBottom = 26;
    const padX = 6;
    const chartH = H - padTop - padBottom;
    const chartW = W - padX * 2;

    const maxVal = Math.max(...points.map(p => p.value), 1);
    const nonZero = points.filter(p => p.value > 0);
    const avgVal = nonZero.length ? nonZero.reduce((s, p) => s + p.value, 0) / points.length : 0;

    const activeIdx = (selectedIdx !== null && selectedIdx >= 0 && selectedIdx < points.length)
      ? selectedIdx
      : points.reduce((best, p, i) => (p.value > points[best].value ? i : best), 0);

    const activePt = points[activeIdx];
    if (tooltipEl && activePt) {
      tooltipEl.innerHTML = `<span>${activePt.fullLabel}</span><span class="num" style="color:var(--accent)">¥${LedgerStore.formatMoney(activePt.value, hideAmounts)}</span>`;
    }

    const slotW = chartW / points.length;
    const barW = Math.max(4, Math.min(18, slotW * 0.62));

    const avgY = padTop + chartH - (avgVal / maxVal) * chartH;

    const barsSvg = points.map((p, i) => {
      const h = p.value > 0 ? Math.max(4, (p.value / maxVal) * chartH) : 2;
      const x = padX + i * slotW + (slotW - barW) / 2;
      const y = padTop + chartH - h;
      const isActive = i === activeIdx;
      const fill = p.value > 0
        ? (isActive ? accentColor : 'var(--border-strong)')
        : 'var(--bg-subtle)';

      return `
        <g data-bar-idx="${i}" style="cursor:pointer;">
          <rect x="${(padX + i * slotW).toFixed(1)}" y="${padTop}" width="${slotW.toFixed(1)}" height="${chartH + 22}" fill="transparent"/>
          <rect
            x="${x.toFixed(1)}" y="${y.toFixed(1)}"
            width="${barW.toFixed(1)}" height="${h.toFixed(1)}"
            rx="${Math.min(barW / 2, 5).toFixed(1)}"
            fill="${fill}"
            style="transition: fill 160ms ease, y 280ms cubic-bezier(0.32, 0.72, 0, 1), height 280ms cubic-bezier(0.32, 0.72, 0, 1);"
          />
          ${p.showAxis ? `<text x="${(x + barW / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle" font-size="10" fill="${isActive ? 'var(--text-primary)' : 'var(--text-tertiary)'}" font-weight="${isActive ? '700' : '500'}">${p.axisLabel}</text>` : ''}
        </g>`;
    }).join('');

    const avgLine = avgVal > 0 ? `
      <line x1="${padX}" y1="${avgY.toFixed(1)}" x2="${W - padX}" y2="${avgY.toFixed(1)}"
            stroke="var(--accent)" stroke-width="1" stroke-dasharray="3 3" opacity="0.55"/>
      <text x="${W - padX}" y="${Math.max(11, avgY - 4).toFixed(1)}" text-anchor="end" font-size="9.5" fill="var(--accent)" font-weight="600">均 ¥${LedgerStore.formatCompactMoney(avgVal)}</text>` : '';

    container.innerHTML = `
      <svg class="trend-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">
        <line x1="${padX}" y1="${padTop + chartH}" x2="${W - padX}" y2="${padTop + chartH}" stroke="var(--border)" stroke-width="1"/>
        ${avgLine}
        ${barsSvg}
      </svg>`;

    container.querySelectorAll('[data-bar-idx]').forEach(el => {
      el.addEventListener('click', () => {
        const idx = Number(el.getAttribute('data-bar-idx'));
        onSelect(idx);
      });
    });
  }

  global.LedgerCharts = {
    renderDonut,
    renderTrendBars
  };
})(window);
