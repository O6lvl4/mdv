// GeoJSON, TopoJSON and STL in a code fence, drawn here without a map service:
// a map is its shapes alone, and nothing about them leaves this machine.
"use strict";

(() => {
  const SVG = "http://www.w3.org/2000/svg";
  const fail = (pre, error) => {
    pre.prepend(`図にできませんでした: ${error.message}\n\n`);
  };

  // ── Maps ──

  // TopoJSON keeps borders once, as arcs that shapes refer to; ~i is arc i reversed.
  const fromTopology = (topology) => {
    const { scale = [1, 1], translate = [0, 0] } = topology.transform ?? {};
    const place = ([x, y]) => [x * scale[0] + translate[0], y * scale[1] + translate[1]];
    const arcs = topology.arcs.map((arc) => {
      let x = 0;
      let y = 0;
      return arc.map((p) => (topology.transform ? place([(x += p[0]), (y += p[1])]) : p));
    });
    const line = (ids) => ids.flatMap((i, n) => (i < 0 ? arcs[~i].toReversed() : arcs[i]).slice(n === 0 ? 0 : 1));
    const convert = {
      Point: (g) => place(g.coordinates), MultiPoint: (g) => g.coordinates.map(place),
      LineString: (g) => line(g.arcs), MultiLineString: (g) => g.arcs.map(line),
      Polygon: (g) => g.arcs.map(line), MultiPolygon: (g) => g.arcs.map((rings) => rings.map(line)),
    };
    const feature = (g) => g.type === "GeometryCollection"
      ? { type: "FeatureCollection", features: g.geometries.map(feature) }
      : { type: "Feature", properties: g.properties ?? {}, geometry: g.type && convert[g.type] ? { type: g.type, coordinates: convert[g.type](g) } : null };
    return { type: "FeatureCollection", features: Object.values(topology.objects).map(feature) };
  };

  const shapes = (node, properties = {}) => {
    switch (node?.type) {
      case "Topology": return shapes(fromTopology(node));
      case "FeatureCollection": return node.features.flatMap((f) => shapes(f));
      case "Feature": return shapes(node.geometry, node.properties ?? {});
      case "GeometryCollection": return node.geometries.flatMap((g) => shapes(g, properties));
      case "Point": return [{ points: [node.coordinates], lines: [], closed: false, properties }];
      case "MultiPoint": return [{ points: node.coordinates, lines: [], closed: false, properties }];
      case "LineString": return [{ points: [], lines: [node.coordinates], closed: false, properties }];
      case "MultiLineString": return [{ points: [], lines: node.coordinates, closed: false, properties }];
      case "Polygon": return [{ points: [], lines: node.coordinates, closed: true, properties }];
      case "MultiPolygon": return [{ points: [], lines: node.coordinates.flat(), closed: true, properties }];
      default: return [];
    }
  };

  const drawMap = (pre) => {
    const found = shapes(JSON.parse(pre.textContent));
    const mercator = ([lon, lat]) => [lon, -Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * Math.PI) / 360)) * (180 / Math.PI)];
    const all = found.flatMap((s) => [...s.points, ...s.lines.flat()]).map(mercator);
    if (all.length === 0) throw new Error("座標がありません");
    const [left, top] = [0, 1].map((k) => all.reduce((m, p) => Math.min(m, p[k]), Infinity));
    const [right, bottom] = [0, 1].map((k) => all.reduce((m, p) => Math.max(m, p[k]), -Infinity));
    const [width, height, edge] = [800, 420, 24];
    const scale = Math.min((width - edge * 2) / (right - left || 1), (height - edge * 2) / (bottom - top || 1));
    const at = (p) => {
      const [x, y] = mercator(p);
      return [width / 2 + (x - (left + right) / 2) * scale, height / 2 + (y - (top + bottom) / 2) * scale];
    };
    const svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
    svg.setAttribute("role", "img");
    const add = (name, attrs, properties) => {
      const node = document.createElementNS(SVG, name);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
      const text = Object.entries(properties).map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`).join("\n");
      if (text !== "") node.append(Object.assign(document.createElementNS(SVG, "title"), { textContent: text }));
      svg.append(node);
    };
    for (const { points, lines, closed, properties } of found) {
      const d = lines.map((l) => `M${l.map((p) => at(p).map((n) => n.toFixed(2)).join(" ")).join("L")}${closed ? "Z" : ""}`).join("");
      const style = `fill: ${closed ? "color-mix(in srgb, var(--link) 18%, transparent)" : "none"}; stroke: var(--link); stroke-width: 1.5; fill-rule: evenodd`;
      if (d !== "") add("path", { d, style }, properties);
      for (const p of points) {
        const [cx, cy] = at(p);
        add("circle", { cx, cy, r: 5, style: "fill: var(--link); stroke: var(--bg); stroke-width: 1.5" }, properties);
      }
    }
    pre.replaceWith(svg);
  };

  // ── Solids ──

  const drawSolid = (pre) => {
    const numbers = [...pre.textContent.matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].map((m) => [+m[1], +m[2], +m[3]]);
    if (numbers.length < 3 || numbers.flat().some(Number.isNaN)) throw new Error("ASCII 形式の STL ではありません");
    const low = [0, 1, 2].map((k) => numbers.reduce((m, p) => Math.min(m, p[k]), Infinity));
    const high = [0, 1, 2].map((k) => numbers.reduce((m, p) => Math.max(m, p[k]), -Infinity));
    const size = Math.hypot(...high.map((h, k) => h - low[k])) || 1;
    const points = numbers.map((p) => p.map((v, k) => (v - (low[k] + high[k]) / 2) / size));
    const canvas = Object.assign(document.createElement("canvas"), { ariaLabel: "3D モデル（ドラッグで回す）" });
    pre.replaceWith(canvas);
    let [turn, tilt] = [-0.6, 0.5];
    const paint = () => {
      const ratio = devicePixelRatio;
      const [w, h] = [canvas.clientWidth, canvas.clientHeight];
      Object.assign(canvas, { width: w * ratio, height: h * ratio });
      const pen = canvas.getContext("2d");
      pen.scale(ratio, ratio);
      const [ct, st, cl, sl] = [Math.cos(turn), Math.sin(turn), Math.cos(tilt), Math.sin(tilt)];
      const view = points.map(([x, y, z]) => {
        const [a, b] = [x * ct - y * st, x * st + y * ct];
        return [a, b * sl + z * cl, b * cl - z * sl];
      });
      const faces = [];
      for (let i = 0; i + 2 < view.length; i += 3) {
        const [p, q, r] = view.slice(i, i + 3);
        const u = q.map((v, k) => v - p[k]);
        const v = r.map((c, k) => c - p[k]);
        const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const light = Math.abs(normal[0] * 0.3 + normal[1] * 0.6 - normal[2] * 0.74) / (Math.hypot(...normal) || 1);
        faces.push({ corners: [p, q, r], depth: p[2] + q[2] + r[2], light });
      }
      const link = getComputedStyle(canvas).getPropertyValue("--link");
      const scale = Math.min(w, h) * 0.95;
      // The farthest first, so the near ones cover them.
      for (const { corners, light } of faces.sort((a, b) => b.depth - a.depth)) {
        pen.beginPath();
        for (const [x, y] of corners) pen.lineTo(w / 2 + x * scale, h / 2 - y * scale);
        pen.closePath();
        pen.fillStyle = pen.strokeStyle = `color-mix(in srgb, ${link} ${Math.round(35 + light * 60)}%, ${light > 0.5 ? "white" : "black"})`;
        pen.fill();
        pen.stroke();
      }
    };
    canvas.onpointerdown = (e) => canvas.setPointerCapture(e.pointerId);
    canvas.onpointermove = (e) => {
      if (!canvas.hasPointerCapture(e.pointerId)) return;
      turn += e.movementX * 0.01;
      tilt = Math.max(-1.5, Math.min(1.5, tilt + e.movementY * 0.01));
      paint();
    };
    new ResizeObserver(paint).observe(canvas);
    document.addEventListener("mdv:theme", paint);
  };

  for (const pre of document.querySelectorAll("pre[data-figure]")) {
    try {
      (pre.dataset.figure === "stl" ? drawSolid : drawMap)(pre);
    } catch (error) {
      fail(pre, error);
    }
  }
})();
