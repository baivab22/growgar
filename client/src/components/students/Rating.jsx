import { useEffect, useState } from "react";
import { Star } from "../common/Icons";

const STARS = [1, 2, 3, 4, 5];

function Rating({ initialRating, onRate }) {
  const [rating, setRating] = useState(initialRating || 0);

  useEffect(() => {
    setRating(initialRating || 0);
  }, [initialRating]);

  const handleRating = (value) => {
    setRating(value);
    if (onRate) onRate(value);
  };

  return (
    <div
      role="group"
      aria-label="Rate this course"
      className="flex items-center gap-1"
    >
      {STARS.map((starValue) => (
        <button
          key={starValue}
          type="button"
          onClick={() => handleRating(starValue)}
          aria-label={`${starValue} star${starValue === 1 ? "" : "s"}`}
          aria-pressed={rating === starValue}
          className={`border px-1.5 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt ${
            starValue <= rating
              ? "border-ink bg-accent text-[#0f172a]"
              : "border-ink/20 bg-card text-slate-400 hover:border-ink hover:text-accent"
          }`}
        >
          <Star className="h-5 w-5" />
        </button>
      ))}
    </div>
  );
}

export default Rating;
