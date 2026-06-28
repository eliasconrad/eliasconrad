const languageSwitch = document.querySelector("[data-language-switch]");
const translatableItems = document.querySelectorAll("[data-i18n]");
const metaDescription = document.querySelector('meta[name="description"]');
const menuToggle = document.querySelector(".menu-toggle");

const metaCopy = {
  de: "Elias Conrad baut Marken-Websites und digitale Güter für lokale Businesses, Projekte und moderne Marken.",
  en: "Elias Conrad builds brand websites and digital goods for local businesses, projects, and modern brands.",
};

function setLanguage(language) {
  const nextLanguage = language === "en" ? "en" : "de";

  document.documentElement.lang = nextLanguage;
  document.title = nextLanguage === "en" ? "Elias Conrad - Websites" : "Elias Conrad";

  if (metaDescription) {
    metaDescription.setAttribute("content", metaCopy[nextLanguage]);
  }

  translatableItems.forEach((item) => {
    const translation = item.dataset[nextLanguage];
    if (translation) {
      item.innerHTML = translation;
    }
  });

  if (languageSwitch) {
    languageSwitch.textContent = nextLanguage === "en" ? "EN / DE" : "DE / EN";
    languageSwitch.setAttribute(
      "aria-label",
      nextLanguage === "en" ? "Switch to German" : "Auf Englisch umschalten",
    );
  }

  localStorage.setItem("site-language", nextLanguage);
}

const savedLanguage = localStorage.getItem("site-language");
setLanguage(savedLanguage || "de");

if (languageSwitch) {
  languageSwitch.addEventListener("click", () => {
    const nextLanguage = document.documentElement.lang === "de" ? "en" : "de";
    setLanguage(nextLanguage);

    if (menuToggle) {
      menuToggle.checked = false;
    }
  });
}
