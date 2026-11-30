import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";
import { useAuth } from "../../context/AuthContext";
import { calculateRatings } from "../../utils/courseHelpers";
import ConfirmDialog from "../common/ConfirmDialog";
import Loading from "./Loading";
import RatingStars from "../common/RatingStars";
import { Star } from "../common/Icons";

const formatDate = (value) =>
  value
    ? new Date(value).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "";

const emptyForm = { rating: 0, title: "", body: "" };

function StarPicker({ value, onChange, disabled }) {
  const [hovered, setHovered] = useState(0);
  const active = hovered || value;

  return (
    <div className="flex items-center gap-1" onMouseLeave={() => setHovered(0)}>
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          disabled={disabled}
          onMouseEnter={() => setHovered(star)}
          onFocus={() => setHovered(star)}
          onBlur={() => setHovered(0)}
          onClick={() => onChange(star)}
          aria-label={`${star} star${star === 1 ? "" : "s"}`}
          aria-pressed={value === star}
          className={`border p-1 transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
            star <= active
              ? "border-accent bg-lime text-accent"
              : "border-ink/20 bg-card text-slate-400 hover:border-accent"
          }`}
        >
          <Star className="h-4 w-4" />
        </button>
      ))}
      <span className="mono ml-2 text-xs uppercase tracking-[0.08em] text-slate-500">
        {value ? `${value} / 5` : "Choose a rating"}
      </span>
    </div>
  );
}

