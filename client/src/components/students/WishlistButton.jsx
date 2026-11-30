import { useRef, useState } from "react";
import { toast } from "react-toastify";
import { useAuth } from "../../context/AuthContext";
import { useSocial } from "../../context/SocialContext";

function HeartIcon({ saved, className = "h-4 w-4" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={saved ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={saved ? 0 : 1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 20.5C9.6 18.7 3.5 14.4 3.5 9.6A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.5 2.6c0 4.8-6.1 9.1-8.5 10.9Z" />
    </svg>
  );
}

/**
 * Shared wishlist toggle. Used on course cards and on the course detail page;
 * the busy ref keeps fast double clicks from racing the add/remove requests.
 */
function WishlistButton({ courseId, showLabel = false, className = "", onChanged }) {
  const { user } = useAuth();
  const { wishlistIds, toggleWishlist } = useSocial();
  const [pending, setPending] = useState(false);
  const busyRef = useRef(false);

  if (!courseId) return null;

  const id = String(courseId);
  const saved = wishlistIds.includes(id);
  const baseClass = showLabel
    ? "inline-flex items-center justify-center gap-2 rounded-full border border-line bg-card px-3 py-2 text-xs font-semibold uppercase tracking-[0.08em] transition-all hover:-translate-y-0.5 hover:border-cobalt/50 hover:shadow-hard-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt/40 disabled:opacity-60"
    : "inline-flex h-9 w-9 items-center justify-center rounded-full border border-line bg-card/90 transition-all hover:-translate-y-0.5 hover:border-cobalt/50 hover:text-cobalt hover:shadow-hard-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt/40 disabled:opacity-60";

  const handleClick = async (event) => {
    event.preventDefault();
    event.stopPropagation();

    if (busyRef.current) return;
    if (!user) {
      toast.info("Sign in to save courses to your wishlist.");
      return;
    }

    busyRef.current = true;
    setPending(true);
    try {
      const added = await toggleWishlist(id);
      toast.success(added ? "Added to your wishlist" : "Removed from your wishlist");
      if (typeof onChanged === "function") onChanged({ courseId: id, added });
    } catch (error) {
      toast.error(error?.message || "Could not update your wishlist.");
    } finally {
      busyRef.current = false;
      setPending(false);
    }
  };

  const label = saved ? "Remove from wishlist" : "Add to wishlist";

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={pending}
      aria-pressed={saved}
      aria-label={label}
      title={label}
      className={`${baseClass} ${saved ? "text-accent" : "text-ink"} ${className}`}
    >
      <HeartIcon saved={saved} className={showLabel ? "h-4 w-4" : "h-5 w-5"} />
      {showLabel && <span>{saved ? "Saved to wishlist" : "Save to wishlist"}</span>}
    </button>
  );
}

export default WishlistButton;
