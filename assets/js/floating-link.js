(function () {
  "use strict";

  const EDGE_GAP = 12;
  const MAX_THROW_SPEED = 1100;
  const WALL_BOUNCE_DAMPING = 0.68;
  const clamp = (value, min, max) => Math.min(Math.max(value, min), max);

  function createBodies(count, size) {
    const width = window.innerWidth;
    const height = window.innerHeight;
    const minX = Math.max(EDGE_GAP, width * 0.58);
    const minY = Math.max(EDGE_GAP, height * 0.56);
    const maxX = Math.max(EDGE_GAP, width - size - EDGE_GAP);
    const maxY = Math.max(EDGE_GAP, height - size - EDGE_GAP);
    const bodies = [];

    for (let index = 0; index < count; index += 1) {
      let x = minX;
      let y = minY;
      for (let attempt = 0; attempt < 30; attempt += 1) {
        x = minX + Math.random() * Math.max(0, maxX - minX);
        y = minY + Math.random() * Math.max(0, maxY - minY);
        if (bodies.every((body) => Math.hypot(body.x - x, body.y - y) > size * 0.82)) break;
      }
      const angle = Math.random() * Math.PI * 2;
      const speed = 25 + Math.random() * 24;
      bodies.push({
        x: clamp(x, EDGE_GAP, maxX),
        y: clamp(y, EDGE_GAP, maxY),
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
      });
    }
    return bodies;
  }

  class FloatingLinkWidget {
    constructor(options) {
      this.links = options.links || [];
      this.size = options.size || 88;
      this.elements = [];
      this.bodies = createBodies(this.links.length, this.size);
      this.drag = null;
      this.suppressClickIndex = null;
      this.previousTime = performance.now();
      this.layer = document.createElement("div");
      this.layer.className = "floating-link-layer";
      this.layer.setAttribute("aria-label", "フローティングリンク");
      document.body.appendChild(this.layer);
      this.createLinks();
      this.animate = this.animate.bind(this);
      this.frameId = requestAnimationFrame(this.animate);
    }
async checkNewBadge(feedUrl, anchor, threshold) {
  try {
    const response = await fetch(feedUrl, { cache: "no-store" });
    if (!response.ok) return;
    const xml = new DOMParser().parseFromString(await response.text(), "application/xml");
    if (xml.getElementsByTagName("parsererror").length > 0) return;
    const published = xml.getElementsByTagNameNS("http://www.w3.org/2005/Atom", "published")[0]?.textContent;
    if (!published) return;
    const age = Date.now() - new Date(published).getTime();
    if (age < 0 || age > threshold * 24 * 60 * 60 * 1000) return;
    const badge = document.createElement("span");
    badge.className = "floating-link-new";
    badge.textContent = "NEW";
    anchor.appendChild(badge);
  } catch (error) {
    // 取得に失敗したらバッジを出さないだけにする
  }
}
    createLinks() {
      this.links.forEach((link, index) => {
        const anchor = document.createElement("a");
        anchor.className = "floating-link";
        anchor.href = link.href;
        anchor.target = link.target || "_self";
        anchor.style.width = `${this.size}px`;
        anchor.style.height = `${this.size}px`;
        if (link.target === "_blank") anchor.rel = "noreferrer";

        const image = document.createElement("img");
        image.src = link.imageSrc;
        image.alt = link.alt || "";
        image.draggable = false;
        anchor.appendChild(image);

        if (link.feed) this.checkNewBadge(link.feed, anchor, link.threshold_days);

        anchor.addEventListener("dragstart", (event) => event.preventDefault());
        anchor.addEventListener("click", (event) => {
          if (this.suppressClickIndex === index) {
            event.preventDefault();
            this.suppressClickIndex = null;
          }
        });
        anchor.addEventListener("pointerdown", (event) => this.startDrag(event, index));
        anchor.addEventListener("pointermove", (event) => this.moveDrag(event));
        anchor.addEventListener("pointerup", (event) => this.endDrag(event));
        anchor.addEventListener("pointercancel", (event) => this.endDrag(event));
        this.elements.push(anchor);
        this.layer.appendChild(anchor);
      });
    }

    startDrag(event, index) {
      if (event.button !== 0) return;
      const body = this.bodies[index];
      if (!body) return;
      event.currentTarget.setPointerCapture(event.pointerId);
      this.drag = {
        index,
        pointerId: event.pointerId,
        offsetX: event.clientX - body.x,
        offsetY: event.clientY - body.y,
        lastX: event.clientX,
        lastY: event.clientY,
        lastTime: performance.now(),
        startX: event.clientX,
        startY: event.clientY,
        moved: false,
      };
      body.vx = 0;
      body.vy = 0;
    }

    moveDrag(event) {
      const drag = this.drag;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const body = this.bodies[drag.index];
      const now = performance.now();
      const elapsed = Math.max((now - drag.lastTime) / 1000, 0.008);
      const maxX = Math.max(EDGE_GAP, window.innerWidth - this.size - EDGE_GAP);
      const maxY = Math.max(EDGE_GAP, window.innerHeight - this.size - EDGE_GAP);
      body.x = clamp(event.clientX - drag.offsetX, EDGE_GAP, maxX);
      body.y = clamp(event.clientY - drag.offsetY, EDGE_GAP, maxY);
      body.vx = clamp((event.clientX - drag.lastX) / elapsed, -MAX_THROW_SPEED, MAX_THROW_SPEED);
      body.vy = clamp((event.clientY - drag.lastY) / elapsed, -MAX_THROW_SPEED, MAX_THROW_SPEED);
      drag.lastX = event.clientX;
      drag.lastY = event.clientY;
      drag.lastTime = now;
      drag.moved = drag.moved || Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) > 5;
    }

    endDrag(event) {
      if (!this.drag || this.drag.pointerId !== event.pointerId) return;
      if (this.drag.moved) this.suppressClickIndex = this.drag.index;
      this.drag = null;
    }

    animate(time) {
      const dt = Math.min((time - this.previousTime) / 1000, 0.032);
      this.previousTime = time;
      const draggedIndex = this.drag ? this.drag.index : -1;
      const maxX = Math.max(EDGE_GAP, window.innerWidth - this.size - EDGE_GAP);
      const maxY = Math.max(EDGE_GAP, window.innerHeight - this.size - EDGE_GAP);

      this.bodies.forEach((body, index) => {
        if (index === draggedIndex) return;
        const drift = time * 0.0008 + index * 2.17;
        body.vx += Math.sin(drift) * 2.4 * dt;
        body.vy += Math.cos(drift * 0.86) * 2 * dt;
        body.x += body.vx * dt;
        body.y += body.vy * dt;
        if (body.x <= EDGE_GAP || body.x >= maxX) {
          body.x = clamp(body.x, EDGE_GAP, maxX);
          body.vx =
            Math.abs(body.vx) *
            (body.x <= EDGE_GAP ? WALL_BOUNCE_DAMPING : -WALL_BOUNCE_DAMPING);
        }
        if (body.y <= EDGE_GAP || body.y >= maxY) {
          body.y = clamp(body.y, EDGE_GAP, maxY);
          body.vy =
            Math.abs(body.vy) *
            (body.y <= EDGE_GAP ? WALL_BOUNCE_DAMPING : -WALL_BOUNCE_DAMPING);
        }
      });

      this.resolveCollisions(draggedIndex);
      this.bodies.forEach((body, index) => {
        this.elements[index].style.transform = `translate3d(${body.x}px, ${body.y}px, 0)`;
      });
      this.frameId = requestAnimationFrame(this.animate);
    }

    resolveCollisions(draggedIndex) {
      for (let first = 0; first < this.bodies.length; first += 1) {
        for (let second = first + 1; second < this.bodies.length; second += 1) {
          const a = this.bodies[first];
          const b = this.bodies[second];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const distance = Math.hypot(dx, dy) || 0.01;
          const minimumDistance = this.size * 0.9;
          if (distance >= minimumDistance) continue;
          const nx = dx / distance;
          const ny = dy / distance;
          const overlap = minimumDistance - distance;
          const aIsDragged = first === draggedIndex;
          const bIsDragged = second === draggedIndex;
          if (!aIsDragged) {
            a.x -= nx * overlap * (bIsDragged ? 1 : 0.5);
            a.y -= ny * overlap * (bIsDragged ? 1 : 0.5);
          }
          if (!bIsDragged) {
            b.x += nx * overlap * (aIsDragged ? 1 : 0.5);
            b.y += ny * overlap * (aIsDragged ? 1 : 0.5);
          }
          const relativeSpeed = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
          if (relativeSpeed >= 0) continue;
          const impulse = -relativeSpeed * 0.96;
          if (!aIsDragged) {
            a.vx -= impulse * nx;
            a.vy -= impulse * ny;
          }
          if (!bIsDragged) {
            b.vx += impulse * nx;
            b.vy += impulse * ny;
          }
        }
      }
    }

    destroy() {
      cancelAnimationFrame(this.frameId);
      this.layer.remove();
    }
  }

  window.FloatingLinkWidget = FloatingLinkWidget;
})();
