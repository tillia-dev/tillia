const root = document.documentElement;

// Show the headline once its fonts are in, so it never re-flows from a fallback.
// Capped, so a slow font never hides the page.
Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 800))]).then(() =>
  root.classList.add("fonts-ready"),
);

// Fade the painting in only once it can paint in one go, not top-down.
const hero = document.querySelector<HTMLImageElement>(".hero-img");
if (hero) {
  const show = () => hero.classList.add("loaded");
  if (hero.complete) hero.decode().then(show, show);
  else hero.addEventListener("load", () => hero.decode().then(show, show), { once: true });
  hero.addEventListener("error", show, { once: true });
}

// Phone menu: close it after a link is followed.
const menu = document.querySelector<HTMLDetailsElement>(".menu");
menu?.addEventListener("click", (e) => {
  if ((e.target as Element).closest("a")) menu.open = false;
});

// It also closes on Escape and when focus moves past it.
menu?.addEventListener("focusout", (e) => {
  if (e.relatedTarget && !menu.contains(e.relatedTarget as Node)) menu.open = false;
});
menu?.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  menu.open = false;
  menu.querySelector("summary")?.focus();
});

// Only animate the pictures that are on screen.
const visuals = document.querySelectorAll(".feature-visual");
const io = new IntersectionObserver((entries) => {
  for (const e of entries) e.target.classList.toggle("in-view", e.isIntersecting);
});
for (const v of visuals) io.observe(v);

// "Copy" next to the agent prompt.
for (const button of document.querySelectorAll<HTMLButtonElement>("[data-copy]")) {
  button.addEventListener("click", async () => {
    const text = document.getElementById(button.dataset.copy ?? "")?.textContent ?? "";
    try {
      await navigator.clipboard.writeText(text.trim());
      button.textContent = "Copied";
    } catch {
      button.textContent = "Select and copy";
    }
    setTimeout(() => (button.textContent = "Copy"), 2000);
  });
}

// Plays each `.once` picture the first time it is properly in view.
const once = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add("played");
      once.unobserve(e.target);
    }
  },
  { rootMargin: "0px 0px -25% 0px" },
);
for (const el of document.querySelectorAll(".once")) once.observe(el);

// Questions slide open and shut. Without JS (or with reduced motion) they still open, just at once.
const still = matchMedia("(prefers-reduced-motion: reduce)");
const EASE = "cubic-bezier(0.3, 0.7, 0.2, 1)";
for (const item of document.querySelectorAll<HTMLDetailsElement>(".faq details")) {
  const summary = item.querySelector("summary");
  const answer = item.querySelector("p");
  let running: Animation | undefined;
  summary?.addEventListener("click", (e) => {
    if (still.matches) return;
    e.preventDefault();
    const from = item.offsetHeight;
    const opening = !item.open || item.classList.contains("closing");
    running?.cancel();
    item.classList.toggle("closing", !opening);
    item.open = true;
    const to = opening ? item.offsetHeight : summary.offsetHeight + 1;
    item.style.overflow = "hidden";
    running = item.animate({ height: [`${from}px`, `${to}px`] }, { duration: 380, easing: EASE });
    answer?.animate(
      opening
        ? { opacity: [0, 1], transform: ["translateY(-10px)", "none"] }
        : { opacity: [1, 0], transform: ["none", "translateY(-10px)"] },
      { duration: opening ? 380 : 200, easing: EASE, fill: "forwards" },
    );
    running.onfinish = () => {
      item.style.overflow = "";
      if (!opening) item.open = false;
      item.classList.remove("closing");
      // Let go of the faded-out text, or find-in-page would open an empty answer.
      for (const a of answer?.getAnimations() ?? []) a.cancel();
    };
  });
}
