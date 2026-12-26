/* =========================================================
   CafeHub — تعامل‌های ساده
   1) منوی موبایل
   2) اسکرول نرم و فعال‌شدن لینک منو
   3) پنجره جزئیات کافه
   ========================================================= */

(function () {
  "use strict";

  var prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  var desktopQuery = window.matchMedia("(min-width: 961px)");

  /* ---------- 1) منوی موبایل ---------- */
  var menuToggle = document.querySelector(".nav-toggle");
  var mobileMenu = document.getElementById("mobile-menu");

  function openMenu() {
    if (!menuToggle || !mobileMenu) return;
    mobileMenu.hidden = false;
    menuToggle.setAttribute("aria-expanded", "true");
    menuToggle.setAttribute("aria-label", "بستن منو");
  }

  function closeMenu() {
    if (!menuToggle || !mobileMenu || mobileMenu.hidden) return;
    mobileMenu.hidden = true;
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", "باز کردن منو");
  }

  if (menuToggle && mobileMenu) {
    menuToggle.addEventListener("click", function () {
      if (mobileMenu.hidden) {
        openMenu();
      } else {
        closeMenu();
      }
    });

    // بستن منو با کلید Escape
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && !mobileMenu.hidden) {
        closeMenu();
        menuToggle.focus();
      }
    });

    // بستن منو با کلیک بیرون از آن
    document.addEventListener("click", function (event) {
      if (mobileMenu.hidden) return;
      if (mobileMenu.contains(event.target) || menuToggle.contains(event.target)) return;
      closeMenu();
    });

    // اگر پنجره بزرگ شد، منوی موبایل بسته شود
    function handleDesktopChange(event) {
      if (event.matches) closeMenu();
    }

    if (desktopQuery.addEventListener) {
      desktopQuery.addEventListener("change", handleDesktopChange);
    } else if (desktopQuery.addListener) {
      desktopQuery.addListener(handleDesktopChange);
    }
  }

  /* ---------- 2) اسکرول نرم و لینک فعال منو ---------- */
  var navLinks = document.querySelectorAll(".nav__link, .mobile-menu__link");
  var sections = [
    document.getElementById("home"),
    document.getElementById("cafes"),
    document.getElementById("about"),
    document.getElementById("contact")
  ].filter(Boolean);
  var navLockUntil = 0;

  function setActiveLink(id) {
    navLinks.forEach(function (link) {
      var isActive = link.getAttribute("href") === "#" + id;
      link.classList.toggle("is-active", isActive);
      if (isActive) {
        link.setAttribute("aria-current", "location");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  }

  function updateActiveLink() {
    if (!sections.length) return;
    // در حین اسکرول نرمِ ناشی از کلیک روی لینک، لینک انتخاب‌شده فعال بماند
    if (Date.now() < navLockUntil) return;

    var currentId = sections[0].id;
    var scrollable = document.documentElement.scrollHeight - window.innerHeight > 2;
    var atBottom =
      scrollable && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;

    if (atBottom) {
      currentId = "contact";
    } else {
      var probe = window.scrollY + 160;
      sections.forEach(function (section) {
        var top = section.getBoundingClientRect().top + window.scrollY;
        if (top <= probe) currentId = section.id;
      });
    }

    setActiveLink(currentId);
  }

  document.querySelectorAll('a[href^="#"]').forEach(function (link) {
    link.addEventListener("click", function (event) {
      var hash = link.getAttribute("href");
      if (!hash || hash === "#") return;

      var target = document.querySelector(hash);
      if (!target) return;

      event.preventDefault();
      closeMenu();

      target.scrollIntoView({
        behavior: prefersReducedMotion.matches ? "auto" : "smooth",
        block: "start"
      });

      if (target.id) {
        setActiveLink(target.id);
        navLockUntil = Date.now() + 1000;
      }

      if (window.history && window.history.replaceState) {
        try {
          window.history.replaceState(null, "", hash);
        } catch (error) {
          /* در برخی مرورگرها در حالت file:// این کار مجاز نیست */
        }
      }
    });
  });

  var scrollTicking = false;
  window.addEventListener(
    "scroll",
    function () {
      if (scrollTicking) return;
      scrollTicking = true;
      window.requestAnimationFrame(function () {
        updateActiveLink();
        scrollTicking = false;
      });
    },
    { passive: true }
  );
  window.addEventListener("resize", updateActiveLink);
  window.addEventListener("load", updateActiveLink);
  updateActiveLink();

  /* ---------- 3) پنجره جزئیات کافه ---------- */
  /* اطلاعات هر کافه از data-attributeهای کارت همان کافه خوانده می‌شود
     (این مقادیر در سمت سرور از پایگاه داده در صفحه قرار می‌گیرند). */
  var modal = document.getElementById("cafe-modal");
  var detailButtons = document.querySelectorAll(".cafe-details");

  if (modal && detailButtons.length) {
    var modalImage = document.getElementById("modal-image");
    var modalTitle = document.getElementById("modal-title");
    var modalRating = document.getElementById("modal-rating");
    var modalDesc = document.getElementById("modal-desc");
    var modalAddress = document.getElementById("modal-address");
    var modalHours = document.getElementById("modal-hours");
    var modalSpecial = document.getElementById("modal-special");
    var modalClose = modal.querySelector(".cafe-modal__close");

    function closeModal() {
      document.body.classList.remove("modal-open");
      if (modal.open) modal.close();
    }

    function setFact(factId, valueId, value) {
      var fact = document.getElementById(factId);
      var valueElement = document.getElementById(valueId);
      if (valueElement) valueElement.textContent = value || "";
      if (fact) fact.hidden = !value;
    }

    detailButtons.forEach(function (button) {
      button.addEventListener("click", function () {
        var data = button.dataset;

        modalTitle.textContent = data.name || "";
        modalRating.textContent = data.rating || "";
        modalDesc.textContent = data.description || "";
        modalImage.src = data.image || "";
        modalImage.alt = data.imageAlt || "";

        setFact("modal-fact-address", "modal-address", data.address);
        setFact("modal-fact-hours", "modal-hours", data.hours);
        setFact("modal-fact-special", "modal-special", data.special);

        modal.showModal();
        document.body.classList.add("modal-open");
      });
    });

    // بستن با دکمه ضربدر
    if (modalClose) {
      modalClose.addEventListener("click", closeModal);
    }

    // بستن با کلیک روی پس‌زمینه تیره
    modal.addEventListener("click", function (event) {
      if (event.target === modal) closeModal();
    });

    // هر زمان پنجره بسته شد (دکمه، پس‌زمینه یا کلید Escape)
    modal.addEventListener("close", function () {
      document.body.classList.remove("modal-open");
    });
  }
})();
