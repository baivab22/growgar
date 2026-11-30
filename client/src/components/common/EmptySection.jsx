import { assets } from "../../assets/assets";
import { ArrowRight } from "./Icons";

function EmptySection({
  title = "No Data Available",
  description = "There's nothing here yet. Check back later!",
  imageSrc = assets.cat,
  actionLabel,
  onAction,
  size = "md",
}) {
  const imageSizes = {
    sm: "w-20 md:w-24",
    md: "w-28 md:w-36",
    lg: "w-36 md:w-48",
  };

  return (
    <div className="flex flex-col items-center justify-center px-4 py-14 text-center">
      <div className="relative">
        <span
          aria-hidden="true"
          className="absolute -inset-3 rounded-card border border-dashed border-cobalt/30"
        />
        <img
          src={imageSrc}
          alt=""
          aria-hidden="true"
          className={`${imageSizes[size] || imageSizes.md} relative rounded-card border border-line grayscale opacity-70`}
        />
      </div>
      <h3 className="display mt-7 text-2xl font-semibold text-ink md:text-3xl">
        {title}
      </h3>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-600 md:text-base">
        {description}
      </p>
      {actionLabel && onAction && (
        <button onClick={onAction} className="ui-btn ui-btn-primary mt-6">
          {actionLabel} <ArrowRight className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export default EmptySection;
