import { escapeHtml } from "../utils/formatters.js";
import { icons } from "../utils/icons.js";

const toastRegion = document.getElementById("toast-region");

export function showToast(message, type = "success", duration = 3800) {
  if (!toastRegion) return;

  while (toastRegion.children.length >= 3) {
    toastRegion.firstElementChild?.remove();
  }

  const toast = document.createElement("div");
  toast.className = "snackbar is-entering";
  toast.setAttribute("role", "status");
  toast.innerHTML = `
    <div class="snackbar-body">
      <span class="snackbar-dot is-${escapeHtml(type)}" aria-hidden="true"></span>
      <span>${escapeHtml(message)}</span>
    </div>
    <button type="button" class="snackbar-close" aria-label="Cerrar notificación">${icons.close}</button>
  `;

  toastRegion.appendChild(toast);

  requestAnimationFrame(() => {
    toast.classList.remove("is-entering");
  });

  let remaining = duration;
  let timerStart = Date.now();
  let timerId = setTimeout(dismiss, remaining);

  function dismiss() {
    clearTimeout(timerId);
    toast.classList.add("is-leaving");
    setTimeout(() => {
      toast.remove();
    }, 260);
  }

  toast.addEventListener("mouseenter", () => {
    clearTimeout(timerId);
    remaining -= Date.now() - timerStart;
  });

  toast.addEventListener("mouseleave", () => {
    timerStart = Date.now();
    timerId = setTimeout(dismiss, Math.max(800, remaining));
  });

  toast.querySelector(".snackbar-close")?.addEventListener("click", dismiss);
}
