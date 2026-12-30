const MIN_SCALE = 0.3;
const MAX_SCALE = 8;
const ZOOM_FACTOR = 0.08;
const DIAGRAM_PADDING = 12;
// Keeps small diagrams from being blown up far past a comfortable text size.
const MAX_FIT_SCALE = 0.9;
const MAX_FIT_SCALE_EXPANDED = 2;
const interactionControllers = new WeakMap<HTMLElement, AbortController>();
const fullscreenPlaceholders = new WeakMap<HTMLElement, Comment>();
const fallbackScrollStates = new WeakMap<HTMLElement, {
  scrollY: number;
  bodyHadStyle: boolean;
  bodyPosition: string;
  bodyTop: string;
  bodyWidth: string;
}>();
let mermaidPromise: Promise<(typeof import("mermaid"))["default"]> | undefined;

// One palette per site theme, so diagram sources stay free of theme colors. Accent
// classes in the Markdown only set a stroke that is legible on both.
const LIGHT_THEME = {
  darkMode: false,
  fontSize: "20px",
  background: "#f7f7f9",
  textColor: "#0f172a",
  titleColor: "#334155",
  mainBkg: "#ffffff",
  primaryColor: "#ffffff",
  primaryTextColor: "#0f172a",
  primaryBorderColor: "#64748b",
  nodeBorder: "#64748b",
  nodeTextColor: "#0f172a",
  lineColor: "#475569",
  clusterBkg: "#e9eef5",
  clusterBorder: "#94a3b8",
  edgeLabelBackground: "#f7f7f9",
};
const DARK_THEME = {
  darkMode: true,
  fontSize: "20px",
  background: "#0d1117",
  textColor: "#f1f5f9",
  titleColor: "#cbd5e1",
  mainBkg: "#1e293b",
  primaryColor: "#1e293b",
  primaryTextColor: "#f1f5f9",
  primaryBorderColor: "#64748b",
  nodeBorder: "#64748b",
  nodeTextColor: "#f1f5f9",
  lineColor: "#94a3b8",
  clusterBkg: "#131b2a",
  clusterBorder: "#475569",
  edgeLabelBackground: "#0d1117",
};

type ViewBox = { x: number; y: number; width: number; height: number };

function loadMermaid() {
  mermaidPromise ??= import("mermaid").then((module) => module.default);
  return mermaidPromise;
}

function controlButton(action: string, label: string, icon: string) {
  return `
    <button type="button" class="mermaid-btn" data-action="${action}" title="${label}" aria-label="${label}">
      ${icon}
    </button>`;
}

function createChrome(wrapper: HTMLElement) {
  const chrome = document.createElement("div");
  chrome.className = "mermaid-chrome";
  chrome.innerHTML = `
    <div class="mermaid-window-controls" aria-label="Diagram window controls">
      <button type="button" class="mermaid-window-control mermaid-window-close" data-window-action="close" title="Exit fullscreen" aria-label="Exit fullscreen" disabled><span aria-hidden="true">×</span></button>
      <button type="button" class="mermaid-window-control mermaid-window-minimize" data-window-action="minimize" title="Minimize diagram" aria-label="Minimize diagram" disabled><span aria-hidden="true">−</span></button>
      <button type="button" class="mermaid-window-control mermaid-window-maximize" data-window-action="maximize" title="Enter fullscreen" aria-label="Enter fullscreen" aria-pressed="false"><span aria-hidden="true">+</span></button>
    </div>
    <div class="mermaid-title" aria-hidden="true">
      <svg viewBox="0 0 24 24"><path d="M4 6.5h6l2 2h8v9H4z"/><path d="M8 12h8M8 15h5"/></svg>
      <span>Diagram</span>
    </div>
    <div class="mermaid-controls" role="toolbar" aria-label="Diagram controls">
      <output class="mermaid-scale" aria-label="Zoom level">100%</output>
      ${controlButton("zoom-out", "Zoom out", '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 12h14"/></svg>')}
      ${controlButton("zoom-in", "Zoom in", '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>')}
      ${controlButton("reset", "Fit diagram", '<svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"/></svg>')}
      <span class="mermaid-control-divider" aria-hidden="true"></span>
      <button type="button" class="mermaid-btn mermaid-copy-btn" data-action="copy" title="Copy Mermaid source" aria-label="Copy Mermaid source">
        <svg aria-hidden="true" viewBox="0 0 24 24"><rect x="8" y="8" width="11" height="11" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>
      </button>
      ${controlButton("fullscreen", "Enter fullscreen", '<svg class="mermaid-enter-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"/></svg><svg class="mermaid-exit-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M3 8h5V3M21 8h-5V3M3 16h5v5M21 16h-5v5"/></svg>')}
    </div>`;
  wrapper.prepend(chrome);
}

