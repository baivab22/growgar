import { Link, Navigate, Route, Routes, useLocation, useMatch } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import { authPath } from "./utils/authHelpers";
import ErrorState from "./components/common/ErrorState";
import "quill/dist/quill.snow.css";
import { ToastContainer } from "react-toastify";
import Home from "./pages/student/Home";
import CoursesList from "./pages/student/CoursesList";
import CourseDetails from "./pages/student/CourseDetails";
import MyEnrollments from "./pages/student/MyEnrollments";
import WishlistPage from "./pages/student/WishlistPage";
import NotificationsPage from "./pages/student/NotificationsPage";
import LiveClasses from "./pages/student/LiveClasses";
import Player from "./pages/student/Player";
import Loading from "./components/students/Loading";
import CertificatePage from "./pages/student/CertificatePage";
import CertificatesPage from "./pages/student/CertificatesPage";
import AdminPage from "./pages/student/AdminPage";
import Checkout from "./pages/student/Checkout";
import Payments from "./pages/student/Payments";
import { ForgotPasswordPage, ResetPasswordPage } from "./pages/student/AuthPages";
import AuthPage from "./pages/student/AuthPage";
import ProfilePage from "./pages/student/ProfilePage";
import TeachPage from "./pages/student/TeachPage";
import Educator from "./pages/educator/Educator";
import Dashboard from "./pages/educator/Dashboard";
import AddCourse from "./pages/educator/AddCourse";
import EditCourse from "./pages/educator/EditCourse";
import MyCourses from "./pages/educator/MyCourses";
import StudentsEnrolled from "./pages/educator/StudentsEnrolled";
import QuizPerformance from "./pages/educator/QuizPerformance";
import Navbar from "./components/students/Navbar";
import BackToTop from "./components/common/BackToTop";
import { useScrollReveal } from "./hooks/useScrollReveal";

function NotFound() {
  return (
    <div className="ui-page flex items-center justify-center">
      <div className="max-w-lg border border-ink bg-card p-10 text-center">
        <p className="display text-7xl font-semibold leading-none text-accent">404</p>
        <h1 className="display mt-6 text-3xl font-semibold text-ink">
          This page took a different route.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          The link may be broken or the page may have moved. Let's get you back
          to something useful.
        </p>
        <Link to="/" className="ui-btn ui-btn-primary mt-7">
          Back to home
        </Link>
      </div>
    </div>
  );
}

function ProtectedRoute({ children, roles }) {
  const { userData, role, loading } = useAuth();
  const location = useLocation();

  if (loading) return <Loading label="Checking access..." compact />;
  if (!userData) {
    const currentPath = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to={authPath("login", { redirect: currentPath })} replace />;
  }
  if (roles && !roles.includes(role)) {
    return (
      <div className="ui-page">
        <ErrorState
          title="Access denied"
          message="Your account does not have permission to view this page."
          backTo="/"
          backLabel="Back to home"
        />
      </div>
    );
  }
  return children;
}

function App() {
  const isEducatorRoute = useMatch("/educator/*");
  const isLearningRoute = useMatch("/player/*");
  const location = useLocation();
  useScrollReveal(location.pathname);

  return (
    <div className="min-h-screen bg-paper text-slate-900">
      <ToastContainer
        position="bottom-right"
        newestOnTop={true}
        autoClose={3000}
      />
      {!isEducatorRoute && !isLearningRoute && <Navbar />}
      {!isLearningRoute && <BackToTop />}
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/course-list" element={<CoursesList />} />
        <Route path="/course-list/:query" element={<CoursesList />} />
        <Route path="/course/:id" element={<CourseDetails />} />
        <Route
          path="/my-enrollments"
          element={
            <ProtectedRoute roles={["student"]}>
              <MyEnrollments />
            </ProtectedRoute>
          }
        />
        <Route
          path="/wishlist"
          element={
            <ProtectedRoute roles={["student"]}>
              <WishlistPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/notifications"
          element={
            <ProtectedRoute>
              <NotificationsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/payments"
          element={
            <ProtectedRoute roles={["student"]}>
              <Payments />
            </ProtectedRoute>
          }
        />
        <Route
          path="/checkout/:id"
          element={
            <ProtectedRoute roles={["student"]}>
              <Checkout />
            </ProtectedRoute>
          }
        />
        <Route
          path="/live-classes"
          element={
            <ProtectedRoute roles={["student"]}>
              <LiveClasses />
            </ProtectedRoute>
          }
        />
        <Route
          path="/player/:id"
          element={
            <ProtectedRoute>
              <Player />
            </ProtectedRoute>
          }
        />
        <Route path="/loading/:path" element={<Loading />} />
        <Route path="/verify-certificate" element={<CertificatePage />} />
        <Route path="/verify-certificate/:id" element={<CertificatePage />} />
        <Route path="/certificate/:id" element={<CertificatePage />} />
        <Route
          path="/certificates"
          element={
            <ProtectedRoute roles={["student"]}>
              <CertificatesPage />
            </ProtectedRoute>
          }
        />
        <Route path="/login" element={<AuthPage mode="login" />} />
        <Route path="/signin" element={<AuthPage mode="login" />} />
        <Route path="/signup" element={<AuthPage mode="signup" />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/teach" element={<TeachPage />} />
        <Route
          path="/profile"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin"
          element={
            <ProtectedRoute roles={["admin"]}>
              <AdminPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/educator"
          element={
            <ProtectedRoute roles={["educator", "admin"]}>
              <Educator />
            </ProtectedRoute>
          }
        >
          <Route index element={<Dashboard />} />
          <Route path="add-course" element={<AddCourse />} />
          <Route path="courses/:id/edit" element={<EditCourse />} />
          <Route path="my-courses" element={<MyCourses />} />
          <Route path="student-enrolled" element={<StudentsEnrolled />} />
          <Route path="courses/:id/quiz-performance" element={<QuizPerformance />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </div>
  );
}

export default App;
