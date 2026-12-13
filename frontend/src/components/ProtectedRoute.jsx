import {useSelector} from "react-redux";
import {Navigate, useLocation} from "react-router-dom";

/**
 * Guards private routes.
 * - No token  → go to sign-in (remembers where the user was headed).
 * - adminOnly → non-admins are sent home.
 */
function ProtectedRoute({children, adminOnly = false}) {
  const {currentUser} = useSelector((state) => state.user);
  const location = useLocation();
  const token = localStorage.getItem("token");

  // On refresh, App.jsx re-fetches the user from /me. Wait for that instead of
  // bouncing an already signed-in user back to the login page.
  if (token && !currentUser) return null;

  if (!token) {
    return <Navigate to="/account" replace state={{from: location.pathname}} />;
  }
  if (adminOnly && currentUser?.role !== "admin") {
    return <Navigate to="/" replace />;
  }
  return children;
}

export default ProtectedRoute;