function setFullscreenState(wrapper: HTMLElement, active: boolean) {
  const maximizeButton = wrapper.querySelector<HTMLButtonElement>("[data-window-action='maximize']");
  const fullscreenButton = wrapper.querySelector<HTMLButtonElement>("[data-action='fullscreen']");
  if (maximizeButton) {
    const label = active ? "Restore diagram" : "Enter fullscreen";
    maximizeButton.ariaLabel = label;
    maximizeButton.title = label;
    maximizeButton.setAttribute("aria-pressed", String(active));
  }
  if (fullscreenButton) {
    const label = active ? "Exit fullscreen" : "Enter fullscreen";
    fullscreenButton.ariaLabel = label;
    fullscreenButton.title = label;
    fullscreenButton.setAttribute("aria-pressed", String(active));
  }
  wrapper.querySelectorAll<HTMLButtonElement>("[data-window-action='close'], [data-window-action='minimize']")
    .forEach((control) => { control.disabled = !active; });
}

function isExpanded(wrapper: HTMLElement) {
  return document.fullscreenElement === wrapper || wrapper.classList.contains("mermaid-expanded");
}

function useFullscreenFallback() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent)
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function expandDiagram(wrapper: HTMLElement) {
  const scrollY = window.scrollY;
  const placeholder = document.createComment("mermaid-fullscreen-placeholder");
  wrapper.before(placeholder);
  fullscreenPlaceholders.set(wrapper, placeholder);
  fallbackScrollStates.set(wrapper, {
    scrollY,
    bodyHadStyle: document.body.hasAttribute("style"),
    bodyPosition: document.body.style.position,
    bodyTop: document.body.style.top,
    bodyWidth: document.body.style.width,
  });
  document.body.style.position = "fixed";
  document.body.style.top = `-${scrollY}px`;
  document.body.style.width = "100%";
  document.body.append(wrapper);
  wrapper.classList.add("mermaid-expanded");
  document.documentElement.classList.add("mermaid-overlay-open");
  setFullscreenState(wrapper, true);
  wrapper.dispatchEvent(new Event("mermaid:expanded"));
}

function collapseDiagram(wrapper: HTMLElement) {
  wrapper.classList.remove("mermaid-expanded");
  document.documentElement.classList.remove("mermaid-overlay-open");
  const placeholder = fullscreenPlaceholders.get(wrapper);
  if (placeholder?.parentNode) placeholder.replaceWith(wrapper);
  fullscreenPlaceholders.delete(wrapper);
  const scrollState = fallbackScrollStates.get(wrapper);
  if (scrollState) {
    document.body.style.position = scrollState.bodyPosition;
    document.body.style.top = scrollState.bodyTop;
    document.body.style.width = scrollState.bodyWidth;
    if (!scrollState.bodyHadStyle && !document.body.getAttribute("style")) {
      document.body.removeAttribute("style");
    }
    window.scrollTo(0, scrollState.scrollY);
  }
  fallbackScrollStates.delete(wrapper);
  setFullscreenState(wrapper, false);
}

