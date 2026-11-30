// Prices are stored as whole/half currency units and discounts as percentages.
// Keep every calculation in one place so courses, checkouts and admin reports
// can never disagree about what a learner owes.

export const sanitizePrice = (value, fallback = 0) => {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return fallback;
  return Math.round(number * 100) / 100;
};

export const sanitizeDiscount = (value, fallback = 0) => {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(100, Math.max(0, Math.round(number)));
};

export const finalPrice = (course) => {
  const price = sanitizePrice(course?.coursePrice);
  const discount = sanitizeDiscount(course?.discount);
  return Math.round(price * (1 - discount / 100) * 100) / 100;
};

export const formatMoney = (amount, currency = "NPR") =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(sanitizePrice(amount));
