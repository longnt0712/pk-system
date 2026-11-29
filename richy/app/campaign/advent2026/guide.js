"use strict";

const fullscreen = document.getElementById("fullscreen");
const slidePage = document.documentElement;

function updateFullscreenButton() {
    const active = Boolean(document.fullscreenElement) || slidePage.classList.contains("presentation-mode");
    fullscreen.textContent = active ? "Thoát toàn màn hình" : "Toàn màn hình";
    fullscreen.setAttribute("aria-pressed", String(active));
}

fullscreen.hidden = false;
updateFullscreenButton();
fullscreen.addEventListener("click", async () => {
    if (document.fullscreenElement) {
        await document.exitFullscreen();
    } else if (slidePage.classList.contains("presentation-mode")) {
        slidePage.classList.remove("presentation-mode");
    } else {
        try {
            await slidePage.requestFullscreen();
        } catch {
            slidePage.classList.add("presentation-mode");
        }
    }
    updateFullscreenButton();
});

document.addEventListener("fullscreenchange", updateFullscreenButton);
document.addEventListener("keydown", event => {
    if (event.key === "Escape" && slidePage.classList.contains("presentation-mode")) {
        slidePage.classList.remove("presentation-mode");
        updateFullscreenButton();
    }
});
