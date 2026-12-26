/* =========================================================
   CafeHub Admin Panel — small progressive enhancements
   1) Mobile sidebar drawer
   2) Delete confirmation for forms with [data-confirm]
   3) Client-side image preview and upload hints
   ========================================================= */

(function () {
  "use strict";

  /* ---------- 1) Mobile sidebar ---------- */
  var sidebar = document.getElementById("admin-sidebar");
  var overlay = document.getElementById("admin-overlay");
  var toggleButton = document.querySelector("[data-sidebar-toggle]");

  function setSidebar(open) {
    if (!sidebar || !overlay || !toggleButton) return;

    sidebar.classList.toggle("is-open", open);
    overlay.classList.toggle("is-visible", open);
    document.body.classList.toggle("sidebar-open", open);
    toggleButton.setAttribute("aria-expanded", open ? "true" : "false");
    toggleButton.setAttribute("aria-label", open ? "بستن منوی مدیریت" : "باز کردن منوی مدیریت");
  }

  if (sidebar && overlay && toggleButton) {
    toggleButton.addEventListener("click", function () {
      setSidebar(!sidebar.classList.contains("is-open"));
    });

    overlay.addEventListener("click", function () {
      setSidebar(false);
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && sidebar.classList.contains("is-open")) {
        setSidebar(false);
        toggleButton.focus();
      }
    });

    // Close the drawer automatically when the layout switches to desktop.
    var desktopQuery = window.matchMedia("(min-width: 961px)");
    function handleDesktopChange(event) {
      if (event.matches) setSidebar(false);
    }

    if (desktopQuery.addEventListener) {
      desktopQuery.addEventListener("change", handleDesktopChange);
    } else if (desktopQuery.addListener) {
      desktopQuery.addListener(handleDesktopChange);
    }
  }

  /* ---------- 2) Delete confirmation ---------- */
  document.querySelectorAll("form[data-confirm]").forEach(function (form) {
    form.addEventListener("submit", function (event) {
      var message = form.getAttribute("data-confirm") || "آیا مطمئن هستید؟";
      if (!window.confirm(message)) {
        event.preventDefault();
      }
    });
  });

  /* ---------- 3) Image preview + client-side validation ---------- */
  var cafeForm = document.querySelector("[data-cafe-form]");
  var imageInput = document.querySelector("[data-image-input]");
  var imagePreview = document.getElementById("image-preview");
  var imagePreviewEmpty = document.getElementById("image-preview-empty");
  var imageError = document.getElementById("image-error");

  if (cafeForm && imageInput) {
    var maxSize = Number(cafeForm.getAttribute("data-max-size")) || 2 * 1024 * 1024;
    var allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
    var savedSrc = imagePreview ? imagePreview.getAttribute("src") || "" : "";
    var previewUrl = null;

    function showImageError(message) {
      if (!imageError) return;
      imageError.textContent = message;
      imageError.hidden = !message;
      imageInput.classList.toggle("is-invalid", Boolean(message));
    }

    function resetPreview() {
      // Back to the currently saved image (edit form) or the empty placeholder (new form).
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        previewUrl = null;
      }
      if (imagePreview) {
        imagePreview.src = savedSrc;
        imagePreview.hidden = !savedSrc;
        if (imagePreviewEmpty) imagePreviewEmpty.hidden = Boolean(savedSrc);
      }
    }

    imageInput.addEventListener("change", function () {
      var file = imageInput.files && imageInput.files[0];

      if (!file) {
        resetPreview();
        showImageError("");
        return;
      }

      if (allowedTypes.indexOf(file.type) === -1) {
        imageInput.value = "";
        resetPreview();
        showImageError("فقط تصاویر JPG، PNG، WebP و GIF مجاز هستند.");
        return;
      }

      if (file.size > maxSize) {
        imageInput.value = "";
        resetPreview();
        var maxMb = Math.round(maxSize / (1024 * 1024)).toLocaleString("fa-IR");
        showImageError("حجم تصویر نباید بیشتر از " + maxMb + " مگابایت باشد.");
        return;
      }

      showImageError("");

      if (imagePreview) {
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        previewUrl = URL.createObjectURL(file);
        imagePreview.src = previewUrl;
        imagePreview.hidden = false;
        if (imagePreviewEmpty) imagePreviewEmpty.hidden = true;
      }
    });
  }
})();