async function restoreDiagram(wrapper: HTMLElement) {
  if (document.fullscreenElement === wrapper) {
    await document.exitFullscreen();
  } else if (wrapper.classList.contains("mermaid-expanded")) {
    collapseDiagram(wrapper);
  }
}

async function toggleFullscreen(wrapper: HTMLElement) {
  if (isExpanded(wrapper)) {
    await restoreDiagram(wrapper);
    return;
  }

  if (useFullscreenFallback()) {
    expandDiagram(wrapper);
    return;
  }

  try {
    await wrapper.requestFullscreen();
    if (document.fullscreenElement !== wrapper) throw new Error("Fullscreen was not activated");
    setFullscreenState(wrapper, true);
  } catch {
    expandDiagram(wrapper);
  }
}

async function copySource(wrapper: HTMLElement, button: HTMLButtonElement) {
  try {
    await navigator.clipboard.writeText(wrapper.dataset.mermaidSource ?? "");
  } catch (error) {
    console.warn("Failed to copy Mermaid source:", error);
    return;
  }
  button.classList.add("mermaid-copy-success");
  button.ariaLabel = "Mermaid source copied";
  button.title = "Mermaid source copied";
  window.setTimeout(() => {
    button.classList.remove("mermaid-copy-success");
    button.ariaLabel = "Copy Mermaid source";
    button.title = "Copy Mermaid source";
  }, 1600);
}

