(function () {
    "use strict";

    function hardenExternalLinks() {
        var links = document.querySelectorAll('a[target="_blank"]');
        for (var i = 0; i < links.length; i++) {
            var rel = links[i].getAttribute("rel") || "";
            if (rel.indexOf("noopener") === -1) {
                links[i].setAttribute("rel", (rel + " noopener noreferrer").trim());
            }
        }
    }

    function formatCountUpValue(val, decimals, prefix, suffix, locale) {
        var num = Number(val);
        if (!isFinite(num)) num = 0;
        var formatted = num.toLocaleString(locale || "en-IN", {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals
        });
        return (prefix || "") + formatted + (suffix || "");
    }

    function easeOutQuart(t) {
        return 1 - Math.pow(1 - t, 4);
    }

    function animateMetricElement(el, staggerMs) {
        var target = parseFloat(el.getAttribute("data-countup-target"));
        if (!isFinite(target)) return;

        var decimals = parseInt(el.getAttribute("data-countup-decimals") || "0", 10);
        if (!isFinite(decimals) || decimals < 0) decimals = 0;
        var prefix = el.getAttribute("data-countup-prefix") || "";
        var suffix = el.getAttribute("data-countup-suffix") || "";
        var locale = el.getAttribute("data-countup-locale") || "en-IN";
        var duration = parseInt(el.getAttribute("data-countup-duration") || "1400", 10);
        if (!isFinite(duration) || duration < 300) duration = 1400;

        var card = el.closest(".hero-metric-item");
        var finalText = formatCountUpValue(target, decimals, prefix, suffix, locale);
        el.setAttribute("aria-label", finalText);

        var startAnim = function () {
            if (card) card.classList.add("is-counting");
            var startTime = null;

            function step(timestamp) {
                if (startTime === null) startTime = timestamp;
                var elapsed = timestamp - startTime;
                var progress = Math.min(elapsed / duration, 1);
                var eased = easeOutQuart(progress);
                var currentVal = target * eased;

                if (progress < 1) {
                    el.textContent = formatCountUpValue(currentVal, decimals, prefix, suffix, locale);
                    window.requestAnimationFrame(step);
                } else {
                    el.textContent = finalText;
                    if (card) {
                        card.classList.remove("is-counting");
                        card.classList.add("is-counted");
                    }
                }
            }

            window.requestAnimationFrame(step);
        };

        if (staggerMs > 0) {
            window.setTimeout(startAnim, staggerMs);
        } else {
            startAnim();
        }
    }

    function initDistrictSummaryCountUp() {
        var summarySection =
            document.getElementById("district-csr-summary") ||
            document.querySelector(".hero-live-metrics-bar");
        if (!summarySection) return;

        var metricEls = summarySection.querySelectorAll("[data-countup-target]");
        if (!metricEls || metricEls.length === 0) return;

        var prefersReducedMotion =
            typeof window.matchMedia === "function" &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;

        if (prefersReducedMotion || typeof window.requestAnimationFrame !== "function") {
            for (var r = 0; r < metricEls.length; r++) {
                var rEl = metricEls[r];
                var rTarget = parseFloat(rEl.getAttribute("data-countup-target"));
                var rDec = parseInt(rEl.getAttribute("data-countup-decimals") || "0", 10);
                var rPre = rEl.getAttribute("data-countup-prefix") || "";
                var rSuf = rEl.getAttribute("data-countup-suffix") || "";
                var rLoc = rEl.getAttribute("data-countup-locale") || "en-IN";
                var finalStr = formatCountUpValue(rTarget, rDec, rPre, rSuf, rLoc);
                rEl.textContent = finalStr;
                rEl.setAttribute("aria-label", finalStr);
                var rCard = rEl.closest(".hero-metric-item");
                if (rCard) rCard.classList.add("is-counted");
            }
            return;
        }

        // Prime all metric elements to formatted zero before scrolling into view
        for (var i = 0; i < metricEls.length; i++) {
            var el = metricEls[i];
            var target = parseFloat(el.getAttribute("data-countup-target"));
            var decimals = parseInt(el.getAttribute("data-countup-decimals") || "0", 10);
            var prefix = el.getAttribute("data-countup-prefix") || "";
            var suffix = el.getAttribute("data-countup-suffix") || "";
            var locale = el.getAttribute("data-countup-locale") || "en-IN";

            el.setAttribute("aria-label", formatCountUpValue(target, decimals, prefix, suffix, locale));
            el.textContent = formatCountUpValue(0, decimals, prefix, suffix, locale);
        }

        var hasTriggered = false;
        function runCountUpSequence() {
            if (hasTriggered) return;
            hasTriggered = true;
            for (var idx = 0; idx < metricEls.length; idx++) {
                animateMetricElement(metricEls[idx], idx * 90);
            }
        }

        if ("IntersectionObserver" in window) {
            var observer = new IntersectionObserver(
                function (entries) {
                    for (var j = 0; j < entries.length; j++) {
                        if (entries[j].isIntersecting) {
                            runCountUpSequence();
                            observer.disconnect();
                            break;
                        }
                    }
                },
                {
                    threshold: 0.25,
                    rootMargin: "0px 0px -24px 0px"
                }
            );
            observer.observe(summarySection);
        } else {
            var checkScrollFallback = function () {
                if (hasTriggered) return;
                var rect = summarySection.getBoundingClientRect();
                var viewportH = window.innerHeight || document.documentElement.clientHeight;
                if (rect.top <= viewportH * 0.9 && rect.bottom >= 0) {
                    runCountUpSequence();
                    window.removeEventListener("scroll", checkScrollFallback);
                }
            };
            window.addEventListener("scroll", checkScrollFallback, { passive: true });
            checkScrollFallback();
        }
    }

    function init() {
        hardenExternalLinks();
        initDistrictSummaryCountUp();
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", init);
    } else {
        init();
    }
})();
