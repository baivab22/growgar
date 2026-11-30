import { useEffect, useState } from "react";
import { toast } from "react-toastify";

const EduPopup = ({
  message = "Enter a title",
  label = "Title",
  confirmLabel = "Add",
  initialValue = "",
  onSubmit,
  onClose,
}) => {
  const [value, setValue] = useState(initialValue);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleSubmit = () => {
    if (!value.trim()) {
      toast.error(`Please enter a ${label.toLowerCase()}`);
      return;
    }
    onSubmit(value.trim());
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm animate-fadeIn"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edu-popup-title"
        className="w-full max-w-md border border-ink bg-card p-6 animate-slideUp"
      >
        <p className="eyebrow">Studio / Quick edit</p>
        <h2 id="edu-popup-title" className="display mt-2 text-2xl font-semibold text-ink">
          {message}
        </h2>
        <label htmlFor="edu-popup-input" className="ui-label mt-4">
          {label}
        </label>
        <input
          id="edu-popup-input"
          type="text"
          autoFocus
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              event.stopPropagation();
              handleSubmit();
            }
          }}
          placeholder="e.g. Getting started"
          className="ui-input"
        />
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="ui-btn ui-btn-ghost">
            Cancel
          </button>
          <button type="button" onClick={handleSubmit} className="ui-btn ui-btn-primary">
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export default EduPopup;
