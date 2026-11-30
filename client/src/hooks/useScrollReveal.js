import { useEffect } from "react";

/**
 * Scroll motion system:
 * - `data-reveal` elements fade/slide in when they enter the viewport.
 * - `data-reveal="left|right|scale|blur"` picks a different entrance.
 * - `data-stagger` delays its revealed children automatically.
 * - `data-count` counts up to its numeric target when revealed.
 * - `data-parallax="0.08"` gives decorative layers a gentle scroll drift.
 *
 * Everything re-scans the DOM so async course cards are picked up, and all
 * motion is skipped for reduced-motion users.
 */
export const useScrollReveal = (key = "") => {
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const revealNodes = new Set();
    const parallaxNodes = new Set();
    let observer = null;
    let mutationObserver = null;
    let rafId = null;

    const animateCount = (element) => {
      if (element.dataset.counted) return;
      element.dataset.counted = "true";
      const target = Number(element.dataset.count);
      if (!Number.isFinite(target)) return;

      if (reduced) {
        element.textContent = String(target);
        return;
      }

      const suffix = element.dataset.countSuffix || "";
      const duration = 900;
      const start = performance.now();
      const tick = (now) => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        element.textContent = `${Math.round(target * eased)}${suffix}`;
        if (progress < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    };

    const markVisible = (element) => {
      element.classList.add("is-visible");
      if (element.hasAttribute("data-count")) animateCount(element);
    };

    if (!reduced && "IntersectionObserver" in window) {
      observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            markVisible(entry.target);
            observer.unobserve(entry.target);
          });
        },
        { threshold: 0.1, rootMargin: "0px 0px -6% 0px" }
      );
    }

    const register = (root = document) => {
      root.querySelectorAll?.("[data-stagger]").forEach((group) => {
        Array.from(group.querySelectorAll("[data-reveal]")).forEach(
          (child, index) => {
            if (!child.style.getPropertyValue("--reveal-delay")) {
              child.style.setProperty("--reveal-delay", `${index * 75}ms`);
            }
          }
        );
      });

      root.querySelectorAll?.("[data-reveal]").forEach((element) => {
        if (revealNodes.has(element)) return;
        revealNodes.add(element);
        if (reduced || !observer) markVisible(element);
        else observer.observe(element);
      });

      root.querySelectorAll?.("[data-count]").forEach((element) => {
        if (reduced) animateCount(element);
      });

      root.querySelectorAll?.("[data-parallax]").forEach((element) => {
        parallaxNodes.add(element);
      });
    };

    register();

    if ("MutationObserver" in window) {
      mutationObserver = new MutationObserver((records) => {
        let shouldRegister = false;
        records.forEach((record) => {
          record.addedNodes.forEach((node) => {
            if (node.nodeType !== 1) return;
            if (
              node.matches?.("[data-reveal], [data-stagger], [data-parallax], [data-count]") ||
              node.querySelector?.("[data-reveal], [data-stagger], [data-parallax], [data-count]")
            ) {
              shouldRegister = true;
            }
          });
        });
        if (shouldRegister) register();
      });
      mutationObserver.observe(document.body, { childList: true, subtree: true });
    }

    let onScroll = null;
    if (!reduced && parallaxNodes.size) {
      const updateParallax = () => {
        rafId = null;
        const viewportHeight = window.innerHeight;
        parallaxNodes.forEach((element) => {
          const rect = element.getBoundingClientRect();
          if (rect.bottom < -80 || rect.top > viewportHeight + 80) return;
          const speed = Number(element.dataset.parallax) || 0.08;
          const offset =
            (rect.top + rect.height / 2 - viewportHeight / 2) * speed;
          element.style.setProperty("--parallax-y", `${offset.toFixed(1)}px`);
        });
      };

      onScroll = () => {
        if (rafId !== null) return;
        rafId = requestAnimationFrame(updateParallax);
      };
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", onScroll);
      onScroll();
    }

    const onAnchorClick = (event) => {
      const link = event.target.closest?.('a[href^="#"]');
      if (!link) return;
      const hash = link.getAttribute("href");
      if (!hash || hash === "#") return;
      const target = document.querySelector(hash);
      if (!target) return;
      event.preventDefault();
      target.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
      history.replaceState(null, "", hash);
    };
    document.addEventListener("click", onAnchorClick);

    return () => {
      observer?.disconnect();
      mutationObserver?.disconnect();
      if (onScroll) {
        window.removeEventListener("scroll", onScroll);
        window.removeEventListener("resize", onScroll);
      }
      if (rafId !== null) cancelAnimationFrame(rafId);
      document.removeEventListener("click", onAnchorClick);
      revealNodes.clear();
      parallaxNodes.clear();
    };
  }, [key]);
};