function setupInteraction(wrapper: HTMLElement) {
  interactionControllers.get(wrapper)?.abort();
  const controller = new AbortController();
  interactionControllers.set(wrapper, controller);
  const options = { signal: controller.signal };

  const stage = wrapper.querySelector<HTMLElement>(".mermaid-stage");
  const svg = stage?.querySelector<SVGSVGElement>("svg");
  if (!stage || !svg) return;
  const diagramStage = stage;
  const diagramSvg = svg;
  const scaleOutput = wrapper.querySelector<HTMLOutputElement>(".mermaid-scale");

  const content = readContentBox(diagramSvg);
  let zoom = 1;
  let centerX = content.x + content.width / 2;
  let centerY = content.y + content.height / 2;

  // Mermaid caps the SVG with an inline max-width, which leaves it narrower than
  // the stage in fullscreen and breaks the screen-to-diagram coordinate mapping.
  diagramSvg.removeAttribute("width");
  diagramSvg.removeAttribute("height");
  diagramSvg.style.maxWidth = "none";
  diagramSvg.style.display = "block";

  // The viewBox always matches the stage aspect ratio, so one diagram unit maps to
  // the same number of screen pixels on both axes and panning tracks the pointer.
  function pixelsPerUnit(rect: DOMRect) {
    const maxFit = isExpanded(wrapper) ? MAX_FIT_SCALE_EXPANDED : MAX_FIT_SCALE;
    return Math.min(rect.width / content.width, rect.height / content.height, maxFit) * zoom;
  }

  function applyView() {
    const rect = diagramStage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const scale = pixelsPerUnit(rect);
    const width = rect.width / scale;
    const height = rect.height / scale;
    diagramSvg.setAttribute("viewBox", `${centerX - width / 2} ${centerY - height / 2} ${width} ${height}`);
    if (scaleOutput) scaleOutput.value = `${Math.round(zoom * 100)}%`;
  }

  function resetView() {
    zoom = 1;
    centerX = content.x + content.width / 2;
    centerY = content.y + content.height / 2;
    applyView();
  }

  // Keeps the diagram point under `from` pinned beneath `to` while zooming by `factor`.
  function zoomAround(fromX: number, fromY: number, toX: number, toY: number, factor: number) {
    const rect = diagramStage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const before = pixelsPerUnit(rect);
    const pointX = centerX + (fromX - rect.left - rect.width / 2) / before;
    const pointY = centerY + (fromY - rect.top - rect.height / 2) / before;
    zoom = Math.max(MIN_SCALE, Math.min(MAX_SCALE, zoom * factor));
    const after = pixelsPerUnit(rect);
    centerX = pointX - (toX - rect.left - rect.width / 2) / after;
    centerY = pointY - (toY - rect.top - rect.height / 2) / after;
    applyView();
  }

  function zoomCenter(factor: number) {
    const rect = diagramStage.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    zoomAround(x, y, x, y, factor);
  }

  const pointers = new Map<number, { x: number; y: number }>();
  let gesture = { x: 0, y: 0, distance: 0 };

  function gestureSnapshot() {
    const points = [...pointers.values()];
    if (!points.length) return { x: 0, y: 0, distance: 0 };
    if (points.length === 1) return { x: points[0].x, y: points[0].y, distance: 0 };
    const [a, b] = points;
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, distance: Math.hypot(a.x - b.x, a.y - b.y) };
  }

  function releasePointer(event: PointerEvent) {
    if (!pointers.delete(event.pointerId)) return;
    gesture = gestureSnapshot();
    if (!pointers.size) wrapper.classList.remove("mermaid-grabbing");
  }

  diagramStage.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    diagramStage.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    gesture = gestureSnapshot();
    wrapper.classList.add("mermaid-grabbing");
    event.preventDefault();
  }, options);
  diagramStage.addEventListener("pointermove", (event) => {
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const next = gestureSnapshot();
    const factor = gesture.distance && next.distance ? next.distance / gesture.distance : 1;
    zoomAround(gesture.x, gesture.y, next.x, next.y, factor);
    gesture = next;
  }, options);
  diagramStage.addEventListener("pointerup", releasePointer, options);
  diagramStage.addEventListener("pointercancel", releasePointer, options);
  diagramStage.addEventListener("lostpointercapture", releasePointer, options);

  diagramStage.addEventListener("wheel", (event) => {
    event.preventDefault();
    // One mouse-wheel notch zooms one step; smaller trackpad deltas zoom proportionally.
    const steps = event.deltaMode === WheelEvent.DOM_DELTA_PIXEL
      ? Math.max(-1, Math.min(1, event.deltaY / 100))
      : Math.sign(event.deltaY);
    zoomAround(event.clientX, event.clientY, event.clientX, event.clientY, (1 + ZOOM_FACTOR) ** -steps);
  }, { ...options, passive: false });
  diagramStage.addEventListener("dblclick", resetView, options);

  const resizeObserver = new ResizeObserver(applyView);
  resizeObserver.observe(diagramStage);
  controller.signal.addEventListener("abort", () => resizeObserver.disconnect());

  wrapper.querySelectorAll<HTMLButtonElement>("[data-action]").forEach((button) => {
    button.onclick = () => {
      const action = button.dataset.action;
      if (action === "zoom-in") zoomCenter(1 / (1 - ZOOM_FACTOR * 3));
      if (action === "zoom-out") zoomCenter(1 / (1 + ZOOM_FACTOR * 3));
      if (action === "reset") resetView();
      if (action === "copy") void copySource(wrapper, button);
      if (action === "fullscreen") void toggleFullscreen(wrapper);
    };
  });

  wrapper.querySelectorAll<HTMLButtonElement>("[data-window-action]").forEach((button) => {
    button.onclick = () => {
      const action = button.dataset.windowAction;
      if (action === "maximize") void toggleFullscreen(wrapper);
      if ((action === "close" || action === "minimize") && isExpanded(wrapper)) void restoreDiagram(wrapper);
    };
  });

  document.addEventListener("fullscreenchange", () => {
    setFullscreenState(wrapper, document.fullscreenElement === wrapper);
    if (document.fullscreenElement === wrapper) resetView();
  }, options);
  wrapper.addEventListener("mermaid:expanded", resetView, options);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && isExpanded(wrapper)) {
      void restoreDiagram(wrapper);
    }
  }, options);

  applyView();
}

