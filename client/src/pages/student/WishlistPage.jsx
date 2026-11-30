import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { useSocial } from "../../context/SocialContext";
import Footer from "../../components/students/Footer";
import Loading from "../../components/students/Loading";
import EmptySection from "../../components/common/EmptySection";
import ErrorState from "../../components/common/ErrorState";
import useAuthNavigation from "../../hooks/useAuthNavigation";
import CourseCard from "../../components/students/CourseCard";
import { ArrowRight } from "../../components/common/Icons";
import { assets } from "../../assets/assets";

function WishlistPage() {
  const navigate = useNavigate();
  const { user, apiRequest } = useAuth();
  const { wishlistIds, refreshWishlist } = useSocial();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const { goToLogin } = useAuthNavigation();

  const load = useCallback(async () => {
    if (!user) {
      setItems([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await apiRequest("/api/user/wishlist");
      setItems(response?.data?.items || []);
      await refreshWishlist();
    } catch (loadError) {
      setError(loadError?.message || "Could not load your wishlist.");
    } finally {
      setLoading(false);
    }
  }, [apiRequest, refreshWishlist, user]);

  useEffect(() => {
    load();
  }, [load]);

  const handleWishlistChange = ({ courseId, added }) => {
    if (!added) {
      setItems((current) =>
        current.filter((item) => String(item.courseId) !== String(courseId))
      );
    }
  };

  return (
    <>
      <div className="ui-page min-h-[70vh]">
        <header className="flex flex-wrap items-end justify-between gap-5 border-b border-ink/20 pb-6">
          <div>
            <p className="eyebrow">Account / Saved courses</p>
            <h1 className="display mt-2 text-4xl font-semibold text-ink md:text-5xl">
              My wishlist
            </h1>
            <p className="mt-3 text-sm text-slate-600">
              {wishlistIds.length
                ? `${wishlistIds.length} saved course${
                    wishlistIds.length === 1 ? "" : "s"
                  }, ready when you are.`
                : "Keep the courses you want to take next in one place."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate("/course-list")}
            className="ui-btn ui-btn-ghost"
          >
            Browse courses <ArrowRight className="h-4 w-4" />
          </button>
        </header>

        {!user ? (
          <div className="ui-card mt-6">
            <EmptySection
              imageSrc={assets.student}
              title="Sign in to save courses"
              description="Your wishlist follows your learning account across devices."
              actionLabel="Sign in"
              onAction={() => goToLogin()}
            />
          </div>
        ) : loading ? (
          <Loading label="Loading wishlist..." compact />
        ) : error ? (
          <div className="mt-6">
            <ErrorState
              title="Could not load your wishlist"
              message={error}
              onRetry={load}
              backTo="/course-list"
              backLabel="Browse courses"
            />
          </div>
        ) : items.length === 0 ? (
          <div className="ui-card mt-6">
            <EmptySection
              imageSrc={assets.cat_pana}
              title="Your wishlist is empty"
              description="Tap the heart on any course to save it here for later."
              actionLabel="Explore courses"
              onAction={() => navigate("/course-list")}
            />
          </div>
        ) : (
          <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item, index) => (
              <CourseCard
                key={item.courseId}
                course={{
                  ...(item.course || {}),
                  _id: item.courseId,
                  courseThumbnail:
                    item.course?.courseThumbnail || item.course?.thumbnail,
                }}
                index={index}
                onWishlistChange={handleWishlistChange}
              />
            ))}
          </div>
        )}
      </div>
      <Footer />
    </>
  );
}

export default WishlistPage;
