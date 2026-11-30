import { useEffect, useState } from "react";
import { ArrowUp } from "./Icons";

function BackToTop() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 520);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
      aria-label="Back to top"
      title="Back to top"
      className="fixed bottom-20 right-5 z-40 flex h-10 w-10 items-center justify-center border border-ink bg-lime text-ink transition-transform duration-200 hover:-translate-y-1 md:bottom-6 md:right-8"
    >
      <ArrowUp className="h-4 w-4" />
    </button>
  );
}

export default BackToTop;