function CourseReviews({ course, isEnrolled = false }) {
  const { user, userData, apiRequest } = useAuth();
  const courseId = course?._id;

  const baseStats = useMemo(() => {
    const fromCourse = Number(course?.ratingAverage);
    const average =
      Number.isFinite(fromCourse) && fromCourse > 0
        ? fromCourse
        : calculateRatings(course);
    const count =
      Number(course?.ratingCount) || course?.courseRatings?.length || 0;
    return { average, count };
  }, [course]);

  const [statsOverride, setStatsOverride] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [myReview, setMyReview] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(Boolean(courseId));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [formError, setFormError] = useState("");
  const [reviewToDelete, setReviewToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const stats = statsOverride || baseStats;
  const currentUserId = String(userData?._id || user?._id || "");

  const load = useCallback(async () => {
    if (!courseId) return;
    setLoading(true);
    setError(null);
    try {
      const canManage =
        Boolean(user) &&
        (isEnrolled ||
          Boolean(userData?.enrolledCourses?.some(
            (id) => String(id) === String(courseId)
          )));
      const requests = [
        apiRequest(`/api/courses/${encodeURIComponent(courseId)}/reviews`),
      ];
      if (canManage) {
        requests.push(
          apiRequest(
            `/api/user/reviews/${encodeURIComponent(courseId)}/mine`
          )
        );
      }
      const [reviewsResponse, mineResponse] = await Promise.all(requests);
      setReviews(reviewsResponse?.data?.reviews || []);
      const mine = mineResponse?.data?.review || null;
      setMyReview(mine);
      setForm(
        mine
          ? {
              rating: Number(mine.rating) || 0,
              title: mine.title || "",
              body: mine.body || "",
            }
          : emptyForm
      );
    } catch (loadError) {
      setError(loadError?.message || "Could not load reviews.");
    } finally {
      setLoading(false);
    }
  }, [apiRequest, courseId, isEnrolled, user, userData]);

  useEffect(() => {
    load();
  }, [load]);

  const isOwnReview = (review) =>
    Boolean(
      (currentUserId && String(review.userId) === currentUserId) ||
        (myReview && String(review.reviewId) === String(myReview.reviewId))
    );

  const saveReview = async (event) => {
    event.preventDefault();
    if (!isEnrolled) {
      setFormError("Only enrolled students can review this course.");
      return;
    }
    const rating = Number(form.rating);
    const title = String(form.title || "").trim();
    const body = String(form.body || "").trim();

    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      setFormError("Select a rating between 1 and 5 stars.");
      return;
    }
    if (title.length < 3 || title.length > 150) {
      setFormError("Give your review a title between 3 and 150 characters.");
      return;
    }
    if (body.length < 10 || body.length > 2000) {
      setFormError("Write 10 to 2000 characters about your experience.");
      return;
    }

    setFormError("");
    setSaving(true);
    try {
      const editing = Boolean(myReview);
      const response = await apiRequest(
        editing
          ? `/api/user/reviews/${encodeURIComponent(courseId)}`
          : "/api/user/reviews",
        {
          method: editing ? "put" : "post",
          data: editing
            ? { rating, title, body }
            : { courseId: String(courseId), rating, title, body },
        }
      );
      if (response?.data?.ratingAverage !== undefined) {
        setStatsOverride({
          average: Number(response.data.ratingAverage) || 0,
          count: Number(response.data.ratingCount) || 0,
        });
      }
      toast.success(response?.message || "Review saved");
      await load();
    } catch (saveError) {
      toast.error(saveError?.message || "Could not save your review.");
    } finally {
      setSaving(false);
    }
  };

  const deleteReview = async () => {
    if (!reviewToDelete) return;
    setDeleting(true);
    try {
      const response = await apiRequest(
        `/api/user/reviews/${encodeURIComponent(courseId)}`,
        { method: "delete" }
      );
      if (response?.data?.ratingAverage !== undefined) {
        setStatsOverride({
          average: Number(response.data.ratingAverage) || 0,
          count: Number(response.data.ratingCount) || 0,
        });
      }
      toast.success(response?.message || "Review deleted");
      setReviewToDelete(null);
      await load();
    } catch (deleteError) {
      toast.error(deleteError?.message || "Could not delete your review.");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <section className="mt-14">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">04 / Learner feedback</p>
          <h2 className="display mt-2 text-3xl font-semibold text-ink">
            Reviews
          </h2>
        </div>
        <div className="flex items-center gap-2 border border-ink/20 bg-card px-3 py-2">
          <span className="font-mono text-xl font-semibold text-ink">
            {stats.average}
          </span>
          <RatingStars
            rating={stats.average}
            parentStyles="flex gap-0.5 text-accent"
            imgStyles="h-4 w-4"
          />
          <span className="mono text-xs uppercase tracking-[0.08em] text-slate-500">
            {stats.count} {stats.count === 1 ? "review" : "reviews"}
          </span>
        </div>
      </div>

      {user && isEnrolled && (
        <form
          onSubmit={saveReview}
          className="ui-card mt-6"
          aria-label={myReview ? "Edit your review" : "Write a review"}
        >
          <h3 className="font-display text-lg font-semibold text-ink">
            {myReview ? "Edit your review" : "Share your experience"}
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Only enrolled learners can post a review for this course.
          </p>
          <div className="mt-4">
            <span className="ui-label">Your rating</span>
            <StarPicker
              value={form.rating}
              onChange={(rating) => setForm((current) => ({ ...current, rating }))}
              disabled={saving}
            />
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <label htmlFor="review-title" className="ui-label">
                Title
              </label>
              <input
                id="review-title"
                value={form.title}
                maxLength={150}
                required
                disabled={saving}
                onChange={(event) =>
                  setForm((current) => ({ ...current, title: event.target.value }))
                }
                placeholder="What stood out?"
                className="ui-input"
              />
            </div>
            <div>
              <label htmlFor="review-body" className="ui-label">
                Your review
              </label>
              <textarea
                id="review-body"
                value={form.body}
                maxLength={2000}
                required
                rows={3}
                disabled={saving}
                onChange={(event) =>
                  setForm((current) => ({ ...current, body: event.target.value }))
                }
                placeholder="Tell other learners what you thought..."
                className="ui-input resize-y"
              />
            </div>
          </div>
          {formError && (
            <p role="alert" className="mt-3 text-sm text-accent-dark">
              {formError}
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button type="submit" disabled={saving} className="ui-btn ui-btn-primary">
              {saving ? "Saving..." : myReview ? "Update review" : "Post review"}
            </button>
            {myReview && (
              <button
                type="button"
                disabled={saving}
                onClick={() => setReviewToDelete(myReview)}
                className="ui-btn ui-btn-danger"
              >
                Delete review
              </button>
            )}
          </div>
        </form>
      )}

      {!user && (
        <p className="mt-6 border border-ink/20 bg-canvas p-4 text-sm text-slate-600">
          Sign in and enroll to write a review.
        </p>
      )}
      {user && !isEnrolled && (
        <p className="mt-6 border border-ink/20 bg-canvas p-4 text-sm text-slate-600">
          Enroll in this course to share a review.
        </p>
      )}

      {loading ? (
        <div className="mt-6">
          <Loading label="Loading reviews..." compact />
        </div>
      ) : error ? (
        <div className="mt-6">
          <div role="alert" className="ui-card">
            <p className="text-sm text-slate-700">{error}</p>
            <button type="button" onClick={load} className="ui-btn ui-btn-primary mt-4">
              Try again
            </button>
          </div>
        </div>
      ) : reviews.length === 0 ? (
        <p className="mt-6 border border-dashed border-ink/30 bg-canvas p-6 text-center text-sm text-slate-500">
          No reviews yet. Be the first to share your experience.
        </p>
      ) : (
        <div className="mt-6 space-y-3">
          {reviews.map((review) => (
            <article key={review.reviewId || review.userId} className="ui-card">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-ink">
                      {review.userName || "Student"}
                    </span>
                    {isOwnReview(review) && (
                      <span className="ui-badge border-ink bg-lime text-ink">
                        Your review
                      </span>
                    )}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <RatingStars
                      rating={Number(review.rating) || 0}
                      parentStyles="flex gap-0.5 text-accent"
                      imgStyles="h-3.5 w-3.5"
                    />
                    <span className="mono text-xs text-slate-500">
                      {formatDate(review.createdAt)}
                      {review.updatedAt &&
                      new Date(review.updatedAt).getTime() >
                        new Date(review.createdAt).getTime()
                        ? ` · updated ${formatDate(review.updatedAt)}`
                        : ""}
                    </span>
                  </div>
                </div>
              </div>
              {review.title && (
                <h3 className="mt-3 font-display text-lg font-semibold text-ink">
                  {review.title}
                </h3>
              )}
              <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-slate-600">
                {review.body}
              </p>
            </article>
          ))}
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(reviewToDelete)}
        title="Delete your review?"
        message="This removes your rating and review from the course."
        busy={deleting}
        onConfirm={deleteReview}
        onClose={() => setReviewToDelete(null)}
      />
    </section>
  );
}

export default CourseReviews;
