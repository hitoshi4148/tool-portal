const about = document.querySelector(".about");
const aboutButton = document.querySelector("#about-button");

aboutButton?.addEventListener("click", () => {
  const open = about.classList.toggle("is-open");
  aboutButton.setAttribute("aria-expanded", open ? "true" : "false");
});

document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || !about?.classList.contains("is-open")) {
    return;
  }
  about.classList.remove("is-open");
  aboutButton.setAttribute("aria-expanded", "false");
});
