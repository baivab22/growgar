/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useAuth } from "./AuthContext";

const SocialContext = createContext();

export const SocialProvider = ({ children }) => {
  const { user, apiRequest } = useAuth();
  const [wishlistIds, setWishlistIds] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const refreshWishlist = useCallback(async () => {
    if (!user) {
      setWishlistIds([]);
      return [];
    }
    try {
      const response = await apiRequest("/api/user/wishlist");
      const ids = (response?.data?.items || []).map((item) => String(item.courseId));
      setWishlistIds(ids);
      return ids;
    } catch (error) {
      console.warn("Wishlist unavailable:", error.message);
      return [];
    }
  }, [apiRequest, user]);

  const refreshNotifications = useCallback(async () => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    try {
      const response = await apiRequest("/api/user/notifications?limit=50");
      setNotifications(response?.data?.notifications || []);
      setUnreadCount(Number(response?.data?.unreadCount) || 0);
    } catch (error) {
      console.warn("Notifications unavailable:", error.message);
    }
  }, [apiRequest, user]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      await Promise.all([refreshWishlist(), refreshNotifications()]);
      if (active) setLoading(false);
    };
    load();
    return () => {
      active = false;
    };
  }, [refreshWishlist, refreshNotifications]);

  const toggleWishlist = useCallback(
    async (courseId) => {
      if (!user) throw new Error("Sign in to save courses to your wishlist.");
      const id = String(courseId);
      const isSaved = wishlistIds.includes(id);
      if (isSaved) {
        await apiRequest(`/api/user/wishlist/${id}`, { method: "delete" });
        setWishlistIds((current) => current.filter((value) => value !== id));
      } else {
        await apiRequest("/api/user/wishlist", {
          method: "post",
          data: { courseId: id },
        });
        setWishlistIds((current) => [...current, id]);
      }
      return !isSaved;
    },
    [apiRequest, user, wishlistIds]
  );

  const markNotificationRead = useCallback(
    async (id) => {
      await apiRequest(`/api/user/notifications/${id}/read`, { method: "put" });
      setNotifications((current) =>
        current.map((item) =>
          item.notificationId === id ? { ...item, read: true, readAt: new Date() } : item
        )
      );
      setUnreadCount((count) => Math.max(0, count - 1));
    },
    [apiRequest]
  );

  const markAllRead = useCallback(async () => {
    await apiRequest("/api/user/notifications/read-all", { method: "put" });
    setNotifications((current) => current.map((item) => ({ ...item, read: true })));
    setUnreadCount(0);
  }, [apiRequest]);

  const value = useMemo(
    () => ({
      wishlistIds,
      notifications,
      unreadCount,
      loading,
      refreshWishlist,
      refreshNotifications,
      toggleWishlist,
      markNotificationRead,
      markAllRead,
    }),
    [
      wishlistIds,
      notifications,
      unreadCount,
      loading,
      refreshWishlist,
      refreshNotifications,
      toggleWishlist,
      markNotificationRead,
      markAllRead,
    ]
  );

  return <SocialContext.Provider value={value}>{children}</SocialContext.Provider>;
};

export const useSocial = () => {
  const context = useContext(SocialContext);
  if (!context) {
    throw new Error("useSocial must be used within SocialProvider");
  }
  return context;
};
