(function ($) {
    "use strict";

    // Hide preloader spinner immediately
    var spinner = function () {
        setTimeout(function () {
            if ($('#spinner').length > 0) {
                $('#spinner').removeClass('show');
            }
        }, 1);
    };
    spinner();

    window.handleHeaderLogout = function () {};

    // Normalize path for active link matching on both clean URLs (/projects) and .html (/projects.html)
    function normalizePage(pathStr) {
        if (!pathStr) return "index";
        var clean = pathStr.split("?")[0].split("#")[0];
        var last = clean.split("/").pop() || "index";
        return last.replace(/\.html$/i, "") || "index";
    }

    // Load centralized header component into #site-header
    if ($('#site-header').length > 0) {
        $('#site-header').load('header.html?v=20261125', function () {
            var currentPage = normalizePage(window.location.pathname);
            $('#main-nav-links a').each(function () {
                var href = $(this).attr('href') || '';
                if (href.indexOf('#') !== -1 && href.indexOf('index.html#') === 0) {
                    $(this).removeClass('active');
                    return;
                }
                var targetPage = normalizePage(href);
                if (targetPage === currentPage) {
                    $(this).addClass('active');
                } else {
                    $(this).removeClass('active');
                }
            });

            if (window.i18nEngine && typeof window.i18nEngine.setLanguage === 'function') {
                window.i18nEngine.setLanguage(window.i18nEngine.getCurrentLang());
            }
            document.dispatchEvent(new Event("header:loaded"));
        });
    }

    // Load centralized footer component into #site-footer
    if ($('#site-footer').length > 0) {
        $('#site-footer').load('footer.html?v=20261125', function () {
            if (window.i18nEngine && typeof window.i18nEngine.setLanguage === 'function') {
                window.i18nEngine.setLanguage(window.i18nEngine.getCurrentLang());
            }
        });
    }

    // Back to top button visibility & smooth scroll
    var backTop = document.querySelector(".back-to-top");
    var sentinel = document.getElementById("main-content") || document.querySelector(".hero-banner");
    if (backTop && sentinel && "IntersectionObserver" in window) {
        var io = new IntersectionObserver(function (entries) {
            if (entries[0] && entries[0].isIntersecting) {
                backTop.classList.remove("is-visible");
            } else {
                backTop.classList.add("is-visible");
            }
        }, { threshold: 0 });
        io.observe(sentinel);
    } else if (backTop) {
        backTop.classList.add("is-visible");
    }

    $(".back-to-top").on("click", function (event) {
        event.preventDefault();
        window.scrollTo({ top: 0, behavior: "smooth" });
    });

    function escapeHtml(str) {
        return String(str || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    /**
     * Global Civic Toast Notification System
     * @param {Object} opts
     * @param {string} opts.title - Primary toast heading
     * @param {string} opts.message - Detailed notification text
     * @param {string} [opts.kicker] - Optional uppercase institutional kicker
     * @param {string} [opts.referenceCode] - Optional monospace reference / DPR / Docket code badge
     * @param {'success'|'error'|'info'} [opts.type='success'] - Toast style variant
     * @param {number} [opts.duration=6500] - Auto-dismiss duration in ms
     */
    window.showCivicToast = function (opts) {
        var options = opts || {};
        var type = options.type || "success";
        var title = options.title || "Submission Confirmed";
        var message = options.message || "";
        var kicker = options.kicker || "District CSR Facilitation Cell";
        var referenceCode = options.referenceCode || "";
        var duration = typeof options.duration === "number" ? options.duration : 6500;

        var container = document.getElementById("civic-toast-container");
        if (!container) {
            container = document.createElement("div");
            container.id = "civic-toast-container";
            container.className = "civic-toast-container";
            container.setAttribute("aria-live", "polite");
            container.setAttribute("aria-atomic", "false");
            document.body.appendChild(container);
        }

        var iconClass =
            type === "success"
                ? "bi-check-circle-fill"
                : type === "error"
                ? "bi-exclamation-triangle-fill"
                : "bi-info-circle-fill";

        var toastEl = document.createElement("div");
        toastEl.className = "civic-toast civic-toast--" + type;
        toastEl.setAttribute("role", type === "error" ? "alert" : "status");

        var refHtml = referenceCode
            ? '<div class="civic-toast-ref">' + escapeHtml(referenceCode) + "</div>"
            : "";

        toastEl.innerHTML =
            '<div class="civic-toast-header">' +
                '<div class="civic-toast-title-wrap">' +
                    '<i class="bi ' + iconClass + ' civic-toast-icon" aria-hidden="true"></i>' +
                    '<div>' +
                        '<span class="civic-toast-kicker">' + escapeHtml(kicker) + '</span>' +
                        '<h4 class="civic-toast-title">' + escapeHtml(title) + '</h4>' +
                    '</div>' +
                '</div>' +
                '<button type="button" class="civic-toast-close" aria-label="Dismiss notification">' +
                    '<i class="bi bi-x-lg" aria-hidden="true"></i>' +
                '</button>' +
            '</div>' +
            '<p class="civic-toast-body">' + escapeHtml(message) + '</p>' +
            refHtml +
            '<div class="civic-toast-progress" style="transition-duration: ' + duration + 'ms;"></div>';

        container.appendChild(toastEl);

        // Trigger entrance animation and progress bar shrink
        requestAnimationFrame(function () {
            toastEl.classList.add("is-visible");
            var progressEl = toastEl.querySelector(".civic-toast-progress");
            if (progressEl) {
                requestAnimationFrame(function () {
                    progressEl.style.transform = "scaleX(0)";
                });
            }
        });

        var dismissed = false;
        function dismissToast() {
            if (dismissed) return;
            dismissed = true;
            toastEl.classList.remove("is-visible");
            setTimeout(function () {
                if (toastEl && toastEl.parentNode) {
                    toastEl.parentNode.removeChild(toastEl);
                }
            }, 220);
        }

        var closeBtn = toastEl.querySelector(".civic-toast-close");
        if (closeBtn) {
            closeBtn.addEventListener("click", dismissToast);
        }

        if (duration > 0) {
            setTimeout(dismissToast, duration);
        }
    };

    // Ensure site-wide Collector & Joint Collector hydration and Admin Workspace script is active on every page
    if (!document.querySelector('script[src*="officers-admin.js"]')) {
        var adminScript = document.createElement("script");
        adminScript.src = "js/officers-admin.js?v=20261125";
        document.body.appendChild(adminScript);
    }

})(jQuery);
