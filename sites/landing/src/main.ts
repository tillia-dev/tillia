import "./style.css";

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