function readContentBox(svg: SVGSVGElement): ViewBox {
  const viewBox = svg.viewBox.baseVal;
  if (viewBox?.width && viewBox.height) {
    return {
      x: viewBox.x - DIAGRAM_PADDING,
      y: viewBox.y - DIAGRAM_PADDING,
      width: viewBox.width + 2 * DIAGRAM_PADDING,
      height: viewBox.height + 2 * DIAGRAM_PADDING,
    };
  }
  const bounds = svg.getBBox();
  return {
    x: bounds.x,
    y: bounds.y,
    width: bounds.width || svg.clientWidth || 1,
    height: bounds.height || svg.clientHeight || 1,
  };
}

async function initializeMermaid() {
  const mermaid = await loadMermaid();
  mermaid.initialize({
    startOnLoad: false,
    theme: "base",
    themeVariables: document.documentElement.classList.contains("dark") ? DARK_THEME : LIGHT_THEME,
    // Mermaid 12 defaults to the ELK layout, the "neo" look and narrower flowchart
    // labels; pin the v11 appearance.
    layout: "dagre",
    look: "classic",
    flowchart: {
      look: "classic",
      wrappingWidth: 400,
      minNodeWidth: 0,
      nodeSpacing: 22,
      rankSpacing: 32,
      groupTitlePosition: "top-left",
    },
    securityLevel: "strict",
    fontFamily: "trebuchet ms, sans-serif",
  });
  return mermaid;
}

async function renderDiagrams() {
  try {
    const blocks = document.querySelectorAll<HTMLElement>('pre[data-language="mermaid"]');
    if (!blocks.length) return;
    const mermaid = await initializeMermaid();

    for (const [index, block] of [...blocks].entries()) {
      const source = block.textContent?.trim() ?? "";
      try {
        const result = await mermaid.render(`mermaid-${Date.now()}-${index}`, source);
        const wrapper = document.createElement("div");
        wrapper.className = "mermaid-wrapper";
        wrapper.dataset.mermaidSource = source;
        wrapper.innerHTML = `<div class="mermaid-stage">${result.svg}</div>`;
        createChrome(wrapper);
        const codeWrapper = block.parentElement?.classList.contains("code-block-wrapper")
          ? block.parentElement
          : null;
        (codeWrapper ?? block).replaceWith(wrapper);
        setupInteraction(wrapper);
      } catch (error) {
        console.error("Mermaid render error:", error);
      }
    }
  } catch (error) {
    console.error("Mermaid failed to load:", error);
  } finally {
    // Any block that could not be rendered falls back to showing its source.
    document.documentElement.classList.remove("mermaid-pending");
  }
}

async function rerenderDiagrams() {
  const wrappers = document.querySelectorAll<HTMLElement>(".mermaid-wrapper[data-mermaid-source]");
  if (!wrappers.length) return;
  const mermaid = await initializeMermaid();

  for (const [index, wrapper] of [...wrappers].entries()) {
    const source = wrapper.dataset.mermaidSource ?? "";
    try {
      const result = await mermaid.render(`mermaid-theme-${Date.now()}-${index}`, source);
      const stage = wrapper.querySelector<HTMLElement>(".mermaid-stage");
      if (!stage) continue;
      stage.innerHTML = result.svg;
      setupInteraction(wrapper);
    } catch (error) {
      console.error("Mermaid re-render error:", error);
    }
  }
}

let renderedDarkMode = document.documentElement.classList.contains("dark");
const themeObserver = new MutationObserver(() => {
  const isDark = document.documentElement.classList.contains("dark");
  if (isDark === renderedDarkMode) return;
  renderedDarkMode = isDark;
  void rerenderDiagrams();
});

function setup() {
  void renderDiagrams();
  themeObserver.disconnect();
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
}

if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", setup, { once: true });
else setup();
document.addEventListener("astro:after-swap", setup);