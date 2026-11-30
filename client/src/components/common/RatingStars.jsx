export default function RatingStars({
  rating,
  parentStyles = "flex",
  imgStyles = "w-5 h-5",
}) {
  const max = Number(import.meta.env.VITE_MAX_STARS) || 5;
  const value = Number(rating) || 0;

  return (
    <div className={parentStyles} aria-label={`${value} out of ${max} stars`}>
      {[...Array(max)].map((_, index) => {
        const filled = index < value;
        return (
          <svg
            key={index}
            viewBox="0 0 24 24"
            aria-hidden="true"
            className={imgStyles}
            fill={filled ? "currentColor" : "none"}
            stroke={filled ? "currentColor" : "currentColor"}
            strokeWidth={filled ? 0 : 1.4}
          >
            <path d="m12 3.6 2.5 5.1 5.6.8-4 3.9 1 5.6-5.1-2.7-5 2.7 1-5.6-4-3.9 5.6-.8L12 3.6Z" />
          </svg>
        );
      })}
    </div>
  );
}
