import { createRoot } from "react-dom/client";
import { GoogleOAuthProvider } from "@react-oauth/google";
import "./index.css";
import App from "./App.jsx";
import { BrowserRouter } from "react-router-dom";
import React from "react";
import { AppProvider } from "./context/AppContext.jsx";
import { AuthProvider } from "./context/AuthContext.jsx";
import { CourseProvider } from "./context/CourseContext.jsx";
import { EnrollmentProvider } from "./context/EnrollmentContext.jsx";
import { SocialProvider } from "./context/SocialContext.jsx";
import { ThemeProvider } from "./context/ThemeContext.jsx";
import ErrorBoundary from "./components/common/ErrorBoundary.jsx";

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <BrowserRouter>
      <ErrorBoundary>
        <ThemeProvider>
          <GoogleOAuthProvider clientId={googleClientId}>
            <AppProvider>
              <AuthProvider>
                <CourseProvider>
                  <EnrollmentProvider>
                    <SocialProvider>
                      <App />
                    </SocialProvider>
                  </EnrollmentProvider>
                </CourseProvider>
              </AuthProvider>
            </AppProvider>
          </GoogleOAuthProvider>
        </ThemeProvider>
      </ErrorBoundary>
    </BrowserRouter>
  </React.StrictMode>
);
